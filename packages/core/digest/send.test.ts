import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { sendDigestEmail } from "./index.ts";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("sendDigestEmail", () => {
  it("passes the idempotency key to Resend", async () => {
    let key: string | null = null;
    server.use(
      http.post("https://api.resend.com/emails", ({ request }) => {
        key = request.headers.get("Idempotency-Key");
        return HttpResponse.json({ id: "msg_1" });
      }),
    );

    const result = await sendDigestEmail({
      apiKey: "re_test",
      from: "a@example.com",
      to: "b@example.com",
      digest: { subject: "s", html: "<p>h</p>", text: "t", leadCount: 0 },
      idempotencyKey: "digest/abc",
    });

    expect(result).toEqual({ ok: true, id: "msg_1" });
    expect(key).toBe("digest/abc");
  });
});
