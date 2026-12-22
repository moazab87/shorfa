import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { type Redis } from 'ioredis';
import { AppConfig } from '../../platform/config/app-config.js';
import { InjectRedis } from '../../platform/redis/redis.module.js';
import { hashToken } from './tokens.js';

export interface Session {
  /** SHA-256 of the session ID: the Redis key. The raw ID only ever lives in the cookie. */
  id: string;
  userId: string;
  csrfToken: string;
  createdAt: number;
  lastSeenAt: number;
}

const sessionKey = (id: string) => `sess:${id}`;
const userKey = (userId: string) => `user_sess:${userId}`;
/** Refresh the idle timer at most once a minute per session. */
const TOUCH_INTERVAL_MS = 60_000;

/** Opaque server-side sessions in Redis (D01.e, architecture §12). */
@Injectable()
export class SessionStore {
  private readonly idleMs: number;
  private readonly absoluteMs: number;

  constructor(
    @InjectRedis() private readonly redis: Redis,
    config: AppConfig,
  ) {
    this.idleMs = config.get('SESSION_IDLE_TIMEOUT_SECONDS') * 1000;
    this.absoluteMs = config.get('SESSION_ABSOLUTE_TIMEOUT_SECONDS') * 1000;
  }

  get absoluteTimeoutMs(): number {
    return this.absoluteMs;
  }

  async create(userId: string, now = Date.now()): Promise<{ sid: string; session: Session }> {
    const sid = randomBytes(32).toString('base64url');
    const session: Session = {
      id: hashToken(sid),
      userId,
      csrfToken: randomBytes(32).toString('base64url'),
      createdAt: now,
      lastSeenAt: now,
    };
    await this.redis
      .multi()
      .hset(sessionKey(session.id), {
        userId,
        csrfToken: session.csrfToken,
        createdAt: now,
        lastSeenAt: now,
      })
      .pexpire(sessionKey(session.id), Math.min(this.idleMs, this.absoluteMs))
      .sadd(userKey(userId), session.id)
      .pexpire(userKey(userId), this.absoluteMs)
      .exec();
    return { sid, session };
  }

  /** Loads the session for a cookie value, enforcing idle and absolute timeouts. */
  async resolve(sid: string, now = Date.now()): Promise<Session | null> {
    const id = hashToken(sid);
    const raw = await this.redis.hgetall(sessionKey(id));
    if (!raw.userId || !raw.csrfToken) return null;
    const session: Session = {
      id,
      userId: raw.userId,
      csrfToken: raw.csrfToken,
      createdAt: Number(raw.createdAt),
      lastSeenAt: Number(raw.lastSeenAt),
    };
    const absoluteLeft = session.createdAt + this.absoluteMs - now;
    if (now - session.lastSeenAt > this.idleMs || absoluteLeft <= 0) {
      await this.revoke(session.id, session.userId);
      return null;
    }
    if (now - session.lastSeenAt >= TOUCH_INTERVAL_MS) {
      await this.redis
        .multi()
        .hset(sessionKey(id), 'lastSeenAt', now)
        .pexpire(sessionKey(id), Math.min(this.idleMs, absoluteLeft))
        .exec();
      session.lastSeenAt = now;
    }
    return session;
  }

  async revoke(id: string, userId: string): Promise<void> {
    await this.redis.multi().del(sessionKey(id)).srem(userKey(userId), id).exec();
  }

  /** Deletes every session of the user (optionally keeping one); returns how many were removed. */
  async revokeAll(userId: string, keepId?: string): Promise<number> {
    const ids = (await this.redis.smembers(userKey(userId))).filter((id) => id !== keepId);
    if (ids.length === 0) return 0;
    const removed = await this.redis.del(...ids.map(sessionKey));
    await this.redis.srem(userKey(userId), ...ids);
    return removed;
  }
}
