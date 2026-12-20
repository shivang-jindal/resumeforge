/**
 * Argument parsing for the CLI. Pure: takes argv, returns a command object
 * or throws UsageError. No process access, so tests can call it directly.
 */

import { UsageError } from "./errors.ts";
import type { ThemeName } from "./themes.ts";
import { DEFAULT_ACCENT, DEFAULT_THEME, isThemeName, normalizeAccent } from "./themes.ts";
import { VERSION } from "./version.ts";

export type Command =
  | { kind: "help" }
  | { kind: "version" }
  | { kind: "sample"; path: string; force: boolean }
  | { kind: "build"; input: string; out: string; theme: ThemeName; accent: string; themeFile?: string }
  | { kind: "check"; input: string }
  | { kind: "score"; input: string };

export function usageText(): string {
  return `resumeforge ${VERSION} - ATS-friendly resumes from plain text

Usage:
  resumeforge build <resume.yml|resume.json> [options]
  resumeforge check <resume.yml|resume.json>
  resumeforge score <resume.yml|resume.json>
  resumeforge --sample [path] [--force]
  resumeforge --help
  resumeforge --version

Commands:
  build   Render index.html (print-ready A4), resume.md, resume.txt and resume.json
  check   Validate fields, dates, links and ATS-hostile constructs
  score   Explain ATS readiness check by check

Options:
  --out <dir>        build: output directory (default: out)
  --theme <name>     build: classic | compact | modern (default: classic)
  --accent <#hex>    build: accent colour, 3 or 6 hex digits (default: #1f4e79)
  --theme-file <f>   build: JSON file with extra CSS ({ "name": "...", "css": "..." })
  --force            sample: overwrite an existing file
  -h, --help         show this help
  -v, --version      show the version

Exit codes:
  0  success (check may still print warnings)
  1  check found errors
  2  usage or input error
`;
}

function takeValue(rest: readonly string[], index: number, flag: string): string {
  const value = rest[index + 1];
  if (value === undefined || value.startsWith("-")) {
    throw new UsageError(`${flag} needs a value`);
  }
  return value;
}

function parseSample(rest: readonly string[]): Command {
  let path = "resume.yml";
  let force = false;
  let hasPath = false;
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index]!;
    if (arg === "--force") {
      if (force) throw new UsageError("duplicate option --force");
      force = true;
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown option "${arg}" for --sample`);
    } else if (!hasPath) {
      path = arg;
      hasPath = true;
    } else {
      throw new UsageError(`unexpected argument "${arg}"; --sample takes at most one path`);
    }
  }
  return { kind: "sample", path, force };
}

function parseBuild(rest: readonly string[]): Command {
  let input = "";
  let out = "out";
  let theme: ThemeName = DEFAULT_THEME;
  let accent = DEFAULT_ACCENT;
  let themeFile: string | undefined;
  const seen = new Set<string>();

  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index]!;
    if (arg === "--out" || arg === "--theme" || arg === "--accent" || arg === "--theme-file") {
      if (seen.has(arg)) throw new UsageError(`duplicate option ${arg}`);
      seen.add(arg);
      const value = takeValue(rest, index, arg);
      index += 1;
      if (arg === "--out") {
        out = value;
      } else if (arg === "--theme") {
        if (!isThemeName(value)) {
          throw new UsageError(`unknown theme "${value}"; choose classic, compact or modern`);
        }
        theme = value;
      } else if (arg === "--theme-file") {
        themeFile = value;
      } else {
        accent = normalizeAccent(value);
      }
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown option "${arg}" for build`);
    } else if (input === "") {
      input = arg;
    } else {
      throw new UsageError(`unexpected argument "${arg}"`);
    }
  }

  if (input === "") {
    throw new UsageError("build needs a resume file, e.g. resumeforge build resume.yml");
  }
  return { kind: "build", input, out, theme, accent, themeFile };
}

function parseSingle(kind: "check" | "score", rest: readonly string[]): Command {
  let input = "";
  for (const arg of rest) {
    if (arg.startsWith("-")) throw new UsageError(`unknown option "${arg}" for ${kind}`);
    if (input !== "") throw new UsageError(`unexpected argument "${arg}"`);
    input = arg;
  }
  if (input === "") {
    throw new UsageError(`${kind} needs a resume file, e.g. resumeforge ${kind} resume.yml`);
  }
  return { kind, input };
}

/** Parse argv (without node and script path) into a command. */
export function parseArgs(argv: readonly string[]): Command {
  if (argv.length === 0) return { kind: "help" };
  if (argv.some((arg) => arg === "-h" || arg === "--help")) return { kind: "help" };
  const first = argv[0]!;
  if (first === "-v" || first === "--version") return { kind: "version" };
  if (first === "--sample") return parseSample(argv.slice(1));
  const rest = argv.slice(1);
  switch (first) {
    case "build":
      return parseBuild(rest);
    case "check":
      return parseSingle("check", rest);
    case "score":
      return parseSingle("score", rest);
    default:
      throw new UsageError(
        `unknown command "${first}"; expected build, check, score or --sample`,
      );
  }
}
