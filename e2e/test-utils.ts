import { execSync } from 'node:child_process';
import { expect, type Locator, type Page } from '@playwright/test';

// The e2e Kind cluster, addressed through its kubectl context, so a spec can never target
// another context by accident.
// The default matches E2E_KIND_CLUSTER in the Makefile.
export const KIND_CLUSTER = process.env.E2E_KIND_CLUSTER || 'jupyter-k8s-ui-e2e';
export const KIND_NODE = `${KIND_CLUSTER}-control-plane`;
export const KUBE_CONTEXT = `kind-${KIND_CLUSTER}`;
export const KUBECTL = `kubectl --context ${KUBE_CONTEXT}`;

export function kubectlGet(resource: string, jsonpath: string): string {
  return execSync(`${KUBECTL} get ${resource} -o jsonpath='${jsonpath}'`, { stdio: 'pipe' }).toString();
}

// Advertise fake extended-resource capacity on a Kind node by patching node status (the
// documented mechanism, no device plugin needed:
// https://kubernetes.io/docs/tasks/administer-cluster/extended-resource-node/).
// Scheduling is then real, so workspaces requesting the resource reach Running while the
// container never touches a device.
export function advertiseNodeCapacity(kubectl: string, node: string, resources: Record<string, string>): void {
  const patch = JSON.stringify(Object.entries(resources).map(([key, value]) => ({ op: 'add', path: `/status/capacity/${key.replace(/\//g, '~1')}`, value })));
  execSync(`${kubectl} patch node ${node} --subresource=status --type=json -p='${patch}'`, { stdio: 'pipe' });
}

export function withdrawNodeCapacity(kubectl: string, node: string, keys: string[]): void {
  const patch = JSON.stringify(keys.map((key) => ({ op: 'remove', path: `/status/capacity/${key.replace(/\//g, '~1')}` })));
  try {
    execSync(`${kubectl} patch node ${node} --subresource=status --type=json -p='${patch}'`, { stdio: 'pipe' });
  } catch {
    // Best-effort: leftover fake capacity is harmless and re-advertised next run.
  }
}

// Shared E2E helpers. NOT a .spec file, so Playwright won't collect it as a test.

/** Escape a string for safe embedding in a RegExp. */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a full-URL pattern that matches when the URL's path is exactly `path`, tolerating
 * an optional trailing query string. `toHaveURL` matches against the ENTIRE URL (scheme +
 * host + path + query), so a bare `/\/create$/` fails once NamespaceContext canonicalizes
 * `?namespace=` onto the URL — hence the optional `(\?.*)?` tail. Anchored at end only
 * (the host prefix varies).
 */
function pathPattern(path: string): RegExp {
  return new RegExp(`${escapeRegex(path)}(\\?.*)?$`);
}

/**
 * Assert the page is on `path` (default `/`, the workspace list), tolerating the
 * `?namespace=` param the app canonicalizes onto the URL. Pass `namespace` to also assert
 * the active namespace in the URL — the single place E2E encodes "we're on the list page,
 * scoped to ns X".
 *
 *   await expectOnPath(page);                              // on the list (any namespace)
 *   await expectOnPath(page, { namespace: 'e2e-team-b' }); // on the list, scoped to team-b
 *   await expectOnPath(page, { path: '/create' });         // on the create page
 */
export async function expectOnPath(page: Page, opts: { path?: string; namespace?: string; timeout?: number } = {}): Promise<void> {
  const { path = '/', namespace, timeout = 10_000 } = opts;
  await expect(page).toHaveURL(pathPattern(path), { timeout });
  if (namespace !== undefined) {
    // The canonicalized `?namespace=<ns>` param (order-independent within the query).
    await expect(page).toHaveURL(new RegExp(`[?&]namespace=${escapeRegex(namespace)}(&|$)`), { timeout });
  }
}

/** The workspace card for `name`; the card's aria-label carries the name. */
export function cardByName(page: Page, name: string): Locator {
  return page.getByLabel(new RegExp(`${name}.*workspace`, 'i'));
}

/**
 * Click Refresh until the card shows `text`. The list polls every 3 s while a card is transitioning and
 * every 60 s otherwise; the Refresh click mirrors what a user waiting on a card does at either rate.
 * The status is matched exactly: a substring match would also hit the card's description when
 * the resource name ends in the status word, and the strict-mode error that raises is swallowed
 * by the catch below, so the poll would never go truthy.
 */
export async function waitForCardStatus(page: Page, card: Locator, text: string) {
  await expect
    .poll(
      async () => {
        await page.getByRole('button', { name: /refresh/i }).click();
        return card
          .getByText(text, { exact: true })
          .isVisible()
          .catch(() => false);
      },
      { timeout: 30_000, intervals: [2_000] },
    )
    .toBeTruthy();
}

