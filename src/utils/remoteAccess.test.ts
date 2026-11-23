import { describe, expect, test } from 'bun:test';
import { makeWorkspace } from '../test-utils';
import { canOpenOverSsh, isAliasLabel, kubectlOpenCommand, sshAlias, sshCommand, sshConfigCommand, vscodeRemoteLink } from './remoteAccess';

const available = [{ type: 'Available', status: 'True', reason: 'Ready', message: '' }];
const progressing = [{ type: 'Progressing', status: 'True', reason: 'PullingImage', message: '' }];
const withSsh = ['web-ui', 'ssh-over-websocket'];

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
    ['a configured name', 'Demo-Cluster', true],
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

  test('the alias is <workspace>.<namespace>.<cluster>.jk8s with the cluster name lowercased, as the plugin derives it', () => {
    expect(sshAlias(workspace, 'Demo-Cluster')).toBe('my.ws.team-b.demo-cluster.jk8s');
  });

  test("the link is VS Code's Remote-SSH link to the home folder in a new window", () => {
    expect(vscodeRemoteLink('my.ws.team-b.demo-cluster.jk8s')).toBe(
      'vscode://vscode-remote/ssh-remote+my.ws.team-b.demo-cluster.jk8s/home/jovyan?windowId=_blank',
    );
  });

  test('the commands name the alias, the context as configured and the workspace with its namespace', () => {
    expect(sshCommand('my.ws.team-b.demo-cluster.jk8s')).toBe('ssh my.ws.team-b.demo-cluster.jk8s');
    expect(sshConfigCommand('Demo-Cluster')).toBe('kubectl workspace ssh-config --write --context Demo-Cluster');
    expect(kubectlOpenCommand(workspace)).toBe('kubectl workspace open my.ws -n team-b');
  });
});
