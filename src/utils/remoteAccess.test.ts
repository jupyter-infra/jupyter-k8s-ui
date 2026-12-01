import { describe, expect, test } from 'bun:test';
import { makeWorkspace } from '../test-utils';
import {
  editorOrder,
  editorRemoteLink,
  isAliasLabel,
  kubectlOpenCommand,
  openActions,
  remoteAccessState,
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
    // An operator from before the field writes none: the workspace has a browser route only.
    ['a status without the field', 'none', makeWorkspace({ owner: 'alice', status: { accessURL: 'https://ws.example.com', conditions: available } })],
    // The operator clears the field outside Running, so nothing is known until then.
    ['a workspace still starting', 'pending', makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: progressing, connectionTypes: withSsh } })],
    ['a stopped workspace', 'pending', makeWorkspace({ owner: 'alice', spec: { desiredStatus: 'Stopped' }, status: { accessURL: '', conditions: stopped } })],
    // The field survives a failed access probe, but the connection API refuses a workspace that is not Available.
    [
      'a Degraded workspace whose field still lists SSH',
      'pending',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: degraded, connectionTypes: withSsh } }),
    ],
  ])('%s -> %s', (_label, expected, workspace) => {
    expect(remoteAccessState(workspace, 'alice')).toBe(expected);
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
    expect(editorRemoteLink(editor, 'my.ws.team-b.eks-demo.jk8s')).toBe(link);
  });

  test('the commands name the alias, the context and the workspace with its namespace', () => {
    expect(sshCommand('my.ws.team-b.eks-demo.jk8s')).toBe('ssh my.ws.team-b.eks-demo.jk8s');
    expect(sshConfigCommand('eks-demo')).toBe('kubectl workspace ssh-config --write --context eks-demo --cluster-name eks-demo');
    expect(kubectlOpenCommand(workspace)).toBe('kubectl workspace open my.ws -n team-b');
  });

  // The plugin's open launches VS Code by default, so only another editor is named.
  test.each([
    ['vscode', 'kubectl workspace open my.ws -n team-b'],
    ['cursor', 'kubectl workspace open my.ws -n team-b --editor cursor'],
    ['kiro', 'kubectl workspace open my.ws -n team-b --editor kiro'],
  ] as const)('the open command for a dialog named after %s', (editor, command) => {
    expect(kubectlOpenCommand(workspace, editor)).toBe(command);
  });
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

describe('openActions', () => {
  test.each([
    [
      'a browser app with the SSH route: the browser is primary, every editor is in the menu in order',
      true,
      true,
      { kind: 'browser' },
      ['vscode', 'cursor', 'kiro'],
    ],
    ['an app without a browser UI: VS Code is primary, the other two are in the menu', false, true, { kind: 'editor', editor: 'vscode' }, ['cursor', 'kiro']],
    ['a browser app without the SSH route: the browser alone, no menu', true, false, { kind: 'browser' }, []],
    ['no way in: nothing', false, false, undefined, []],
  ])('%s', (_label, browser, ssh, primary, editors) => {
    expect(openActions({ browser, ssh })).toEqual({ primary, editors });
  });
});
