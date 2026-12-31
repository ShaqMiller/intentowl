import { afterEach, describe, expect, it, vi } from "vitest";

const LINK = "https://buy.stripe.com/test_abc";

async function load(enabled: string | undefined) {
  vi.resetModules();
  vi.stubEnv("STRIPE_LINK_STARTER_MONTHLY", LINK);
  vi.stubEnv("CHECKOUT_ENABLED", enabled);
  return import("./checkout.ts");
}

afterEach(() => vi.unstubAllEnvs());

describe("checkout switch", () => {
  it.each([undefined, "", "false", "1"])("offers no checkout link when set to %j", async (value) => {
    const { checkout, checkoutOpen } = await load(value);
    expect(checkoutOpen).toBe(false);
    expect(checkout.starter.monthly).toBeUndefined();
  });

  it("offers the link, with the plan on it, when set to true", async () => {
    const { checkout, checkoutOpen } = await load("true");
    expect(checkoutOpen).toBe(true);
    expect(checkout.starter.monthly).toBe(`${LINK}?client_reference_id=starter-monthly`);
  });
});
