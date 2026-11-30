import { describe, test, expect, mock, beforeEach, spyOn } from 'bun:test';
import { render, screen, cleanup, act, fireEvent, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { TestProviders, makeWorkspace, makeQueryClient, makeClusterAccess } from '../../test-utils';
import { setPreferredEditor } from '../../hooks';

const getClusterAccess = mock(async () => makeClusterAccess());

// Leaf-mock the API client (the pattern every suite here uses) and run the real hooks
// against it. Mocking the ../../api or ../../context barrels instead leaks into every
// test file that runs after this one: bun module mocks are process-global and never
// restored, and file order varies by filesystem, so a barrel mock breaks other suites
// only on some machines.
mock.module('../../api/client', () => ({
  apiClient: {
    startWorkspace: mock(async () => ({})),
    stopWorkspace: mock(async () => ({})),
    deleteWorkspace: mock(async () => ({})),
    getClusterAccess,
  },
}));

const { WorkspaceCard } = await import('./WorkspaceCard');
const { AuthProvider, authKeys } = await import('../../context/AuthContext');

// The signed-in user. `displayUser` (raw OIDC claim, display-only) and `k8sUser` (the
// authoritative K8s username `created-by` holds) are deliberately different: ownership
// must compare against k8sUser, so the owner annotations in these tests use 'alice'
// (== k8sUser) while displayUser is a distinct claim. Comparing against displayUser
// instead would fail the owner-gating tests (#57).
const alice = { displayUser: 'alice-raw-claim', k8sUser: 'alice' };

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{pathname + search}</div>;
}

