import { test } from "node:test";
import assert from "node:assert/strict";

import { parseArgs } from "../src/args.ts";
import { UsageError } from "../src/errors.ts";

test("no arguments shows help", () => {
  assert.deepEqual(parseArgs([]), { kind: "help" });
});

test("help is honored anywhere", () => {
  assert.deepEqual(parseArgs(["build", "--help"]), { kind: "help" });
});

test("version", () => {
  assert.deepEqual(parseArgs(["--version"]), { kind: "version" });
});

test("--sample defaults to resume.yml", () => {
  assert.deepEqual(parseArgs(["--sample"]), {
    kind: "sample",
    path: "resume.yml",
    force: false,
  });
});

test("--sample accepts a path and --force", () => {
  assert.deepEqual(parseArgs(["--sample", "cv.yml", "--force"]), {
    kind: "sample",
    path: "cv.yml",
    force: true,
  });
});

test("build uses defaults", () => {
  assert.deepEqual(parseArgs(["build", "resume.yml"]), {
    kind: "build",
    input: "resume.yml",
    out: "out",
    theme: "classic",
    accent: "#1f4e79",
    themeFile: undefined,
  });
});

test("build accepts out, theme and accent", () => {
  assert.deepEqual(
    parseArgs([
      "build",
      "resume.yml",
      "--out",
      "dist",
      "--theme",
      "modern",
      "--accent",
      "#ABC",
    ]),
    {
      kind: "build",
      input: "resume.yml",
      out: "dist",
      theme: "modern",
      accent: "#abc",
      themeFile: undefined,
    },
  );
});

test("check and score take one file", () => {
  assert.deepEqual(parseArgs(["check", "cv.yml"]), { kind: "check", input: "cv.yml" });
  assert.deepEqual(parseArgs(["score", "cv.json"]), { kind: "score", input: "cv.json" });
});

test("rejects an unknown theme", () => {
  assert.throws(
    () => parseArgs(["build", "resume.yml", "--theme", "fancy"]),
    (error: unknown) => error instanceof UsageError && /unknown theme/.test(error.message),
  );
});

test("rejects an invalid accent", () => {
  assert.throws(
    () => parseArgs(["build", "resume.yml", "--accent", "blue"]),
    (error: unknown) => error instanceof UsageError && /invalid accent/.test(error.message),
  );
});

test("rejects an unknown command", () => {
  assert.throws(() => parseArgs(["publish"]), /unknown command "publish"/);
});

test("requires an input file", () => {
  assert.throws(() => parseArgs(["build"]), /build needs a resume file/);
  assert.throws(() => parseArgs(["check"]), /check needs a resume file/);
});

test("rejects duplicate options and missing values", () => {
  assert.throws(() => parseArgs(["build", "a.yml", "--out", "x", "--out", "y"]), /duplicate/);
  assert.throws(() => parseArgs(["build", "a.yml", "--theme"]), /--theme needs a value/);
});
