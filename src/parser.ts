/**
 * A deliberately small, dependency-free YAML subset parser plus a JSON
 * entry point. The supported subset is documented in the README:
 *
 *   - mappings by indentation (`key: value`, nested blocks)
 *   - sequences (`- item`, `- key: value` with continuation lines)
 *   - plain, single-quoted and double-quoted scalars
 *   - booleans, null (`null` / `~`) and numbers
 *   - literal (`|`) and folded (`>`) block scalars
 *   - full-line comments and trailing `# comments`
 *   - optional leading `---` and trailing `...` document markers
 *
 * Not supported on purpose: flow collections, anchors, aliases, tags,
 * multiple documents, chomping indicators and multi-line quoted strings.
 * Those cases raise a ParseError with a line number instead of being
 * silently misread.
 */

export type YamlScalar = string | number | boolean | null;
export type YamlValue = YamlScalar | YamlValue[] | YamlMap;

export interface YamlMap {
  [key: string]: YamlValue;
}

export class ParseError extends Error {
  readonly line: number | undefined;

  constructor(message: string, line?: number) {
    super(line === undefined ? message : `line ${line}: ${message}`);
    this.name = "ParseError";
    this.line = line;
  }
}

interface Line {
  /** Number of leading spaces. Tabs in indentation are rejected up front. */
  indent: number;
  /** Content with indentation and trailing whitespace removed. */
  text: string;
  /** The original line, used for block scalars. */
  raw: string;
  lineNo: number;
}

interface ParseResult {
  value: YamlValue;
  next: number;
}

function splitLines(source: string): Line[] {
  const withoutBom = source.startsWith("\uFEFF") ? source.slice(1) : source;
  return withoutBom.split(/\r\n|\n|\r/).map((raw, index) => {
    const leading = /^[ \t]*/.exec(raw)?.[0] ?? "";
    // A blank line is blank whatever it contains; tabs only matter as indentation.
    if (raw.trim() !== "" && leading.includes("\t")) {
      throw new ParseError("tabs are not allowed for indentation; use spaces", index + 1);
    }
    return {
      indent: leading.length,
      text: raw.slice(leading.length).replace(/\s+$/, ""),
      raw,
      lineNo: index + 1,
    };
  });
}

function isBlank(line: Line): boolean {
  return line.text === "";
}

function isComment(line: Line): boolean {
  return line.text.startsWith("#");
}

function skipTrivia(lines: readonly Line[], index: number): number {
  let cursor = index;
  while (cursor < lines.length && (isBlank(lines[cursor]!) || isComment(lines[cursor]!))) {
    cursor += 1;
  }
  return cursor;
}

function isSequenceLine(text: string): boolean {
  return /^-(?:\s|$)/.test(text);
}

/**
 * Find the colon that separates a mapping key from its value: the first
 * colon outside quotes that is followed by whitespace or end of line.
 * Returns -1 when the line is not a mapping entry.
 */
function findKeySeparator(text: string): number {
  let quote: "'" | '"' | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quote !== null) {
      if (quote === '"' && char === "\\") {
        index += 1;
        continue;
      }
      if (char === quote) {
        if (quote === "'" && text[index + 1] === "'") {
          index += 1;
          continue;
        }
        quote = null;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "#" && (index === 0 || /\s/.test(text[index - 1]!))) return -1;
    if (char === ":" && (index + 1 === text.length || /\s/.test(text[index + 1]!))) {
      return index;
    }
  }
  return -1;
}

/** Remove a trailing `# comment` while respecting quoted strings. */
function stripTrailingComment(text: string): string {
  let quote: "'" | '"' | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quote !== null) {
      if (quote === '"' && char === "\\") {
        index += 1;
        continue;
      }
      if (char === quote) {
        if (quote === "'" && text[index + 1] === "'") {
          index += 1;
          continue;
        }
        quote = null;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "#" && (index === 0 || /\s/.test(text[index - 1]!))) {
      return text.slice(0, index);
    }
  }
  return text;
}

function parseDoubleQuoted(text: string, lineNo: number): string {
  let out = "";
  for (let index = 1; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === "\\") {
      const next = text[index + 1];
      index += 1;
      switch (next) {
        case '"':
          out += '"';
          break;
        case "\\":
          out += "\\";
          break;
        case "n":
          out += "\n";
          break;
        case "t":
          out += "\t";
          break;
        case "r":
          out += "\r";
          break;
        case "0":
          out += "\0";
          break;
        case "u": {
          const hex = text.slice(index + 1, index + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            throw new ParseError("\\u escape needs four hex digits", lineNo);
          }
          out += String.fromCharCode(Number.parseInt(hex, 16));
          index += 4;
          break;
        }
        default:
          throw new ParseError(`unknown escape sequence \\${next ?? ""}`, lineNo);
      }
      continue;
    }
    if (char === '"') {
      const tail = text.slice(index + 1).trim();
      if (tail !== "" && !tail.startsWith("#")) {
        throw new ParseError("unexpected content after closing quote", lineNo);
      }
      return out;
    }
    out += char;
  }
  throw new ParseError("unterminated double-quoted string", lineNo);
}

