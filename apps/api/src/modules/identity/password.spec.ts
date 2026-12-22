import { describe, expect, it } from 'vitest';
import { type AppConfig } from '../../platform/config/app-config.js';
import { PasswordHasher } from './password-hasher.js';
import { checkPassword } from './password-policy.js';

const config = (memory: number, passes: number) =>
  ({
    get: (key: string) => ({ ARGON2_MEMORY_KIB: memory, ARGON2_PASSES: passes })[key],
  }) as unknown as AppConfig;

describe('PasswordHasher (argon2id, PHC format)', () => {
  const hasher = new PasswordHasher(config(19_456, 2));

  it('verifies the right password only', async () => {
    const hash = await hasher.hash('kettle-orbit-meadow-42');
    expect(hash).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/,
    );
    expect(await hasher.verify('kettle-orbit-meadow-42', hash)).toBe(true);
    expect(await hasher.verify('kettle-orbit-meadow-43', hash)).toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hasher.hash('same password here')).not.toBe(
      await hasher.hash('same password here'),
    );
  });

  it('verifies hashes made with other parameters and flags them for rehash', async () => {
    const stronger = new PasswordHasher(config(32_768, 3));
    const old = await hasher.hash('kettle-orbit-meadow-42');
    expect(await stronger.verify('kettle-orbit-meadow-42', old)).toBe(true);
    expect(stronger.needsRehash(old)).toBe(true);
    expect(hasher.needsRehash(old)).toBe(false);
  });

  it('rejects malformed hashes instead of throwing', async () => {
    expect(await hasher.verify('x', 'not-a-hash')).toBe(false);
    expect(await hasher.verify('x', '$argon2i$v=19$m=19456,t=2,p=1$AAAA$AAAA')).toBe(false);
  });

  it('handles non-ASCII passwords', async () => {
    const hash = await hasher.hash('كلمة سر طويلة جداً');
    expect(await hasher.verify('كلمة سر طويلة جداً', hash)).toBe(true);
  });
});

describe('checkPassword (PRD M01-F01)', () => {
  it.each([
    ['ten chars!', []],
    ['short', ['too_short']],
    ['x'.repeat(129), ['too_long']],
    ['Password123', ['password_too_common']],
    ['ILOVEYOU01', ['password_too_common']],
  ])('%j', (password, codes) => {
    expect(checkPassword(password, 'password').map((d) => d.code)).toEqual(codes);
  });

  it('counts characters, not bytes (Arabic passwords)', () => {
    expect(checkPassword('شقة جميلة', 'password')).toHaveLength(1); // 9 characters
    expect(checkPassword('شقة جميلة!', 'password')).toEqual([]);
  });

  it('refuses the name or email local part inside the password', () => {
    const context = ['Mona Adel', 'mona.adel'];
    expect(checkPassword('adel-2026-forever', 'password', context)[0]?.code).toBe(
      'password_contains_personal_info',
    );
    expect(checkPassword('kettle-orbit-meadow', 'password', context)).toEqual([]);
  });
});
