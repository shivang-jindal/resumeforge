/**
 * An error caused by how the CLI was invoked (bad flag, bad value, missing
 * input file). The CLI reports it and exits with code 2.
 */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}
