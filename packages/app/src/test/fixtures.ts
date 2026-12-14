import type { ApiKeyItem, DashboardResponse, Environment, Project, Toggle } from "../lib/api";

export const testUser = {
  id: "user-1",
  name: "Test User",
  email: "user@example.com",
};

export const testProject: Project = {
  id: "proj-1",
  name: "Example Project",
  userId: testUser.id,
  organizationId: null,
  teamId: null,
  createdAt: 1_700_000_000,
  updatedAt: 1_700_000_000,
};

export const testEnvironment: Environment = {
  id: "env-1",
  projectId: testProject.id,
  name: "Production",
  slug: "production",
  isDefault: true,
  createdAt: 1_700_000_000,
  updatedAt: 1_700_000_000,
};

export const testToggle: Toggle = {
  id: "toggle-1",
  key: "example-flag",
  enabled: true,
  projectId: testProject.id,
  meta: null,
  createdAt: 1_700_000_000,
  updatedAt: 1_700_000_000,
};

export const emptyDashboardResponse: DashboardResponse = {
  totalProjects: 1,
  totalFlags: 1,
  enabledFlags: 1,
  disabledFlags: 0,
  totalApiKeys: 0,
  activeApiKeys: 0,
  unusedApiKeys: 0,
  expiringApiKeys: 0,
  apiReadsThisMonth: 0,
  recentlyModified: [],
  staleFlags: [],
  flagsPerProject: [
    {
      projectId: testProject.id,
      projectName: testProject.name,
      totalFlags: 1,
      enabledFlags: 1,
    },
  ],
  plan: "free",
  limits: { projects: 3, apiReadsPerMonth: 10_000 },
  beta: {},
};

export const testApiKeys: ApiKeyItem[] = [
  {
    id: "key-1",
    name: "CI key",
    start: "tog_abc",
    createdAt: 1_700_000_000,
    updatedAt: 1_700_000_000,
    lastUsedAt: null,
    expiresAt: null,
    enabled: true,
    permissions: null,
    type: "read",
  },
];
