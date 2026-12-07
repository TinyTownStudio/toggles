import { applyD1Migrations, env } from "cloudflare:test";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createCustomerSessions,
  getLastCustomerSessionRequest,
  resetPolarCustomerSessionMock,
} from "@polar-sh/sdk/2026-10/services/customer_sessions";
import { apiGet, getUserIdByEmail, grantProPlan, signUp } from "./helpers";

const PORTAL_URL = "https://billing.example.com/portal/session-test";

function setTestPolarCustomerSession(value: Record<string, unknown> | null): void {
  env.TEST_POLAR_CUSTOMER_SESSION_JSON = value ? JSON.stringify(value) : "";
}

async function setPolarCustomerId(email: string, polarCustomerId: string): Promise<void> {
  const userId = await getUserIdByEmail(email);
  await env.DB.prepare(
    `UPDATE subscription SET polar_customer_id = ?, updated_at = ? WHERE user_id = ?`,
  )
    .bind(polarCustomerId, Date.now(), userId)
    .run();
}

describe("GET /api/v1/portal", () => {
  let cookieWithBilling = "";
  let cookieWithoutPolarCustomer = "";

  beforeAll(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

    cookieWithBilling = await signUp(
      "portal-billing@example.com",
      "password1234",
      "Portal Billing",
    );
    await grantProPlan("portal-billing@example.com");
    await setPolarCustomerId("portal-billing@example.com", "polar-cust-portal-1");

    cookieWithoutPolarCustomer = await signUp(
      "portal-nocustomer@example.com",
      "password1234",
      "Portal No Customer",
    );
    await grantProPlan("portal-nocustomer@example.com");
  });

  beforeEach(() => {
    resetPolarCustomerSessionMock();
  });

  it("returns 401 without a session", async () => {
    const res = await apiGet("/api/v1/portal");
    expect(res.status).toBe(401);
    expect(((await res.json()) as { error: string }).error).toBe("Unauthorized");
  });

  it("returns 404 when the user has no polarCustomerId", async () => {
    const res = await apiGet("/api/v1/portal", { cookie: cookieWithoutPolarCustomer });
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: string }).error).toBe("No billing account found");
  });

  it("returns a Polar customer portal URL for users with polarCustomerId", async () => {
    setTestPolarCustomerSession({ customer_portal_url: PORTAL_URL });

    const res = await apiGet("/api/v1/portal", { cookie: cookieWithBilling });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: PORTAL_URL });
    expect(getLastCustomerSessionRequest()).toEqual({ customer_id: "polar-cust-portal-1" });
  });

  it("polar customer session test double reads binding-backed fixtures", async () => {
    setTestPolarCustomerSession({ customer_portal_url: "https://billing.example.com/fixture" });

    const session = await createCustomerSessions(null)({ customer_id: "cust_fixture" });
    expect(session.customer_portal_url).toBe("https://billing.example.com/fixture");
    expect(getLastCustomerSessionRequest()).toEqual({ customer_id: "cust_fixture" });
  });
});
