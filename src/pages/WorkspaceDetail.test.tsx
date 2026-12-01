import { describe, test, expect, mock, beforeEach, spyOn } from 'bun:test';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { Routes, Route } from 'react-router-dom';
import { TestProviders, makeWorkspace, makeQueryClient, makeClusterAccess } from '../test-utils';
import { ApiError } from '../api/auth-interceptor';
import type { Workspace } from '../types';

const getClusterAccess = mock(async () => makeClusterAccess());

// Leaf-mock the API client, the pattern every suite here uses (see WorkspaceCard.test.tsx).
let workspace: Workspace;
mock.module('../api/client', () => ({
  apiClient: {
    getWorkspace: mock(async () => workspace),
    startWorkspace: mock(async () => ({})),
    stopWorkspace: mock(async () => ({})),
    getClusterAccess,
  },
}));

const { WorkspaceDetail } = await import('./WorkspaceDetail');
const { AuthProvider, authKeys } = await import('../context/AuthContext');

const alice = { displayUser: 'alice-raw-claim', k8sUser: 'alice' };

const sshWorkspace = () =>
  makeWorkspace({
    owner: 'alice',
    metadata: { namespace: 'team-b' },
    status: {
      accessURL: 'https://ws.example.com',
      conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }],
      connectionTypes: ['web-ui', 'ssh-over-websocket'],
    },
  });

