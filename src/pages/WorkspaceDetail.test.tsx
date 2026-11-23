import { describe, test, expect, mock, beforeEach } from 'bun:test';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { TestProviders, makeWorkspace, makeQueryClient } from '../test-utils';
import type { Workspace } from '../types';

// Leaf-mock the API client, the pattern every suite here uses (see WorkspaceCard.test.tsx).
let workspace: Workspace;
mock.module('../api/client', () => ({
  apiClient: {
    getWorkspace: mock(async () => workspace),
    startWorkspace: mock(async () => ({})),
    stopWorkspace: mock(async () => ({})),
    getClusterAccess: mock(async () => ({
      clusterName: 'eks-demo',
      apiServer: 'https://api.example.com',
      caCertBase64: '',
      oidcIssuerUrl: 'https://issuer.example.com',
      oidcClientId: 'web-app',
      oidcClientSecret: '',
      oidcCallbackPort: 9800,
    })),
  },
  ApiError: class ApiError extends Error {},
}));

const { WorkspaceDetail } = await import('./WorkspaceDetail');
const { AuthProvider, authKeys } = await import('../context/AuthContext');

const alice = { displayUser: 'alice-raw-claim', k8sUser: 'alice' };

async function renderDetail(ws: Workspace) {
  workspace = ws;
  const queryClient = makeQueryClient();
  queryClient.setQueryData(authKeys.me, alice);
  await act(async () => {
    render(
      <TestProviders queryClient={queryClient} initialEntries={[`/workspace/${ws.metadata.name}`]}>
        <AuthProvider>
          <Routes>
            <Route path="/workspace/:name" element={<WorkspaceDetail />} />
          </Routes>
        </AuthProvider>
      </TestProviders>,
    );
    await new Promise((r) => setTimeout(r, 0));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  cleanup();
});

describe('WorkspaceDetail SSH access', () => {
  test('a Running workspace listing ssh-over-websocket gets Open in VS Code, Copy ssh command and Open workspace', async () => {
    await renderDetail(
      makeWorkspace({
        owner: 'alice',
        metadata: { namespace: 'team-b' },
        status: {
          accessURL: 'https://ws.example.com',
          conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }],
          connectionTypes: ['web-ui', 'ssh-over-websocket'],
        },
      }),
    );
    const link = await screen.findByRole('link', { name: /open in vs code/i });
    expect(link.getAttribute('href')).toBe('vscode://vscode-remote/ssh-remote+test-ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank');
    expect(screen.getByRole('button', { name: /copy ssh command/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /open workspace/i })).toBeDefined();
  });

  test('Copy ssh command puts the ssh command for the alias on the clipboard', async () => {
    await renderDetail(
      makeWorkspace({
        owner: 'alice',
        metadata: { namespace: 'team-b' },
        status: {
          accessURL: 'https://ws.example.com',
          conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }],
          connectionTypes: ['ssh-over-websocket'],
        },
      }),
    );
    const button = await screen.findByRole('button', { name: /copy ssh command/i });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(await navigator.clipboard.readText()).toBe('ssh test-ws.team-b.eks-demo.jk8s');
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeDefined();
  });

  test('a status without connectionTypes keeps Open workspace only', async () => {
    await renderDetail(makeWorkspace({ owner: 'alice' }));
    expect(await screen.findByRole('button', { name: /open workspace/i })).toBeDefined();
    expect(screen.queryByRole('link', { name: /open in vs code/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /copy ssh command/i })).toBeNull();
  });
});
