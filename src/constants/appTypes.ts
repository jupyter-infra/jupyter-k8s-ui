// What the UI knows about a template's `spec.appType` apart from its logo, which components/icons/appTypeLogo.tsx
// holds under the same normalized key.

interface AppTypeInfo {
  // Whether the workspace answers a browser at its access URL; false hides the web Open controls.
  browserUI?: boolean;
}

// Keyed by normalized appType.
const APP_TYPES: Record<string, AppTypeInfo> = {
  // The VS Code image serves SSH only: the editor connects over the WebSocket route, and the
  // access URL answers Unauthorized to a browser.
  vscode: { browserUI: false },
};

// Lowercased with `-`, `_` and spaces stripped, so `jupyter-lab`, `jupyter_lab` and `JupyterLab` are one key.
export function normalizeAppType(appType: string): string {
  return appType.toLowerCase().replace(/[-_\s]/g, '');
}

// An app type the registry does not know is taken to serve a browser UI.
export function hasBrowserUI(appType?: string): boolean {
  const info = appType ? APP_TYPES[normalizeAppType(appType)] : undefined;
  return info?.browserUI ?? true;
}
