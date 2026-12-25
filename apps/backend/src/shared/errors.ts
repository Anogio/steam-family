export class NotFoundError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ConflictError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class InvalidInputError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Something this application depends on is not answering. */
export class UnavailableError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Database drivers put bound values in error details, so only the message is safe to log. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'Unknown error';
  const root = error.cause instanceof Error ? error.cause : error;
  // Connection failures carry a code but often an empty message.
  const code = 'code' in root && typeof root.code === 'string' ? ` (${root.code})` : '';
  return `${root.name}${code}: ${root.message.split('\n')[0]}`;
}