async function renderCard(ws: ReturnType<typeof makeWorkspace>, extra?: React.ReactNode) {
  const queryClient = makeQueryClient();
  // Seed the me-query (fresh for its 5-minute staleTime), so AuthProvider resolves
  // without a fetch, the same trick TestProviders uses for the namespace bootstrap.
  queryClient.setQueryData(authKeys.me, alice);
  let result!: ReturnType<typeof render>;
  // Render, then flush a second act() scope: react-query's batched notify lands after the
  // rendering act exits, so a single scope would leave that commit outside act.
  await act(async () => {
    result = render(
      <TestProviders queryClient={queryClient}>
        <AuthProvider>
          <WorkspaceCard workspace={ws} />
          {extra}
        </AuthProvider>
      </TestProviders>,
    );
    await new Promise((r) => setTimeout(r, 0));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return result;
}

beforeEach(() => {
  cleanup();
});

describe('WorkspaceCard', () => {
  test('shows Running status when workspace is running + available', async () => {
    const ws = makeWorkspace({ owner: 'alice' });
    await renderCard(ws);
    expect(screen.getByText('Running')).toBeDefined();
  });

  test('shows Stopped status when desiredStatus is Stopped', async () => {
    const ws = makeWorkspace({
      owner: 'alice',
      spec: { desiredStatus: 'Stopped', displayName: 'Test', image: 'img', accessType: 'Public', ownershipType: 'OwnerOnly' },
      status: { accessURL: '', conditions: [] },
    });
    await renderCard(ws);
    expect(screen.getByText('Stopped')).toBeDefined();
  });

  test('shows Starting when running but not yet available', async () => {
    const ws = makeWorkspace({
      owner: 'alice',
      status: {
        accessURL: '',
        conditions: [{ type: 'Progressing', status: 'True', reason: '', message: '' }],
      },
    });
    await renderCard(ws);
    expect(screen.getByText('Starting')).toBeDefined();
  });

  test('shows stop button when owner + running', async () => {
    const ws = makeWorkspace({ owner: 'alice' });
    await renderCard(ws);
    expect(screen.getByRole('button', { name: /stop/i })).toBeDefined();
  });

  test('shows start button when owner + stopped', async () => {
    const ws = makeWorkspace({
      owner: 'alice',
      spec: { desiredStatus: 'Stopped', displayName: 'T', image: 'i', accessType: 'Public', ownershipType: 'OwnerOnly' },
      status: { accessURL: '', conditions: [] },
    });
    await renderCard(ws);
    expect(screen.getByRole('button', { name: /start/i })).toBeDefined();
  });

  test('hides start/stop buttons for non-owner', async () => {
    const ws = makeWorkspace({ owner: 'bob' });
    await renderCard(ws);
    expect(screen.queryByRole('button', { name: /^stop$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^start$/i })).toBeNull();
  });

  test('shows Open button when running + available + public', async () => {
    const ws = makeWorkspace({ owner: 'bob' }); // not owner but public
    await renderCard(ws);
    expect(screen.getByRole('button', { name: /open/i })).toBeDefined();
  });

  test('hides Open button for non-owner on OwnerOnly workspace', async () => {
    const ws = makeWorkspace({
      owner: 'bob',
      spec: { accessType: 'OwnerOnly', desiredStatus: 'Running', displayName: 'T', image: 'i', ownershipType: 'OwnerOnly' },
    });
    await renderCard(ws);
    expect(screen.queryByRole('button', { name: /open/i })).toBeNull();
  });

  test('hides Open button when workspace is not available', async () => {
    const ws = makeWorkspace({
      owner: 'alice',
      status: { accessURL: 'https://ws.example.com', conditions: [] },
    });
    await renderCard(ws);
    expect(screen.queryByRole('button', { name: /open/i })).toBeNull();
  });

  test('shows displayName when set, falls back to name', async () => {
    const ws = makeWorkspace({
      owner: 'alice',
      spec: { displayName: 'My Display', image: 'i', desiredStatus: 'Running', accessType: 'Public', ownershipType: 'OwnerOnly' },
    });
    await renderCard(ws);
    expect(screen.getByText('My Display')).toBeDefined();
  });
});

describe('WorkspaceCard accelerator chip', () => {
  test('renders a count + friendly label chip when an accelerator limit is present', async () => {
    const ws = makeWorkspace({ owner: 'alice' });
    ws.spec.resources = { limits: { cpu: '2', memory: '4Gi', 'nvidia.com/gpu': '1' } };
    await renderCard(ws);
    expect(screen.getByText('1 GPU')).toBeDefined();
  });

  test('renders nothing accelerator-related without such a limit', async () => {
    const ws = makeWorkspace({ owner: 'alice' });
    ws.spec.resources = { limits: { cpu: '2', memory: '4Gi' } };
    await renderCard(ws);
    expect(screen.queryByText(/GPU/)).toBeNull();
  });

  test('stored quantities the sliders cannot produce round to 2 decimals', async () => {
    const ws = makeWorkspace({ owner: 'alice' });
    // "1G" is 10^9 bytes = 0.9313… Gi; "1500m" is 1.5 cores — both must not render raw floats.
    ws.spec.resources = { limits: { cpu: '1500m', memory: '1G' } };
    ws.spec.storage = { size: '2G' };
    await renderCard(ws);
    expect(screen.getByText('1.5 CPU')).toBeDefined();
    expect(screen.getByText(/^0\.93 GiB$/)).toBeDefined();
    expect(screen.getByText(/^1\.86 GiB$/)).toBeDefined();
  });

  test('ephemeral-storage limits never render as accelerator chips (unprefixed keys are built-ins)', async () => {
    const ws = makeWorkspace({ owner: 'alice' });
    ws.spec.resources = { limits: { cpu: '2', memory: '4Gi', 'ephemeral-storage': '1073741824' } };
    await renderCard(ws);
    expect(screen.queryByText(/ephemeral-storage/)).toBeNull();
  });

  test('a tiny nonzero quantity renders as <0.01, never as 0', async () => {
    const ws = makeWorkspace({ owner: 'alice' });
    ws.spec.resources = { limits: { cpu: '1m', memory: '4Gi' } };
    await renderCard(ws);
    expect(screen.getByText('<0.01 CPU')).toBeDefined();
  });
});

describe('WorkspaceCard status detail', () => {
  test('a Starting card names the recorded step and shows the message on hover', async () => {
    const message = 'Waiting for a node to run the pod';
    const ws = makeWorkspace({
      owner: 'alice',
      status: { accessURL: '', conditions: [{ type: 'Progressing', status: 'True', reason: 'WaitingForNode', message }] },
    });
    await renderCard(ws);
    expect(screen.getByTitle(message).textContent).toBe('Starting (provisioning node)');
    expect(screen.getByLabelText('Test WS workspace, Starting (provisioning node)')).toBeDefined();
  });

  test('without a reason the chip has no hover text and the accessible name is the bare word', async () => {
    const ws = makeWorkspace({
      owner: 'alice',
      status: { accessURL: '', conditions: [{ type: 'Progressing', status: 'True', reason: '', message: '' }] },
    });
    await renderCard(ws);
    expect(screen.getByText('Starting').closest('[title]')).toBeNull();
    expect(screen.getByLabelText('Test WS workspace, Starting')).toBeDefined();
  });
});

describe('WorkspaceCard navigation', () => {
  test('Details navigates carrying the workspace namespace', async () => {
    // A bare /workspace/<name> would resolve the detail fetch against the cookie's
    // namespace, 404ing when this list was reached via a ?namespace= deep link.
    const ws = makeWorkspace({ owner: 'alice', metadata: { namespace: 'team-b' } });
    await renderCard(ws, <LocationProbe />);
    fireEvent.click(screen.getByRole('button', { name: /details/i }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/workspace/test-ws?namespace=team-b'));
  });
});

describe('WorkspaceCard open controls', () => {
  const VSCODE = 'vscode://vscode-remote/ssh-remote+test-ws.default.eks-demo.jk8s/home/jovyan?windowId=_blank';
  const CURSOR = 'cursor://vscode-remote/ssh-remote+test-ws.default.eks-demo.jk8s/home/jovyan?windowId=_blank';
  const KIRO = 'kiro://vscode-remote/ssh-remote+test-ws.default.eks-demo.jk8s/home/jovyan?windowId=_blank';

  const sshWorkspace = (overrides: Parameters<typeof makeWorkspace>[0] = {}) =>
    makeWorkspace({
      owner: 'alice',
      status: {
        accessURL: 'https://ws.example.com',
        conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }],
        connectionTypes: ['web-ui', 'ssh-over-websocket'],
      },
      ...overrides,
    });
  const vscodeWorkspace = (overrides: Parameters<typeof makeWorkspace>[0] = {}) => sshWorkspace({ spec: { appType: 'vscode' }, ...overrides });

  // The first card's menu when several cards are rendered.
  async function openKebab() {
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: /more options/i })[0]!);
    });
  }
  // The menu's entries in order, with the link each carries.
  const menuEntries = () => screen.getAllByRole('menuitem').map((item) => [item.textContent, item.getAttribute('href')]);
  const noPrimary = () => {
    expect(screen.queryByRole('button', { name: /^open$/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /open in/i })).toBeNull();
  };

  beforeEach(() => {
    localStorage.clear();
    getClusterAccess.mockClear();
  });

  test('a browser app with the SSH route: Open is primary, the card menu gains a Remote access section with every editor, the copy and the setup entries', async () => {
    await renderCard(sshWorkspace());
    expect(screen.getByRole('button', { name: /^open$/i })).toBeDefined();
    expect(screen.queryByRole('link', { name: /open in/i })).toBeNull();
    await openKebab();
    expect(screen.getByText('Remote access')).toBeDefined();
    expect(menuEntries()).toEqual([
      ['View details', null],
      ['Delete', null],
      ['Open in VS Code', VSCODE],
      ['Open in Cursor', CURSOR],
      ['Open in Kiro', KIRO],
      ['Copy SSH command', null],
      ['Set up remote access…', null],
    ]);
  });

  test('an app without a browser UI: Open in VS Code is the primary link, the menu lists the other editors, no web Open', async () => {
    await renderCard(vscodeWorkspace());
    expect((await screen.findByRole('link', { name: 'Open in VS Code' })).getAttribute('href')).toBe(VSCODE);
    expect(screen.queryByRole('button', { name: /^open$/i })).toBeNull();
    await openKebab();
    const labels = menuEntries().map(([label]) => label);
    expect(labels.slice(-4)).toEqual(['Open in Cursor', 'Open in Kiro', 'Copy SSH command', 'Set up remote access…']);
    expect(labels).not.toContain('Open in VS Code');
  });

  test('the editor chosen in the profile menu is the primary; every card follows the change at once', async () => {
    localStorage.setItem('remote-editor', 'cursor');
    await renderCard(vscodeWorkspace(), <WorkspaceCard workspace={vscodeWorkspace({ name: 'second-ws' })} />);
    expect(screen.getAllByRole('link', { name: 'Open in Cursor' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Open in Cursor' })[0]?.getAttribute('href')).toBe(CURSOR);
    await act(async () => {
      setPreferredEditor('kiro');
    });
    expect(screen.getAllByRole('link', { name: 'Open in Kiro' })).toHaveLength(2);
    expect(screen.queryByRole('link', { name: 'Open in Cursor' })).toBeNull();
    await openKebab();
    expect(
      menuEntries()
        .map(([label]) => label)
        .slice(-4),
    ).toEqual(['Open in VS Code', 'Open in Cursor', 'Copy SSH command', 'Set up remote access…']);
  });

  test('a stored editor this build does not know leaves VS Code primary', async () => {
    localStorage.setItem('remote-editor', 'zed');
    await renderCard(vscodeWorkspace());
    expect(await screen.findByRole('link', { name: 'Open in VS Code' })).toBeDefined();
  });

  test('an editor entry opens the dialog named after it with its download link first, and leaves the preference alone', async () => {
    await renderCard(vscodeWorkspace());
    expect(screen.getByRole('link', { name: 'Open in VS Code' })).toBeDefined();
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Open in Kiro' }));
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Open in Kiro' })).toBeDefined();
    const links = within(dialog)
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]);
    expect(links.slice(0, 4)).toEqual([
      ['Kiro', 'https://kiro.dev/'],
      ['VS Code', 'https://code.visualstudio.com/'],
      ['Remote - SSH extension', 'https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-ssh'],
      ['Cursor', 'https://cursor.com/'],
    ]);
    expect(within(dialog).getByRole('link', { name: 'Open in Kiro' }).getAttribute('href')).toBe(KIRO);
    expect(within(dialog).getByText('kubectl workspace ssh-config --write --context eks-demo --cluster-name eks-demo')).toBeDefined();
    expect(within(dialog).getByText('ssh test-ws.default.eks-demo.jk8s')).toBeDefined();
    expect(within(dialog).getByText('kubectl workspace open test-ws -n default')).toBeDefined();
    expect(within(dialog).getByText('Prefer Cursor or Kiro? Choose it under your profile menu.')).toBeDefined();
    expect(localStorage.getItem('remote-editor')).toBeNull();
  });

  test('the setup entry opens the dialog under its own title, to open with the preferred editor', async () => {
    await renderCard(sshWorkspace());
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Set up remote access…' }));
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Set up remote access' })).toBeDefined();
    expect(within(dialog).getByRole('link', { name: 'Open in VS Code' }).getAttribute('href')).toBe(VSCODE);
  });

  test('a status without connectionTypes keeps the browser Open alone, a menu without the section, and asks nothing of the server', async () => {
    await renderCard(makeWorkspace({ owner: 'alice' }));
    expect(screen.getByRole('button', { name: /^open$/i })).toBeDefined();
    expect(screen.queryByRole('link', { name: /open in/i })).toBeNull();
    await openKebab();
    expect(screen.queryByText('Remote access')).toBeNull();
    expect(menuEntries().map(([label]) => label)).toEqual(['View details', 'Delete']);
    expect(getClusterAccess).not.toHaveBeenCalled();
  });

  test.each([
    ["another owner's private workspace", vscodeWorkspace({ owner: 'bob', spec: { appType: 'vscode', accessType: 'OwnerOnly' } })],
    [
      'a stopped workspace',
      vscodeWorkspace({
        spec: { appType: 'vscode', desiredStatus: 'Stopped' },
        status: { conditions: [{ type: 'Stopped', status: 'True', reason: 'Stopped', message: '' }] },
      }),
    ],
  ])('%s offers no way in', async (_label, ws) => {
    await renderCard(ws);
    expect(screen.getByRole('button', { name: /details/i })).toBeDefined();
    noPrimary();
    await openKebab();
    expect(screen.queryByText('Remote access')).toBeNull();
  });

  test('Copy SSH command puts the ssh command for the alias on the clipboard and announces it', async () => {
    await navigator.clipboard.writeText('');
    await renderCard(sshWorkspace({ metadata: { namespace: 'team-b' } }));
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Copy SSH command' }));
    });
    expect(await navigator.clipboard.readText()).toBe('ssh test-ws.team-b.eks-demo.jk8s');
    expect(screen.getByRole('status').textContent).toBe('Copied!');
  });

  test('a copy the clipboard refuses is announced as failed', async () => {
    const writeText = spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
    await renderCard(sshWorkspace());
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Copy SSH command' }));
    });
    expect(screen.getByRole('status').textContent).toBe('Copy failed');
    writeText.mockRestore();
  });
});
