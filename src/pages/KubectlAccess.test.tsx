import { describe, test, expect, mock, beforeEach } from 'bun:test';
import { render, screen, cleanup, act } from '@testing-library/react';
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
  // The cluster access query answers a 404 with null instead of an error, and this page is one of its readers.
  test('a deployment without the configuration shows the notice and no script', async () => {
    getClusterAccess.mockRejectedValueOnce(new ApiError('Cluster access configuration not available', 404));
    await renderPage();
    expect(await screen.findByText(/An administrator needs to configure/)).toBeDefined();
    expect(screen.queryAllByRole('button', { name: 'Copy' })).toHaveLength(0);
  });
});
