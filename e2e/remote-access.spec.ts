import { execSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';
import { KIND_CLUSTER, KUBECTL, cardByName, expectOnPath, kubectlGet, waitForCardStatus } from './test-utils';

// The open controls end to end: the operator lists ssh-over-websocket in status.connectionTypes for a workspace
// whose access strategy carries a WebSocket URL template (e2e/fixtures/ssh-access-strategy.yaml, reached through
// ssh-template.yaml), and the UI builds the editor links from that field and the e2e server's CLUSTER_NAME, the Kind
// cluster name. The template's appType is vscode, whose workspaces serve no browser UI, so the card's primary action
// is the editor link; the other editors, the copy and the setup live in the card's menu.

const RUN_ID = `e2e-ra-${Date.now()}`;
const SSH_WS = `${RUN_ID}-ssh`;
const PLAIN_WS = `${RUN_ID}-plain`;
const ALIAS = `${SSH_WS}.default.${KIND_CLUSTER}.jk8s`;
const editorLink = (scheme: string) => `${scheme}://vscode-remote/ssh-remote+${ALIAS}/home/jovyan?windowId=_blank`;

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

  test('a workspace on the SSH strategy lists ssh-over-websocket; its card opens in VS Code and its menu holds the other editors, no web Open', async ({
    page,
  }) => {
    const card = await createFromTemplate(page, /select ssh template template/i, SSH_WS);
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.spec.accessStrategy.name}')).toBe('e2e-ssh');
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.status.connectionTypes}')).toContain('ssh-over-websocket');
    await expect(card.getByRole('link', { name: 'Open in VS Code' })).toHaveAttribute('href', editorLink('vscode'));
    await expect(card.getByRole('button', { name: /^open$/i })).toHaveCount(0);

    await card.getByRole('button', { name: /more options/i }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByText('Remote access')).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Open in Cursor' })).toHaveAttribute('href', editorLink('cursor'));
    await expect(menu.getByRole('menuitem', { name: 'Open in Kiro' })).toHaveAttribute('href', editorLink('kiro'));
    await expect(menu.getByRole('menuitem', { name: 'Open in VS Code' })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: 'Copy SSH command' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Set up remote access…' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
  });

  test('the detail page header carries the primary; the row links every editor, copies the command and opens the setup dialog', async ({ page }) => {
    await page.goto(`/workspace/${SSH_WS}`);
    await expect(page.getByText('Remote access', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /open workspace/i })).toHaveCount(0);
    const vscodeLinks = page.getByRole('link', { name: 'Open in VS Code' });
    await expect(vscodeLinks).toHaveCount(2);
    await expect(vscodeLinks.first()).toHaveAttribute('href', editorLink('vscode'));
    await expect(page.getByRole('link', { name: 'Open in Cursor' })).toHaveAttribute('href', editorLink('cursor'));
    await expect(page.getByRole('link', { name: 'Open in Kiro' })).toHaveAttribute('href', editorLink('kiro'));
    await expect(page.getByRole('button', { name: 'Copy SSH command' })).toBeVisible();
    await page.getByRole('button', { name: 'Set up remote access…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Set up remote access' })).toBeVisible();
    await expect(dialog.getByText(`kubectl workspace ssh-config --write --context ${KIND_CLUSTER} --cluster-name ${KIND_CLUSTER}`)).toBeVisible();
    await expect(dialog.getByText(`ssh ${ALIAS}`)).toBeVisible();
    await expect(dialog.getByText(`kubectl workspace open ${SSH_WS} -n default`)).toBeVisible();
  });

  test('the editor chosen in the profile menu becomes the primary everywhere, across a reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /all/i }).click();
    await page.getByRole('button', { name: /^user:/i }).click();
    await expect(page.getByText('Editor for remote access')).toBeVisible();
    await page.getByRole('menuitemradio', { name: 'Cursor' }).click();
    const card = cardByName(page, SSH_WS);
    await expect(card.getByRole('link', { name: 'Open in Cursor' })).toHaveAttribute('href', editorLink('cursor'));

    await page.reload();
    await page.getByRole('button', { name: /all/i }).click();
    const reloaded = cardByName(page, SSH_WS);
    await expect(reloaded.getByRole('link', { name: 'Open in Cursor' })).toHaveAttribute('href', editorLink('cursor'));
    await reloaded.getByRole('button', { name: /more options/i }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'Open in VS Code' })).toHaveAttribute('href', editorLink('vscode'));
    await expect(menu.getByRole('menuitem', { name: 'Open in Kiro' })).toHaveAttribute('href', editorLink('kiro'));
    await expect(menu.getByRole('menuitem', { name: 'Open in Cursor' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^user:/i }).click();
    await expect(page.getByRole('menuitemradio', { name: 'Cursor' })).toHaveAttribute('aria-checked', 'true');
  });

  test('a workspace without the SSH route gets no open control, a menu without the section, and its row reads Not enabled', async ({ page }) => {
    const card = await createFromTemplate(page, /select default template/i, PLAIN_WS);
    await expect(card.getByRole('link', { name: /open in/i })).toHaveCount(0);
    await card.getByRole('button', { name: /more options/i }).click();
    await expect(page.getByRole('menu').getByText('Remote access')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.goto(`/workspace/${PLAIN_WS}`);
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /open in/i })).toHaveCount(0);
  });

  test('stopping the SSH workspace clears the field and the row waits for it to run again', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /all/i }).click();
    const card = cardByName(page, SSH_WS);
    await card.getByRole('button', { name: /^stop$/i }).click();
    await waitForCardStatus(page, card, 'Stopped');
    await expect(card.getByRole('link', { name: /open in/i })).toHaveCount(0);
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.status.connectionTypes}')).toBe('');
    await page.goto(`/workspace/${SSH_WS}`);
    await expect(page.getByText('Shown once the workspace is running', { exact: true })).toBeVisible();
  });
});