function parseSingleQuoted(text: string, lineNo: number): string {
  let out = "";
  for (let index = 1; index < text.length; index += 1) {
    const char = text[index]!;
    if (char === "'") {
      if (text[index + 1] === "'") {
        out += "'";
        index += 1;
        continue;
      }
      const tail = text.slice(index + 1).trim();
      if (tail !== "" && !tail.startsWith("#")) {
        throw new ParseError("unexpected content after closing quote", lineNo);
      }
      return out;
    }
    out += char;
  }
  throw new ParseError("unterminated single-quoted string", lineNo);
}

/** Parse one scalar value (the text after `key:` or `- `). */
export function parseScalar(text: string, lineNo?: number): YamlScalar {
  const value = text.trim();
  if (value === "") return null;
  if (value.startsWith('"')) return parseDoubleQuoted(value, lineNo ?? 0);
  if (value.startsWith("'")) return parseSingleQuoted(value, lineNo ?? 0);
  if (value.startsWith("[") || value.startsWith("{")) {
    throw new ParseError("flow collections are not supported; use block style", lineNo);
  }
  if (value.startsWith("#")) return null;
  const plain = stripTrailingComment(value).trim();
  if (plain === "") return null;
  if (plain === "true") return true;
  if (plain === "false") return false;
  if (plain === "null" || plain === "~") return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(plain)) return Number(plain);
  return plain;
}

function parseKey(text: string, lineNo: number): string {
  const trimmed = text.trim();
  if (trimmed === "") throw new ParseError("empty mapping key", lineNo);
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const parsed = parseScalar(trimmed, lineNo);
    return parsed === null ? "" : String(parsed);
  }
  return trimmed;
}

function foldLines(lines: readonly string[]): string {
  let out = "";
  for (const line of lines) {
    if (line === "") out += "\n";
    else if (out === "" || out.endsWith("\n")) out += line;
    else out += ` ${line}`;
  }
  return out;
}

function parseBlockScalar(
  lines: readonly Line[],
  index: number,
  parentIndent: number,
  style: "|" | ">",
): { value: string; next: number } {
  const collected: string[] = [];
  let blockIndent: number | null = null;
  let cursor = index;
  while (cursor < lines.length) {
    const line = lines[cursor]!;
    if (line.raw.trim() === "") {
      collected.push("");
      cursor += 1;
      continue;
    }
    if (line.indent <= parentIndent) break;
    if (blockIndent === null) blockIndent = line.indent;
    if (line.indent < blockIndent) {
      throw new ParseError(
        "block scalar line is less indented than its first line",
        line.lineNo,
      );
    }
    collected.push(line.raw.slice(blockIndent));
    cursor += 1;
  }
  while (collected.length > 0 && collected[collected.length - 1] === "") collected.pop();
  const value = style === "|" ? collected.join("\n") : foldLines(collected);
  return { value, next: cursor };
}

function parseMapping(
  lines: readonly Line[],
  index: number,
  indent: number,
): { value: YamlMap; next: number } {
  const map: YamlMap = {};
  let cursor = index;
  for (;;) {
    cursor = skipTrivia(lines, cursor);
    if (cursor >= lines.length) break;
    const line = lines[cursor]!;
    if (line.indent < indent) break;
    if (line.indent > indent) {
      throw new ParseError(
        `unexpected indentation: expected ${indent} spaces, found ${line.indent}`,
        line.lineNo,
      );
    }
    if (isSequenceLine(line.text)) {
      throw new ParseError("unexpected sequence item inside a mapping", line.lineNo);
    }
    const separator = findKeySeparator(line.text);
    if (separator === -1) {
      throw new ParseError(
        `expected "key: value", got ${JSON.stringify(line.text)}`,
        line.lineNo,
      );
    }
    const key = parseKey(line.text.slice(0, separator), line.lineNo);
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      throw new ParseError(`duplicate key ${JSON.stringify(key)}`, line.lineNo);
    }
    const rawRest = line.text.slice(separator + 1).trim();
    const rest = stripTrailingComment(rawRest).trim();
    if (rest === "") {
      const nextContent = skipTrivia(lines, cursor + 1);
      if (nextContent < lines.length) {
        const nextLine = lines[nextContent]!;
        // A nested block, or a sequence at the same indent as its key
        // (`jobs:` followed by `- a`), which is standard YAML style.
        if (nextLine.indent > indent || (nextLine.indent === indent && isSequenceLine(nextLine.text))) {
          const parsed = parseNode(lines, nextContent, nextLine.indent);
          map[key] = parsed.value;
          cursor = parsed.next;
          continue;
        }
      }
      map[key] = null;
      cursor += 1;
      continue;
    }
    if (rest === "|" || rest === ">") {
      const parsed = parseBlockScalar(lines, cursor + 1, indent, rest);
      map[key] = parsed.value;
      cursor = parsed.next;
      continue;
    }
    if (rest.startsWith("|") || rest.startsWith(">")) {
      throw new ParseError(
        "block scalar indicators other than | and > are not supported",
        line.lineNo,
      );
    }
    map[key] = parseScalar(rawRest, line.lineNo);
    cursor += 1;
  }
  return { value: map, next: cursor };
}

