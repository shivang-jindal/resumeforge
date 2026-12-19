import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { CliIo } from "../src/run.ts";
import { main } from "../src/run.ts";

function tempRoot(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "resumeforge-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function capture(root: string): { io: CliIo; stdout: () => string; stderr: () => string } {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
    readFile: (path) => readFileSync(join(root, path), "utf8"),
    writeFile: (path, content) => writeFileSync(join(root, path), content, "utf8"),
    mkdir: (path) => {
      mkdirSync(join(root, path), { recursive: true });
    },
    exists: (path) => existsSync(join(root, path)),
  };
  return { io, stdout: () => out.join(""), stderr: () => err.join("") };
}

function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
}

test("--help prints usage and exits 0", () => {
  const root = mkdtempSync(join(tmpdir(), "resumeforge-"));
  const { io, stdout } = capture(root);
  assert.equal(main([], io), 0);
  assert.match(stdout(), /Usage:/);
  rmSync(root, { recursive: true, force: true });
});

test("build writes index.html, resume.md, resume.txt and resume.json", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "resume.yml"), fixture("complete.yml"));
  const { io, stdout } = capture(root);
  assert.equal(main(["build", "resume.yml"], io), 0);
  assert.match(stdout(), /Wrote out[\\/]index\.html/);
  for (const name of ["index.html", "resume.md", "resume.txt", "resume.json"]) {
    assert.ok(existsSync(join(root, "out", name)), `${name} is missing`);
  }
  const html = readFileSync(join(root, "out", "index.html"), "utf8");
  assert.match(html, /^<!doctype html>/);
});

test("build honors --out, --theme and --accent", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "resume.yml"), fixture("complete.yml"));
  const { io } = capture(root);
  assert.equal(
    main(["build", "resume.yml", "--out", "dist", "--theme", "modern", "--accent", "#abc"], io),
    0,
  );
  const html = readFileSync(join(root, "dist", "index.html"), "utf8");
  assert.ok(html.includes("--accent: #abc;"));
  assert.ok(html.includes("text-transform: uppercase"));
});

test("check exits 1 on errors", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "bad.yml"), fixture("invalid.yml"));
  const { io, stdout } = capture(root);
  assert.equal(main(["check", "bad.yml"], io), 1);
  assert.match(stdout(), /error/);
});

test("check exits 0 with warnings only", (t) => {
  const root = tempRoot(t);
  writeFileSync(
    join(root, "warn.yml"),
    [
      "name: Warn Only",
      "contact:",
      "  email: warn@example.com",
      "experience:",
      "  - company: Acme",
      "    role: Engineer",
      "    start: 2020-01",
      "    end: 2021-01",
      "    bullets:",
      "      - Built a thing that saved 4 hours per week.",
      "",
    ].join("\n"),
  );
  const { io, stdout } = capture(root);
  assert.equal(main(["check", "warn.yml"], io), 0);
  assert.match(stdout(), /warning/);
});

test("score prints explained checks", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "resume.yml"), fixture("complete.yml"));
  const { io, stdout } = capture(root);
  assert.equal(main(["score", "resume.yml"], io), 0);
  assert.match(stdout(), /ATS readiness: \d+\/100 \([A-F]\)/);
  assert.match(stdout(), /Skill keywords in bullets/);
});

test("--sample writes a starter and refuses to overwrite without --force", (t) => {
  const root = tempRoot(t);
  const { io, stderr } = capture(root);
  assert.equal(main(["--sample"], io), 0);
  assert.ok(existsSync(join(root, "resume.yml")));
  assert.equal(main(["--sample"], io), 2);
  assert.match(stderr(), /already exists/);
  assert.equal(main(["--sample", "resume.yml", "--force"], io), 0);
});

test("a missing input file is a usage error", (t) => {
  const root = tempRoot(t);
  const { io, stderr } = capture(root);
  assert.equal(main(["check", "nope.yml"], io), 2);
  assert.match(stderr(), /cannot read "nope.yml"/);
});

test("a YAML parse error exits 2 with a line number", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "broken.yml"), 'name: "unterminated\n');
  const { io, stderr } = capture(root);
  assert.equal(main(["check", "broken.yml"], io), 2);
  assert.match(stderr(), /line 1/);
});

test("an invalid theme is a usage error", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "resume.yml"), fixture("complete.yml"));
  const { io, stderr } = capture(root);
  assert.equal(main(["build", "resume.yml", "--theme", "fancy"], io), 2);
  assert.match(stderr(), /unknown theme/);
});

test("the executable entry point prints help", () => {
  const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  const result = spawnSync(process.execPath, [cli, "--help"], { encoding: "utf8" });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage:/);
});
