/**
 * Sending, failing and retrying, against a real database.
 *
 * Needs an empty, migrated Postgres in TEST_DATABASE_URL and skips without one.
 * It writes rows, so never point it at production.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env["TEST_DATABASE_URL"];

const send = vi.fn();
vi.mock("@intentowl/core", async (original) => ({
  ...(await original<typeof import("@intentowl/core")>()),
  sendDigestEmail: send,
}));

describe.skipIf(url === undefined)("digest sending", () => {
  let runDigest: typeof import("./digest.ts").runDigest;
  let handle: ReturnType<typeof import("@intentowl/db").createDb>;
  let customerId: string;

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("LOG_LEVEL", "silent");
    ({ runDigest } = await import("./digest.ts"));
    handle = (await import("@intentowl/db")).createDb(url ?? "");
  });

  afterAll(async () => {
    await handle.pool.end();
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    send.mockReset();
    customerId = randomUUID();
    const { schema } = await import("@intentowl/db");
    await handle.db
      .insert(schema.customers)
      .values({ id: customerId, email: `${customerId}@example.com`, status: "active" });
  });

  const rows = async () =>
    (
      await handle.pool.query<{ sent_at: Date | null }>(
        "select sent_at from digests where customer_id = $1",
        [customerId],
      )
    ).rows;

  const run = (now: string, force?: boolean) =>
    runDigest({
      db: handle.db,
      customerId,
      now: new Date(now),
      ...(force === undefined ? {} : { force }),
    });

  it("retries a failed send with the same key and message, then stops", async () => {
    send.mockResolvedValueOnce({ ok: false, error: "resend is down" });
    const failed = await run("2026-03-02T07:00:00Z");
    expect(failed).toMatchObject({ sent: false, skipped: false });
    expect(await rows()).toEqual([{ sent_at: null }]);

    send.mockResolvedValue({ ok: true, id: "msg_1" });
    const retried = await run("2026-03-02T07:00:05Z");
    expect(retried).toMatchObject({ sent: true, skipped: false });
    expect(await rows()).toEqual([{ sent_at: new Date("2026-03-02T07:00:05Z") }]);

    const [first, second] = send.mock.calls.map(([options]) => options);
    expect(second.idempotencyKey).toBe(first.idempotencyKey);
    expect(second.digest).toEqual(first.digest);

    expect(await run("2026-03-02T09:00:00Z")).toMatchObject({ skipped: true });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("does not carry an unsent digest into the next day", async () => {
    send.mockResolvedValueOnce({ ok: false, error: "resend is down" });
    await run("2026-03-02T07:00:00Z");

    send.mockResolvedValue({ ok: true });
    await run("2026-03-03T07:00:00Z");

    const [first, second] = send.mock.calls.map(([options]) => options);
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
    expect((await rows()).filter((r) => r.sent_at === null)).toHaveLength(1);
  });

  it("sends a new email under a new key when forced", async () => {
    send.mockResolvedValue({ ok: true });
    await run("2026-03-02T07:00:00Z");
    await run("2026-03-02T08:00:00Z", true);

    const [first, second] = send.mock.calls.map(([options]) => options);
    expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
    expect(await rows()).toHaveLength(2);
  });
});
