import { describe, expect, test } from 'bun:test';
import { makeWorkspace } from '../test-utils';
import {
  canOpenInBrowser,
  editorExtensionLink,
  editorOrder,
  editorRemoteLink,
  isAliasLabel,
  kubectlOpenCommand,
  otherEditorFlags,
  remoteAccessState,
  remoteFolder,
  sshAlias,
  sshCommand,
  sshConfigCommand,
} from './remoteAccess';

const available = [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }];
const progressing = [{ type: 'Progressing', status: 'True', reason: 'PullingImage', message: '' }];
const stopped = [{ type: 'Stopped', status: 'True', reason: 'Stopped', message: '' }];
const degraded = [{ type: 'Degraded', status: 'True', reason: 'AccessProbeThresholdExceeded', message: '' }];
const withSsh = ['web-ui', 'ssh-over-websocket'];

describe('remoteAccessState', () => {
  test.each([
    [
      'the owner of a Running workspace that lists SSH',
      'ssh',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: withSsh } }),
    ],
    ['another viewer of a Public one', 'ssh', makeWorkspace({ owner: 'bob', status: { accessURL: '', conditions: available, connectionTypes: withSsh } })],
    [
      'another viewer of an OwnerOnly one',
      'ownerOnly',
      makeWorkspace({ owner: 'bob', spec: { accessType: 'OwnerOnly' }, status: { accessURL: '', conditions: available, connectionTypes: withSsh } }),
    ],
    // SSH wins over an editor type: the link works and the editor type is reached through the same route.
    [
      'SSH listed next to an editor type',
      'ssh',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['ssh-over-websocket', 'vscode-remote'] } }),
    ],
    [
      'an editor type without SSH, the plugin route',
      'platform',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['web-ui', 'vscode-remote'] } }),
    ],
    [
      'another viewer of an OwnerOnly one that lists only an editor type',
      'ownerOnly',
      makeWorkspace({
        owner: 'bob',
        spec: { accessType: 'OwnerOnly' },
        status: { accessURL: '', conditions: available, connectionTypes: ['web-ui', 'vscode-remote'] },
      }),
    ],
    // The map keys the operator copies into the status are not case-checked; its pattern accepts both cases.
    [
      'an editor type in mixed case',
      'platform',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['Kiro-remote'] } }),
    ],
    [
      'a field that lists the browser only',
      'none',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['web-ui'] } }),
    ],
    // No access strategy, or an operator before v0.5.0.
    ['a status without the field', 'none', makeWorkspace({ owner: 'alice', status: { accessURL: 'https://ws.example.com', conditions: available } })],
    // The operator clears the field when the workspace stops, so nothing is known outside Running.
    [
      'a workspace still starting',
      'notRunning',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: progressing, connectionTypes: withSsh } }),
    ],
    [
      'a stopped workspace',
      'notRunning',
      makeWorkspace({ owner: 'alice', spec: { desiredStatus: 'Stopped' }, status: { accessURL: '', conditions: stopped } }),
    ],
    // The field survives a failed access probe, but the connection API refuses a workspace that is not Available.
    [
      'a Degraded workspace whose field still lists SSH',
      'notRunning',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: degraded, connectionTypes: withSsh } }),
    ],
  ])('%s -> %s', (_label, expected, workspace) => {
    expect(remoteAccessState(workspace, 'alice')).toBe(expected);
  });
});

describe('canOpenInBrowser', () => {
  const open = { accessURL: 'https://ws.example.com', conditions: available };
  test.each([
    ['the owner of a Running browser app with an access URL', true, makeWorkspace({ owner: 'alice', status: open })],
    ['another viewer of a Public one', true, makeWorkspace({ owner: 'bob', status: open })],
    ['another viewer of an OwnerOnly one', false, makeWorkspace({ owner: 'bob', spec: { accessType: 'OwnerOnly' }, status: open })],
    ['a Running workspace without an access URL', false, makeWorkspace({ owner: 'alice', status: { ...open, accessURL: '' } })],
    ['a workspace still starting', false, makeWorkspace({ owner: 'alice', status: { ...open, conditions: progressing } })],
    ['an app type without a browser UI', false, makeWorkspace({ owner: 'alice', spec: { appType: 'vscode' }, status: open })],
  ])('%s -> %p', (_label, expected, workspace) => {
    expect(canOpenInBrowser(workspace, 'alice')).toBe(expected);
  });
});

describe('isAliasLabel', () => {
  test.each([
    ['a configured name', true, 'eks-demo'],
    ['the longest DNS label', true, 'c'.repeat(63)],
    ['one character past a DNS label', false, 'c'.repeat(64)],
    ['a character the label grammar forbids', false, 'my_cluster'],
    ['no cluster access configuration', false, undefined],
  ])('%s -> %p', (_label, expected, name) => {
    expect(isAliasLabel(name)).toBe(expected);
  });
});

