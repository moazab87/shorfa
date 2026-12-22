import { describe, expect, it } from 'vitest';
import { resolvePolicy } from './rate-limit.policy.js';

const defaults = { limit: 5, windowSeconds: 900 };

describe('resolvePolicy', () => {
  it('uses the defaults without an override', () => {
    expect(resolvePolicy('login', defaults, {})).toEqual(defaults);
  });

  it('applies RATE_LIMIT_<NAME>', () => {
    expect(resolvePolicy('login', defaults, { RATE_LIMIT_LOGIN: '10/60' })).toEqual({
      limit: 10,
      windowSeconds: 60,
    });
  });

  it.each(['10', '0/60', '10/0', 'ten/60', ''])(
    'fails loudly on a malformed override %j',
    (raw) => {
      expect(() => resolvePolicy('login', defaults, { RATE_LIMIT_LOGIN: raw })).toThrow(
        /RATE_LIMIT_LOGIN/,
      );
    },
  );
});
