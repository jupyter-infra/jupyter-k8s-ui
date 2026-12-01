import type { Workspace } from '../types';
import { DEFAULT_EDITOR, EDITORS, EDITOR_INFO, type Editor } from '../constants/editors';
import { getWorkspaceStatus, isOwnerOrPublic, isValidK8sName } from './workspace';

// The status.connectionTypes value for SSH over a WebSocket (jupyter-k8s#509).
const SSH_CONNECTION_TYPE = 'ssh-over-websocket';

// The last label of every alias the plugin's SSH configuration entry matches (Host *.<cluster>.jk8s).
const ALIAS_SUFFIX = 'jk8s';

// The plugin's default --remote-path, the folder VS Code opens.
const REMOTE_HOME = '/home/jovyan';

// The "{ide}-remote" connection types an editor reaches through its own handler, typically a plugin: hyphen-separated
// alphanumeric segments ending in -remote, the operator's IsRemoteConnectionType rule.
const REMOTE_TYPE_PATTERN = /^[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*-remote$/;

// What the detail page says about remote access. The operator writes connectionTypes only while the workspace
// runs and clears it otherwise, so nothing is known about a workspace that is not Running. A status without the
// field comes from an operator before the field and routes a browser only.
export type RemoteAccessState = 'pending' | 'ssh' | 'ownerOnly' | 'platform' | 'none';

export function remoteAccessState(workspace: Workspace, k8sUser: string | null | undefined): RemoteAccessState {
  if (getWorkspaceStatus(workspace) !== 'Running') return 'pending';
  const types = workspace.status?.connectionTypes ?? [];
  const ssh = types.includes(SSH_CONNECTION_TYPE);
  if (!ssh && !types.some((type) => REMOTE_TYPE_PATTERN.test(type))) return 'none';
  // The operator authorizes the viewer before it looks at the connection type, so either route is the owner's.
  if (!isOwnerOrPublic(workspace, k8sUser)) return 'ownerOnly';
  return ssh ? 'ssh' : 'platform';
}

// Beyond 63 characters the plugin refuses the cluster name as the alias label, and the user installs the entry
// under a name of their own, which the page cannot know.
export function isAliasLabel(clusterName: string | undefined): clusterName is string {
  return clusterName !== undefined && isValidK8sName(clusterName);
}

// The alias the plugin routes, <workspace>.<namespace>.<cluster>.jk8s. The plugin takes the label from the
// kubectl context name, which the Kubectl Access script sets to the cluster name.
export function sshAlias(workspace: Workspace, clusterName: string): string {
  return `${workspace.metadata.name}.${workspace.metadata.namespace}.${clusterName}.${ALIAS_SUFFIX}`;
}

export const sshCommand = (alias: string): string => `ssh ${alias}`;

// The editor's Remote-SSH link as `kubectl workspace open --editor <editor>` builds it: the editor's own scheme on
// the shared path; windowId=_blank opens a new window.
export const editorRemoteLink = (editor: Editor, alias: string): string =>
  `${EDITOR_INFO[editor].scheme}://vscode-remote/ssh-remote+${alias}${REMOTE_HOME}?windowId=_blank`;

// The editors with `first` moved to the front, for a dialog named after the editor the viewer clicked.
export function editorOrder(first?: Editor): Editor[] {
  if (first === undefined) return [...EDITORS];
  return [first, ...EDITORS.filter((editor) => editor !== first)];
}

export type OpenAction = { kind: 'browser' } | { kind: 'editor'; editor: Editor };

export interface OpenActions {
  // The workspace's native way in: the browser when the app has a browser UI, else the default editor.
  primary: OpenAction | undefined;
  // The editors the menu lists, in order; empty without the SSH route.
  editors: Editor[];
}

// `browser`: the viewer can open the workspace in a browser now; `ssh`: the SSH route is offered to the viewer.
export function openActions({ browser, ssh }: { browser: boolean; ssh: boolean }): OpenActions {
  if (browser) return { primary: { kind: 'browser' }, editors: ssh ? [...EDITORS] : [] };
  if (ssh) return { primary: { kind: 'editor', editor: DEFAULT_EDITOR }, editors: EDITORS.filter((editor) => editor !== DEFAULT_EDITOR) };
  return { primary: undefined, editors: [] };
}

// The install command in the shape the plugin itself prints for pasting: --cluster-name pins the label the page
// builds the alias with, even where the context already has an entry under another name.
export const sshConfigCommand = (clusterName: string): string => `kubectl workspace ssh-config --write --context ${clusterName} --cluster-name ${clusterName}`;

// The plugin's `open` launches VS Code unless --editor names another editor.
export function kubectlOpenCommand(workspace: Workspace, editor?: Editor): string {
  const command = `kubectl workspace open ${workspace.metadata.name} -n ${workspace.metadata.namespace}`;
  return editor === undefined || editor === 'vscode' ? command : `${command} --editor ${editor}`;
}
