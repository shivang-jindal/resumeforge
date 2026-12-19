/**
 * Print-focused A4 stylesheet with three themes. The accent colour is
 * validated against a strict hex pattern before it reaches the CSS, so a
 * crafted value cannot escape the custom property.
 */

import { UsageError } from "./errors.ts";

export type ThemeName = "classic" | "compact" | "modern";

export const THEME_NAMES: readonly ThemeName[] = ["classic", "compact", "modern"];
export const DEFAULT_THEME: ThemeName = "classic";
export const DEFAULT_ACCENT = "#1f4e79";

export function isThemeName(value: string): value is ThemeName {
  return (THEME_NAMES as readonly string[]).includes(value);
}

export function normalizeAccent(value: string): string {
  const text = value.trim();
  if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(text)) {
    throw new UsageError(
      `invalid accent "${value}": expected a hex colour like #1f4e79 or #1e90ff`,
    );
  }
  return text.toLowerCase();
}

const BASE_CSS = `
:root {
  --accent: __ACCENT__;
  --ink: #1b1b1b;
  --muted: #5a5a5a;
  --rule: #d9d9d9;
  --paper: #ffffff;
  --page: #ededed;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--page);
  color: var(--ink);
  font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 11pt;
  line-height: 1.45;
}
.resume {
  width: 210mm;
  min-height: 297mm;
  margin: 12mm auto;
  padding: 15mm 16mm 14mm;
  background: var(--paper);
  box-shadow: 0 2px 14px rgba(0, 0, 0, 0.12);
}
.header h1 { margin: 0; font-size: 26pt; line-height: 1.1; font-weight: 600; }
.header .headline { margin: 3px 0 0; color: var(--accent); font-size: 12pt; }
.contact {
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  margin: 8px 0 0;
  padding: 0;
  color: var(--muted);
  font-size: 9.5pt;
}
.contact a { color: inherit; text-decoration: none; }
.contact a:hover { text-decoration: underline; }
.section { margin-top: 16px; }
h2 {
  margin: 0 0 8px;
  padding-bottom: 3px;
  border-bottom: 1px solid var(--rule);
  font-size: 11pt;
  font-weight: 600;
  letter-spacing: 1.2px;
  text-transform: uppercase;
}
.entry { margin: 0 0 10px; }
.entry:last-child { margin-bottom: 0; }
.entry-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.entry-title { margin: 0; font-size: 11.5pt; }
.entry-dates { color: var(--muted); font-size: 9pt; white-space: nowrap; }
.entry-meta { margin: 1px 0 3px; color: var(--muted); font-size: 9.5pt; }
.bullets { margin: 3px 0 0; padding-left: 16px; }
.bullets li { margin: 0 0 2px; }
.bullets li:last-child { margin-bottom: 0; }
.summary { margin: 0; }
.skills { list-style: none; margin: 0; padding: 0; }
.skills li { margin: 0 0 2px; }
.skills .skill-category { font-weight: 600; }
.project-link { color: var(--accent); text-decoration: none; }
.project-link:hover { text-decoration: underline; }

@media screen and (max-width: 800px) {
  .resume { width: auto; min-height: 0; margin: 0; padding: 8mm; box-shadow: none; }
}

@page { size: A4; margin: 14mm; }

@media print {
  body { background: #fff; font-size: 10.5pt; }
  .resume { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
  a { color: inherit; text-decoration: none; }
  .section { margin-top: 12px; }
  .entry, .bullets li { break-inside: avoid; }
  h2 { break-after: avoid; }
  .entry-head, .entry-meta { break-after: avoid; }
}
`;

const THEME_CSS: Record<ThemeName, string> = {
  classic: `
body { font-family: Georgia, "Times New Roman", Times, serif; }
.header { text-align: center; }
.header h1 { font-weight: 400; letter-spacing: 1px; }
.header .headline { font-style: italic; }
.contact { justify-content: center; }
h2 { letter-spacing: 1.6px; }
`,
  compact: `
body { font-size: 10pt; line-height: 1.32; }
.resume { padding: 11mm 12mm; }
.header h1 { font-size: 21pt; }
.header .headline { font-size: 10.5pt; }
.contact { font-size: 9pt; gap: 2px 10px; margin-top: 5px; }
.section { margin-top: 11px; }
h2 { margin-bottom: 5px; font-size: 10pt; }
.entry { margin-bottom: 7px; }
.entry-title { font-size: 10.5pt; }
.entry-meta { font-size: 9pt; }
.bullets li { margin-bottom: 0; }
`,
  modern: `
body { font-family: "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
.header { border-left: 5px solid var(--accent); padding-left: 12px; }
.header h1 {
  color: var(--accent);
  font-size: 24pt;
  letter-spacing: 1.5px;
  text-transform: uppercase;
}
h2 {
  border-bottom: none;
  border-left: 3px solid var(--accent);
  padding: 0 0 0 7px;
  letter-spacing: 1px;
}
.entry-dates { color: var(--accent); }
.skills .skill-category { color: var(--accent); }
`,
};

/** Full stylesheet for a theme and accent. Throws UsageError on a bad accent. */
export function themeCss(theme: ThemeName, accent: string): string {
  const safeAccent = normalizeAccent(accent);
  return `${BASE_CSS.replace("__ACCENT__", safeAccent)}${THEME_CSS[theme]}`;
}
