import assert from "node:assert/strict";
import test from "node:test";
import { retryUniqueNumber } from "../../src/utils/unique-number";

function uniqueError(field: string) {
  return Object.assign(new Error("unique collision"), {
    code: "P2002",
    meta: { target: [field] },
  });
}

test("unique business numbers retry a matching collision", async () => {
  let attempts = 0;
  const result = await retryUniqueNumber("requestNo", async () => {
    attempts += 1;
    if (attempts < 3) throw uniqueError("requestNo");
    return "created";
  });
  assert.equal(result, "created");
  assert.equal(attempts, 3);
});

test("unique business numbers do not hide unrelated database errors", async () => {
  await assert.rejects(
    retryUniqueNumber("requestNo", async () => {
      throw uniqueError("email");
    }),
    /unique collision/,
  );
});