// viewerKnown false leaves the /me answer pending, as on a direct load of the page; a shared queryClient carries
// the cache from an earlier render.
async function renderDetail(ws: Workspace, { viewerKnown = true, queryClient = makeQueryClient() } = {}) {
  workspace = ws;
  if (viewerKnown) queryClient.setQueryData(authKeys.me, alice);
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

describe('WorkspaceDetail remote access row', () => {
  test('a browser app with the SSH route: Open workspace in the header; the row links every editor, copies the command and opens the setup', async () => {
    await renderDetail(sshWorkspace());
    expect(await screen.findByRole('button', { name: /open workspace/i })).toBeDefined();
    const links = screen.getAllByRole('link', { name: /^open in /i }).map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')]);
    expect(links).toEqual([
      ['Open in VS Code', 'vscode://vscode-remote/ssh-remote+test-ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank'],
      ['Open in Cursor', 'cursor://vscode-remote/ssh-remote+test-ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank'],
      ['Open in Kiro', 'kiro://vscode-remote/ssh-remote+test-ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank'],
    ]);
    expect(screen.getByRole('button', { name: 'Copy SSH command' })).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Set up remote access…' }));
    });
    expect(screen.getByRole('heading', { name: 'Set up remote access' })).toBeDefined();
  });

  test("a click on one of the row's editor links opens the dialog for that editor", async () => {
    await renderDetail(sshWorkspace());
    const link = await screen.findByRole('link', { name: 'Open in Cursor' });
    await act(async () => {
      fireEvent.click(link);
    });
    expect(screen.getByRole('heading', { name: 'Open in Cursor' })).toBeDefined();
  });

  test('a VS Code workspace: Open in VS Code is the primary link in the header, no Open workspace button', async () => {
    const ws = sshWorkspace();
    ws.spec.appType = 'vscode';
    await renderDetail(ws);
    // The header's primary and the row's VS Code link share the name; the header comes first in the document.
    const vscodeLinks = await screen.findAllByRole('link', { name: 'Open in VS Code' });
    expect(vscodeLinks).toHaveLength(2);
    expect(vscodeLinks[0]?.getAttribute('href')).toBe('vscode://vscode-remote/ssh-remote+test-ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank');
    expect(screen.queryByRole('button', { name: /open workspace/i })).toBeNull();
  });

  test("while the viewer is unknown the row shows nothing, not the owner's own private workspace as another owner's", async () => {
    const fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));
    try {
      await renderDetail(makeWorkspace({ owner: 'alice', spec: { accessType: 'OwnerOnly' }, status: sshWorkspace().status }), { viewerKnown: false });
      expect(await screen.findByText('Remote access')).toBeDefined();
      expect(screen.queryByText('Available to the owner only')).toBeNull();
      expect(screen.queryByRole('link', { name: /open in vs code/i })).toBeNull();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  test('a cluster access answer that failed earlier shows nothing while its refetch is in flight', async () => {
    const queryClient = makeQueryClient();
    getClusterAccess.mockRejectedValueOnce(new ApiError('Invalid cluster name configuration', 500));
    await renderDetail(sshWorkspace(), { queryClient });
    expect(await screen.findByText('kubectl workspace open test-ws -n team-b')).toBeDefined();
    cleanup();
    getClusterAccess.mockImplementationOnce(() => new Promise(() => {}));
    await renderDetail(sshWorkspace(), { queryClient });
    expect(await screen.findByText('Remote access')).toBeDefined();
    expect(screen.queryByText('kubectl workspace open test-ws -n team-b')).toBeNull();
    expect(screen.queryByRole('link', { name: /open in vs code/i })).toBeNull();
  });

  test('while the cluster access answer is pending the row shows neither the link nor the command', async () => {
    getClusterAccess.mockImplementationOnce(() => new Promise(() => {}));
    await renderDetail(sshWorkspace());
    expect(await screen.findByText('Remote access')).toBeDefined();
    expect(screen.queryByRole('link', { name: /open in vs code/i })).toBeNull();
    expect(screen.queryByText('kubectl workspace open test-ws -n team-b')).toBeNull();
  });

  test.each([
    ['without the cluster access configuration', new ApiError('Cluster access configuration not available', 404)],
    ['when the cluster access request fails', new ApiError('Invalid cluster name configuration', 500)],
  ])('%s the row carries the plugin command instead of the link', async (_label, error) => {
    getClusterAccess.mockRejectedValueOnce(error);
    await renderDetail(sshWorkspace());
    expect(await screen.findByText('kubectl workspace open test-ws -n team-b')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Copy kubectl workspace open test-ws -n team-b' })).toBeDefined();
    expect(screen.queryByRole('link', { name: /open in vs code/i })).toBeNull();
  });

  test.each([
    ['a status without the field', 'Not enabled', makeWorkspace({ owner: 'alice' })],
    [
      'an editor type without the SSH route',
      "Through the platform's own tools",
      makeWorkspace({
        owner: 'alice',
        status: {
          accessURL: 'https://ws.example.com',
          conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }],
          connectionTypes: ['web-ui', 'vscode-remote'],
        },
      }),
    ],
    [
      "another owner's private workspace",
      'Available to the owner only',
      makeWorkspace({
        owner: 'bob',
        spec: { accessType: 'OwnerOnly' },
        status: {
          accessURL: 'https://ws.example.com',
          conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }],
          connectionTypes: ['web-ui', 'ssh-over-websocket'],
        },
      }),
    ],
    [
      'a stopped workspace',
      'Shown once the workspace is running',
      makeWorkspace({
        owner: 'alice',
        spec: { desiredStatus: 'Stopped' },
        status: { conditions: [{ type: 'Stopped', status: 'True', reason: 'Stopped', message: '' }] },
      }),
    ],
  ])('%s reads "%s" and offers no SSH control', async (_label, text, ws) => {
    getClusterAccess.mockClear();
    await renderDetail(ws);
    expect(await screen.findByText(text)).toBeDefined();
    expect(screen.queryByRole('link', { name: /open in vs code/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /copy ssh command/i })).toBeNull();
    expect(getClusterAccess).not.toHaveBeenCalled();
  });

  test("the row's copy button puts the ssh command for the alias on the clipboard", async () => {
    await navigator.clipboard.writeText('');
    await renderDetail(sshWorkspace());
    const button = await screen.findByRole('button', { name: 'Copy SSH command' });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(await navigator.clipboard.readText()).toBe('ssh test-ws.team-b.eks-demo.jk8s');
  });
});
