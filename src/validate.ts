/**
 * Validation for a normalized resume. Errors block a clean `check`; warnings
 * are advice. Everything is pure and returns structured issues so the CLI and
 * tests share one implementation.
 */

import type { Resume } from "./normalize.ts";
import type { Issue } from "./issue.ts";
import { issue } from "./issue.ts";
import { dateKey, parseDateValue } from "./dates.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateUrl(url: string, path: string, issues: Issue[]): void {
  const text = url.trim();
  if (text === "") {
    issues.push(issue("error", "missing-url", path, "url is required"));
    return;
  }
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    issues.push(
      issue(
        "error",
        "invalid-url",
        path,
        `"${text}" is not a valid URL; include the scheme, e.g. https://example.com`,
      ),
    );
    return;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    issues.push(
      issue(
        "error",
        "unsupported-url",
        path,
        `only http and https links are supported, got ${parsed.protocol.replace(":", "")}`,
      ),
    );
  }
}

function checkDates(start: string, end: string, path: string, issues: Issue[]): void {
  const startDate = start === "" ? null : parseDateValue(start);
  const endDate = end === "" ? null : parseDateValue(end);

  if (start !== "" && startDate === null) {
    issues.push(
      issue(
        "error",
        "invalid-date",
        `${path}.start`,
        `invalid date "${start}"; use YYYY, YYYY-MM, YYYY-MM-DD or Present`,
      ),
    );
  }
  if (end !== "" && endDate === null) {
    issues.push(
      issue(
        "error",
        "invalid-date",
        `${path}.end`,
        `invalid date "${end}"; use YYYY, YYYY-MM, YYYY-MM-DD or Present`,
      ),
    );
  }
  if (startDate === "present") {
    issues.push(issue("error", "present-start", `${path}.start`, "a start date cannot be Present"));
  }
  if (start !== "" && end === "") {
    issues.push(
      issue(
        "warning",
        "missing-end",
        `${path}.end`,
        'no end date; use "Present" for a current role',
      ),
    );
  }
  if (startDate !== null && startDate !== "present" && endDate !== null && endDate !== "present") {
    if (dateKey(startDate) > dateKey(endDate)) {
      issues.push(
        issue(
          "error",
          "date-order",
          `${path}.start`,
          `start date ${start} is after end date ${end}`,
        ),
      );
    }
  }
  for (const [label, value] of [
    ["start", startDate],
    ["end", endDate],
  ] as const) {
    if (value !== null && value !== "present" && (value.year < 1950 || value.year > 2100)) {
      issues.push(
        issue(
          "warning",
          "date-range",
          `${path}.${label}`,
          `year ${value.year} looks wrong; resumes normally cover 1950-2100`,
        ),
      );
    }
  }
}

/** Warn about constructs that ATS parsers commonly mangle or discard. */
function scanAtsHostile(text: string, path: string, issues: Issue[]): void {
  if (text === "") return;
  if (/\p{Extended_Pictographic}/u.test(text)) {
    issues.push(
      issue(
        "warning",
        "emoji",
        path,
        "contains emoji or pictographic characters; ATS parsers often drop them",
      ),
    );
  }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) {
    issues.push(
      issue("warning", "control-characters", path, "contains control characters; remove them"),
    );
  }
  if (/references?\s+available\s+upon\s+request/i.test(text)) {
    issues.push(
      issue(
        "warning",
        "references-line",
        path,
        '"references available upon request" wastes a line; drop it',
      ),
    );
  }
  if (/^[•▪◦‣·*]\s/.test(text)) {
    issues.push(
      issue(
        "warning",
        "leading-bullet",
        path,
        "starts with a bullet character; the renderer adds bullets, so remove it",
      ),
    );
  }
  if (/\b(lorem ipsum|todo|tbd|placeholder)\b/i.test(text)) {
    issues.push(
      issue("warning", "placeholder-text", path, "looks like placeholder text; replace it"),
    );
  }
}

