/** The starter resume written by `resumeforge --sample`. */
export const SAMPLE_RESUME = `# resumeforge sample resume
# Edit this file, then run:
#   resumeforge build resume.yml
#   resumeforge check resume.yml
#   resumeforge score resume.yml

name: Jordan Rivera
headline: Backend Engineer

contact:
  email: jordan.rivera@example.com
  phone: "+1 555 014 2200"
  location: Portland, OR
  website: https://jordanrivera.dev

links:
  - label: GitHub
    url: https://github.com/jordanrivera
  - label: LinkedIn
    url: https://www.linkedin.com/in/jordanrivera

summary: >
  Backend engineer with six years building payment and data pipelines.
  Owns services from design through on-call.

experience:
  - company: Ledgerline
    role: Senior Backend Engineer
    location: Remote
    start: 2022-04
    end: Present
    bullets:
      - Cut checkout API p95 latency from 840ms to 210ms with a Redis-backed cache.
      - Led a migration of 14 services to a TypeScript event bus, deleting about 3,000 lines of duplicated code.
      - Mentored four engineers and ran on-call for a team of nine.
  - company: Northwind Data
    role: Backend Engineer
    location: Portland, OR
    start: 2018-07
    end: 2022-03
    bullets:
      - Built an ingestion pipeline in Python that handles 2.5 billion rows per day.
      - Reduced Postgres query time by 63% by rewriting the top ten slow SQL queries.

education:
  - institution: Oregon State University
    degree: BSc
    field: Computer Science
    start: 2014-09
    end: 2018-06

projects:
  - name: resumeforge
    url: https://github.com/shivang-jindal/resumeforge
    description: Zero-dependency resume renderer and ATS checker for Node.
    bullets:
      - Renders A4 print-ready HTML, Markdown and normalized JSON from one source file.
      - Scores ATS readiness with per-check explanations instead of one opaque number.

skills:
  - category: Languages
    items:
      - TypeScript
      - Python
      - Go
      - SQL
  - category: Infrastructure
    items:
      - Postgres
      - Redis
      - Docker
      - AWS
`;
