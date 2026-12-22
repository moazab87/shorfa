import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../platform/config/app-config.js';

const argon2Async = promisify(argon2);

interface Argon2Params {
  memory: number;
  passes: number;
  parallelism: number;
}

const TAG_LENGTH = 32;
const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

const b64 = (buf: Buffer) => buf.toString('base64').replace(/=+$/, '');

/**
 * argon2id with Node's built-in `crypto.argon2` (no native add-on). Hashes are stored in the
 * standard PHC string format, so the parameters can be raised later and old hashes still verify
 * (and are re-hashed on the next successful sign-in).
 */
@Injectable()
export class PasswordHasher {
  private readonly params: Argon2Params;

  constructor(config: AppConfig) {
    this.params = {
      memory: config.get('ARGON2_MEMORY_KIB'),
      passes: config.get('ARGON2_PASSES'),
      parallelism: 1,
    };
  }

  async hash(password: string): Promise<string> {
    const nonce = randomBytes(16);
    const tag = await this.derive(password, nonce, this.params);
    const { memory, passes, parallelism } = this.params;
    return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${b64(nonce)}$${b64(tag)}`;
  }

  async verify(password: string, encoded: string): Promise<boolean> {
    const match = PHC.exec(encoded);
    if (!match) return false;
    const [, m, t, p, salt, hash] = match as unknown as [
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    const expected = Buffer.from(hash, 'base64');
    const actual = await this.derive(
      password,
      Buffer.from(salt, 'base64'),
      {
        memory: Number(m),
        passes: Number(t),
        parallelism: Number(p),
      },
      expected.length,
    );
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  needsRehash(encoded: string): boolean {
    const match = PHC.exec(encoded);
    if (!match) return true;
    const { memory, passes, parallelism } = this.params;
    return (
      Number(match[1]) !== memory || Number(match[2]) !== passes || Number(match[3]) !== parallelism
    );
  }

  private derive(password: string, nonce: Buffer, params: Argon2Params, tagLength = TAG_LENGTH) {
    return argon2Async('argon2id', {
      message: password,
      nonce,
      parallelism: params.parallelism,
      tagLength,
      memory: params.memory,
      passes: params.passes,
    });
  }
}
