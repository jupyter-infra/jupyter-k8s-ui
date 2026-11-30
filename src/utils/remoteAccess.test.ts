import { describe, expect, test } from 'bun:test';
import { makeWorkspace } from '../test-utils';
import { canOpenOverSsh, isAliasLabel, kubectlOpenCommand, remoteAccessState, sshAlias, sshCommand, sshConfigCommand, vscodeRemoteLink } from './remoteAccess';

const available = [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }];
const progressing = [{ type: 'Progressing', status: 'True', reason: 'PullingImage', message: '' }];
const stopped = [{ type: 'Stopped', status: 'True', reason: 'Stopped', message: '' }];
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
  ])('%s -> %s', (_label, workspace, expected) => {
    expect(remoteAccessState(workspace, 'alice')).toBe(expected);
  });
});

describe('canOpenOverSsh', () => {
  test.each([
    [
      'the owner of a Running workspace that lists SSH',
      makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: withSsh } }),
      true,
    ],
    ['another viewer of a Public one', makeWorkspace({ owner: 'bob', status: { accessURL: '', conditions: available, connectionTypes: withSsh } }), true],
    [
      'another viewer of an OwnerOnly one',
      makeWorkspace({ owner: 'bob', spec: { accessType: 'OwnerOnly' }, status: { accessURL: '', conditions: available, connectionTypes: withSsh } }),
      false,
    ],
    ['a workspace still starting', makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: progressing, connectionTypes: withSsh } }), false],
    // An operator from before the field writes none: the workspace has a browser route only.
    ['a status without the field', makeWorkspace({ owner: 'alice', status: { accessURL: 'https://ws.example.com', conditions: available } }), false],
    ['a field that lists no SSH type', makeWorkspace({ owner: 'alice', status: { accessURL: '', conditions: available, connectionTypes: ['web-ui'] } }), false],
  ])('%s -> %p', (_label, workspace, expected) => {
    expect(canOpenOverSsh(workspace, 'alice')).toBe(expected);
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

  test("the link is VS Code's Remote-SSH link to the home folder in a new window", () => {
    expect(vscodeRemoteLink('my.ws.team-b.eks-demo.jk8s')).toBe('vscode://vscode-remote/ssh-remote+my.ws.team-b.eks-demo.jk8s/home/jovyan?windowId=_blank');
  });

  test('the commands name the alias, the context and the workspace with its namespace', () => {
    expect(sshCommand('my.ws.team-b.eks-demo.jk8s')).toBe('ssh my.ws.team-b.eks-demo.jk8s');
    expect(sshConfigCommand('eks-demo')).toBe('kubectl workspace ssh-config --write --context eks-demo --cluster-name eks-demo');
    expect(kubectlOpenCommand(workspace)).toBe('kubectl workspace open my.ws -n team-b');
  });
});
