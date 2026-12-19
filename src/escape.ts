/**
 * HTML escaping and URL safety. Every piece of user text goes through
 * escapeHtml before it is interpolated into the output document, and every
 * URL goes through safeUrl before it becomes an href.
 */

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/**
 * Accept only http, https and mailto URLs. Returns the parsed href or null.
 * JavaScript and data URLs are rejected here, not merely escaped later.
 */
export function safeUrl(raw: string): string | null {
  const value = raw.trim();
  if (value === "") return null;
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") {
      return url.href;
    }
    return null;
  } catch {
    return null;
  }
}

/** Build a mailto href from an email address, stripping whitespace and controls. */
export function mailtoHref(email: string): string {
  return `mailto:${email.replace(/[\s\u0000-\u001F\u007F]+/g, "")}`;
}
