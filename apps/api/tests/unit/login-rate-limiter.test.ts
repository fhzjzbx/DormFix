import assert from "node:assert/strict";
import test from "node:test";
import { LoginRateLimiter, loginRateLimitKey } from "../../src/modules/auth/login-rate-limiter";

test("login limiter blocks a key after the configured failures", () => {
  let now = 1_000;
  const limiter = new LoginRateLimiter({
    maxAttempts: 3,
    windowMilliseconds: 60_000,
    blockMilliseconds: 120_000,
    now: () => now,
  });

  assert.equal(limiter.recordFailure("key"), 0);
  assert.equal(limiter.recordFailure("key"), 0);
  assert.equal(limiter.recordFailure("key"), 120);
  assert.equal(limiter.retryAfterSeconds("key"), 120);

  now += 120_000;
  assert.equal(limiter.retryAfterSeconds("key"), 0);
});

test("a successful login clears previous failures", () => {
  const limiter = new LoginRateLimiter({
    maxAttempts: 2,
    windowMilliseconds: 60_000,
    blockMilliseconds: 60_000,
  });
  limiter.recordFailure("key");
  limiter.recordSuccess("key");
  assert.equal(limiter.recordFailure("key"), 0);
});

test("login rate keys normalize email and include the client address", () => {
  assert.equal(
    loginRateLimitKey(" Student1@DormFix.Local ", "127.0.0.1"),
    "127.0.0.1:student1@dormfix.local",
  );
});
