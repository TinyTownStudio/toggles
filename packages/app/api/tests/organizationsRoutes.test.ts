import { applyD1Migrations, env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  getUserIdByEmail,
  grantProPlan,
  signUp,
} from "./helpers";

describe("organization routes", () => {
  let ownerCookie = "";
  let orgId = "";
  let teamId = "";

  beforeAll(async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);

    ownerCookie = await signUp("orgroutes-owner@example.com", "password1234", "Owner");
    await grantProPlan("orgroutes-owner@example.com");

    const orgRes = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { name: "Org Routes", slug: "org-routes" },
    });
    expect(orgRes.status).toBe(201);
    orgId = ((await orgRes.json()) as { id: string }).id;

    const teamRes = await apiPost(`/api/v1/organizations/${orgId}/teams`, {
      cookie: ownerCookie,
      body: { name: "Core" },
    });
    expect(teamRes.status).toBe(201);
    teamId = ((await teamRes.json()) as { id: string }).id;
  });

  it("returns 401 without a session on protected organization routes", async () => {
    const paths = [
      "/api/v1/organizations",
      `/api/v1/organizations/${orgId}/members`,
      `/api/v1/organizations/${orgId}/teams`,
    ] as const;
    for (const path of paths) {
      const res = await apiGet(path);
      expect(res.status).toBe(401);
    }
  });

  it("lists workspaces for the signed-in member", async () => {
    const res = await apiGet("/api/v1/organizations", { cookie: ownerCookie });
    expect(res.status).toBe(200);
    const orgs = (await res.json()) as { id: string; role: string }[];
    expect(orgs.some((o) => o.id === orgId && o.role === "owner")).toBe(true);
  });

  it("validates workspace creation input", async () => {
    const missingName = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { slug: "no-name" },
    });
    expect(missingName.status).toBe(400);

    const missingSlug = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { name: "No Slug" },
    });
    expect(missingSlug.status).toBe(400);

    const longName = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { name: "x".repeat(121), slug: "long-name" },
    });
    expect(longName.status).toBe(400);

    const dupSlug = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { name: "Duplicate", slug: "org-routes" },
    });
    expect(dupSlug.status).toBe(409);

    const normalized = await apiPost("/api/v1/organizations", {
      cookie: ownerCookie,
      body: { name: "Spaced", slug: "Spaced Slug!" },
    });
    expect(normalized.status).toBe(201);
    expect(((await normalized.json()) as { slug: string }).slug).toBe("spaced-slug-");
  });

  it("adds an existing platform user without creating an invitation", async () => {
    await signUp("orgroutes-existing@example.com", "password1234", "Existing");
    const res = await apiPost(`/api/v1/organizations/${orgId}/invite`, {
      cookie: ownerCookie,
      body: { email: "orgroutes-existing@example.com", role: "member" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ added: true, existing: true });

    const again = await apiPost(`/api/v1/organizations/${orgId}/invite`, {
      cookie: ownerCookie,
      body: { email: "orgroutes-existing@example.com", role: "member" },
    });
    expect(again.status).toBe(409);
  });

  it("rejects invite emails that exceed max length", async () => {
    const longLocal = "a".repeat(250);
    const res = await apiPost(`/api/v1/organizations/${orgId}/invite`, {
      cookie: ownerCookie,
      body: { email: `${longLocal}@example.com`, role: "member" },
    });
    expect(res.status).toBe(400);
  });

  it("rejects invites when the workspace owner is not on a pro plan", async () => {
    const row = await env.DB.prepare("SELECT id FROM user WHERE email = ?")
      .bind("orgroutes-owner@example.com")
      .first<{ id: string }>();
    await env.DB.prepare("DELETE FROM subscription WHERE user_id = ?").bind(row!.id).run();

    const blocked = await apiPost(`/api/v1/organizations/${orgId}/invite`, {
      cookie: ownerCookie,
      body: { email: "pro-gate@example.com", role: "member" },
    });
    expect(blocked.status).toBe(403);

    await grantProPlan("orgroutes-owner@example.com");
  });

  it("returns not found when revoking a missing invitation", async () => {
    const res = await apiDelete(`/api/v1/organizations/${orgId}/invitations/does-not-exist`, {
      cookie: ownerCookie,
    });
    expect(res.status).toBe(404);
  });

  it("returns not found when removing a missing member", async () => {
    const res = await apiDelete(`/api/v1/organizations/${orgId}/members/does-not-exist`, {
      cookie: ownerCookie,
    });
    expect(res.status).toBe(404);
  });

  it("validates member role changes", async () => {
    const badRole = await apiPatch(`/api/v1/organizations/${orgId}/members/does-not-exist`, {
      cookie: ownerCookie,
      body: { role: "superuser" },
    });
    expect(badRole.status).toBe(400);

    const membersRes = await apiGet(`/api/v1/organizations/${orgId}/members`, {
      cookie: ownerCookie,
    });
    const { members } = (await membersRes.json()) as { members: { id: string; role: string }[] };
    const ownerMember = members.find((m) => m.role === "owner");
    expect(ownerMember).toBeDefined();

    const noOp = await apiPatch(`/api/v1/organizations/${orgId}/members/${ownerMember!.id}`, {
      cookie: ownerCookie,
      body: { role: "owner" },
    });
    expect(noOp.status).toBe(200);
    expect(((await noOp.json()) as { role: string }).role).toBe("owner");

    const missing = await apiPatch(`/api/v1/organizations/${orgId}/members/does-not-exist`, {
      cookie: ownerCookie,
      body: { role: "member" },
    });
    expect(missing.status).toBe(404);
  });

  it("validates team creation and membership changes", async () => {
    const noName = await apiPost(`/api/v1/organizations/${orgId}/teams`, {
      cookie: ownerCookie,
      body: { name: "   " },
    });
    expect(noName.status).toBe(400);

    const longName = await apiPost(`/api/v1/organizations/${orgId}/teams`, {
      cookie: ownerCookie,
      body: { name: "t".repeat(121) },
    });
    expect(longName.status).toBe(400);

    const missingUser = await apiPost(`/api/v1/organizations/${orgId}/teams/${teamId}/members`, {
      cookie: ownerCookie,
      body: {},
    });
    expect(missingUser.status).toBe(400);

    const outsiderId = await getUserIdByEmail("orgroutes-existing@example.com");
    await env.DB.prepare("DELETE FROM member WHERE user_id = ? AND organization_id = ?")
      .bind(outsiderId, orgId)
      .run();

    const notMember = await apiPost(`/api/v1/organizations/${orgId}/teams/${teamId}/members`, {
      cookie: ownerCookie,
      body: { userId: outsiderId },
    });
    expect(notMember.status).toBe(400);

    await apiPost(`/api/v1/organizations/${orgId}/invite`, {
      cookie: ownerCookie,
      body: { email: "orgroutes-existing@example.com", role: "member" },
    });

    const add = await apiPost(`/api/v1/organizations/${orgId}/teams/${teamId}/members`, {
      cookie: ownerCookie,
      body: { userId: outsiderId },
    });
    expect(add.status).toBe(201);

    const dup = await apiPost(`/api/v1/organizations/${orgId}/teams/${teamId}/members`, {
      cookie: ownerCookie,
      body: { userId: outsiderId },
    });
    expect(dup.status).toBe(409);

    const teamsRes = await apiGet(`/api/v1/organizations/${orgId}/teams`, { cookie: ownerCookie });
    expect(teamsRes.status).toBe(200);
    const teams = (await teamsRes.json()) as {
      id: string;
      members: { email: string }[];
    }[];
    const core = teams.find((t) => t.id === teamId);
    expect(core?.members.some((m) => m.email === "orgroutes-existing@example.com")).toBe(true);

    const remove = await apiDelete(
      `/api/v1/organizations/${orgId}/teams/${teamId}/members/${outsiderId}`,
      { cookie: ownerCookie },
    );
    expect(remove.status).toBe(200);

    const badTeam = await apiPost(`/api/v1/organizations/${orgId}/teams/does-not-exist/members`, {
      cookie: ownerCookie,
      body: { userId: outsiderId },
    });
    expect(badTeam.status).toBe(404);

    const deleteBadTeam = await apiDelete(
      `/api/v1/organizations/${orgId}/teams/does-not-exist/members/${outsiderId}`,
      { cookie: ownerCookie },
    );
    expect(deleteBadTeam.status).toBe(404);
  });

  it("blocks members from team management endpoints", async () => {
    const inviteRes = await apiPost(`/api/v1/organizations/${orgId}/invite`, {
      cookie: ownerCookie,
      body: { email: "orgroutes-plain@example.com", role: "member" },
    });
    expect(inviteRes.status).toBe(201);
    const { invitationId } = (await inviteRes.json()) as { invitationId: string };

    const memberCookie = await signUp("orgroutes-plain@example.com", "password1234", "Plain");
    await grantProPlan("orgroutes-plain@example.com");
    await apiPost("/api/auth/organization/accept-invitation", {
      cookie: memberCookie,
      body: { invitationId },
    });

    const addBlocked = await apiPost(`/api/v1/organizations/${orgId}/teams/${teamId}/members`, {
      cookie: memberCookie,
      body: { userId: await getUserIdByEmail("orgroutes-owner@example.com") },
    });
    expect(addBlocked.status).toBe(403);

    const removeBlocked = await apiDelete(
      `/api/v1/organizations/${orgId}/teams/${teamId}/members/${await getUserIdByEmail("orgroutes-owner@example.com")}`,
      { cookie: memberCookie },
    );
    expect(removeBlocked.status).toBe(403);
  });

  it("blocks removing the last workspace owner", async () => {
    const soloCookie = await signUp("orgroutes-solo@example.com", "password1234", "Solo");
    await grantProPlan("orgroutes-solo@example.com");
    const soloOrg = await apiPost("/api/v1/organizations", {
      cookie: soloCookie,
      body: { name: "Solo Routes", slug: "solo-routes" },
    });
    const soloOrgId = ((await soloOrg.json()) as { id: string }).id;

    const membersRes = await apiGet(`/api/v1/organizations/${soloOrgId}/members`, {
      cookie: soloCookie,
    });
    const { members } = (await membersRes.json()) as { members: { id: string }[] };

    const blocked = await apiDelete(
      `/api/v1/organizations/${soloOrgId}/members/${members[0]!.id}`,
      {
        cookie: soloCookie,
      },
    );
    expect(blocked.status).toBe(400);
  });
});
