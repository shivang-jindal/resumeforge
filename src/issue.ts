/** A single finding produced by normalization or validation. */
export interface Issue {
  severity: "error" | "warning";
  /** Stable machine-readable identifier, e.g. "invalid-date". */
  code: string;
  /** Location in the resume, e.g. "experience[0].start". */
  path: string;
  message: string;
}

export function issue(
  severity: Issue["severity"],
  code: string,
  path: string,
  message: string,
): Issue {
  return { severity, code, path, message };
}

export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((item) => item.severity === "error");
}

export function countBySeverity(issues: readonly Issue[]): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const item of issues) {
    if (item.severity === "error") errors += 1;
    else warnings += 1;
  }
  return { errors, warnings };
}
