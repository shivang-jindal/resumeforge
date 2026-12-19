/**
 * Turn a loosely typed parsed document (YAML-lite or JSON) into a single
 * normalized resume shape. Unknown fields are reported, never silently
 * dropped, and personal fields that hurt ATS parsing and fair hiring get a
 * specific warning.
 */

import type { Issue } from "./issue.ts";
import { issue } from "./issue.ts";

export interface Contact {
  email: string;
  phone: string;
  location: string;
  website: string;
}

export interface Link {
  label: string;
  url: string;
}

export interface Experience {
  company: string;
  role: string;
  location: string;
  start: string;
  end: string;
  bullets: string[];
}

export interface Education {
  institution: string;
  degree: string;
  field: string;
  start: string;
  end: string;
  details: string[];
}

export interface Project {
  name: string;
  url: string;
  description: string;
  bullets: string[];
}

export interface SkillGroup {
  category: string;
  items: string[];
}

export interface Resume {
  name: string;
  headline: string;
  contact: Contact;
  links: Link[];
  summary: string;
  experience: Experience[];
  education: Education[];
  projects: Project[];
  skills: SkillGroup[];
}

export interface NormalizeResult {
  resume: Resume;
  issues: Issue[];
}

export function emptyResume(): Resume {
  return {
    name: "",
    headline: "",
    contact: { email: "", phone: "", location: "", website: "" },
    links: [],
    summary: "",
    experience: [],
    education: [],
    projects: [],
    skills: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return undefined;
}

const DISCOURAGED_FIELDS = new Set([
  "photo",
  "photourl",
  "image",
  "avatar",
  "age",
  "dob",
  "birthdate",
  "dateofbirth",
  "gender",
  "sex",
  "maritalstatus",
  "nationality",
  "citizenship",
  "religion",
  "ethnicity",
  "caste",
  "fathername",
  "aadhaar",
  "ssn",
  "passport",
  "salary",
]);

function discouragedKey(key: string): boolean {
  return DISCOURAGED_FIELDS.has(key.toLowerCase().replace(/[_-]/g, ""));
}

function checkUnknownKeys(
  value: Record<string, unknown>,
  known: readonly string[],
  path: string,
  issues: Issue[],
): void {
  for (const key of Object.keys(value)) {
    if (known.includes(key)) continue;
    if (discouragedKey(key)) {
      issues.push(
        issue(
          "warning",
          "personal-field",
          `${path}${key}`,
          `"${key}" is personal information that ATS parsers and fair hiring practices discourage; remove it`,
        ),
      );
    } else {
      issues.push(
        issue("warning", "unknown-field", `${path}${key}`, `unknown field "${key}" is ignored`),
      );
    }
  }
}

function toStringList(
  value: unknown,
  path: string,
  issues: Issue[],
): string[] {
  if (value === undefined || value === null) return [];
  const values = Array.isArray(value) ? value : [value];
  const out: string[] = [];
  values.forEach((item, index) => {
    const text = asString(item);
    if (text === undefined) {
      issues.push(
        issue("warning", "expected-text", `${path}[${index}]`, "expected text, entry ignored"),
      );
      return;
    }
    out.push(text);
  });
  return out;
}

function labelFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "") || "Link";
  } catch {
    return "Link";
  }
}

function normalizeContact(
  value: unknown,
  issues: Issue[],
): Contact {
  const contact: Contact = { email: "", phone: "", location: "", website: "" };
  if (value === undefined || value === null) return contact;
  if (!isRecord(value)) {
    issues.push(
      issue(
        "error",
        "contact-type",
        "contact",
        "contact must be a mapping with email, phone, location and/or website",
      ),
    );
    return contact;
  }
  checkUnknownKeys(value, ["email", "phone", "location", "website"], "contact.", issues);
  contact.email = asString(value.email) ?? "";
  contact.phone = asString(value.phone) ?? "";
  contact.location = asString(value.location) ?? "";
  contact.website = asString(value.website) ?? "";
  return contact;
}

function normalizeLinks(value: unknown, issues: Issue[]): Link[] {
  if (value === undefined || value === null) return [];
  const entries = Array.isArray(value) ? value : [value];
  const links: Link[] = [];
  entries.forEach((entry, index) => {
    if (typeof entry === "string") {
      const url = entry.trim();
      if (url !== "") links.push({ label: labelFromUrl(url), url });
      return;
    }
    if (isRecord(entry)) {
      checkUnknownKeys(entry, ["label", "url"], `links[${index}].`, issues);
      const url = asString(entry.url) ?? "";
      const label = asString(entry.label) ?? labelFromUrl(url);
      links.push({ label, url });
      return;
    }
    issues.push(
      issue(
        "warning",
        "link-type",
        `links[${index}]`,
        "expected text or a mapping with label and url, entry ignored",
      ),
    );
  });
  return links;
}

