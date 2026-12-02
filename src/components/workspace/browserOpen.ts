import type { Workspace } from '../../types';
import { getWorkspaceStatus, isOwnerOrPublic } from '../../utils';
import { hasBrowserUI } from '../icons/appTypeLogo';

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
