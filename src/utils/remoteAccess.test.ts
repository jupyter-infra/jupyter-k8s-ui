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
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: withSsh } }),
      'ssh',
    ],
    ['another viewer of a Public one', makeWorkspace({ owner: 'bob', status: { accessURL: '', conditions: available, connectionTypes: withSsh } }), 'ssh'],
    [
      'another viewer of an OwnerOnly one',
      makeWorkspace({ owner: 'bob', spec: { accessType: 'OwnerOnly' }, status: { accessURL: '', conditions: available, connectionTypes: withSsh } }),
      'ownerOnly',
    ],
    // SSH wins over an editor type: the link works and the editor type is reached through the same route.
    [
      'SSH listed next to an editor type',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['ssh-over-websocket', 'vscode-remote'] } }),
      'ssh',
    ],
    [
      'an editor type without SSH, the plugin route',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['web-ui', 'vscode-remote'] } }),
      'platform',
    ],
    // The map keys the operator copies into the status are not case-checked; its pattern accepts both cases.
    [
      'an editor type in mixed case',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['Kiro-remote'] } }),
      'platform',
    ],
    [
      'a field that lists the browser only',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['web-ui'] } }),
      'none',
    ],
    // An operator from before the field writes none: the workspace has a browser route only.
    ['a status without the field', makeWorkspace({ owner: 'alice', status: { accessURL: 'https://ws.example.com', conditions: available } }), 'none'],
    // The operator clears the field outside Running, so nothing is known until then.
    ['a workspace still starting', makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: progressing, connectionTypes: withSsh } }), 'pending'],
    ['a stopped workspace', makeWorkspace({ owner: 'alice', spec: { desiredStatus: 'Stopped' }, status: { accessURL: '', conditions: stopped } }), 'pending'],
    // The field survives a failed access probe, but the connection API refuses a workspace that is not Available.
    [
      'a Degraded workspace whose field still lists SSH',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: degraded, connectionTypes: withSsh } }),
      'pending',
    ],
  ])('%s -> %s', (_label, workspace, expected) => {
    expect(remoteAccessState(workspace, 'alice')).toBe(expected);
  });
});

describe('isAliasLabel', () => {
  test.each([
    ['a configured name', 'eks-demo', true],
    ['the longest DNS label', 'c'.repeat(63), true],
    ['one character past a DNS label', 'c'.repeat(64), false],
    ['a character the label grammar forbids', 'my_cluster', false],
    ['no cluster access configuration', undefined, false],
  ])('%s -> %p', (_label, name, expected) => {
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
});

describe('editorOrder', () => {
  test.each([
    ['no choice yet', undefined, ['vscode', 'cursor', 'kiro']],
    ['nothing stored', null, ['vscode', 'cursor', 'kiro']],
    ['Cursor chosen last', 'cursor', ['cursor', 'vscode', 'kiro']],
    ['Kiro chosen last', 'kiro', ['kiro', 'vscode', 'cursor']],
    // A value this build does not know, from an older or newer build, falls back to the default order.
    ['a stored value naming no known editor', 'zed', ['vscode', 'cursor', 'kiro']],
  ])('%s -> %p', (_label, preferred, expected) => {
    expect(editorOrder(preferred)).toEqual(expected);
  });
});

describe('openActions', () => {
  const editors = editorOrder('cursor');

  test('a browser app with the SSH route: the browser is primary, every editor is in the menu in order', () => {
    expect(openActions({ browser: true, ssh: true, editors })).toEqual({ primary: { kind: 'browser' }, editors: ['cursor', 'vscode', 'kiro'] });
  });

  test('an app without a browser UI: the first editor is primary, the other two are in the menu', () => {
    expect(openActions({ browser: false, ssh: true, editors })).toEqual({ primary: { kind: 'editor', editor: 'cursor' }, editors: ['vscode', 'kiro'] });
  });

  test('a browser app without the SSH route: the browser alone, no menu', () => {
    expect(openActions({ browser: true, ssh: false, editors })).toEqual({ primary: { kind: 'browser' }, editors: [] });
  });

  test('no way in: nothing', () => {
    expect(openActions({ browser: false, ssh: false, editors })).toEqual({ primary: undefined, editors: [] });
  });
});
