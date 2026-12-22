import { readFileSync } from 'node:fs';
import { type ErrorDetail } from '../../platform/errors/app.exception.js';

export const PASSWORD_MIN_LENGTH = 10;
/** Upper bound so a request cannot make the server hash megabytes. */
export const PASSWORD_MAX_LENGTH = 128;

let common: Set<string> | undefined;

function commonPasswords(): Set<string> {
  // src/modules/identity and dist/modules/identity are both three levels below apps/api.
  common ??= new Set(
    readFileSync(new URL('../../../assets/common-passwords.txt', import.meta.url), 'utf8')
      .split('\n')
      .filter(Boolean),
  );
  return common;
}

/**
 * `context`: the user's name and email local part; any part of 4+ characters inside the
 * password is refused. PRD M01-F01: at least 10 characters, not a common password, no composition rules.
 * Returns field errors (empty when the password is acceptable).
 */
export function checkPassword(
  password: string,
  field: string,
  context: string[] = [],
): ErrorDetail[] {
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) {
    return [{ field, code: 'too_short', message: `At least ${PASSWORD_MIN_LENGTH} characters` }];
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return [{ field, code: 'too_long', message: `At most ${PASSWORD_MAX_LENGTH} characters` }];
  }
  const lowered = password.toLowerCase();
  if (commonPasswords().has(lowered)) {
    return [{ field, code: 'password_too_common', message: 'This password is too common' }];
  }
  const personal = context.flatMap((value) => value.toLowerCase().split(/[\s._@+-]+/));
  if (personal.some((part) => [...part].length >= 4 && lowered.includes(part))) {
    return [
      { field, code: 'password_contains_personal_info', message: 'Do not use your name or email' },
    ];
  }
  return [];
}