function parseSequence(
  lines: readonly Line[],
  index: number,
  indent: number,
): { value: YamlValue[]; next: number } {
  const items: YamlValue[] = [];
  let cursor = index;
  for (;;) {
    cursor = skipTrivia(lines, cursor);
    if (cursor >= lines.length) break;
    const line = lines[cursor]!;
    if (line.indent !== indent || !isSequenceLine(line.text)) {
      if (line.indent < indent) break;
      if (line.indent > indent) {
        throw new ParseError("unexpected indentation in sequence", line.lineNo);
      }
      break;
    }
    const afterDash = line.text.replace(/^-/, "");
    const rest = afterDash.trimStart();
    const restClean = stripTrailingComment(rest).trim();
    const itemIndent = line.indent + (line.text.length - rest.length);
    if (restClean === "") {
      const nextContent = skipTrivia(lines, cursor + 1);
      if (nextContent < lines.length && lines[nextContent]!.indent > indent) {
        const parsed = parseNode(lines, nextContent, lines[nextContent]!.indent);
        items.push(parsed.value);
        cursor = parsed.next;
      } else {
        items.push(null);
        cursor += 1;
      }
      continue;
    }
    if (restClean === "|" || restClean === ">") {
      const parsed = parseBlockScalar(lines, cursor + 1, indent, restClean);
      items.push(parsed.value);
      cursor = parsed.next;
      continue;
    }
    if (findKeySeparator(restClean) !== -1) {
      // "- key: value" starts a mapping whose keys align after the dash.
      const rewritten: Line = {
        indent: itemIndent,
        text: rest,
        raw: " ".repeat(itemIndent) + rest,
        lineNo: line.lineNo,
      };
      const copy = lines.slice();
      copy[cursor] = rewritten;
      const parsed = parseMapping(copy, cursor, itemIndent);
      items.push(parsed.value);
      cursor = parsed.next;
      continue;
    }
    if (isSequenceLine(restClean)) {
      throw new ParseError(
        "nested inline sequences are not supported; indent the inner sequence on its own line",
        line.lineNo,
      );
    }
    items.push(parseScalar(rest, line.lineNo));
    cursor += 1;
  }
  return { value: items, next: cursor };
}

function parseNode(lines: readonly Line[], index: number, indent: number): ParseResult {
  const start = skipTrivia(lines, index);
  if (start >= lines.length || lines[start]!.indent < indent) {
    return { value: null, next: start };
  }
  const line = lines[start]!;
  if (line.indent > indent) {
    throw new ParseError("unexpected indentation", line.lineNo);
  }
  if (isSequenceLine(line.text)) {
    const parsed = parseSequence(lines, start, indent);
    return { value: parsed.value, next: parsed.next };
  }
  if (findKeySeparator(line.text) !== -1) {
    const parsed = parseMapping(lines, start, indent);
    return { value: parsed.value, next: parsed.next };
  }
  if (line.text === "|" || line.text === ">") {
    const parsed = parseBlockScalar(lines, start + 1, indent, line.text);
    return { value: parsed.value, next: parsed.next };
  }
  return { value: parseScalar(line.text, line.lineNo), next: start + 1 };
}

/** Parse the documented YAML-lite subset. */
export function parseYamlLite(source: string): YamlValue {
  let lines = splitLines(source);

  // Document markers are only meaningful at column 0.
  const first = skipTrivia(lines, 0);
  if (first < lines.length && lines[first]!.indent === 0 && lines[first]!.text === "---") {
    lines = [...lines.slice(0, first), ...lines.slice(first + 1)];
  }
  const last = findLastContent(lines);
  if (last >= 0 && lines[last]!.indent === 0 && lines[last]!.text === "...") {
    lines = [...lines.slice(0, last), ...lines.slice(last + 1)];
  }

  const start = skipTrivia(lines, 0);
  if (start >= lines.length) return null;
  const parsed = parseNode(lines, 0, lines[start]!.indent);
  const after = skipTrivia(lines, parsed.next);
  if (after < lines.length) {
    throw new ParseError("unexpected content after the document", lines[after]!.lineNo);
  }
  return parsed.value;
}

function findLastContent(lines: readonly Line[]): number {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index]!;
    if (!isBlank(line) && !isComment(line)) return index;
  }
  return -1;
}

/**
 * Parse a resume source: JSON when it starts with `{` or `[`, otherwise the
 * YAML-lite subset. Errors carry a line number where one is available.
 */
export function parseResumeSource(source: string): YamlValue {
  const withoutBom = source.startsWith("\uFEFF") ? source.slice(1) : source;
  const trimmed = withoutBom.trimStart();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed) as YamlValue;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ParseError(`invalid JSON: ${message}`);
    }
  }
  return parseYamlLite(withoutBom);
}
