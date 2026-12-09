import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { drizzle } from "drizzle-orm/d1";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "../db/schema";
import { createAuth } from "../lib/auth";
import { LOCAL_DEV_ORIGIN } from "../lib/appOrigin";
import * as invitationEmail from "../lib/invitationEmail";
import { apiPost, grantProPlan, signUp } from "./helpers";

const validateEventMock = vi.hoisted(() => vi.fn());

vi.mock("@polar-sh/sdk/2026-10", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@polar-sh/sdk/2026-10")>();
  return {
    ...actual,
    webhooks: {
      ...actual.webhooks,
      validateEvent: validateEventMock,
      PolarWebhookVerificationError: class PolarWebhookVerificationError extends Error {},
      PolarWebhookUnknownTypeError: class PolarWebhookUnknownTypeError extends Error {
        eventType: string | null = "unknown.test";
      },
      PolarWebhookError: class PolarWebhookError extends Error {},
    },
  };
});

describe("createAuth configuration", () => {
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeAll(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    db = drizzle(env.DB, { schema });
  });

  it("sets trustedOrigins from getAppOrigin when LOCAL=true", () => {
    const auth = createAuth(env, db);
    expect(auth.options.trustedOrigins).toContain(LOCAL_DEV_ORIGIN);
  });

  it("honors APP_ORIGIN in trustedOrigins", () => {
    const custom = {
      ...env,
      APP_ORIGIN: "https://app.example.com",
      LOCAL: "false",
    } as Cloudflare.Env;
    const auth = createAuth(custom, db);
    expect(auth.options.trustedOrigins).toContain("https://app.example.com");
  });

  it("registers the api key and organization plugins", () => {
    const auth = createAuth(env, db);
    const ids = auth.options.plugins?.map((p) => p.id) ?? [];
    expect(ids).toContain("api-key");
    expect(ids).toContain("organization");
    expect(ids).toContain("polar");
  });

  it("wires the polar plugin with checkout, portal, and webhooks", () => {
    const auth = createAuth(env, db);
    const polarPlugin = auth.options.plugins?.find((p) => p.id === "polar") as
      | { endpoints?: Record<string, unknown> }
      | undefined;
    expect(polarPlugin?.endpoints?.checkout).toBeDefined();
    expect(polarPlugin?.endpoints?.portal).toBeDefined();
    expect(polarPlugin?.endpoints?.polarWebhooks).toBeDefined();
    expect(polarPlugin?.endpoints?.meters).toBeDefined();
    expect(polarPlugin?.endpoints?.ingestion).toBeUndefined();
    const metersEndpoint = polarPlugin?.endpoints?.meters as { path?: string } | undefined;
    expect(metersEndpoint?.path).toBe("/customer/meters/list");
  });

  it("organization plugin sendInvitationEmail does not require outbound email", async () => {
    const sendSpy = vi
      .spyOn(invitationEmail, "sendWorkspaceInvitationEmail")
      .mockResolvedValue({ emailed: false });

    const ownerCookie = await signUp("authcfg-owner@example.com", "password1234", "Auth Owner");
    await grantProPlan("authcfg-owner@example.com");

    const orgRes = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { name: "Auth Plugin Org", slug: "auth-plugin-org" },
    });
    expect(orgRes.status).toBe(201);
    const orgId = ((await orgRes.json()) as { id: string }).id;

    const res = await apiPost("/api/auth/organization/invite-member", {
      cookie: ownerCookie,
      body: {
        email: "authcfg-invitee@example.com",
        role: "member",
        organizationId: orgId,
      },
    });
    expect(res.status).toBe(200);
    expect(sendSpy).toHaveBeenCalled();

    sendSpy.mockRestore();
  });

  it("swallows invitation email failures from the organization plugin", async () => {
    const sendSpy = vi
      .spyOn(invitationEmail, "sendWorkspaceInvitationEmail")
      .mockRejectedValue(new Error("smtp unavailable"));

    const ownerCookie = await signUp("authcfg-emailfail@example.com", "password1234", "Fail Owner");
    await grantProPlan("authcfg-emailfail@example.com");

    const orgRes = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { name: "Email Fail Org", slug: "email-fail-org" },
    });
    const orgId = ((await orgRes.json()) as { id: string }).id;

    const res = await apiPost("/api/auth/organization/invite-member", {
      cookie: ownerCookie,
      body: {
        email: "authcfg-fail-invite@example.com",
        role: "member",
        organizationId: orgId,
      },
    });
    expect(res.status).toBe(200);
    expect(sendSpy).toHaveBeenCalled();

    sendSpy.mockRestore();
  });
});

describe("Polar plugin webhooks wired in createAuth", () => {
  let userId = "";
  const customerId = "polar-webhook-customer-id";

  beforeAll(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    await signUp("polar-authcfg@example.com", "password1234", "Polar Auth");
    const row = await env.DB.prepare("SELECT id FROM user WHERE email = ?")
      .bind("polar-authcfg@example.com")
      .first<{ id: string }>();
    if (!row?.id) throw new Error("missing user");
    userId = row.id;
  });

  async function postPolarWebhook(event: { type: string; data: Record<string, unknown> }) {
    validateEventMock.mockResolvedValueOnce(event);
    return SELF.fetch("http://localhost/api/auth/polar/webhooks", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "webhook-id": "wh_test",
        "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
        "webhook-signature": "v1,test",
      },
      body: JSON.stringify({}),
    });
  }

  it("handles customer.created", async () => {
    const res = await postPolarWebhook({
      type: "customer.created",
      data: { id: customerId, email: "polar-authcfg@example.com" },
    });
    expect(res.status).toBe(200);
  });

  it("handles subscription.active", async () => {
    await postPolarWebhook({
      type: "customer.created",
      data: { id: customerId, email: "polar-authcfg@example.com" },
    });
    const res = await postPolarWebhook({
      type: "subscription.active",
      data: {
        customer_id: customerId,
        id: "polar-sub-authcfg",
        current_period_end: "2030-01-01T00:00:00.000Z",
        customer: { external_id: userId },
      },
    });
    expect(res.status).toBe(200);
  });

  it("handles subscription.updated, canceled, and revoked", async () => {
    const updated = await postPolarWebhook({
      type: "subscription.updated",
      data: {
        customer_id: customerId,
        product_id: env.POLAR_PRO_PRODUCT_ID,
        status: "active",
        current_period_end: "2030-01-01T00:00:00.000Z",
      },
    });
    expect(updated.status).toBe(200);

    const canceled = await postPolarWebhook({
      type: "subscription.canceled",
      data: { customer_id: customerId },
    });
    expect(canceled.status).toBe(200);

    const revoked = await postPolarWebhook({
      type: "subscription.revoked",
      data: { customer_id: customerId },
    });
    expect(revoked.status).toBe(200);
  });
});
