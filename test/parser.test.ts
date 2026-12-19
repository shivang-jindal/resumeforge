import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { ParseError, parseResumeSource, parseYamlLite } from "../src/parser.ts";
import { SAMPLE_RESUME } from "../src/sample.ts";

function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
}

test("parses nested mappings and typed scalars", () => {
  const doc = parseYamlLite("name: Ada\nage: 36\nactive: true\nnickname: null\n");
  assert.deepEqual(doc, { name: "Ada", age: 36, active: true, nickname: null });
});

test("parses sequences of scalars", () => {
  assert.deepEqual(parseYamlLite("- one\n- two\n- 3\n"), ["one", "two", 3]);
});

test("parses a sequence of mappings with continuation lines", () => {
  const doc = parseYamlLite("jobs:\n  - company: A\n    role: B\n  - company: C\n");
  assert.deepEqual(doc, {
    jobs: [
      { company: "A", role: "B" },
      { company: "C" },
    ],
  });
});

test("parses nested sequences and mappings", () => {
  const doc = parseYamlLite("a:\n  b:\n    - x\n    - y: 1\n");
  assert.deepEqual(doc, { a: { b: ["x", { y: 1 }] } });
});

test("accepts a sequence at the same indent as its key", () => {
  assert.deepEqual(parseYamlLite("jobs:\n- a\n- b\nnext: done\n"), {
    jobs: ["a", "b"],
    next: "done",
  });
});

test("parses literal and folded block scalars", () => {
  const doc = parseYamlLite(
    "literal: |\n  line one\n  line two\nfolded: >\n  line one\n  line two\n\n  paragraph two\n",
  );
  assert.deepEqual(doc, {
    literal: "line one\nline two",
    folded: "line one line two\nparagraph two",
  });
});

test("handles quoted strings, escapes, comments and hashes", () => {
  const doc = parseYamlLite(
    "plain: hello # comment\nsingle: 'it''s here'\ndouble: \"tab\\there\"\nhash: \"a # b\"\nurl: https://example.com/a#b\n",
  );
  assert.deepEqual(doc, {
    plain: "hello",
    single: "it's here",
    double: "tab\there",
    hash: "a # b",
    url: "https://example.com/a#b",
  });
});

test("parses JSON input when it starts with a brace", () => {
  assert.deepEqual(parseResumeSource('{"name":"Ada","skills":["Go"]}'), {
    name: "Ada",
    skills: ["Go"],
  });
});

test("parses CRLF input and strips a BOM", () => {
  assert.deepEqual(parseYamlLite("\uFEFFname: Ada\r\nrole: Engineer\r\n"), {
    name: "Ada",
    role: "Engineer",
  });
});

test("blank lines containing tabs are blank, not indentation errors", () => {
  assert.deepEqual(parseYamlLite("a: 1\n\t\nb: 2\n"), { a: 1, b: 2 });
  assert.throws(() => parseYamlLite("a: 1\n\tb: 2\n"), /tabs are not allowed/);
});

test("supports document markers", () => {
  assert.deepEqual(parseYamlLite("---\nname: Ada\n...\n"), { name: "Ada" });
});

test("parses the shipped sample resume", () => {
  const doc = parseYamlLite(SAMPLE_RESUME);
  assert.equal(typeof doc, "object");
  assert.ok(doc !== null && !Array.isArray(doc));
  assert.equal((doc as Record<string, unknown>).name, "Jordan Rivera");
});

test("parses the complete YAML fixture", () => {
  const doc = parseYamlLite(fixture("complete.yml"));
  assert.ok(doc !== null && typeof doc === "object" && !Array.isArray(doc));
  assert.equal((doc as Record<string, unknown>).name, "Ada Example");
});

test("rejects tab indentation with a line number", () => {
  assert.throws(
    () => parseYamlLite("name: Ada\n\trole: Engineer\n"),
    (error: unknown) =>
      error instanceof ParseError && /line 2/.test(error.message) && /tabs/.test(error.message),
  );
});

test("rejects duplicate keys", () => {
  assert.throws(() => parseYamlLite("name: Ada\nname: Grace\n"), /duplicate key "name"/);
});

test("rejects unterminated quotes", () => {
  assert.throws(() => parseYamlLite('name: "Ada\n'), /unterminated double-quoted/);
});

test("rejects flow collections with a helpful message", () => {
  assert.throws(() => parseYamlLite("tags: [a, b]\n"), /flow collections are not supported/);
});

test("rejects unexpected indentation", () => {
  assert.throws(() => parseYamlLite("a: 1\n  b: 2\n"), /unexpected indentation/);
});

test("reports invalid JSON with the underlying message", () => {
  assert.throws(() => parseResumeSource("{ nope }"), /invalid JSON/);
});
