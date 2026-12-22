import { describe, expect, it } from 'vitest';
import { en } from '../messages/en';
import { fieldErrors } from './field-errors';

describe('fieldErrors', () => {
  it('translates known codes and falls back for unknown ones', () => {
    expect(
      fieldErrors(
        [
          { field: 'password', code: 'password_too_common' },
          { field: 'password', code: 'too_short' },
          { field: 'email', code: 'something_new' },
          { code: 'no_field' },
        ],
        en,
      ),
    ).toEqual({ password: en.errors.fields.password_too_common, email: en.errors.fields.invalid });
  });
});
