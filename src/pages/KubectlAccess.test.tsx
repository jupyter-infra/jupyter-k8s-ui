import { describe, test, expect, mock, beforeEach } from 'bun:test';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { TestProviders, makeClusterAccess } from '../test-utils';

// Leaf-mock the API client, the pattern every suite here uses (see WorkspaceCard.test.tsx).
mock.module('../api/client', () => ({
  apiClient: {
    getClusterAccess: mock(async () => makeClusterAccess()),
  },
  ApiError: class ApiError extends Error {},
}));

const { KubectlAccess } = await import('./KubectlAccess');

beforeEach(() => {
  cleanup();
});

describe('KubectlAccess', () => {
  test('Copy puts the generated script for the selected OS on the clipboard', async () => {
    await act(async () => {
      render(
        <TestProviders>
          <KubectlAccess />
        </TestProviders>,
      );
      await new Promise((r) => setTimeout(r, 0));
    });
    const button = await screen.findByRole('button', { name: 'Copy' });
    await act(async () => {
      fireEvent.click(button);
    });
    const script = await navigator.clipboard.readText();
    expect(script.startsWith("bash << 'KUBECONFIG_SETUP'")).toBe(true);
    expect(script).toContain('kubectl config set-context eks-demo --cluster=eks-demo --user=eks-demo-oidc');
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeDefined();
  });
});
