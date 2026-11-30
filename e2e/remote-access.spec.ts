import { execSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';
import { KIND_CLUSTER, KUBECTL, cardByName, expectOnPath, kubectlGet, waitForCardStatus } from './test-utils';

// The Open in VS Code controls end to end: the operator lists ssh-over-websocket in status.connectionTypes for
// a workspace whose access strategy carries a WebSocket URL template (e2e/fixtures/ssh-access-strategy.yaml,
// reached through ssh-template.yaml), and the UI shows the controls from that field alone. The alias label is
// the e2e server's CLUSTER_NAME, the Kind cluster name. The template's appType is vscode, whose workspaces serve
// no browser UI, so that card's open action is the VS Code button alone.

const RUN_ID = `e2e-ra-${Date.now()}`;
const SSH_WS = `${RUN_ID}-ssh`;
const PLAIN_WS = `${RUN_ID}-plain`;
const ALIAS = `${SSH_WS}.default.${KIND_CLUSTER}.jk8s`;
const VSCODE_LINK = `vscode://vscode-remote/ssh-remote+${ALIAS}/home/jovyan?windowId=_blank`;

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

  test('a workspace on the SSH strategy lists ssh-over-websocket and its card offers the VS Code link and the copy button, no web Open', async ({ page }) => {
    const card = await createFromTemplate(page, /select ssh template template/i, SSH_WS);
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.spec.accessStrategy.name}')).toBe('e2e-ssh');
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.status.connectionTypes}')).toContain('ssh-over-websocket');
    await expect(card.getByRole('link', { name: /open in vs code/i })).toHaveAttribute('href', VSCODE_LINK);
    await expect(card.getByRole('button', { name: /copy ssh command/i })).toBeVisible();
    await expect(card.getByRole('button', { name: /^open$/i })).toHaveCount(0);
  });

  test('the detail page row carries the controls and the click opens the setup dialog with the commands', async ({ page }) => {
    await page.goto(`/workspace/${SSH_WS}`);
    await expect(page.getByText('Remote access', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /open workspace/i })).toHaveCount(0);
    const link = page.getByRole('link', { name: /open in vs code/i });
    await expect(link).toHaveAttribute('href', VSCODE_LINK);
    await expect(page.getByRole('button', { name: /copy ssh command/i })).toBeVisible();
    await link.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(`kubectl workspace ssh-config --write --context ${KIND_CLUSTER} --cluster-name ${KIND_CLUSTER}`)).toBeVisible();
    await expect(dialog.getByText(`ssh ${ALIAS}`)).toBeVisible();
    await expect(dialog.getByText(`kubectl workspace open ${SSH_WS} -n default`)).toBeVisible();
  });

  test('a workspace without the SSH route gets no control and its row reads Not enabled', async ({ page }) => {
    const card = await createFromTemplate(page, /select default template/i, PLAIN_WS);
    await expect(card.getByRole('link', { name: /open in vs code/i })).toHaveCount(0);
    await expect(card.getByRole('button', { name: /copy ssh command/i })).toHaveCount(0);
    await page.goto(`/workspace/${PLAIN_WS}`);
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /open in vs code/i })).toHaveCount(0);
  });

  test('stopping the SSH workspace clears the field and the row waits for it to run again', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /all/i }).click();
    const card = cardByName(page, SSH_WS);
    await card.getByRole('button', { name: /^stop$/i }).click();
    await waitForCardStatus(page, card, 'Stopped');
    await expect(card.getByRole('link', { name: /open in vs code/i })).toHaveCount(0);
    expect(kubectlGet(`workspace ${SSH_WS}`, '{.status.connectionTypes}')).toBe('');
    await page.goto(`/workspace/${SSH_WS}`);
    await expect(page.getByText('Shown once the workspace is running', { exact: true })).toBeVisible();
  });
});
