# resumeforge

ATS-friendly resumes from plain text. Write one YAML-lite or JSON file, get a
print-ready A4 HTML page, Markdown, normalized JSON, validation and an honest
ATS-readiness score. No account, no browser lock-in, no runtime dependencies.

It is an open-source replacement for paid resume builders such as Resume.io:
your resume stays a text file you own, and the output is a standalone HTML file
you can print to PDF from any browser.

## Requirements

- Node.js 24 or newer (the CLI runs TypeScript directly via Node's type stripping)

## Install

```sh
git clone https://github.com/shivang-jindal/resumeforge.git
cd resumeforge
npm link          # optional: puts `resumeforge` on your PATH
```

Or run it without installing:

```sh
node src/cli.ts --help
```

## Quick start

```sh
node src/cli.ts --sample          # writes resume.yml
node src/cli.ts check resume.yml  # validate
node src/cli.ts score resume.yml  # ATS-readiness feedback
node src/cli.ts build resume.yml  # writes out/index.html, out/resume.md, out/resume.txt, out/resume.json
```

Open `out/index.html` in a browser and print it to PDF (A4). The page contains
no JavaScript.

## CLI

```
resumeforge build <resume.yml|resume.json> [--out out/] [--theme classic|compact|modern] [--accent #hex] [--theme-file theme.json]
resumeforge check <resume.yml|resume.json>
resumeforge score <resume.yml|resume.json>
resumeforge --sample [path] [--force]
resumeforge --help
resumeforge --version
```

- `build` renders `index.html`, `resume.md`, `resume.txt` and `resume.json` into `--out`
  (default `out`). `resume.txt` is a markup-free plain-text version for ATS forms
  that only accept pasted text. `--theme` picks the stylesheet, `--accent` sets the
  accent colour (3 or 6 hex digits), and `--theme-file` appends your own CSS.
- `check` validates the file and prints errors and warnings. Exit code 1 when
  there are errors, 0 otherwise.
- `score` prints an explained ATS-readiness score. It always exits 0 unless the
  input cannot be read or parsed.
- `--sample` writes the starter resume. It refuses to overwrite an existing
  file unless `--force` is passed.

Exit codes: `0` success, `1` check found errors, `2` usage or input error.

## Resume format

```yaml
name: Jordan Rivera              # required
headline: Backend Engineer
contact:
  email: jordan@example.com
  phone: "+1 555 014 2200"
  location: Portland, OR
  website: https://example.com
links:
  - label: GitHub
    url: https://github.com/example
summary: >
  Two or three lines about what you do and the results you get.
experience:
  - company: Ledgerline
    role: Senior Backend Engineer
    location: Remote
    start: 2022-04
    end: Present
    bullets:
      - Cut checkout latency from 840ms to 210ms with a read-through cache.
education:
  - institution: Oregon State University
    degree: BSc
    field: Computer Science
    start: 2014-09
    end: 2018-06
projects:
  - name: resumeforge
    url: https://github.com/shivang-jindal/resumeforge
    description: Resume renderer and ATS checker.
    bullets:
      - Renders HTML, Markdown and JSON from one source file.
skills:
  - category: Languages
    items:
      - TypeScript
      - Python
```

Every field except `name` is optional, but a useful resume needs contact
details and at least one of experience, education or projects. Accepted
aliases: `employer` for `company`, `title` for `role`, `school` for
`institution`, `highlights` for `bullets`.

`links` accepts either strings (`https://github.com/example`) or
`{ label, url }` mappings. `skills` accepts a list of strings, a list of
`{ category, items }` groups, or a mapping of category to items.

Dates accept `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, or `Present` (also `Current` and
`Now`). JSON input works too: any `.json` file, or any file whose first
non-space character is `{` or `[`.

### What YAML-lite supports

This is a documented subset, not a full YAML implementation:

- mappings by indentation, sequences (`- item`), nested blocks
- plain, single-quoted and double-quoted scalars (with `\n`, `\t`, `\"`, `\\`,
  `\uXXXX` escapes)
- `true` / `false`, `null` / `~`, integers and decimals
- literal (`|`) and folded (`>`) block scalars
- full-line comments, trailing `# comments`, optional `---` / `...` markers

Not supported, and rejected with a line-numbered error: flow collections
(`[a, b]`, `{a: b}`), anchors, aliases, tags, multiple documents, block
chomping indicators (`|-`, `>+`) and multi-line quoted strings. Use block-style
lists instead of `[a, b]`.

## Validation

`check` reports:

- required fields: name, some contact method, and at least one content section
- malformed email addresses, URLs without a scheme, and non-http(s) links
- invalid dates and a start date after the end date
- bullets longer than 200 characters
- experience entries with no achievement bullets
- ATS-hostile content: emoji, control characters, leading bullet glyphs,
  placeholder text, "references available upon request", and personal fields
  such as photo, age, gender or marital status

## Score

`score` is a deterministic heuristic over the file, not a simulation of a
specific ATS vendor. Weights add up to 100:

| Check | Weight | What it measures |
| --- | --- | --- |
| Section completeness | 20 | name, email, summary, experience, education, skills |
| Measurable outcomes | 25 | share of bullets containing a number or metric |
| Action verbs | 20 | share of bullets opening with a strong verb |
| Skill keywords in bullets | 20 | share of skills that also appear in your bullets |
| Bullet length | 10 | share of bullets between 40 and 200 characters |
| Profile links | 5 | at least one website or profile link |

Every check prints what it counted, so the number is never opaque. The score
is advice, not a guarantee: it cannot know how a particular vendor's parser
handles your PDF.

## Example

```
$ resumeforge check resume.yml
resume.yml: no problems found

$ resumeforge score resume.yml
ATS readiness: 80/100 (B)

Good. The lowest checks are the cheapest points.

  Section completeness         20/20  all core sections present
  Measurable outcomes        17.9/25  5 of 7 bullets contain a number or metric
  Action verbs               14.3/20  5 of 7 bullets open with a strong verb
  Skill keywords in bullets  12.5/20  5 of 8 skill keywords appear in your bullets; not found: Go, Docker, AWS
  Bullet length                10/10  7 of 7 bullets are 40-200 characters
  Profile links                  5/5  at least one profile or website link

$ resumeforge build resume.yml
Wrote out/index.html
Wrote out/resume.md
Wrote out/resume.json
```

## Themes

- `classic` (default): serif, centered header, traditional resume look
- `compact`: smaller type and tighter spacing for dense one-page resumes
- `modern`: sans-serif, accent-colored name and section rules

All three are single-column by design. Multi-column layouts are the most common
way a resume becomes unreadable to an ATS.

### Custom theme files

`--theme-file <file.json>` layers your own CSS on top of any built-in theme:

```json
{
  "name": "Acme serif",
  "css": ".header h1 { letter-spacing: 2px; }\nh2 { border-bottom-color: #b45309; }"
}
```

- `css` (required) is appended after the built-in stylesheet, so it can override anything.
- `name` (optional) labels the block in a CSS comment and in the output.
- Unknown keys, empty CSS and a literal `</style` are rejected with a clear error.

```sh
resumeforge build resume.yml --theme modern --theme-file acme.json
```

## Limits

- No PDF is generated. The HTML has A4 print CSS; use your browser's
  "Print to PDF". This keeps the tool dependency-free.
- English section labels only. Resume content can be any language.
- One resume per file, single column, no photo and no cover letters.
- The YAML parser is a documented subset, not full YAML.
- The score is a heuristic based on visible text, not a vendor-specific ATS.
- Markdown and plain-text output are convenience exports, not lossless round-trips.

## Project layout

```
src/cli.ts        executable entry point
src/run.ts        CLI commands with injectable IO
src/args.ts       argument parsing and help
src/parser.ts     YAML-lite / JSON parser
src/normalize.ts  parsed document -> normalized resume
src/validate.ts   check rules
src/score.ts      ATS-readiness scoring
src/render.ts     HTML, Markdown and JSON renderers
src/themes.ts     A4 stylesheet and themes
src/escape.ts     HTML escaping and URL safety
src/dates.ts      date parsing and formatting
src/sample.ts     starter resume
test/             node:test suites and fixtures
```

## Development

```sh
node --test          # run the test suite
node src/cli.ts --help
```

No build step and no `npm install` are needed. TypeScript is stripped by Node.

## License

MIT. See [LICENSE](LICENSE).
