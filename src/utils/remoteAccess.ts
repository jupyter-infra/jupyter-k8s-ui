import type { Workspace } from '../types';
import { getWorkspaceStatus, isOwnerOrPublic, isValidK8sName } from './workspace';

// The WorkspaceConnection type the operator lists when the workspace's access strategy carries SSH over a
// WebSocket; kubectl-workspace serves it as the OpenSSH ProxyCommand (jupyter-k8s#509).
export const SSH_CONNECTION_TYPE = 'ssh-over-websocket';

// The last label of every alias the plugin's SSH configuration entry matches (Host *.<cluster>.jk8s).
const ALIAS_SUFFIX = 'jk8s';

// The folder VS Code opens, the workspace user's home where the persistent volume is mounted.
const REMOTE_HOME = '/home/jovyan';

// Whether the viewer may reach this workspace over SSH: Running, the owner-or-Public rule of the Open
// button, and SSH among the connection types. A status without the field predates the field and routes a
// browser only.
export function canOpenOverSsh(workspace: Workspace, k8sUser: string | null | undefined): boolean {
  return (
    getWorkspaceStatus(workspace) === 'Running' &&
    isOwnerOrPublic(workspace, k8sUser) &&
    (workspace.status?.connectionTypes?.includes(SSH_CONNECTION_TYPE) ?? false)
  );
}

// Whether a cluster name can be the label of an alias: one DNS label once lowercased, the plugin's rule.
// Beyond 63 characters the plugin refuses the name and the user installs the entry under a name of their own,
// which the page cannot know.
export function isAliasLabel(clusterName: string | undefined): clusterName is string {
  return clusterName !== undefined && isValidK8sName(clusterName.toLowerCase());
}

// The alias the plugin routes, <workspace>.<namespace>.<cluster>.jk8s. The cluster label is the kubeconfig
// context name lowercased, the plugin's default; the Kubectl Access page names the context after the
// cluster, so the two agree unless the user installed the entry with --cluster-name.
export function sshAlias(workspace: Workspace, clusterName: string): string {
  return `${workspace.metadata.name}.${workspace.metadata.namespace}.${clusterName.toLowerCase()}.${ALIAS_SUFFIX}`;
}

export const sshCommand = (alias: string): string => `ssh ${alias}`;

// VS Code's Remote-SSH link as `kubectl workspace open` builds it; windowId=_blank opens a new window.
export const vscodeRemoteLink = (alias: string): string => `vscode://vscode-remote/ssh-remote+${alias}${REMOTE_HOME}?windowId=_blank`;

export const sshConfigCommand = (contextName: string): string => `kubectl workspace ssh-config --write --context ${contextName}`;

export const kubectlOpenCommand = (workspace: Workspace): string => `kubectl workspace open ${workspace.metadata.name} -n ${workspace.metadata.namespace}`;
