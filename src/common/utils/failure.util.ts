import { HttpException, InternalServerErrorException, Logger } from '@nestjs/common';

const REDACTIONS: Array<[RegExp, string]> = [
  // JSON Web Tokens (header.payload[.signature]); also matches unsigned/partial tokens.
  [/eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}(?:\.[A-Za-z0-9_-]*)?/g, '[redacted-token]'],
  // Authorization header values.
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 [redacted]'],
  // PEM key blocks.
  [
    /-----BEGIN [A-Z ]*(?:PRIVATE KEY|PUBLIC KEY)-----[\s\S]*?-----END [A-Z ]*(?:PRIVATE KEY|PUBLIC KEY)-----/g,
    '[redacted-key]',
  ],
  // key=value / "key":"value" pairs that carry credentials.
  [
    /(["']?\b(?:password|passwd|secret|client_secret|refresh_?token|access_?token|id_?token|api_?key|authorization)\b["']?\s*[:=]\s*)(["']?)[^\s"',;&}]+\2/gi,
    '$1[redacted]',
  ],
];

/** Remove credentials (JWTs, bearer values, private keys, password/secret pairs) from text before logging. */
export function redact(text: string): string {
  let out = text;
  for (const [pattern, replacement] of REDACTIONS) out = out.replace(pattern, replacement);
  return out;
}

/** A one-line, redacted description of an error: safe for server-side logs. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return redact(`${error.name}: ${error.message}`);
  return redact(String(error));
}

/**
 * Contract for failures raised by application-provided components (policies, ability factories,
 * resource loaders and resolvers, user resolvers, strategies):
 *
 *  - an HttpException keeps its status and body (the application chose them);
 *  - anything else is logged server-side (redacted, with the stack) and answered with a generic
 *    500. It is never a 403/401 (an infrastructure failure is not an authorization decision) and
 *    never a success. The cause is not sent to the client.
 */
export function failClosed(logger: Logger, where: string, error: unknown): never {
  if (error instanceof HttpException) throw error;
  logger.error(
    `${where} failed: ${describeError(error)}`,
    error instanceof Error && error.stack ? redact(error.stack) : undefined,
  );
  throw new InternalServerErrorException();
}
