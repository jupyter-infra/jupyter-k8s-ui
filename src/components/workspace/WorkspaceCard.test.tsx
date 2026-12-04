import { describe, test, expect, mock, beforeEach, spyOn } from 'bun:test';
import { render, screen, cleanup, act, fireEvent, waitFor, within } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { TestProviders, makeWorkspace, makeQueryClient, makeClusterAccess } from '../../test-utils';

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
  const tree = (workspace: ReturnType<typeof makeWorkspace>) => (
    <TestProviders queryClient={queryClient}>
      <AuthProvider>
        <WorkspaceCard workspace={workspace} />
        {extra}
      </AuthProvider>
    </TestProviders>
  );
  let result!: ReturnType<typeof render>;
  // Render, then flush a second act() scope: react-query's batched notify lands after the
  // rendering act exits, so a single scope would leave that commit outside act.
  await act(async () => {
    result = render(tree(ws));
    await new Promise((r) => setTimeout(r, 0));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  // The same card with the workspace as a later poll returns it.
  const rerenderCard = async (next: ReturnType<typeof makeWorkspace>) => {
    await act(async () => {
      result.rerender(tree(next));
      await new Promise((r) => setTimeout(r, 0));
    });
  };
  return { ...result, rerenderCard };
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

  async function openKebab() {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /more options/i }));
    });
  }
  // The menu's entries in order, with the link each carries.
  const menuEntries = () => screen.getAllByRole('menuitem').map((item) => item.textContent);
  // The card's editor buttons in order, each with its link.
  const editorLinks = () => screen.getAllByRole('link', { name: /^open in /i }).map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')]);
  const noPrimary = () => {
    expect(screen.queryByRole('button', { name: /^open$/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /open in/i })).toBeNull();
  };

  beforeEach(() => {
    getClusterAccess.mockClear();
  });

  test('a browser app with the SSH route: the web Open, a button for every editor, and a menu with the copy and the setup entries before Delete', async () => {
    await renderCard(sshWorkspace());
    expect(screen.getByRole('button', { name: /^open$/i })).toBeDefined();
    expect(editorLinks()).toEqual([
      ['Open in VS Code', VSCODE],
      ['Open in Cursor', CURSOR],
      ['Open in Kiro', KIRO],
    ]);
    await openKebab();
    expect(screen.getByText('Remote access')).toBeDefined();
    expect(menuEntries()).toEqual(['View details', 'Copy SSH command', 'Setup instructions', 'Delete']);
  });

  test('an app without a browser UI: the editor buttons and no web Open', async () => {
    await renderCard(vscodeWorkspace());
    expect((await screen.findAllByRole('link', { name: /^open in /i })).length).toBe(3);
    expect(screen.queryByRole('button', { name: /^open$/i })).toBeNull();
  });

  test('a click on the VS Code button opens its dialog, whose open command names the context and no editor', async () => {
    await renderCard(vscodeWorkspace());
    const primary = await screen.findByRole('link', { name: 'Open in VS Code' });
    await act(async () => {
      fireEvent.click(primary);
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Open in VS Code' })).toBeDefined();
    expect(within(dialog).getByText('If the editor cannot connect, this command signs you in and opens it:')).toBeDefined();
    expect(within(dialog).getByText('kubectl workspace open test-ws -n default --context eks-demo')).toBeDefined();
  });

  test("storage mounted at /data: the editor buttons open that folder and the dialog's open command names it", async () => {
    await renderCard(vscodeWorkspace({ spec: { appType: 'vscode', storage: { size: '10Gi', mountPath: '/data' } } }));
    const primary = await screen.findByRole('link', { name: 'Open in VS Code' });
    const atData = (link: string) => link.replace('/home/jovyan', '/data');
    expect(editorLinks().map(([, href]) => href)).toEqual([VSCODE, CURSOR, KIRO].map(atData));
    await act(async () => {
      fireEvent.click(primary);
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('kubectl workspace open test-ws -n default --context eks-demo --remote-path /data')).toBeDefined();
    expect(within(dialog).getByRole('link', { name: 'Open in VS Code' }).getAttribute('href')).toBe(atData(VSCODE));
  });

  test('an editor button opens the dialog named after it, with its download link and its Remote-SSH extension first', async () => {
    await renderCard(vscodeWorkspace());
    const kiro = await screen.findByRole('link', { name: 'Open in Kiro' });
    await act(async () => {
      fireEvent.click(kiro);
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Open in Kiro' })).toBeDefined();
    const links = within(dialog)
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]);
    expect(links.slice(0, 6)).toEqual([
      ['Kiro', 'https://kiro.dev/'],
      ['VS Code', 'https://code.visualstudio.com/'],
      ['Cursor', 'https://cursor.com/'],
      ['jeanp413.open-remote-ssh', 'kiro:extension/jeanp413.open-remote-ssh'],
      ['ms-vscode-remote.remote-ssh', 'vscode:extension/ms-vscode-remote.remote-ssh'],
      ['anysphere.remote-ssh', 'cursor:extension/anysphere.remote-ssh'],
    ]);
    expect(within(dialog).getByRole('link', { name: 'install instructions' }).getAttribute('href')).toBe(
      'https://github.com/jupyter-infra/kubectl-workspace#install',
    );
    expect(within(dialog).getByRole('link', { name: 'Open in Kiro' }).getAttribute('href')).toBe(KIRO);
    expect(within(dialog).getByText('kubectl workspace ssh-config --write --context eks-demo --cluster-name eks-demo')).toBeDefined();
    expect(within(dialog).getByText('ssh test-ws.default.eks-demo.jk8s')).toBeDefined();
    expect(within(dialog).getByText('kubectl workspace open test-ws -n default --context eks-demo --editor kiro')).toBeDefined();
  });

  test("the setup entry closes the menu and opens the dialog under its own title; it ends with every editor's button and a click on one leaves it as it is", async () => {
    await renderCard(sshWorkspace());
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Setup instructions' }));
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Remote access setup' })).toBeDefined();
    // No editor is chosen here, so the caption names the one the command opens and the flags for the others.
    expect(
      within(dialog).getByText(
        'If the editor cannot connect, this command signs you in and opens VS Code. Add --editor cursor or --editor kiro for another editor:',
      ),
    ).toBeDefined();
    expect(
      within(dialog)
        .getAllByRole('link', { name: /^open in /i })
        .map((link) => link.getAttribute('href')),
    ).toEqual([VSCODE, CURSOR, KIRO]);
    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true }) === null).toBe(true));
    // A dialog that rebuilt itself for the clicked editor would drop the button, and the keyboard focus with it.
    const cursor = within(dialog).getByRole('link', { name: 'Open in Cursor' });
    cursor.focus();
    await act(async () => {
      fireEvent.click(cursor);
    });
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Remote access setup' })).toBeDefined();
    expect(document.activeElement === cursor && cursor.isConnected).toBe(true);
  });

  test('a dialog open while the workspace stops stays closed once the workspace runs again', async () => {
    const { rerenderCard } = await renderCard(sshWorkspace());
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Setup instructions' }));
    });
    expect(screen.getByRole('dialog')).toBeDefined();
    await rerenderCard(
      sshWorkspace({
        spec: { desiredStatus: 'Stopped' },
        status: { conditions: [{ type: 'Stopped', status: 'True', reason: 'Stopped', message: '' }] },
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    await rerenderCard(sshWorkspace());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a status without connectionTypes keeps the browser Open alone, a menu without the section, and asks nothing of the server', async () => {
    await renderCard(makeWorkspace({ owner: 'alice' }));
    expect(screen.getByRole('button', { name: /^open$/i })).toBeDefined();
    expect(screen.queryByRole('link', { name: /open in/i })).toBeNull();
    await openKebab();
    expect(screen.queryByText('Remote access')).toBeNull();
    expect(menuEntries()).toEqual(['View details', 'Delete']);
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

  test('Copy SSH command puts the ssh command for the alias on the clipboard and says so in the toast', async () => {
    await navigator.clipboard.writeText('');
    await renderCard(sshWorkspace({ metadata: { namespace: 'team-b' } }));
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Copy SSH command' }));
    });
    expect(await navigator.clipboard.readText()).toBe('ssh test-ws.team-b.eks-demo.jk8s');
    expect(screen.getByRole('status').textContent).toBe('SSH command copied');
  });

  test('a copy the clipboard refuses is reported as failed in the toast', async () => {
    const writeText = spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'));
    await renderCard(sshWorkspace());
    await openKebab();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Copy SSH command' }));
    });
    expect(screen.getByRole('status').textContent).toBe('Could not copy the SSH command');
    writeText.mockRestore();
  });
});
