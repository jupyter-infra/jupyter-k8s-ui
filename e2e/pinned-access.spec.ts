import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import {
  KUBE_CONTEXT,
  expectOnPath,
  kubectlGet,
  waitForCardStatusByName,
  openAdvancedCreate,
  ensureTemplateSelected,
  setEditorYaml,
  getEditorYaml,
  waitForEditor,
} from './test-utils';

// Templates that pin a workspace's sharing types (allowCustomAccessType /
// allowCustomOwnershipType: false), end to end against the operator that enforces them:
//   - simple create: switching between pinned and free templates locks, unlocks and resets
//     the access toggle, and the submitted value is the pin even after a manual choice;
//   - simple edit: a template pinned after the workspace was created conforms it on load;
//   - YAML editor: the template summary shows the sharing rules, the create scaffold marks
//     a pinned line, and setting another value warns before the dry-run rejects it.
// Fixtures: access-private-template (both pinned to OwnerOnly), access-public-template
// (access pinned to Public), alt-template (free), access-drift-template (free, pinned
// mid-test with kubectl patch and restored afterward).

const RUN_ID = `e2e-access-${Date.now()}`;
const CREATE_WS = `${RUN_ID}-create`;
const DRIFT_WS = `${RUN_ID}-drift`;
const CONTEXT = KUBE_CONTEXT;
const DRIFT_TEMPLATE = 'access-drift-template';
const E2E_USER = 'system:serviceaccount:default:e2e-test';

const card = (page: Page, displayName: string) => page.getByRole('button', { name: new RegExp(`select ${displayName} template`, 'i') });
const publicToggle = (page: Page) => page.getByRole('button', { name: /^public$/i });
const privateToggle = (page: Page) => page.getByRole('button', { name: /^private$/i });
const pinnedHint = (page: Page) => page.getByText(/template creates (private|public) workspaces\.$/i);

// Merge-patch the drift template's access policy. `pinned: null` removes the field (free).
function patchDriftTemplate(defaultAccessType: 'Public' | 'OwnerOnly', pinned: false | null) {
  const patch = { spec: { defaultAccessType, allowCustomAccessType: pinned } };
  execFileSync(
    'kubectl',
    ['--context', CONTEXT, 'patch', 'workspacetemplate', DRIFT_TEMPLATE, '-n', 'default', '--type', 'merge', '-p', JSON.stringify(patch)],
    {
      stdio: 'pipe',
    },
  );
}

// The operator lets only the owner delete an OwnerOnly workspace, so delete as the e2e
// identity that created it.
function deleteWorkspace(name: string) {
  execFileSync('kubectl', ['--context', CONTEXT, '--as', E2E_USER, 'delete', 'workspace', name, '-n', 'default', '--ignore-not-found', '--wait=false'], {
    stdio: 'pipe',
  });
}

async function fillIdentity(page: Page, name: string) {
  await page.getByRole('textbox', { name: /^name$/i }).fill(name);
  await page.getByRole('textbox', { name: /display name/i }).fill(name);
}

