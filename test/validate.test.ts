import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Resume } from "../src/normalize.ts";
import { normalizeResume } from "../src/normalize.ts";
import { parseResumeSource } from "../src/parser.ts";
import { validateResume } from "../src/validate.ts";

function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
}

function resumeFrom(source: string): Resume {
  return normalizeResume(parseResumeSource(source)).resume;
}

function codes(source: string): string[] {
  return validateResume(resumeFrom(source)).map((item) => item.code);
}

test("a complete resume validates cleanly", () => {
  const issues = validateResume(resumeFrom(fixture("complete.yml")));
  assert.deepEqual(issues, []);
});

test("requires a name", () => {
  assert.ok(codes("contact:\n  email: a@b.co\n").includes("required"));
});

test("requires some contact method", () => {
  assert.ok(codes("name: A\nexperience:\n  - company: C\n    role: R\n").includes("missing-contact"));
});

test("rejects an invalid email", () => {
  assert.ok(codes("name: A\ncontact:\n  email: nope\n").includes("invalid-email"));
});

test("rejects invalid dates", () => {
  const found = codes(
    "name: A\ncontact:\n  email: a@b.co\nexperience:\n  - company: C\n    role: R\n    start: 2024-13\n",
  );
  assert.ok(found.includes("invalid-date"));
});

test("rejects a start date after the end date", () => {
  const found = codes(
    "name: A\ncontact:\n  email: a@b.co\nexperience:\n  - company: C\n    role: R\n    start: 2024-01\n    end: 2023-01\n",
  );
  assert.ok(found.includes("date-order"));
});

test("accepts a Present end date", () => {
  const found = codes(
    "name: A\ncontact:\n  email: a@b.co\nexperience:\n  - company: C\n    role: R\n    start: 2020-01\n    end: Present\n    bullets:\n      - Did a thing that took 3 days.\n",
  );
  assert.ok(!found.includes("invalid-date"));
  assert.ok(!found.includes("date-order"));
  assert.ok(!found.includes("missing-end"));
});

test("warns on bullets over 200 characters", () => {
  const long = "x".repeat(201);
  const found = codes(
    `name: A\ncontact:\n  email: a@b.co\nexperience:\n  - company: C\n    role: R\n    bullets:\n      - ${long}\n`,
  );
  assert.ok(found.includes("long-bullet"));
});

test("warns when an experience entry has no achievements", () => {
  const found = codes(
    "name: A\ncontact:\n  email: a@b.co\nexperience:\n  - company: C\n    role: R\n",
  );
  assert.ok(found.includes("missing-achievements"));
});

test("rejects non-http links", () => {
  const found = codes(
    "name: A\ncontact:\n  email: a@b.co\nlinks:\n  - label: Bad\n    url: ftp://example.com/file\n",
  );
  assert.ok(found.includes("unsupported-url"));
});

test("requires at least one content section", () => {
  assert.ok(codes("name: A\ncontact:\n  email: a@b.co\n").includes("missing-sections"));
});

test("warns about emoji", () => {
  const found = codes(
    'name: A\ncontact:\n  email: a@b.co\nsummary: "Ship it 🚀"\n',
  );
  assert.ok(found.includes("emoji"));
});

test("warns about missing summary and skills", () => {
  const found = codes(
    "name: A\ncontact:\n  email: a@b.co\nexperience:\n  - company: C\n    role: R\n    bullets:\n      - Did a thing.\n",
  );
  assert.ok(found.includes("missing-summary"));
  assert.ok(found.includes("missing-skills"));
});
