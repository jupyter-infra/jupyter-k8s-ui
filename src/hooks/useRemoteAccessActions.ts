import { useState } from 'react';
import type { Workspace } from '../types';
import type { Editor } from '../constants';
import { useRemoteAccess } from '../api';
import { sshAlias } from '../utils';
import type { RemoteAccessState } from '../utils';

// What the viewer can do with a workspace over SSH, and the dialog state the controls share.
export interface RemoteAccessActions {
  state: RemoteAccessState;
  isLoading: boolean;
  // The alias label once the viewer may connect over SSH, undefined otherwise; `alias` is built from it.
  clusterName: string | undefined;
  alias: string | undefined;
  // The setup dialog, and the editor it was last opened for (undefined from the setup entry); the editor outlives
  // the open flag so the dialog keeps its title through the closing transition.
  dialog: { open: boolean; editor: Editor | undefined };
  openDialog: (editor?: Editor) => void;
  closeDialog: () => void;
}

export function useRemoteAccessActions(workspace: Workspace): RemoteAccessActions {
  const { state, clusterName, isLoading } = useRemoteAccess(workspace);
  const [dialog, setDialog] = useState<{ open: boolean; editor: Editor | undefined }>({ open: false, editor: undefined });
  const alias = clusterName === undefined ? undefined : sshAlias(workspace, clusterName);
  // Closed when the SSH route goes away: the dialog unmounts without its onClose, and a flag left true would reopen
  // it by itself once the route is back.
  if (dialog.open && clusterName === undefined) setDialog({ ...dialog, open: false });
  return {
    state,
    isLoading,
    clusterName,
    alias,
    dialog,
    openDialog: (editor) => setDialog({ open: true, editor }),
    closeDialog: () => setDialog((current) => ({ ...current, open: false })),
  };
}
