/**
 * CLI behavior with injectable IO, so the commands can be tested without
 * spawning a process. `src/cli.ts` is the thin executable wrapper.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Command } from "./args.ts";
import { parseArgs, usageText } from "./args.ts";
import { UsageError } from "./errors.ts";
import type { Issue } from "./issue.ts";
import { countBySeverity, hasErrors } from "./issue.ts";
import type { Resume } from "./normalize.ts";
import { normalizeResume } from "./normalize.ts";
import { ParseError, parseResumeSource } from "./parser.ts";
import { renderHtml, renderJson, renderMarkdown, renderText } from "./render.ts";
import { SAMPLE_RESUME } from "./sample.ts";
import { formatScore, scoreResume } from "./score.ts";
import { parseThemeFile, type ThemeFile } from "./theme-file.ts";
import { validateResume } from "./validate.ts";
import { VERSION } from "./version.ts";

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  readFile: (path: string) => string;
  writeFile: (path: string, content: string) => void;
  mkdir: (path: string) => void;
  exists: (path: string) => boolean;
}

export const nodeIo: CliIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  readFile: (path) => readFileSync(path, "utf8"),
  writeFile: (path, content) => writeFileSync(path, content, "utf8"),
  mkdir: (path) => {
    mkdirSync(path, { recursive: true });
  },
  exists: (path) => existsSync(path),
};

interface LoadedResume {
  resume: Resume;
  issues: Issue[];
}

function loadResume(path: string, io: CliIo): LoadedResume {
  let source: string;
  try {
    source = io.readFile(path);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`cannot read "${path}": ${message}`);
  }
  const parsed = parseResumeSource(source);
  const normalized = normalizeResume(parsed);
  return { resume: normalized.resume, issues: normalized.issues };
}

function formatIssue(item: Issue): string {
  return `  ${item.severity.padEnd(7)} ${item.path}: ${item.message}`;
}

function printIssues(issues: readonly Issue[], io: CliIo): void {
  for (const item of issues) io.stderr(`${formatIssue(item)}\n`);
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function runBuild(command: Extract<Command, { kind: "build" }>, io: CliIo): number {
  const { resume, issues } = loadResume(command.input, io);
  printIssues(issues, io);

  let themeFile: ThemeFile | undefined;
  if (command.themeFile !== undefined) {
    let source: string;
    try {
      source = io.readFile(command.themeFile);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new UsageError(`cannot read theme file "${command.themeFile}": ${message}`);
    }
    themeFile = parseThemeFile(source, command.themeFile);
  }

  const html = renderHtml(resume, {
    theme: command.theme,
    accent: command.accent,
    extraCss: themeFile?.css,
    extraCssName: themeFile?.name,
  });
  const markdown = renderMarkdown(resume);
  const text = renderText(resume);
  const json = renderJson(resume);

  try {
    io.mkdir(command.out);
    io.writeFile(join(command.out, "index.html"), html);
    io.writeFile(join(command.out, "resume.md"), markdown);
    io.writeFile(join(command.out, "resume.txt"), text);
    io.writeFile(join(command.out, "resume.json"), json);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`cannot write to "${command.out}": ${message}`);
  }

  io.stdout(
    [
      `Wrote ${join(command.out, "index.html")}`,
      `Wrote ${join(command.out, "resume.md")}`,
      `Wrote ${join(command.out, "resume.txt")}`,
      `Wrote ${join(command.out, "resume.json")}`,
      "",
    ].join("\n"),
  );
  return 0;
}

function runCheck(command: Extract<Command, { kind: "check" }>, io: CliIo): number {
  const { resume, issues: normalizeIssues } = loadResume(command.input, io);
  const issues = [...normalizeIssues, ...validateResume(resume)];
  if (issues.length === 0) {
    io.stdout(`${command.input}: no problems found\n`);
    return 0;
  }
  const { errors, warnings } = countBySeverity(issues);
  io.stdout(
    `${command.input}: ${plural(errors, "error")}, ${plural(warnings, "warning")}\n`,
  );
  for (const item of issues) io.stdout(`${formatIssue(item)}\n`);
  return hasErrors(issues) ? 1 : 0;
}

function runScore(command: Extract<Command, { kind: "score" }>, io: CliIo): number {
  const { resume, issues } = loadResume(command.input, io);
  printIssues(issues, io);
  io.stdout(formatScore(scoreResume(resume)));
  return 0;
}

function runSample(command: Extract<Command, { kind: "sample" }>, io: CliIo): number {
  if (io.exists(command.path) && !command.force) {
    throw new UsageError(`"${command.path}" already exists; pass --force to overwrite`);
  }
  try {
    io.writeFile(command.path, SAMPLE_RESUME);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`cannot write "${command.path}": ${message}`);
  }
  io.stdout(`Wrote ${command.path}\nNext: resumeforge build ${command.path}\n`);
  return 0;
}

/** Run the CLI. Returns the process exit code (0, 1 or 2). */
export function main(argv: readonly string[], io: CliIo = nodeIo): number {
  try {
    const command = parseArgs(argv);
    switch (command.kind) {
      case "help":
        io.stdout(usageText());
        return 0;
      case "version":
        io.stdout(`resumeforge ${VERSION}\n`);
        return 0;
      case "sample":
        return runSample(command, io);
      case "build":
        return runBuild(command, io);
      case "check":
        return runCheck(command, io);
      case "score":
        return runScore(command, io);
    }
  } catch (error) {
    if (error instanceof UsageError) {
      io.stderr(`resumeforge: ${error.message}\n`);
      io.stderr('Run "resumeforge --help" for usage.\n');
      return 2;
    }
    if (error instanceof ParseError) {
      io.stderr(`resumeforge: ${error.message}\n`);
      return 2;
    }
    const message = error instanceof Error ? error.message : String(error);
    io.stderr(`resumeforge: unexpected error: ${message}\n`);
    return 1;
  }
}
