export interface LoginRateLimitOptions {
  maxAttempts: number;
  windowMilliseconds: number;
  blockMilliseconds: number;
  now?: () => number;
}

interface AttemptState {
  attempts: number[];
  blockedUntil: number;
}

export class LoginRateLimiter {
  private readonly states = new Map<string, AttemptState>();
  private readonly now: () => number;

  constructor(private readonly options: LoginRateLimitOptions) {
    this.now = options.now ?? Date.now;
  }

  retryAfterSeconds(key: string): number {
    const now = this.now();
    const state = this.states.get(key);
    if (!state) return 0;
    this.prune(state, now);
    if (state.blockedUntil <= now) return 0;
    return Math.max(1, Math.ceil((state.blockedUntil - now) / 1000));
  }

  recordFailure(key: string): number {
    const now = this.now();
    const state = this.states.get(key) ?? { attempts: [], blockedUntil: 0 };
    this.prune(state, now);
    state.attempts.push(now);
    if (state.attempts.length >= this.options.maxAttempts) {
      state.blockedUntil = now + this.options.blockMilliseconds;
      state.attempts = [];
    }
    this.states.set(key, state);
    return this.retryAfterSeconds(key);
  }

  recordSuccess(key: string): void {
    this.states.delete(key);
  }

  private prune(state: AttemptState, now: number): void {
    const cutoff = now - this.options.windowMilliseconds;
    state.attempts = state.attempts.filter((attemptedAt) => attemptedAt > cutoff);
    if (state.blockedUntil <= now) state.blockedUntil = 0;
  }
}

export function loginRateLimitKey(email: string, ipAddress?: string): string {
  return `${ipAddress?.trim() || "unknown"}:${email.trim().toLowerCase()}`;
}
