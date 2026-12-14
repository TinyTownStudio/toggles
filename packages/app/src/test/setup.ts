import { cleanup } from "@testing-library/preact";
import { afterEach, beforeEach, vi } from "vitest";
import { installMockFetch } from "./mockFetch";
import { testUser } from "./fixtures";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOut: vi.fn(),
  signInEmail: vi.fn(),
  signUpEmail: vi.fn(),
  acceptInvitation: vi.fn(),
}));

vi.mock("../lib/auth", () => ({
  authClient: {
    getSession: authMocks.getSession,
    signOut: authMocks.signOut,
    signIn: { email: authMocks.signInEmail },
    signUp: { email: authMocks.signUpEmail },
    organization: { acceptInvitation: authMocks.acceptInvitation },
  },
}));

export function mockAuthenticatedSession(): void {
  authMocks.getSession.mockResolvedValue({
    data: { user: testUser },
  });
}

let fetchCleanup: (() => void) | undefined;

beforeEach(() => {
  mockAuthenticatedSession();
  authMocks.signOut.mockResolvedValue(undefined);
  authMocks.signInEmail.mockResolvedValue({ data: { user: testUser }, error: null });
  authMocks.signUpEmail.mockResolvedValue({ data: { user: testUser }, error: null });
  authMocks.acceptInvitation.mockResolvedValue({ data: {}, error: null });

  const { cleanup } = installMockFetch();
  fetchCleanup = cleanup;
});

afterEach(() => {
  cleanup();
  fetchCleanup?.();
  vi.clearAllMocks();
});