function normalizeExperience(value: unknown, issues: Issue[]): Experience[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    issues.push(issue("error", "experience-type", "experience", "experience must be a list"));
    return [];
  }
  const out: Experience[] = [];
  value.forEach((entry, index) => {
    const path = `experience[${index}]`;
    if (!isRecord(entry)) {
      issues.push(issue("error", "experience-entry", path, "each experience entry must be a mapping"));
      return;
    }
    checkUnknownKeys(
      entry,
      ["company", "employer", "role", "title", "location", "start", "end", "bullets", "highlights"],
      `${path}.`,
      issues,
    );
    out.push({
      company: asString(entry.company) ?? asString(entry.employer) ?? "",
      role: asString(entry.role) ?? asString(entry.title) ?? "",
      location: asString(entry.location) ?? "",
      start: asString(entry.start) ?? "",
      end: asString(entry.end) ?? "",
      bullets: toStringList(entry.bullets ?? entry.highlights, `${path}.bullets`, issues),
    });
  });
  return out;
}

function normalizeEducation(value: unknown, issues: Issue[]): Education[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    issues.push(issue("error", "education-type", "education", "education must be a list"));
    return [];
  }
  const out: Education[] = [];
  value.forEach((entry, index) => {
    const path = `education[${index}]`;
    if (!isRecord(entry)) {
      issues.push(issue("error", "education-entry", path, "each education entry must be a mapping"));
      return;
    }
    checkUnknownKeys(
      entry,
      ["institution", "school", "degree", "field", "start", "end", "details"],
      `${path}.`,
      issues,
    );
    out.push({
      institution: asString(entry.institution) ?? asString(entry.school) ?? "",
      degree: asString(entry.degree) ?? "",
      field: asString(entry.field) ?? "",
      start: asString(entry.start) ?? "",
      end: asString(entry.end) ?? "",
      details: toStringList(entry.details, `${path}.details`, issues),
    });
  });
  return out;
}

function normalizeProjects(value: unknown, issues: Issue[]): Project[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    issues.push(issue("error", "projects-type", "projects", "projects must be a list"));
    return [];
  }
  const out: Project[] = [];
  value.forEach((entry, index) => {
    const path = `projects[${index}]`;
    if (!isRecord(entry)) {
      issues.push(issue("error", "project-entry", path, "each project entry must be a mapping"));
      return;
    }
    checkUnknownKeys(
      entry,
      ["name", "title", "url", "description", "bullets", "highlights"],
      `${path}.`,
      issues,
    );
    out.push({
      name: asString(entry.name) ?? asString(entry.title) ?? "",
      url: asString(entry.url) ?? "",
      description: asString(entry.description) ?? "",
      bullets: toStringList(entry.bullets ?? entry.highlights, `${path}.bullets`, issues),
    });
  });
  return out;
}

function splitSkillList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function normalizeSkills(value: unknown, issues: Issue[]): SkillGroup[] {
  if (value === undefined || value === null) return [];
  const groups: SkillGroup[] = [];
  const add = (category: string, items: readonly string[]): void => {
    const clean = items.map((item) => item.trim()).filter((item) => item !== "");
    if (clean.length > 0) groups.push({ category: category.trim(), items: clean });
  };

  if (typeof value === "string") {
    add("", splitSkillList(value));
    return groups;
  }

  if (Array.isArray(value)) {
    value.forEach((entry, index) => {
      if (typeof entry === "string") {
        add("", splitSkillList(entry));
        return;
      }
      if (isRecord(entry)) {
        const category = asString(entry.category) ?? "";
        const items = entry.items ?? entry.skills ?? entry.values;
        if (items !== undefined) {
          add(category, toStringList(items, `skills[${index}].items`, issues));
          return;
        }
        for (const [key, nested] of Object.entries(entry)) {
          add(key, toStringList(nested, `skills[${index}].${key}`, issues));
        }
        return;
      }
      issues.push(
        issue(
          "warning",
          "skill-type",
          `skills[${index}]`,
          "expected text or a mapping of categories to items, entry ignored",
        ),
      );
    });
    return groups;
  }

  if (isRecord(value)) {
    for (const [key, nested] of Object.entries(value)) {
      add(key, toStringList(nested, `skills.${key}`, issues));
    }
    return groups;
  }

  issues.push(issue("warning", "skills-type", "skills", "skills should be a list or mapping"));
  return groups;
}

/** Normalize a parsed document. Never throws on shape problems. */
export function normalizeResume(input: unknown): NormalizeResult {
  const issues: Issue[] = [];
  if (!isRecord(input)) {
    issues.push(
      issue("error", "document-type", "document", "resume must be a mapping/object with at least a name"),
    );
    return { resume: emptyResume(), issues };
  }

  checkUnknownKeys(
    input,
    ["name", "headline", "contact", "links", "summary", "experience", "education", "projects", "skills"],
    "",
    issues,
  );

  const resume: Resume = {
    name: asString(input.name) ?? "",
    headline: asString(input.headline) ?? "",
    contact: normalizeContact(input.contact, issues),
    links: normalizeLinks(input.links, issues),
    summary: asString(input.summary) ?? "",
    experience: normalizeExperience(input.experience, issues),
    education: normalizeEducation(input.education, issues),
    projects: normalizeProjects(input.projects, issues),
    skills: normalizeSkills(input.skills, issues),
  };

  return { resume, issues };
}
