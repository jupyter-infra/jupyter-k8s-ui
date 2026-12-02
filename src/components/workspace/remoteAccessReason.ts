import type { Workspace } from '../../types';
import { strings } from '../../constants';
import type { RemoteAccessActions } from '../../hooks';
import type { RemoteAccessState } from '../../utils';
import { hasBrowserUI } from '../icons/appTypeLogo';

const REMOTE_ACCESS_TEXT: Record<Exclude<RemoteAccessState, 'ssh' | 'notRunning'>, string> = {
  ownerOnly: strings.remote.remoteAccessOwnerOnly,
  platform: strings.remote.remoteAccessPlatform,
  none: strings.remote.remoteAccessDisabled,
};

// Why a running workspace offers the viewer no way in, for the detail page's Remote access row. Undefined where
// there is nothing to explain: a browser app has its web open, and no workspace has a way in while it is not
// running. Undefined too while the viewer's identity is on its way, so the row never paints a reason and swaps it.
export function remoteAccessReason(workspace: Workspace, actions: RemoteAccessActions): string | undefined {
  if (actions.isLoading || actions.state === 'ssh' || actions.state === 'notRunning') return undefined;
  if (hasBrowserUI(workspace.spec.appType)) return undefined;
  return REMOTE_ACCESS_TEXT[actions.state];
}
