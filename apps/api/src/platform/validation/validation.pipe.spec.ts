import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { issuesToDetails } from './validation.pipe.js';

describe('issuesToDetails', () => {
  it('maps Zod issues to field, code and message', async () => {
    const schema = z.strictObject({
      name: z.string().min(2),
      address: z.strictObject({ city: z.string() }),
    });
    const result = await schema['~standard'].validate({ name: 'a', address: {}, extra: true });
    if (!('issues' in result) || !result.issues) throw new Error('expected issues');

    const details = issuesToDetails(result.issues);
    expect(details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'name', code: 'too_small' }),
        expect.objectContaining({ field: 'address.city', code: 'invalid_type' }),
        expect.objectContaining({ code: 'unrecognized_keys' }),
      ]),
    );
  });
});
