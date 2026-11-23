import { describe, test, expect, mock, beforeEach } from 'bun:test';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { TestProviders, makeClusterAccess } from '../test-utils';
import { ApiError } from '../api/auth-interceptor';

// Leaf-mock the API client, the pattern every suite here uses (see WorkspaceCard.test.tsx).
const getClusterAccess = mock(async () => makeClusterAccess());
mock.module('../api/client', () => ({
  apiClient: { getClusterAccess },
}));

const { KubectlAccess } = await import('./KubectlAccess');

async function renderPage() {
  await act(async () => {
    render(
      <TestProviders>
        <KubectlAccess />
      </TestProviders>,
    );
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  cleanup();
});

describe('KubectlAccess', () => {
  test('Copy puts the generated script for the selected OS on the clipboard', async () => {
    await navigator.clipboard.writeText('');
    await renderPage();
    const button = await screen.findByRole('button', { name: 'Copy' });
    await act(async () => {
      fireEvent.click(button);
    });
    const script = await navigator.clipboard.readText();
    expect(script.startsWith("bash << 'KUBECONFIG_SETUP'")).toBe(true);
    expect(script).toContain('kubectl config set-context eks-demo --cluster=eks-demo --user=eks-demo-oidc');
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeDefined();
  });

  test('a deployment without the configuration shows the notice and no script', async () => {
    getClusterAccess.mockRejectedValueOnce(new ApiError('Cluster access configuration not available', 404));
    await renderPage();
    expect(await screen.findByText(/An administrator needs to configure/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
  });
});
