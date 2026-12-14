import { vi } from "vitest";
import {
  emptyDashboardResponse,
  testApiKeys,
  testEnvironment,
  testProject,
  testToggle,
} from "./fixtures";

export interface FetchRequest {
  method: string;
  pathname: string;
}

export type FetchHandler = (request: FetchRequest) => unknown | undefined;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function createDefaultFetchHandlers(): FetchHandler[] {
  return [
    ({ method, pathname }) => {
      if (method === "GET" && pathname === "/api/v1/dashboard") {
        return emptyDashboardResponse;
      }
    },
    ({ method, pathname }) => {
      if (method === "GET" && pathname === "/api/v1/projects") {
        return [testProject];
      }
    },
    ({ method, pathname }) => {
      if (method === "GET" && pathname === "/api/v1/organizations") {
        return [];
      }
    },
    ({ method, pathname }) => {
      if (method === "GET" && /^\/api\/v1\/organizations\/[^/]+\/teams$/.test(pathname)) {
        return [];
      }
    },
    ({ method, pathname }) => {
      const envMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/environments$/);
      if (method === "GET" && envMatch) {
        return [testEnvironment];
      }
    },
    ({ method, pathname }) => {
      const toggleMatch = pathname.match(/^\/api\/v1\/projects\/([^/]+)\/toggles$/);
      if (method === "GET" && toggleMatch) {
        return [testToggle];
      }
    },
    ({ method, pathname }) => {
      if (method === "GET" && pathname === "/api/v1/api-keys") {
        return testApiKeys;
      }
    },
  ];
}

export function installMockFetch(handlers: FetchHandler[] = createDefaultFetchHandlers()) {
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl, "http://example.com");
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    for (const handler of handlers) {
      const body = handler({ method, pathname });
      if (body !== undefined) {
        return jsonResponse(body);
      }
    }

    throw new Error(`Unexpected fetch ${method} ${pathname}${url.search}`);
  });

  vi.stubGlobal("fetch", mock);
  return { mock, cleanup: () => vi.unstubAllGlobals() };
}
