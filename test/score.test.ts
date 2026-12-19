import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Resume } from "../src/normalize.ts";
import { normalizeResume } from "../src/normalize.ts";
import { parseResumeSource } from "../src/parser.ts";
import { formatScore, scoreResume, skillKeywords } from "../src/score.ts";

function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
}

function resumeFrom(source: string): Resume {
  return normalizeResume(parseResumeSource(source)).resume;
}

test("check weights add up to 100", () => {
  const result = scoreResume(resumeFrom(fixture("complete.yml")));
  const totalWeight = result.checks.reduce((sum, check) => sum + check.max, 0);
  assert.equal(totalWeight, 100);
});

test("a strong resume scores an A", () => {
  const result = scoreResume(resumeFrom(fixture("complete.yml")));
  assert.equal(result.grade, "A");
  assert.ok(result.total >= 90, `expected >= 90, got ${result.total}`);
  assert.ok(result.total <= 100);
});

test("an empty resume scores an F", () => {
  const result = scoreResume(normalizeResume({}).resume);
  assert.equal(result.total, 0);
  assert.equal(result.grade, "F");
});

test("counts measurable outcomes per bullet", () => {
  const result = scoreResume(
    resumeFrom(
      "name: A\nexperience:\n  - company: C\n    role: R\n    bullets:\n      - Cut latency by 40%.\n      - Improved the thing.\n",
    ),
  );
  const metrics = result.checks.find((check) => check.id === "metrics");
  assert.ok(metrics);
  assert.match(metrics.details, /1 of 2 bullets/);
  assert.equal(metrics.earned, 12.5);
});

test("recognizes weak bullet openers", () => {
  const result = scoreResume(
    resumeFrom(
      "name: A\nexperience:\n  - company: C\n    role: R\n    bullets:\n      - Responsible for the build system.\n",
    ),
  );
  const verbs = result.checks.find((check) => check.id === "verbs");
  assert.ok(verbs);
  assert.match(verbs.details, /weak phrase/);
  assert.equal(verbs.earned, 0);
});

test("matches multi-word and symbol keywords", () => {
  const resume = resumeFrom(
    "name: A\nskills:\n  - C++, React Native\nexperience:\n  - company: C\n    role: R\n    bullets:\n      - Wrote C++ services for React Native apps.\n",
  );
  const result = scoreResume(resume);
  const keywords = result.checks.find((check) => check.id === "keywords");
  assert.ok(keywords);
  assert.match(keywords.details, /2 of 2/);
});

test("does not match a keyword inside another word", () => {
  const resume = resumeFrom(
    "name: A\nskills:\n  - Go\nexperience:\n  - company: C\n    role: R\n    bullets:\n      - Good communication across teams.\n",
  );
  const result = scoreResume(resume);
  const keywords = result.checks.find((check) => check.id === "keywords");
  assert.ok(keywords);
  assert.match(keywords.details, /0 of 1/);
});

test("deduplicates skill keywords case-insensitively", () => {
  const resume = resumeFrom("name: A\nskills:\n  - TypeScript, typescript\n  - SQL\n");
  assert.deepEqual(skillKeywords(resume), ["TypeScript", "SQL"]);
});

test("every check is explained and consistent", () => {
  const result = scoreResume(resumeFrom(fixture("complete.yml")));
  const sum = result.checks.reduce((total, check) => total + check.earned, 0);
  assert.equal(result.total, Math.round(sum));
  for (const check of result.checks) {
    assert.ok(check.details.length > 0, `${check.id} has no explanation`);
    assert.ok(check.earned >= 0 && check.earned <= check.max, `${check.id} is out of range`);
  }
});

test("formats the score with a grade and the honest disclaimer", () => {
  const text = formatScore(scoreResume(resumeFrom(fixture("complete.yml"))));
  assert.match(text, /ATS readiness: \d+\/100 \(A\)/);
  assert.match(text, /heuristic, not a guarantee/);
  assert.match(text, /Section completeness/);
});
