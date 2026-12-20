/**
 * Custom theme files: a small JSON document with extra CSS appended after the
 * built-in theme. This is what a paid resume builder sells as "your own
 * template", without a template marketplace.
 */

import { UsageError } from "./errors.ts";

export interface ThemeFile {
  name?: string;
  css: string;
}

const KNOWN_KEYS = ["name", "css"];

/**
 * Parses a theme file. `path` is only used for error messages.
 * `</style` is rejected so the custom CSS cannot close the style block and
 * inject markup into the generated document by accident.
 */
export function parseThemeFile(source: string, path: string): ThemeFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new UsageError(`invalid JSON in theme file "${path}": ${message}`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new UsageError(`theme file "${path}" must be a JSON object`);
  }
  const record = parsed as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!KNOWN_KEYS.includes(key)) {
      throw new UsageError(`unknown key "${key}" in theme file "${path}" (known: ${KNOWN_KEYS.join(", ")})`);
    }
  }
  if (record.name !== undefined && (typeof record.name !== "string" || record.name.trim() === "")) {
    throw new UsageError(`theme file "${path}": "name" must be a non-empty string`);
  }
  if (typeof record.css !== "string" || record.css.trim() === "") {
    throw new UsageError(`theme file "${path}": "css" must be a non-empty string`);
  }
  if (/<\/style/i.test(record.css)) {
    throw new UsageError(`theme file "${path}": "css" must not contain "</style"`);
  }
  return {
    name: record.name === undefined ? undefined : (record.name as string).trim(),
    css: record.css,
  };
}