test.describe('Templates that pin the access type', () => {
  test.describe.configure({ mode: 'serial' });

  // Each in its own fixture-less hook, so one failing can't skip the other.
  test.afterAll(() => {
    deleteWorkspace(CREATE_WS);
    deleteWorkspace(DRIFT_WS);
  });
  test.afterAll(() => patchDriftTemplate('Public', null));

  test('create: pinned cards are labeled, and switching templates locks, moves and unlocks the toggle', async ({ page }) => {
    await page.goto('/create');

    // Only pinned cards say what their workspaces are.
    await expect(card(page, 'Private Only').getByText('Private workspaces', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(card(page, 'Public Only').getByText('Public workspaces', { exact: true })).toBeVisible();
    await expect(card(page, 'Alt Template').getByText(/workspaces$/)).toHaveCount(0);

    // Pinned private: the toggle is locked on Private, with the hint naming the template.
    await card(page, 'Private Only').click();
    await expect(privateToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(privateToggle(page)).toBeDisabled();
    await expect(publicToggle(page)).toBeDisabled();
    await expect(page.getByText('The Private Only template creates private workspaces.', { exact: true })).toBeVisible();

    // Private -> public pinned template: the toggle moves to Public and stays locked.
    await card(page, 'Public Only').click();
    await expect(publicToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(publicToggle(page)).toBeDisabled();
    await expect(page.getByText('The Public Only template creates public workspaces.', { exact: true })).toBeVisible();

    // Hovering the lock icon or the locked toggle explains the lock.
    const lockedTip = 'This template locks access. Use the YAML editor to change this setting.';
    const lockedTargets = page.getByLabel(lockedTip, { exact: true });
    // Only the lock's tooltip: the card just clicked shows its description tooltip while hovered.
    const lockTooltip = page.getByRole('tooltip').filter({ hasText: lockedTip });
    await expect(lockedTargets).toHaveCount(2);
    for (const i of [0, 1]) {
      await lockedTargets.nth(i).hover();
      await expect(lockTooltip).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(lockTooltip).toHaveCount(0);
    }

    // Locked -> unlocked: the toggle frees up at the free template's default, the hint goes.
    await card(page, 'Alt Template').click();
    await expect(publicToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(publicToggle(page)).toBeEnabled();
    await expect(privateToggle(page)).toBeEnabled();
    await expect(pinnedHint(page)).toHaveCount(0);
  });

  test('create: unlocked -> locked overrides a manual choice, and the operator admits the pinned value', async ({ page }) => {
    await page.goto('/create');
    await fillIdentity(page, CREATE_WS);

    // Choose Private on the free template, then switch to the card pinned to Public.
    await card(page, 'Alt Template').click();
    await privateToggle(page).click();
    await expect(privateToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await card(page, 'Public Only').click();
    await expect(publicToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(privateToggle(page)).toBeDisabled();

    await page.getByRole('button', { name: /create workspace/i }).click();
    await expectOnPath(page);
    expect(kubectlGet(`workspace ${CREATE_WS} -n default`, '{.spec.accessType}')).toBe('Public');
  });

  test('YAML create: the template summary shows the sharing rules and the scaffold marks a pinned line', async ({ page }) => {
    await openAdvancedCreate(page);

    // A free template: both sharing types are defaults.
    await ensureTemplateSelected(page, 'alt-template');
    await expect(page.getByText('Sharing', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Public (default)', { exact: true })).toHaveCount(2);

    // A template pinning both: both are fixed, and the scaffold says so.
    await ensureTemplateSelected(page, 'access-private-template');
    await expect(page.getByText('OwnerOnly (fixed)', { exact: true })).toHaveCount(2);
    await expect.poll(() => getEditorYaml(page), { timeout: 10_000 }).toContain('# accessType: OwnerOnly  # fixed by the template');
    expect(await getEditorYaml(page)).toContain('# ownershipType: OwnerOnly  # fixed by the template');
  });

  test('YAML create: setting another access type warns, and the dry-run rejects it for the same reason', async ({ page }) => {
    await openAdvancedCreate(page);
    await ensureTemplateSelected(page, 'access-private-template');
    await fillIdentity(page, `${RUN_ID}-yaml`);
    const warning = page.getByText(/fixes accessType to OwnerOnly/);

    await setEditorYaml(page, 'desiredStatus: Stopped\naccessType: Public\n');
    await expect(warning).toBeVisible();
    await page.getByRole('button', { name: /^validate$/i }).click();
    await expect(page.getByText(/pinned to OwnerOnly/).first()).toBeVisible({ timeout: 15_000 });

    // Leaving the field out is fine: the operator fills it from the template.
    await setEditorYaml(page, 'desiredStatus: Stopped\n');
    await expect(warning).toHaveCount(0);
    await page.getByRole('button', { name: /^validate$/i }).click();
    await expect(page.getByText(/validation passed/i)).toBeVisible({ timeout: 15_000 });
  });

  test('edit: a template pinned after creation conforms the workspace, in the form and the YAML editor', async ({ page }) => {
    // Create a Public, Stopped workspace under the still-free drift template.
    await openAdvancedCreate(page);
    await ensureTemplateSelected(page, DRIFT_TEMPLATE);
    await fillIdentity(page, DRIFT_WS);
    await setEditorYaml(page, 'desiredStatus: Stopped\naccessType: Public\n');
    await page.getByRole('button', { name: /create workspace/i }).click();
    await expectOnPath(page);
    await page.getByRole('button', { name: /all/i }).click();
    await waitForCardStatusByName(page, DRIFT_WS, 'Stopped');

    // Pin the template to OwnerOnly: the stored Public now breaks it.
    patchDriftTemplate('OwnerOnly', false);

    // YAML editor: the stored accessType draws the pin warning.
    await page.goto(`/workspace/${DRIFT_WS}/edit`);
    await waitForEditor(page);
    await expect(page.getByText(/fixes accessType to OwnerOnly/)).toBeVisible({ timeout: 10_000 });

    // Simple editor: conform-on-load sets Private, discloses it, and locks the toggle.
    await page.goto(`/workspace/${DRIFT_WS}/edit`);
    await expect(page.getByRole('heading', { name: /edit workspace/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/adjusted to fit its template/i)).toBeVisible();
    await expect(page.getByText(/access changed from public to private/i)).toBeVisible();
    await expect(privateToggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(privateToggle(page)).toBeDisabled();

    // Save sends the conformed value or the operator rejects it; landing on '/' proves it admitted.
    await page.getByRole('button', { name: /save changes/i }).click();
    await expectOnPath(page);
    expect(kubectlGet(`workspace ${DRIFT_WS} -n default`, '{.spec.accessType}')).toBe('OwnerOnly');
  });
});
