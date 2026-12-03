import type { Workspace } from '../types';
import { EDITORS, type Editor } from '../constants/editors';
import { hasBrowserUI } from '../constants/appTypes';
import { getWorkspaceStatus, isOwnerOrPublic, isValidK8sName } from './workspace';

// The status.connectionTypes value for SSH over a WebSocket (jupyter-k8s#509).
const SSH_CONNECTION_TYPE = 'ssh-over-websocket';

// The last label of every alias the plugin's SSH configuration entry matches (Host *.<cluster>.jk8s).
const ALIAS_SUFFIX = 'jk8s';

// The plugin's default --remote-path, the folder VS Code opens.
const REMOTE_HOME = '/home/jovyan';

// The "{ide}-remote" connection types, which an editor reaches through a handler of its own and not through the
// kubectl-workspace plugin: hyphen-separated alphanumeric segments ending in -remote, the operator's
// IsRemoteConnectionType rule.
const REMOTE_TYPE_PATTERN = /^[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*-remote$/;

// Whether the viewer has a way into a workspace from their own computer. The operator lists the connection types of
// a running workspace and clears them when it stops, so a workspace that is not Running tells nothing. The field is
// also absent without an access strategy and on operators before v0.5.0.
export type RemoteAccessState = 'notRunning' | 'ssh' | 'ownerOnly' | 'platform' | 'none';

export function remoteAccessState(workspace: Workspace, k8sUser: string | null | undefined): RemoteAccessState {
  if (getWorkspaceStatus(workspace) !== 'Running') return 'notRunning';
  const types = workspace.status?.connectionTypes ?? [];
  const ssh = types.includes(SSH_CONNECTION_TYPE);
  if (!ssh && !types.some((type) => REMOTE_TYPE_PATTERN.test(type))) return 'none';
  // The operator authorizes the viewer before it looks at the connection type, so either route is the owner's.
  if (!isOwnerOrPublic(workspace, k8sUser)) return 'ownerOnly';
  return ssh ? 'ssh' : 'platform';
}

// Whether the viewer can open the workspace's web app: it runs and has an access URL, the viewer is its owner or
// it is Public, and its app type serves a browser UI. The card and the detail page share the rule.
export function canOpenInBrowser(workspace: Workspace, k8sUser: string | null | undefined): boolean {
  return (
    getWorkspaceStatus(workspace) === 'Running' &&
    Boolean(workspace.status?.accessURL) &&
    isOwnerOrPublic(workspace, k8sUser) &&
    hasBrowserUI(workspace.spec.appType)
  );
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

// Buffer.from(host, 'hex').toString() as the Remote-SSH extensions run it: the leading pairs of hex digits, as text.
function leadingHexText(host: string): string {
  const pairs = /^(?:[0-9a-f]{2})*/i.exec(host)?.[0] ?? '';
  const bytes = Uint8Array.from(pairs.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
}

// The extensions try a link's host as hex of JSON before they take it as a name, so an alias that decodes (a
// workspace named 30-day-forecast) is written the way they encode a host themselves, hex of {"hostName": alias}.
function linkHost(alias: string): string {
  try {
    JSON.parse(leadingHexText(alias));
  } catch {
    return alias;
  }
  const entry = new TextEncoder().encode(JSON.stringify({ hostName: alias }));
  return Array.from(entry, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// The editor's Remote-SSH link with the scheme, path and windowId of `kubectl workspace open --editor <editor>`: the
// editor's own scheme, which is its key in constants/editors.ts, on the shared path; windowId=_blank opens a new window.
export const editorRemoteLink = (editor: Editor, alias: string): string =>
  `${editor}://vscode-remote/ssh-remote+${linkHost(alias)}${REMOTE_HOME}?windowId=_blank`;

// The editors with `first` moved to the front, for a dialog named after the editor the viewer clicked.
export function editorOrder(first?: Editor): Editor[] {
  if (first === undefined) return [...EDITORS];
  return [first, ...EDITORS.filter((editor) => editor !== first)];
}

// The install command in the shape the plugin itself prints for pasting: --cluster-name pins the label the page
// builds the alias with, even where the context already has an entry under another name.
export const sshConfigCommand = (clusterName: string): string => `kubectl workspace ssh-config --write --context ${clusterName} --cluster-name ${clusterName}`;

// The plugin's `open` launches VS Code unless --editor names another editor, and looks the workspace up in the
// current kubectl context unless --context names the one the Kubectl Access script creates for the cluster.
export function kubectlOpenCommand(workspace: Workspace, { editor, context }: { editor?: Editor; context?: string } = {}): string {
  const target = `kubectl workspace open ${workspace.metadata.name} -n ${workspace.metadata.namespace}`;
  const command = context === undefined ? target : `${target} --context ${context}`;
  return editor === undefined || editor === 'vscode' ? command : `${command} --editor ${editor}`;
}
