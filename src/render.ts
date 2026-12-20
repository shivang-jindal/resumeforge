/**
 * Renderers: one normalized resume in, standalone print-ready HTML (A4),
 * Markdown, or normalized JSON out. The HTML contains no scripts at all, so
 * nothing user-supplied can execute; every text node and attribute is escaped.
 */

import type { Education, Experience, Project, Resume, SkillGroup } from "./normalize.ts";
import { escapeHtml, mailtoHref, safeUrl } from "./escape.ts";
import { formatDateRange } from "./dates.ts";
import type { ThemeName } from "./themes.ts";
import { themeCss } from "./themes.ts";

export interface RenderOptions {
  theme: ThemeName;
  accent: string;
  /** Extra CSS appended after the built-in theme (a custom theme file). */
  extraCss?: string;
  /** Label for the extra CSS block, shown as a comment. */
  extraCssName?: string;
}

function section(title: string, body: string): string {
  if (body.trim() === "") return "";
  return `  <section class="section">
    <h2>${escapeHtml(title)}</h2>
${body}
  </section>`;
}

function renderBullets(items: readonly string[]): string {
  if (items.length === 0) return "";
  const lines = items.map((item) => `      <li>${escapeHtml(item)}</li>`).join("\n");
  return `    <ul class="bullets">
${lines}
    </ul>`;
}

function displayUrl(url: string): string {
  const text = url.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "");
  return text === "" ? url : text;
}

function renderHeader(resume: Resume): string {
  const items: string[] = [];
  const { contact } = resume;
  if (contact.email !== "") {
    items.push(
      `<li><a href="${escapeHtml(mailtoHref(contact.email))}">${escapeHtml(contact.email)}</a></li>`,
    );
  }
  if (contact.phone !== "") items.push(`<li>${escapeHtml(contact.phone)}</li>`);
  if (contact.location !== "") items.push(`<li>${escapeHtml(contact.location)}</li>`);
  if (contact.website !== "") {
    const safe = safeUrl(contact.website);
    items.push(
      `<li>${
        safe === null
          ? escapeHtml(contact.website)
          : `<a href="${escapeHtml(safe)}">${escapeHtml(displayUrl(contact.website))}</a>`
      }</li>`,
    );
  }
  for (const link of resume.links) {
    const safe = safeUrl(link.url);
    const label = link.label !== "" ? link.label : link.url;
    items.push(
      `<li>${
        safe === null
          ? `${escapeHtml(label)}: ${escapeHtml(link.url)}`
          : `<a href="${escapeHtml(safe)}">${escapeHtml(label)}</a>`
      }</li>`,
    );
  }

  const headline =
    resume.headline === ""
      ? ""
      : `\n    <p class="headline">${escapeHtml(resume.headline)}</p>`;
  const contactLine =
    items.length === 0 ? "" : `\n    <ul class="contact">\n      ${items.join("\n      ")}\n    </ul>`;
  return `  <header class="header">
    <h1>${escapeHtml(resume.name === "" ? "Resume" : resume.name)}</h1>${headline}${contactLine}
  </header>`;
}

function renderExperience(job: Experience): string {
  const title = job.role !== "" ? job.role : job.company !== "" ? job.company : "Experience";
  const dates = formatDateRange(job.start, job.end);
  const metaParts: string[] = [];
  if (job.role !== "" && job.company !== "") metaParts.push(job.company);
  if (job.location !== "") metaParts.push(job.location);
  const meta =
    metaParts.length === 0
      ? ""
      : `\n    <p class="entry-meta">${metaParts.map(escapeHtml).join(" | ")}</p>`;
  const dateSpan =
    dates === "" ? "" : `\n      <span class="entry-dates">${escapeHtml(dates)}</span>`;
  const bulletList = renderBullets(job.bullets);
  return `    <article class="entry">
      <div class="entry-head">
        <h3 class="entry-title">${escapeHtml(title)}</h3>${dateSpan}
      </div>${meta}
${bulletList === "" ? "" : `${bulletList}\n`}    </article>`;
}

function renderEducation(entry: Education): string {
  const degree = [entry.degree, entry.field].filter((part) => part !== "").join(", ");
  const title = degree !== "" ? degree : entry.institution !== "" ? entry.institution : "Education";
  const dates = formatDateRange(entry.start, entry.end);
  const meta =
    degree !== "" && entry.institution !== ""
      ? `\n    <p class="entry-meta">${escapeHtml(entry.institution)}</p>`
      : "";
  const dateSpan =
    dates === "" ? "" : `\n      <span class="entry-dates">${escapeHtml(dates)}</span>`;
  const details = renderBullets(entry.details);
  return `    <article class="entry">
      <div class="entry-head">
        <h3 class="entry-title">${escapeHtml(title)}</h3>${dateSpan}
      </div>${meta}
${details === "" ? "" : `${details}\n`}    </article>`;
}