describe('remoteFolder', () => {
  test.each([
    ['a workspace without storage', '/home/jovyan', makeWorkspace()],
    ['storage without a mount path', '/home/jovyan', makeWorkspace({ spec: { storage: { size: '10Gi' } } })],
    ['storage mounted at /data', '/data', makeWorkspace({ spec: { storage: { size: '10Gi', mountPath: '/data' } } })],
    ["storage mounted at another user's home", '/home/coder', makeWorkspace({ spec: { storage: { mountPath: '/home/coder' } } })],
    ['a mount path that is not absolute', '/home/jovyan', makeWorkspace({ spec: { storage: { mountPath: 'data' } } })],
  ])('%s -> %s', (_label, expected, workspace) => {
    expect(remoteFolder(workspace)).toBe(expected);
  });
});

describe('alias and commands', () => {
  const workspace = makeWorkspace({ name: 'my.ws', metadata: { namespace: 'team-b' } });

  test('the alias is <workspace>.<namespace>.<cluster>.jk8s', () => {
    expect(sshAlias(workspace, 'eks-demo')).toBe('my.ws.team-b.eks-demo.jk8s');
  });

  // The three links differ only in the scheme, as `kubectl workspace open --editor` builds them.
  test.each([
    ['vscode', 'vscode://vscode-remote/ssh-remote+my.ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank'],
    ['cursor', 'cursor://vscode-remote/ssh-remote+my.ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank'],
    ['kiro', 'kiro://vscode-remote/ssh-remote+my.ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank'],
  ] as const)("%s's Remote-SSH link to the home folder in a new window", (editor, link) => {
    expect(editorRemoteLink(editor, 'my.ws.team-b.eks-demo.jk8s', remoteFolder(workspace))).toBe(link);
  });

  // The escaped column is what Go's URL.EscapedPath, which the plugin's open uses, prints for the folder.
  test.each([
    ['/data', '/data'],
    ['/home/coder/my project #1', '/home/coder/my%20project%20%231'],
    ['/data/a?b', '/data/a%3Fb'],
    ['/data/50%/naïve', '/data/50%25/na%C3%AFve'],
    ["/a(b)!*'", '/a%28b%29%21%2A%27'],
    ['/x$&+,;=:@~._-', '/x$&+,;=:@~._-'],
  ])('the link opens the folder %s, written as the plugin writes it', (folder, escaped) => {
    const link = editorRemoteLink('vscode', 'my.ws.team-b.eks-demo.jk8s', folder);
    expect(link).toBe(`vscode://vscode-remote/ssh-remote+my.ws.team-b.eks-demo.jk8s${escaped}?windowId=_blank`);
    const { pathname, search, hash } = new URL(link);
    expect([decodeURIComponent(pathname), search, hash]).toEqual([`/ssh-remote+my.ws.team-b.eks-demo.jk8s${folder}`, '?windowId=_blank', '']);
  });

  test.each([
    ['vscode', 'vscode:extension/ms-vscode-remote.remote-ssh'],
    ['cursor', 'cursor:extension/anysphere.remote-ssh'],
    ['kiro', 'kiro:extension/jeanp413.open-remote-ssh'],
  ] as const)("the link to %s's Remote-SSH extension opens its page inside that editor", (editor, link) => {
    expect(editorExtensionLink(editor)).toBe(link);
  });

  test('the commands name the alias, the context and the workspace with its namespace', () => {
    expect(sshCommand('my.ws.team-b.eks-demo.jk8s')).toBe('ssh my.ws.team-b.eks-demo.jk8s');
    expect(sshConfigCommand('eks-demo')).toBe('kubectl workspace ssh-config --write --context eks-demo --cluster-name eks-demo');
    expect(kubectlOpenCommand(workspace)).toBe('kubectl workspace open my.ws -n team-b');
  });

  // The plugin's open launches VS Code by default, so only another editor is named; the dialog knows the cluster
  // name and pins the kubectl context with it.
  test.each([
    ['vscode', 'kubectl workspace open my.ws -n team-b --context eks-demo'],
    ['cursor', 'kubectl workspace open my.ws -n team-b --context eks-demo --editor cursor'],
    ['kiro', 'kubectl workspace open my.ws -n team-b --context eks-demo --editor kiro'],
  ] as const)('the open command for a dialog named after %s', (editor, command) => {
    expect(kubectlOpenCommand(workspace, { editor, context: 'eks-demo' })).toBe(command);
  });

  // The command names the folder the links open, unless that is the plugin's own default.
  test.each([
    ['at the default folder', '/home/jovyan', undefined, 'kubectl workspace open my.ws -n team-b --context eks-demo'],
    ['at /data', '/data', undefined, 'kubectl workspace open my.ws -n team-b --context eks-demo --remote-path /data'],
    ['at /data, for Kiro', '/data', 'kiro', 'kubectl workspace open my.ws -n team-b --context eks-demo --remote-path /data --editor kiro'],
    ['at a folder with a space', '/data/my project', undefined, "kubectl workspace open my.ws -n team-b --context eks-demo --remote-path '/data/my project'"],
    // The mount path of a Public workspace is another user's text, and a quote or a `;` in it would end the word.
    ['at a folder no quoting keeps as one word', "/data/it's; id", undefined, 'kubectl workspace open my.ws -n team-b --context eks-demo'],
  ] as const)('the open command for a workspace with storage mounted %s', (_label, mountPath, editor, command) => {
    const mounted = makeWorkspace({ name: 'my.ws', metadata: { namespace: 'team-b' }, spec: { storage: { mountPath } } });
    expect(kubectlOpenCommand(mounted, { editor, context: 'eks-demo' })).toBe(command);
  });
});

