/**
 * Log paths that must never be written in clear (NFR-04, PRD M01-F04.AC3).
 * pino's redaction syntax: https://getpino.io/#/docs/redaction
 */
export const REDACTED_LOG_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
  '*.csrfToken',
  '*.email',
  '*.newEmail',
  '*.phone',
  '*.secret',
  '*.accessKeyId',
  '*.secretAccessKey',
];