/**
 * Click Refresh until the card is gone. Deletion is finalized asynchronously (the CR lists
 * with a deletionTimestamp until the operator's finalizer runs), so the card can linger.
 */
export async function waitForCardGone(page: Page, card: Locator) {
  await expect
    .poll(
      async () => {
        await page.getByRole('button', { name: /refresh/i }).click();
        return card.isVisible().catch(() => false);
      },
      { timeout: 30_000, intervals: [2_000] },
    )
    .toBeFalsy();
}

export async function waitForCardStatusByName(page: Page, name: string, text: string) {
  await waitForCardStatus(page, cardByName(page, name), text);
}

// --- Advanced (Monaco YAML) editor ---

/**
 * Replace the Monaco editor's contents. Monaco owns the DOM, so `fill()` won't work; this
 * goes through Monaco's model API, then waits briefly for the language worker to catch up.
 */
export async function setEditorYaml(page: Page, yaml: string) {
  // Set the buffer via Monaco's own model API rather than simulated keystrokes:
  // focus()+Ctrl+A+type proved unreliable headless (the select-all didn't catch, so
  // the original scaffold got submitted unchanged). Driving the model is deterministic.
  // Wait for window.monaco + a model to exist first (set on editor mount, may lag the
  // textarea being attached), then setValue — which fires onDidChangeModelContent so
  // React's onChange runs.
  await page.waitForFunction(
    () => {
      const w = window as unknown as { monaco?: { editor: { getModels(): unknown[] } } };
      return (w.monaco?.editor.getModels().length ?? 0) > 0;
    },
    undefined,
    { timeout: 10_000 },
  );
  await page.evaluate((text) => {
    const w = window as unknown as { monaco?: { editor: { getModels(): Array<{ setValue(v: string): void }> } } };
    w.monaco!.editor.getModels()[0].setValue(text);
  }, yaml);
  await page.waitForTimeout(500);
}

/** Read the editor buffer via Monaco's model API (the reliable full-content source). */
export async function getEditorYaml(page: Page): Promise<string> {
  return page.evaluate(() => {
    const w = window as unknown as { monaco?: { editor: { getModels(): Array<{ getValue(): string }> } } };
    return w.monaco?.editor.getModels()[0]?.getValue() ?? '';
  });
}

/**
 * Wait for the Monaco editor to be mounted and interactive. We key off the editor's
 * hidden <textarea> being ATTACHED (not "visible" — Monaco's `.view-lines` is
 * `aria-hidden` with zero measured size until content paints, so a visibility wait
 * flakes). The textarea is the real input target the other helpers focus.
 */
export async function waitForEditor(page: Page) {
  // The edit route (`/workspace/:name/edit`) now DEFAULTS to the simple slider editor;
  // the Monaco editor is reached via the Advanced box's "YAML editor" button. If Monaco
  // isn't already mounted (create path, where openAdvancedCreate flipped the toggle), wait
  // for that button to appear and click it. Racing the button against the textarea handles
  // both entry points without a fixed sleep.
  const textarea = page.locator('.monaco-editor textarea').first();
  const yamlBtn = page.getByRole('button', { name: /^yaml editor$/i });
  const appeared = await Promise.race([
    textarea
      .waitFor({ state: 'attached', timeout: 20_000 })
      .then(() => 'editor')
      .catch(() => null),
    yamlBtn
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => 'button')
      .catch(() => null),
  ]);
  if (appeared === 'button') {
    await yamlBtn.click();
  }
  await textarea.waitFor({ state: 'attached', timeout: 20_000 });
}

/**
 * Open the advanced create editor. There is no `/create-advanced` route anymore — the
 * YAML editor is an inline toggle on the `/create` page (the simple form and the editor
 * share the Name/Display name fields above them). Navigate to /create and flip the toggle.
 */
export async function openAdvancedCreate(page: Page) {
  await page.goto('/create');
  await page.getByRole('button', { name: /^yaml editor$/i }).click();
  await waitForEditor(page);
}

/**
 * Ensure the template dropdown holds `name`. On `/create` the flagged-default template is
 * auto-selected in the simple form and carries into the YAML editor, so the
 * combobox may already hold it — selecting from the option list would then find nothing.
 * Only pick from the list when the value isn't already set.
 */
export async function ensureTemplateSelected(page: Page, name: string) {
  const combobox = page.getByRole('combobox', { name: /template/i });
  if ((await combobox.inputValue()) === name) return;
  await combobox.fill(name);
  await page.getByRole('option', { name }).click();
}
