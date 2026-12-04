import { execSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';
import { KIND_CLUSTER, KUBECTL, cardByName, expectOnPath, kubectlGet, waitForCardStatus } from './test-utils';

// The operator lists ssh-over-websocket for a workspace whose access strategy carries a WebSocket URL template
// (e2e/fixtures/ssh-access-strategy.yaml, reached through ssh-template.yaml), and the UI builds the editor links from
// that field and the e2e server's CLUSTER_NAME, the Kind cluster name. The template's appType is vscode.

const RUN_ID = `e2e-ra-${Date.now()}`;
const SSH_WS = `${RUN_ID}-ssh`;
const PLAIN_WS = `${RUN_ID}-plain`;
const ALIAS = `${SSH_WS}.default.${KIND_CLUSTER}.jk8s`;
// The links open /data, where ssh-template.yaml mounts the workspace's storage.
const editorLink = (scheme: string) => `${scheme}://vscode-remote/ssh-remote+${ALIAS}/data?windowId=_blank`;

async function createFromTemplate(page: Page, template: RegExp, name: string) {
  await page.goto('/create');
  await page.getByRole('button', { name: template }).click();
  await page.getByRole('textbox', { name: /^name$/i }).fill(name);
  await page.getByRole('textbox', { name: /display name/i }).fill(name);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expectOnPath(page);
  await page.getByRole('button', { name: /all/i }).click();
  const card = cardByName(page, name);
  await expect(card).toBeVisible({ timeout: 10_000 });
  await waitForCardStatus(page, card, 'Running');
  return card;
}

test.describe('Remote access over SSH', () => {
  test.describe.configure({ mode: 'serial' });

  test.afterAll(() => {
    for (const name of [SSH_WS, PLAIN_WS]) {
      execSync(`${KUBECTL} delete workspace ${name} --ignore-not-found --wait=false`, { stdio: 'pipe' });
    }
  });

  test('a workspace on the SSH strategy lists ssh-over-websocket; its card has a button for every editor and no web Open, its menu copies the ssh command', async ({
    page,
  }) => {
    const card = await createFromTemplate(page, /select ssh template template/i, SSH_WS);
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.spec.accessStrategy.name}')).toBe('e2e-ssh');
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.spec.storage.mountPath}')).toBe('/data');
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.status.connectionTypes}')).toContain('ssh-over-websocket');
    await expect(card.getByRole('link', { name: 'Open in VS Code' })).toHaveAttribute('href', editorLink('vscode'));
    await expect(card.getByRole('link', { name: 'Open in Cursor' })).toHaveAttribute('href', editorLink('cursor'));
    await expect(card.getByRole('link', { name: 'Open in Kiro' })).toHaveAttribute('href', editorLink('kiro'));
    await expect(card.getByRole('button', { name: /^open$/i })).toHaveCount(0);

    await card.getByRole('button', { name: /more options/i }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByText('Remote access', { exact: true })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: /open in/i })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: 'Copy SSH command' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Setup instructions' })).toBeVisible();

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await menu.getByRole('menuitem', { name: 'Copy SSH command' }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByText('SSH command copied')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`ssh ${ALIAS}`);
  });

  test('the detail page has one Remote access panel: a button for every editor, the ssh command and the setup dialog', async ({ page }) => {
    await page.goto(`/workspace/${SSH_WS}`);
    await expect(page.getByRole('heading', { name: 'Remote access' })).toBeVisible();
    await expect(page.getByRole('button', { name: /open workspace/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Open in VS Code' })).toHaveAttribute('href', editorLink('vscode'));
    await expect(page.getByRole('link', { name: 'Open in Cursor' })).toHaveAttribute('href', editorLink('cursor'));
    await expect(page.getByRole('link', { name: 'Open in Kiro' })).toHaveAttribute('href', editorLink('kiro'));
    await expect(page.getByText(`ssh ${ALIAS}`)).toBeVisible();
    await page.getByRole('button', { name: 'Setup instructions' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Remote access setup' })).toBeVisible();
    await expect(dialog.getByText(`kubectl workspace ssh-config --write --context ${KIND_CLUSTER} --cluster-name ${KIND_CLUSTER}`)).toBeVisible();
    await expect(dialog.getByText(`ssh ${ALIAS}`)).toBeVisible();
    await expect(dialog.getByText(`kubectl workspace open ${SSH_WS} -n default --context ${KIND_CLUSTER} --remote-path /data`, { exact: true })).toBeVisible();
  });

  test('a browser workspace without the SSH route gets no editor buttons, a menu without the section, and no Remote access row', async ({ page }) => {
    const card = await createFromTemplate(page, /select default template/i, PLAIN_WS);
    await expect(card.getByRole('link', { name: /open in/i })).toHaveCount(0);
    await card.getByRole('button', { name: /more options/i }).click();
    await expect(page.getByRole('menu').getByText('Remote access', { exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.goto(`/workspace/${PLAIN_WS}`);
    await expect(page.getByRole('heading', { name: 'Information' })).toBeVisible();
    await expect(page.getByText('Remote access', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /open in/i })).toHaveCount(0);
  });

  // The VS Code and Kiro logo files carry element ids. Inlined, the card's editor buttons and the dialog's would repeat them.
  test('with the setup dialog open over the SSH card, no element id appears twice in the page and each logo copy finds its definition', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /all/i }).click();
    const card = cardByName(page, SSH_WS);
    await card.getByRole('button', { name: /more options/i }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: 'Setup instructions' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('link', { name: 'Open in VS Code' })).toBeVisible();
    const repeated = await page.evaluate(() => {
      const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id);
      return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    });
    expect(repeated).toEqual([]);
    // A reference whose definition is not in the page has no width. Each place holds two: its VS Code and Kiro buttons.
    for (const place of [card, dialog]) {
      const widths = await place.locator('use').evaluateAll((copies) => copies.map((copy) => copy.getBoundingClientRect().width > 0));
      expect(widths).toEqual([true, true]);
    }
  });

  test('stopping the SSH workspace clears the field, and its page has neither the panel nor a reason', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /all/i }).click();
    const card = cardByName(page, SSH_WS);
    await card.getByRole('button', { name: /^stop$/i }).click();
    await waitForCardStatus(page, card, 'Stopped');
    await expect(card.getByRole('link', { name: /open in/i })).toHaveCount(0);
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.status.connectionTypes}')).toBe('');
    await page.goto(`/workspace/${SSH_WS}`);
    await expect(page.getByRole('heading', { name: 'Information' })).toBeVisible();
    await expect(page.getByText('Remote access', { exact: true })).toHaveCount(0);
  });
});
