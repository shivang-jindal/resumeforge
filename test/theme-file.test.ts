import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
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

import { parseArgs } from "../src/args.ts";
import { UsageError } from "../src/errors.ts";
import type { CliIo } from "../src/run.ts";
import { main } from "../src/run.ts";
import { parseThemeFile } from "../src/theme-file.ts";

function tempRoot(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "resumeforge-theme-"));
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

test("parseThemeFile reads name and css", () => {
  assert.deepEqual(parseThemeFile('{"name":"Acme","css":".header h1 { color: red; }"}', "t.json"), {
    name: "Acme",
    css: ".header h1 { color: red; }",
  });
  assert.deepEqual(parseThemeFile('{"css":"h2 { color: blue; }"}', "t.json"), {
    name: undefined,
    css: "h2 { color: blue; }",
  });
});

test("parseThemeFile rejects bad documents with the path in the message", () => {
  const cases: Array<[string, RegExp]> = [
    ["{ nope", /invalid JSON in theme file "t\.json"/],
    ["[1, 2]", /must be a JSON object/],
    ["{}", /"css" must be a non-empty string/],
    ['{"css":"   "}', /"css" must be a non-empty string/],
    ['{"css":"a{}","name":""}', /"name" must be a non-empty string/],
    ['{"css":"a{}","extra":1}', /unknown key "extra"/],
    ['{"css":"</style><script>x</script>"}', /must not contain "<\/style"/],
  ];
  for (const [source, pattern] of cases) {
    assert.throws(
      () => parseThemeFile(source, "t.json"),
      (error: unknown) => error instanceof UsageError && pattern.test(error.message),
      source,
    );
  }
});

test("build --theme-file appends the custom CSS after the built-in theme", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "resume.yml"), fixture("complete.yml"));
  writeFileSync(join(root, "theme.json"), JSON.stringify({ name: "Acme", css: ".header h1 { letter-spacing: 3px; }" }));
  const { io } = capture(root);

  assert.equal(main(["build", "resume.yml", "--theme", "modern", "--theme-file", "theme.json"], io), 0);
  const html = readFileSync(join(root, "out", "index.html"), "utf8");
  assert.match(html, /\/\* custom theme: Acme \*\//);
  assert.ok(html.includes(".header h1 { letter-spacing: 3px; }"));
  // The built-in theme is still there, and the custom CSS comes after it.
  assert.ok(html.includes("text-transform: uppercase"));
  assert.ok(html.indexOf("text-transform: uppercase") < html.indexOf("letter-spacing: 3px"));
});

test("build --theme-file with a missing file is a usage error", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "resume.yml"), fixture("complete.yml"));
  const { io, stderr } = capture(root);

  assert.equal(main(["build", "resume.yml", "--theme-file", "missing.json"], io), 2);
  assert.match(stderr(), /cannot read theme file "missing\.json"/);
});

test("build --theme-file with invalid JSON is a usage error", (t) => {
  const root = tempRoot(t);
  writeFileSync(join(root, "resume.yml"), fixture("complete.yml"));
  writeFileSync(join(root, "theme.json"), "{ nope");
  const { io, stderr } = capture(root);

  assert.equal(main(["build", "resume.yml", "--theme-file", "theme.json"], io), 2);
  assert.match(stderr(), /invalid JSON in theme file "theme\.json"/);
});

test("args: --theme-file requires a value and cannot repeat", () => {
  const command = parseArgs(["build", "resume.yml", "--theme-file", "t.json"]);
  assert.equal(command.kind === "build" && command.themeFile, "t.json");

  assert.throws(
    () => parseArgs(["build", "resume.yml", "--theme-file"]),
    (error: unknown) => error instanceof UsageError && /needs a value/.test(error.message),
  );
  assert.throws(
    () => parseArgs(["build", "resume.yml", "--theme-file", "a.json", "--theme-file", "b.json"]),
    (error: unknown) => error instanceof UsageError && /duplicate option/.test(error.message),
  );
});

test("--help documents --theme-file", (t) => {
  const root = tempRoot(t);
  const { io, stdout } = capture(root);
  assert.equal(main(["--help"], io), 0);
  assert.match(stdout(), /--theme-file/);
});
