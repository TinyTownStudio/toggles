import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/preact";

import { Auth } from "./Auth";
import { Dashboard } from "./Dashboard";
import { Projects } from "./Projects";
import { ProjectDetail } from "./ProjectDetail";
import { ApiKeys } from "./ApiKeys";
import { renderWithLocation } from "../test/renderPage";
import { testProject } from "../test/fixtures";

describe("main UI page smoke tests", () => {
  it("renders Auth", async () => {
    renderWithLocation(<Auth />, "/auth");
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign Up" })).toBeTruthy();
  });

  it("renders Dashboard", async () => {
    renderWithLocation(<Dashboard />, "/app/dashboard");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Dashboard" })).toBeTruthy();
    });
  });

  it("renders Projects", async () => {
    renderWithLocation(<Projects />, "/app/projects");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Projects" })).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: testProject.name })).toBeTruthy();
  });

  it("renders ProjectDetail", async () => {
    renderWithLocation(<ProjectDetail id={testProject.id} />, `/app/projects/${testProject.id}`);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: testProject.name })).toBeTruthy();
    });
  });

  it("renders ApiKeys", async () => {
    renderWithLocation(<ApiKeys />, "/app/api-keys");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "API Keys" })).toBeTruthy();
    });
    expect(screen.getByText("CI key")).toBeTruthy();
  });
});