/** Validate a normalized resume. */
export function validateResume(resume: Resume): Issue[] {
  const issues: Issue[] = [];

  if (resume.name === "") {
    issues.push(issue("error", "required", "name", "name is required"));
  } else if (resume.name.length > 80) {
    issues.push(
      issue("warning", "name-length", "name", "name is unusually long; keep it to 80 characters"),
    );
  }

  const { contact } = resume;
  if (contact.email === "" && contact.phone === "" && contact.website === "") {
    issues.push(
      issue(
        "error",
        "missing-contact",
        "contact",
        "add at least one contact method (email, phone or website)",
      ),
    );
  }
  if (contact.email === "") {
    issues.push(
      issue("warning", "missing-email", "contact.email", "no email; most ATS systems expect one"),
    );
  } else if (!EMAIL_RE.test(contact.email)) {
    issues.push(
      issue(
        "error",
        "invalid-email",
        "contact.email",
        `"${contact.email}" is not a valid email address`,
      ),
    );
  }
  if (contact.phone !== "" && /[A-Za-z]/.test(contact.phone)) {
    issues.push(
      issue(
        "warning",
        "phone-format",
        "contact.phone",
        "phone contains letters; use digits, spaces, +, - and parentheses",
      ),
    );
  }
  if (contact.website !== "") validateUrl(contact.website, "contact.website", issues);

  resume.links.forEach((link, index) => {
    const path = `links[${index}]`;
    if (link.label === "") {
      issues.push(issue("warning", "missing-label", `${path}.label`, "link has no label"));
    }
    validateUrl(link.url, `${path}.url`, issues);
  });

  if (resume.summary === "") {
    issues.push(
      issue("warning", "missing-summary", "summary", "no summary; two lines help a recruiter skim"),
    );
  } else if (resume.summary.length > 600) {
    issues.push(
      issue(
        "warning",
        "long-summary",
        "summary",
        `summary is ${resume.summary.length} characters; keep it under 600`,
      ),
    );
  }
  scanAtsHostile(resume.summary, "summary", issues);
  scanAtsHostile(resume.headline, "headline", issues);

  resume.experience.forEach((job, index) => {
    const path = `experience[${index}]`;
    if (job.company === "") {
      issues.push(issue("error", "required", `${path}.company`, "company is required"));
    }
    if (job.role === "") {
      issues.push(issue("error", "required", `${path}.role`, "role is required"));
    }
    checkDates(job.start, job.end, path, issues);
    if (job.bullets.length === 0) {
      issues.push(
        issue(
          "warning",
          "missing-achievements",
          `${path}.bullets`,
          "no achievements listed; add bullets with measurable outcomes",
        ),
      );
    }
    job.bullets.forEach((bullet, bulletIndex) => {
      const bulletPath = `${path}.bullets[${bulletIndex}]`;
      if (bullet.length > 200) {
        issues.push(
          issue(
            "warning",
            "long-bullet",
            bulletPath,
            `bullet is ${bullet.length} characters (limit 200); ATS summaries truncate long lines`,
          ),
        );
      }
      scanAtsHostile(bullet, bulletPath, issues);
    });
  });

  resume.education.forEach((entry, index) => {
    const path = `education[${index}]`;
    if (entry.institution === "") {
      issues.push(
        issue("error", "required", `${path}.institution`, "institution is required"),
      );
    }
    if (entry.degree === "") {
      issues.push(issue("warning", "missing-degree", `${path}.degree`, "no degree or credential"));
    }
    checkDates(entry.start, entry.end, path, issues);
    entry.details.forEach((detail, detailIndex) => {
      const detailPath = `${path}.details[${detailIndex}]`;
      if (detail.length > 200) {
        issues.push(
          issue(
            "warning",
            "long-bullet",
            detailPath,
            `line is ${detail.length} characters (limit 200)`,
          ),
        );
      }
      scanAtsHostile(detail, detailPath, issues);
    });
  });

  resume.projects.forEach((project, index) => {
    const path = `projects[${index}]`;
    if (project.name === "") {
      issues.push(issue("error", "required", `${path}.name`, "project name is required"));
    }
    if (project.url !== "") validateUrl(project.url, `${path}.url`, issues);
    scanAtsHostile(project.description, `${path}.description`, issues);
    project.bullets.forEach((bullet, bulletIndex) => {
      const bulletPath = `${path}.bullets[${bulletIndex}]`;
      if (bullet.length > 200) {
        issues.push(
          issue(
            "warning",
            "long-bullet",
            bulletPath,
            `bullet is ${bullet.length} characters (limit 200)`,
          ),
        );
      }
      scanAtsHostile(bullet, bulletPath, issues);
    });
  });

  if (resume.skills.length === 0) {
    issues.push(
      issue("warning", "missing-skills", "skills", "no skills; ATS keyword matching uses them"),
    );
  }

  if (resume.experience.length === 0 && resume.education.length === 0 && resume.projects.length === 0) {
    issues.push(
      issue(
        "error",
        "missing-sections",
        "document",
        "add at least one of experience, education or projects",
      ),
    );
  }

  return issues;
}