// The host name each editor's Remote-SSH extension connects to for a link's host: the first read they share and what
// each takes from it, as in VS Code remote-ssh 0.128.0 (HostInfo.parse), Cursor remote-ssh 1.1.19
// (parseAuthorityNew) and Kiro open-remote-ssh 0.6.2 (parseEncoded). A host that does not decode is taken as a name.
type Entry = { hostName?: unknown } | null;
const READERS: [string, (entry: Entry, host: string) => unknown][] = [
  ['VS Code', (entry, host) => (entry && entry.hostName ? entry.hostName : host)],
  ['Cursor', (entry, host) => (!entry || typeof entry !== 'object' || Array.isArray(entry) ? host : entry.hostName)],
  ['Kiro', (entry, host) => (entry === null ? host : entry.hostName)],
];
function readByEach(host: string): unknown[] {
  let entry: Entry;
  try {
    entry = JSON.parse(Buffer.from(host, 'hex').toString());
  } catch {
    return READERS.map(() => host);
  }
  return READERS.map(([, hostNameOf]) => hostNameOf(entry, host));
}

describe("the host in an editor's link", () => {
  const FOLDER = '/home/jovyan';
  const aliasOf = (name: string) => `${name}.team-b.eks-demo.jk8s`;
  const hostOf = (link: string) => link.slice(link.indexOf('ssh-remote+') + 'ssh-remote+'.length, link.lastIndexOf(`${FOLDER}?windowId=_blank`));
  const encoded = (entry: object) => Buffer.from(JSON.stringify(entry)).toString('hex');
  const readings = (host: string) => readByEach(host).map((read, index) => `${READERS[index][0]}: ${String(read)}`);
  const allRead = (alias: string) => READERS.map(([editor]) => `${editor}: ${alias}`);

  // After the first, each name starts with hex digits that decode to no JSON, the last behind a byte order mark.
  test.each(['ml-training', 'data-science', 'e2e-vscode-1', '2024-forecast', '3090-run', 'efbbbf31-x'])(
    'a workspace named %s keeps its alias as the host, which every editor reads as that name',
    (name) => {
      const host = hostOf(editorRemoteLink('vscode', aliasOf(name), FOLDER));
      expect(host).toBe(aliasOf(name));
      expect(readings(host)).toEqual(allRead(aliasOf(name)));
    },
  );

  test.each([
    ['30-day-forecast', '30-day-forecast'],
    ['365-days', '365-days'],
    ['31', '31'],
    ['32bit-build', '32bit-build'],
    ['2031-plan', '2031-plan'],
    ["the hex of another host's entry", encoded({ hostName: 'x.io' })],
    ['the hex of an entry with ssh arguments', encoded({ hostName: 'x.io', sshArgs: ['-oProxyCommand=id'] })],
  ])('a workspace named %s, which the editors would read as an encoded host, gets its alias in the encoded form', (_label, name) => {
    const host = hostOf(editorRemoteLink('vscode', aliasOf(name), FOLDER));
    expect(host).toBe(encoded({ hostName: aliasOf(name) }));
    expect(readings(host)).toEqual(allRead(aliasOf(name)));
  });

  // The rule decodes the alias itself, where the extensions call Buffer.from(host, 'hex'). The sweep holds the two
  // together on every name that starts with one or two bytes of hex digits, in either case, or one byte and a digit.
  test('every editor reads the alias from the link, whichever hex digits the workspace name starts with', () => {
    const pairs = Array.from({ length: 256 }, (_, byte) => byte.toString(16).padStart(2, '0'));
    const prefixes = [...pairs, ...pairs.map((pair) => `${pair}7`), ...pairs.flatMap((first) => pairs.map((second) => `${first}${second}`))];
    const misread = prefixes
      .flatMap((prefix) => (/[a-f]/.test(prefix) ? [prefix, prefix.toUpperCase()] : [prefix]))
      .map((prefix) => aliasOf(`${prefix}-x`))
      .filter((alias) => readByEach(hostOf(editorRemoteLink('vscode', alias, FOLDER))).some((read) => read !== alias));
    expect(misread.slice(0, 5)).toEqual([]);
  });
});

test('the flags of the editors the open command does not launch by default, in the order the controls offer them', () => {
  expect(otherEditorFlags()).toBe('--editor cursor or --editor kiro');
});

describe('editorOrder', () => {
  test.each([
    ['no editor clicked', ['vscode', 'cursor', 'kiro'], undefined],
    ['Cursor clicked', ['cursor', 'vscode', 'kiro'], 'cursor'],
    ['Kiro clicked', ['kiro', 'vscode', 'cursor'], 'kiro'],
  ] as const)('%s -> %p', (_label, expected, first) => {
    expect(editorOrder(first)).toEqual(expected);
  });
});
