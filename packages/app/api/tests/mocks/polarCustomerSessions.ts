/** Test double for Polar customer portal sessions used by api/routes/portal tests. */
import { env } from "cloudflare:test";

export type CustomerSessionCreateParams = {
  customer_id?: string;
  external_customer_id?: string;
};

let lastRequest: CustomerSessionCreateParams | undefined;

export function getLastCustomerSessionRequest(): CustomerSessionCreateParams | undefined {
  return lastRequest;
}

export function resetPolarCustomerSessionMock(): void {
  lastRequest = undefined;
  env.TEST_POLAR_CUSTOMER_SESSION_JSON = "";
}

export function createCustomerSessions(_client: unknown) {
  return async (params: CustomerSessionCreateParams): Promise<Record<string, unknown>> => {
    lastRequest = params;
    const raw = env.TEST_POLAR_CUSTOMER_SESSION_JSON;
    if (!raw) {
      throw new Error("TEST_POLAR_CUSTOMER_SESSION_JSON is empty");
    }
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new Error("TEST_POLAR_CUSTOMER_SESSION_JSON is invalid JSON");
    }
  };
}
