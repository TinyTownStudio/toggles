import { render } from "@testing-library/preact";
import { LocationProvider } from "preact-iso";
import type { ComponentChildren } from "preact";

export function renderWithLocation(ui: ComponentChildren, url: string) {
  window.history.replaceState({}, "", url);
  return render(<LocationProvider>{ui}</LocationProvider>);
}
