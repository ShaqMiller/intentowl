/**
 * Sign up.
 *
 * Signing up is starting a trial — there is no account to create first, so
 * this page is a plan choice that hands off to a Stripe Payment Link. Stripe
 * collects the email and the card; the webhook creates the customer row.
 *
 * When the links are not configured it says so rather than rendering a button
 * that goes nowhere.
 */
import type { Metadata } from "next";

import { checkout, checkoutOpen } from "../../../src/checkout.ts";
import { PlanCards } from "../plans.tsx";

export const metadata: Metadata = {
  title: "Sign up",
};

/**
 * Rendered per request, never prerendered.
 *
 * The checkout links come from env, and a hosting platform can keep sensitive
 * variables out of the build while supplying them at runtime — which is
 * exactly what happened: this page was built with no links and shipped
 * "Opening shortly" to every visitor while the landing page, which renders per
 * request, showed the buttons correctly.
 */
export const dynamic = "force-dynamic";

export default function SignupPage() {
  const ready = Object.values(checkout).some((links) => links.monthly !== undefined);

  return (
    <main className="section signup">
      <div className="page">
        <div className="section-head center">
          <p className="eyebrow">Sign up</p>
          <h2>{checkoutOpen ? "Pick a plan. The first week is free." : "Sign-ups are paused."}</h2>
          <p className="section-sub">
            {checkoutOpen
              ? "No account to create first. Checkout takes your email and a card, then you tell me what you sell — your first digest lands the next morning."
              : "These are the plans. Join the waitlist and I will email you when they reopen."}
          </p>
        </div>

        {checkoutOpen && !ready && (
          <div className="notice signup-notice">
            <b>Checkout is opening shortly.</b> The plans below are final; the
            payment links are being switched on. Reply to any conversation you
            have already started with me and I will onboard you manually in the
            meantime.
          </div>
        )}

        <PlanCards />

        <p className="plan-note signup-login">
          Already a customer? <a href="/login">Log in</a>.
        </p>
      </div>
    </main>
  );
}
