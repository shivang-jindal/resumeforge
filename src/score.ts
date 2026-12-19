/**
 * Honest ATS-readiness scoring: every point comes from a check that can be
 * explained from the file itself. There is no hidden model and no random
 * number; the same resume always produces the same score.
 */

import type { Resume } from "./normalize.ts";

export interface ScoreCheck {
  id: string;
  label: string;
  max: number;
  earned: number;
  details: string;
}

export interface ScoreResult {
  total: number;
  grade: "A" | "B" | "C" | "D" | "F";
  verdict: string;
  checks: ScoreCheck[];
}

const ACTION_VERBS: ReadonlySet<string> = new Set([
  "accelerated", "architected", "authored", "automated", "built", "championed",
  "coached", "consolidated", "coordinated", "created", "cut", "debugged",
  "decreased", "delivered", "designed", "developed", "diagnosed", "directed",
  "drove", "eliminated", "enabled", "engineered", "established", "expanded",
  "facilitated", "generated", "grew", "guided", "hired", "implemented",
  "improved", "increased", "integrated", "introduced", "launched", "led",
  "maintained", "managed", "measured", "mentored", "migrated", "modernized",
  "monitored", "negotiated", "onboarded", "optimized", "orchestrated", "owned",
  "partnered", "produced", "ran", "rebuilt", "reduced", "refactored", "resolved",
  "revamped", "scaled", "secured", "shipped", "simplified", "spearheaded",
  "standardized", "streamlined", "taught", "trained", "transformed", "unified",
  "validated", "won", "wrote",
]);

const WEAK_OPENERS: ReadonlySet<string> = new Set([
  "responsible", "worked", "helped", "assisted", "participated", "involved",
  "duties", "tasked", "supported",
]);

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function ratio(hit: number, total: number): number {
  return total === 0 ? 0 : hit / total;
}

function allBullets(resume: Resume): string[] {
  const bullets: string[] = [];
  for (const job of resume.experience) bullets.push(...job.bullets);
  for (const project of resume.projects) bullets.push(...project.bullets);
  return bullets.filter((bullet) => bullet.trim() !== "");
}

function firstWord(bullet: string): string {
  const match = /^[\s"'([{-]*([A-Za-z][A-Za-z'-]*)/.exec(bullet);
  return match?.[1]?.toLowerCase() ?? "";
}

/** Skill keywords, split on commas and slashes, de-duplicated case-insensitively. */
export function skillKeywords(resume: Resume): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const group of resume.skills) {
    for (const item of group.items) {
      for (const part of item.split(/[,/;|]/)) {
        const term = part.trim();
        if (term.length < 2) continue;
        const key = term.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(term);
      }
    }
  }
  return out;
}

function keywordPattern(term: string): RegExp {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9])${escaped}($|[^A-Za-z0-9])`, "i");
}

function gradeFor(total: number): ScoreResult["grade"] {
  if (total >= 90) return "A";
  if (total >= 80) return "B";
  if (total >= 70) return "C";
  if (total >= 60) return "D";
  return "F";
}

function verdictFor(grade: ScoreResult["grade"]): string {
  switch (grade) {
    case "A":
      return "Strong. Fix the lowest check and send it.";
    case "B":
      return "Good. The lowest checks are the cheapest points.";
    case "C":
      return "Usable, but several checks are leaving points on the table.";
    case "D":
      return "Weak. Rework the low checks before applying.";
    case "F":
      return "Not ready. Start with the missing sections and real bullets.";
  }
}

function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Score a normalized resume. Weights add up to 100. */
export function scoreResume(resume: Resume): ScoreResult {
  const bullets = allBullets(resume);
  const checks: ScoreCheck[] = [];

  const add = (
    id: string,
    label: string,
    max: number,
    earnedRatio: number,
    details: string,
  ): void => {
    checks.push({
      id,
      label,
      max,
      earned: Math.round(max * clamp01(earnedRatio) * 10) / 10,
      details,
    });
  };

  const core = [
    { label: "name", points: 4, ok: resume.name !== "" },
    { label: "email", points: 4, ok: resume.contact.email !== "" },
    { label: "summary", points: 3, ok: resume.summary !== "" },
    { label: "experience", points: 4, ok: resume.experience.length > 0 },
    { label: "education", points: 2, ok: resume.education.length > 0 },
    { label: "skills", points: 3, ok: resume.skills.length > 0 },
  ];
  const coreEarned = core.reduce((sum, item) => sum + (item.ok ? item.points : 0), 0);
  const missing = core.filter((item) => !item.ok).map((item) => item.label);
  add(
    "sections",
    "Section completeness",
    20,
    coreEarned / 20,
    missing.length === 0 ? "all core sections present" : `missing: ${missing.join(", ")}`,
  );

  const measured = bullets.filter((bullet) => /\d/.test(bullet)).length;
  add(
    "metrics",
    "Measurable outcomes",
    25,
    ratio(measured, bullets.length),
    bullets.length === 0
      ? "no bullets to evaluate"
      : `${measured} of ${bullets.length} bullets contain a number or metric`,
  );

  const strong = bullets.filter((bullet) => ACTION_VERBS.has(firstWord(bullet))).length;
  const weak = bullets.filter((bullet) => WEAK_OPENERS.has(firstWord(bullet))).length;
  add(
    "verbs",
    "Action verbs",
    20,
    ratio(strong, bullets.length),
    bullets.length === 0
      ? "no bullets to evaluate"
      : `${strong} of ${bullets.length} bullets open with a strong verb${
          weak > 0 ? `; ${weak} open with a weak phrase` : ""
        }`,
  );

  const terms = skillKeywords(resume);
  const joined = bullets.join("\n");
  const matched = terms.filter((term) => keywordPattern(term).test(joined));
  const notFound = terms.filter((term) => !matched.includes(term));
  add(
    "keywords",
    "Skill keywords in bullets",
    20,
    ratio(matched.length, terms.length),
    terms.length === 0
      ? "no skills listed, so there is nothing to match"
      : `${matched.length} of ${terms.length} skill keywords appear in your bullets${
          notFound.length > 0 ? `; not found: ${notFound.slice(0, 5).join(", ")}` : ""
        }`,
  );

  const wellSized = bullets.filter(
    (bullet) => bullet.length >= 40 && bullet.length <= 200,
  ).length;
  add(
    "length",
    "Bullet length",
    10,
    ratio(wellSized, bullets.length),
    bullets.length === 0
      ? "no bullets to evaluate"
      : `${wellSized} of ${bullets.length} bullets are 40-200 characters`,
  );

  const hasLink = resume.contact.website !== "" || resume.links.length > 0;
  add(
    "links",
    "Profile links",
    5,
    hasLink ? 1 : 0,
    hasLink ? "at least one profile or website link" : "no portfolio or profile link",
  );

  const total = Math.round(checks.reduce((sum, check) => sum + check.earned, 0));
  const grade = gradeFor(total);
  return { total, grade, verdict: verdictFor(grade), checks };
}

/** Render a score result as plain text for the terminal. */
export function formatScore(result: ScoreResult): string {
  const lines: string[] = [
    `ATS readiness: ${result.total}/100 (${result.grade})`,
    "",
    result.verdict,
    "",
  ];
  for (const check of result.checks) {
    const points = `${formatPoints(check.earned)}/${check.max}`;
    lines.push(`  ${check.label.padEnd(26)} ${points.padStart(7)}  ${check.details}`);
  }
  lines.push("");
  lines.push("This is a heuristic, not a guarantee: it scores what is in the file, not how a");
  lines.push("specific ATS vendor parses it.");
  return `${lines.join("\n")}\n`;
}
