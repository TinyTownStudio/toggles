import { render } from "@testing-library/preact";
import { LocationProvider } from "preact-iso";
import type { ComponentChildren } from "preact";

export function renderWithLocation(ui: ComponentChildren, url: string) {
  return render(<LocationProvider url={url}>{ui}</LocationProvider>);
}
