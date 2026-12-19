import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { normalizeResume } from "../src/normalize.ts";
import { parseResumeSource } from "../src/parser.ts";

function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
}

function normalize(source: string) {
  return normalizeResume(parseResumeSource(source));
}

test("normalizes a complete YAML resume", () => {
  const { resume, issues } = normalize(fixture("complete.yml"));
  assert.equal(issues.length, 0);
  assert.equal(resume.name, "Ada Example");
  assert.equal(resume.contact.email, "ada@example.com");
  assert.equal(resume.links.length, 1);
  assert.equal(resume.experience.length, 1);
  assert.equal(resume.experience[0]?.bullets.length, 3);
  assert.equal(resume.skills.length, 2);
  assert.deepEqual(resume.skills[1], { category: "Tools", items: ["Docker", "Postgres"] });
});

test("normalizes a JSON resume", () => {
  const { resume, issues } = normalize(fixture("complete.json"));
  assert.equal(issues.length, 0);
  assert.equal(resume.name, "Sam Example");
  assert.equal(resume.experience[0]?.start, "2019-05");
  assert.deepEqual(resume.skills[0], { category: "Languages", items: ["Python", "SQL"] });
});

test("accepts the title and school aliases", () => {
  const { resume } = normalize(
    "name: A\nexperience:\n  - company: C\n    title: T\neducation:\n  - school: S\n",
  );
  assert.equal(resume.experience[0]?.role, "T");
  assert.equal(resume.education[0]?.institution, "S");
});

test("normalizes skills given as strings, groups and a mapping", () => {
  const fromStrings = normalize("name: A\nskills:\n  - TypeScript, Go\n  - SQL\n").resume;
  assert.deepEqual(fromStrings.skills, [
    { category: "", items: ["TypeScript", "Go"] },
    { category: "", items: ["SQL"] },
  ]);

  const fromMapping = normalize("name: A\nskills:\n  Languages:\n    - Go\n  Tools: Docker\n").resume;
  assert.deepEqual(fromMapping.skills, [
    { category: "Languages", items: ["Go"] },
    { category: "Tools", items: ["Docker"] },
  ]);
});

test("derives a link label from its URL", () => {
  const { resume } = normalize("name: A\nlinks:\n  - https://www.github.com/ada\n");
  assert.deepEqual(resume.links, [{ label: "github.com", url: "https://www.github.com/ada" }]);
});

test("warns on unknown fields and personal fields", () => {
  const { issues } = normalize("name: A\nphoto: me.png\nfavourite_color: blue\n");
  assert.ok(issues.some((item) => item.code === "personal-field" && item.path === "photo"));
  assert.ok(
    issues.some((item) => item.code === "unknown-field" && item.path === "favourite_color"),
  );
});

test("reports a non-mapping document and returns an empty resume", () => {
  const { resume, issues } = normalize("- just\n- a list\n");
  assert.equal(resume.name, "");
  assert.ok(issues.some((item) => item.severity === "error" && item.code === "document-type"));
});

test("coerces numbers and single values into strings and lists", () => {
  const { resume } = normalize(
    "name: A\nexperience:\n  - company: C\n    role: R\n    start: 2020\n    bullets: one line\n",
  );
  assert.equal(resume.experience[0]?.start, "2020");
  assert.deepEqual(resume.experience[0]?.bullets, ["one line"]);
});

test("warns when a list item is not text", () => {
  const { issues } = normalize(
    "name: A\nexperience:\n  - company: C\n    role: R\n    bullets:\n      - just text\n      - nested: mapping\n",
  );
  assert.ok(issues.some((item) => item.code === "expected-text"));
});