function renderProject(project: Project): string {
  const name = project.name !== "" ? project.name : "Project";
  const safe = project.url === "" ? null : safeUrl(project.url);
  const title =
    safe === null
      ? escapeHtml(name)
      : `<a class="project-link" href="${escapeHtml(safe)}">${escapeHtml(name)}</a>`;
  const description =
    project.description === ""
      ? ""
      : `\n    <p class="entry-meta">${escapeHtml(project.description)}</p>`;
  const bullets = renderBullets(project.bullets);
  return `    <article class="entry">
      <div class="entry-head">
        <h3 class="entry-title">${title}</h3>
      </div>${description}
${bullets === "" ? "" : `${bullets}\n`}    </article>`;
}

function renderSkills(groups: readonly SkillGroup[]): string {
  const items = groups.map((group) => {
    const prefix =
      group.category === ""
        ? ""
        : `<span class="skill-category">${escapeHtml(group.category)}:</span> `;
    return `      <li>${prefix}${group.items.map(escapeHtml).join(", ")}</li>`;
  });
  return `    <ul class="skills">\n${items.join("\n")}\n    </ul>`;
}

/** Standalone HTML document with inline print CSS. No scripts, ever. */
export function renderHtml(resume: Resume, options: RenderOptions): string {
  const custom =
    options.extraCss === undefined
      ? ""
      : `\n/* custom theme${options.extraCssName ? `: ${options.extraCssName.replace(/\*\//g, "")}` : ""} */\n${options.extraCss}\n`;
  const css = `${themeCss(options.theme, options.accent)}${custom}`;
  const title = `${resume.name === "" ? "Resume" : resume.name} - Resume`;
  const sections = [
    section(
      "Summary",
      resume.summary === "" ? "" : `    <p class="summary">${escapeHtml(resume.summary)}</p>`,
    ),
    section("Experience", resume.experience.map(renderExperience).join("\n")),
    section("Education", resume.education.map(renderEducation).join("\n")),
    section("Projects", resume.projects.map(renderProject).join("\n")),
    section("Skills", resume.skills.length === 0 ? "" : renderSkills(resume.skills)),
  ]
    .filter((part) => part !== "")
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="resumeforge">
<title>${escapeHtml(title)}</title>
<style>${css}</style>
</head>
<body>
<main class="resume">
${renderHeader(resume)}
${sections === "" ? "" : `${sections}\n`}</main>
</body>
</html>
`;
}

function oneLine(value: string): string {
  return value.replace(/\s*\n\s*/g, " ").trim();
}

function mdLink(label: string, url: string): string {
  const safe = safeUrl(url);
  const text = oneLine(label).replace(/[[\]]/g, "\\$&");
  if (safe === null) return text === "" ? oneLine(url) : `${text} (${oneLine(url)})`;
  const target = safe.replace(/\(/g, "%28").replace(/\)/g, "%29");
  return `[${text === "" ? target : text}](${target})`;
}

/** Markdown export. Structure is generated; user text is kept on one line. */
export function renderMarkdown(resume: Resume): string {
  const lines: string[] = [`# ${oneLine(resume.name === "" ? "Resume" : resume.name)}`];
  if (resume.headline !== "") lines.push("", `_${oneLine(resume.headline)}_`);

  const contact: string[] = [];
  if (resume.contact.email !== "") {
    contact.push(mdLink(resume.contact.email, mailtoHref(resume.contact.email)));
  }
  if (resume.contact.phone !== "") contact.push(oneLine(resume.contact.phone));
  if (resume.contact.location !== "") contact.push(oneLine(resume.contact.location));
  if (resume.contact.website !== "") {
    contact.push(mdLink(displayUrl(resume.contact.website), resume.contact.website));
  }
  for (const link of resume.links) {
    contact.push(mdLink(link.label !== "" ? link.label : link.url, link.url));
  }
  if (contact.length > 0) lines.push("", contact.join(" | "));

  if (resume.summary !== "") lines.push("", "## Summary", "", oneLine(resume.summary));

  if (resume.experience.length > 0) {
    lines.push("", "## Experience");
    for (const job of resume.experience) {
      const title = job.role !== "" ? job.role : "Role";
      const company = job.company !== "" ? ` - ${job.company}` : "";
      lines.push("", `### ${oneLine(`${title}${company}`)}`);
      const meta = [formatDateRange(job.start, job.end), job.location].filter((part) => part !== "");
      if (meta.length > 0) lines.push(`_${meta.map(oneLine).join(" | ")}_`);
      for (const bullet of job.bullets) lines.push(`- ${oneLine(bullet)}`);
    }
  }

  if (resume.education.length > 0) {
    lines.push("", "## Education");
    for (const entry of resume.education) {
      const degree = [entry.degree, entry.field].filter((part) => part !== "").join(", ");
      const title = degree !== "" ? degree : entry.institution !== "" ? entry.institution : "Education";
      const institution = degree !== "" && entry.institution !== "" ? ` - ${entry.institution}` : "";
      lines.push("", `### ${oneLine(`${title}${institution}`)}`);
      const dates = formatDateRange(entry.start, entry.end);
      if (dates !== "") lines.push(`_${dates}_`);
      for (const detail of entry.details) lines.push(`- ${oneLine(detail)}`);
    }
  }

  if (resume.projects.length > 0) {
    lines.push("", "## Projects");
    for (const project of resume.projects) {
      const name = project.name !== "" ? project.name : "Project";
      lines.push(
        "",
        `### ${project.url === "" ? oneLine(name) : mdLink(name, project.url)}`,
      );
      if (project.description !== "") lines.push(oneLine(project.description));
      for (const bullet of project.bullets) lines.push(`- ${oneLine(bullet)}`);
    }
  }

  if (resume.skills.length > 0) {
    lines.push("", "## Skills");
    for (const group of resume.skills) {
      const prefix = group.category === "" ? "" : `**${oneLine(group.category)}:** `;
      lines.push(`- ${prefix}${group.items.map(oneLine).join(", ")}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

/** Normalized JSON, pretty-printed, with a trailing newline. */
export function renderJson(resume: Resume): string {
  return `${JSON.stringify(resume, null, 2)}\n`;
}

/**
 * Plain text for ATS forms that only accept a pasted resume: no markup, one
 * entry per line, section titles in capitals.
 */
export function renderText(resume: Resume): string {
  const blocks: string[] = [];

  const header = [oneLine(resume.name === "" ? "Resume" : resume.name)];
  if (resume.headline !== "") header.push(oneLine(resume.headline));
  const contact: string[] = [];
  if (resume.contact.email !== "") contact.push(oneLine(resume.contact.email));
  if (resume.contact.phone !== "") contact.push(oneLine(resume.contact.phone));
  if (resume.contact.location !== "") contact.push(oneLine(resume.contact.location));
  if (resume.contact.website !== "") contact.push(oneLine(displayUrl(resume.contact.website)));
  for (const link of resume.links) {
    contact.push(link.label !== "" ? `${oneLine(link.label)}: ${oneLine(link.url)}` : oneLine(link.url));
  }
  if (contact.length > 0) header.push(contact.join(" | "));
  blocks.push(header.join("\n"));

  if (resume.summary !== "") blocks.push(`SUMMARY\n${oneLine(resume.summary)}`);

  const experience: string[] = [];
  for (const job of resume.experience) {
    const title = [job.role, job.company].filter((part) => part !== "").map(oneLine).join(" - ") || "Experience";
    const meta = [job.location, formatDateRange(job.start, job.end)].filter((part) => part !== "").join(" | ");
    experience.push(`${title}${meta === "" ? "" : ` | ${meta}`}`);
    for (const bullet of job.bullets) experience.push(`- ${oneLine(bullet)}`);
  }
  if (experience.length > 0) blocks.push(`EXPERIENCE\n${experience.join("\n")}`);

  const education: string[] = [];
  for (const entry of resume.education) {
    const degree = [entry.degree, entry.field].filter((part) => part !== "").join(", ");
    const title = [degree, entry.institution].filter((part) => part !== "").map(oneLine).join(" - ") || "Education";
    const dates = formatDateRange(entry.start, entry.end);
    education.push(`${title}${dates === "" ? "" : ` | ${dates}`}`);
    for (const detail of entry.details) education.push(`- ${oneLine(detail)}`);
  }
  if (education.length > 0) blocks.push(`EDUCATION\n${education.join("\n")}`);

  const projects: string[] = [];
  for (const project of resume.projects) {
    const name = oneLine(project.name === "" ? "Project" : project.name);
    projects.push(project.url === "" ? name : `${name} (${oneLine(project.url)})`);
    if (project.description !== "") projects.push(oneLine(project.description));
    for (const bullet of project.bullets) projects.push(`- ${oneLine(bullet)}`);
  }
  if (projects.length > 0) blocks.push(`PROJECTS\n${projects.join("\n")}`);

  const skills = resume.skills.map((group) => {
    const items = group.items.map(oneLine).join(", ");
    return group.category === "" ? items : `${oneLine(group.category)}: ${items}`;
  });
  if (skills.length > 0) blocks.push(`SKILLS\n${skills.join("\n")}`);

  return `${blocks.join("\n\n")}\n`;
}
