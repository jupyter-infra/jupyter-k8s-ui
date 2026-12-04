import type { Workspace } from '../types';
import { EDITORS, EDITOR_INFO, type Editor } from '../constants/editors';
import { hasBrowserUI } from '../constants/appTypes';
import { getWorkspaceStatus, isOwnerOrPublic, isValidK8sName } from './workspace';

// The status.connectionTypes value for SSH over a WebSocket (jupyter-k8s#509).
const SSH_CONNECTION_TYPE = 'ssh-over-websocket';

// The last label of every alias the plugin's SSH configuration entry matches (Host *.<cluster>.jk8s).
const ALIAS_SUFFIX = 'jk8s';

// The plugin's default --remote-path, where the operator also mounts a workspace's storage when no path is set.
const DEFAULT_REMOTE_FOLDER = '/home/jovyan';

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

// The folder an editor opens: where the workspace's storage is mounted, a path the operator fills in from the
// template, so it exists whenever the workspace has storage. A path that is not absolute counts as unset.
export function remoteFolder(workspace: Workspace): string {
  const mountPath = workspace.spec.storage?.mountPath;
  return mountPath?.startsWith('/') ? mountPath : DEFAULT_REMOTE_FOLDER;
}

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

// The folder as the plugin's `open` writes it into the link (Go's URL.EscapedPath): every byte outside this set is
// percent-encoded, so a space, `#` or `?` in the folder stays part of the path.
function escapedPath(folder: string): string {
  return Array.from(new TextEncoder().encode(folder), (byte) => {
    const char = String.fromCharCode(byte);
    return /[A-Za-z0-9\-_.~$&+,/:;=@]/.test(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }).join('');
}

// The editor's Remote-SSH link with the scheme, path and windowId of `kubectl workspace open --editor <editor>`: the
// editor's own scheme, which is its key in constants/editors.ts, on the shared path; windowId=_blank opens a new window.
export const editorRemoteLink = (editor: Editor, alias: string, folder: string): string =>
  `${editor}://vscode-remote/ssh-remote+${linkHost(alias)}${escapedPath(folder)}?windowId=_blank`;

// The page of an editor's Remote-SSH extension inside the editor itself, where its Install button is: each editor
// opens <scheme>:extension/<id> in its extensions view.
export const editorExtensionLink = (editor: Editor): string => `${editor}:extension/${EDITOR_INFO[editor].extensionId}`;

// The editors with `first` moved to the front, for a dialog named after the editor the viewer clicked.
export function editorOrder(first?: Editor): Editor[] {
  if (first === undefined) return [...EDITORS];
  return [first, ...EDITORS.filter((editor) => editor !== first)];
}

// The install command in the shape the plugin itself prints for pasting: --cluster-name pins the label the page
// builds the alias with, even where the context already has an entry under another name.
export const sshConfigCommand = (clusterName: string): string => `kubectl workspace ssh-config --write --context ${clusterName} --cluster-name ${clusterName}`;

// A folder as one word of a command the viewer pastes, quoted when it holds a space. Undefined for any other
// character: the folder is another user's text on a Public workspace, and no quoting holds in every shell.
function shellWord(folder: string): string | undefined {
  if (/^[A-Za-z0-9_./-]+$/.test(folder)) return folder;
  return /^[A-Za-z0-9_./ -]+$/.test(folder) ? `'${folder}'` : undefined;
}

// The editor the plugin's `open` launches when no --editor is given.
export const DEFAULT_OPEN_EDITOR: Editor = 'vscode';

// The --editor flags of the editors `open` does not launch by default, as the setup dialog names them.
export const otherEditorFlags = (): string =>
  EDITORS.filter((editor) => editor !== DEFAULT_OPEN_EDITOR)
    .map((editor) => `--editor ${editor}`)
    .join(' or ');

// The plugin's `open` launches VS Code unless --editor names another editor, looks the workspace up in the current
// kubectl context unless --context names the one the Kubectl Access script creates for the cluster, and opens its
// default folder unless --remote-path names the one the editor links open.
export function kubectlOpenCommand(workspace: Workspace, { editor, context }: { editor?: Editor; context?: string } = {}): string {
  const folder = remoteFolder(workspace);
  const remotePath = folder === DEFAULT_REMOTE_FOLDER ? undefined : shellWord(folder);
  return [
    `kubectl workspace open ${workspace.metadata.name} -n ${workspace.metadata.namespace}`,
    context !== undefined && `--context ${context}`,
    remotePath !== undefined && `--remote-path ${remotePath}`,
    editor !== undefined && editor !== DEFAULT_OPEN_EDITOR && `--editor ${editor}`,
  ]
    .filter(Boolean)
    .join(' ');
}
