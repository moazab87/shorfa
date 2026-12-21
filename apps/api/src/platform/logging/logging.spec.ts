import { pino } from 'pino';
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { REDACTED_LOG_PATHS } from './redaction.js';
import { resolveRequestId } from './request-id.js';

function capture() {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _enc, done) {
      lines.push(chunk.toString());
      done();
    },
  });
  const logger = pino({ redact: { paths: REDACTED_LOG_PATHS, censor: '[REDACTED]' } }, stream);
  return { logger, output: () => lines.join('') };
}

describe('log redaction', () => {
  it('never writes credentials, cookies or tokens', () => {
    const { logger, output } = capture();
    logger.info({
      req: {
        headers: { authorization: 'Bearer abc123', cookie: 'sid=s3cr3t', 'x-csrf-token': 'csrf1' },
      },
      res: { headers: { 'set-cookie': 'sid=s3cr3t' } },
      body: { password: 'hunter2hunter2', token: 'reset-token-xyz' },
    });
    const text = output();
    for (const secret of ['abc123', 's3cr3t', 'csrf1', 'hunter2hunter2', 'reset-token-xyz']) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('[REDACTED]');
  });
});

describe('resolveRequestId', () => {
  it('keeps a well-formed incoming ID', () => {
    expect(resolveRequestId('web-1234abcd')).toBe('web-1234abcd');
  });

  it.each([undefined, 'short', 'has spaces in it', 'x'.repeat(65), '<script>alert(1)</script>'])(
    'replaces a missing or unsafe ID (%s) with a UUID',
    (incoming) => {
      expect(resolveRequestId(incoming)).toMatch(/^[0-9a-f-]{36}$/);
    },
  );
});
