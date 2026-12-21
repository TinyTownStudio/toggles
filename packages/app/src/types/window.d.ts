export {};

declare global {
  interface Window {
    basecoat?: {
      initAll: (options?: { force?: boolean }) => void;
      start: () => void;
      refresh: (element: Element) => void;
    };
  }
}
