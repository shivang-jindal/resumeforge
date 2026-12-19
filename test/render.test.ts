import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { formatDateRange } from "../src/dates.ts";
import { escapeHtml, safeUrl } from "../src/escape.ts";
import type { Resume } from "../src/normalize.ts";
import { normalizeResume } from "../src/normalize.ts";
import { parseResumeSource } from "../src/parser.ts";
import { renderHtml, renderJson, renderMarkdown, renderText } from "../src/render.ts";
import { normalizeAccent, themeCss } from "../src/themes.ts";

function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), "utf8");
}

function resumeFrom(source: string): Resume {
  return normalizeResume(parseResumeSource(source)).resume;
}

const complete = () => resumeFrom(fixture("complete.yml"));
const malicious = () => resumeFrom(fixture("xss.yml"));

test("escapeHtml escapes all five dangerous characters", () => {
  assert.equal(escapeHtml(`&<>"'`), "&amp;&lt;&gt;&quot;&#39;");
});

test("escapes user text in HTML", () => {
  const html = renderHtml(malicious(), { theme: "classic", accent: "#000000" });
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("never emits a script tag", () => {
  for (const resume of [complete(), malicious()]) {
    const html = renderHtml(resume, { theme: "modern", accent: "#1f4e79" });
    assert.ok(!/<script/i.test(html));
  }
});

test("does not emit javascript or data URLs as hrefs", () => {
  const html = renderHtml(malicious(), { theme: "classic", accent: "#000000" });
  assert.ok(!html.includes('href="javascript:'));
  assert.ok(!html.includes('href="data:'));
});

test("escapes quotes so attributes cannot be broken", () => {
  const html = renderHtml(malicious(), { theme: "classic", accent: "#000000" });
  assert.ok(!html.includes('onmouseover="alert'));
  assert.ok(html.includes("&quot;"));
});

test("escapes the title element", () => {
  const resume = resumeFrom('name: "</title><script>alert(1)</script>"\n');
  const html = renderHtml(resume, { theme: "classic", accent: "#000000" });
  assert.ok(!html.includes("</title><script>"));
  assert.ok(html.includes("&lt;/title&gt;"));
});

test("renders a plain-text resume for ATS forms", () => {
  const text = renderText(complete());
  assert.match(text, /^Ada Example\nPlatform Engineer\n/);
  assert.match(text, /ada@example\.com \| \+1 555 0100 \| Berlin, Germany \| ada\.example/);
  assert.match(
    text,
    /\n\nSUMMARY\nPlatform engineer focused on reliable delivery\. Likes small tools and boring infrastructure\.\n/,
  );
  assert.match(text, /\n\nEXPERIENCE\nSenior Engineer - Acme \| Remote \| Feb 2021 - Present\n- Cut deploy time/);
  assert.match(text, /\n\nEDUCATION\nMSc, Computer Science - Example University \| Sep 2014 - Jun 2016\n/);
  assert.match(text, /\n\nPROJECTS\ntiny-queue \(https:\/\/github\.com\/ada\/tiny-queue\)\nA small job queue\.\n- Scaled/);
  assert.match(text, /\n\nSKILLS\nLanguages: TypeScript, Go\nTools: Docker, Postgres\n$/);
  assert.ok(!/[<>#*_]/.test(text), "plain text should carry no markup");
});

test("safeUrl allows http, https and mailto but rejects javascript and data", () => {
  assert.ok(safeUrl("https://example.com")?.startsWith("https://example.com"));
  assert.ok(safeUrl("mailto:a@b.co")?.startsWith("mailto:a@b.co"));
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(safeUrl("not a url"), null);
});

test("applies the accent colour", () => {
  const html = renderHtml(complete(), { theme: "modern", accent: "#1e90ff" });
  assert.ok(html.includes("--accent: #1e90ff;"));
});

test("rejects a CSS-injection accent", () => {
  assert.throws(() => normalizeAccent("red"), /invalid accent/);
  assert.throws(() => themeCss("modern", "#fff; } body { display: none"), /invalid accent/);
});

test("themes produce different stylesheets", () => {
  const classic = themeCss("classic", "#1f4e79");
  const compact = themeCss("compact", "#1f4e79");
  const modern = themeCss("modern", "#1f4e79");
  assert.notEqual(classic, compact);
  assert.notEqual(classic, modern);
  assert.notEqual(compact, modern);
  assert.match(classic, /Georgia/);
  assert.match(compact, /font-size: 10pt/);
  assert.match(modern, /text-transform: uppercase/);
});

test("includes A4 print CSS", () => {
  const html = renderHtml(complete(), { theme: "classic", accent: "#1f4e79" });
  assert.ok(html.includes("@page { size: A4;"));
  assert.ok(html.includes("@media print"));
  assert.ok(html.includes("break-inside: avoid"));
});

test("omits empty sections", () => {
  const html = renderHtml(resumeFrom("name: Solo\n"), { theme: "classic", accent: "#000000" });
  assert.ok(!html.includes("<h2>Experience</h2>"));
  assert.ok(!html.includes("<h2>Education</h2>"));
  assert.ok(!html.includes("<h2>Skills</h2>"));
});

test("renders markdown with headings, dates and links", () => {
  const markdown = renderMarkdown(complete());
  assert.match(markdown, /^# Ada Example/);
  assert.match(markdown, /## Experience/);
  assert.match(markdown, /### Senior Engineer - Acme/);
  assert.match(markdown, /_Feb 2021 - Present \| Remote_/);
  assert.match(markdown, /\[GitHub\]\(https:\/\/github\.com\/ada\)/);
});

test("markdown encodes parentheses in link targets", () => {
  const markdown = renderMarkdown(
    resumeFrom("name: A\nprojects:\n  - name: P\n    url: https://example.com/a(b)\n"),
  );
  assert.ok(markdown.includes("%28"));
  assert.ok(markdown.includes("%29"));
});

test("renders normalized JSON that round-trips", () => {
  const resume = complete();
  assert.deepEqual(JSON.parse(renderJson(resume)), resume);
});

test("formats date ranges and passes unknown values through", () => {
  assert.equal(formatDateRange("2022-04", "Present"), "Apr 2022 - Present");
  assert.equal(formatDateRange("2022", "2023-01"), "2022 - Jan 2023");
  assert.equal(formatDateRange("someday", ""), "someday");
  assert.equal(formatDateRange("", ""), "");
});
