import { useState } from 'react';
import type { Workspace } from '../types';
import type { Editor } from '../constants';
import { useRemoteAccess, type RemoteAccess } from '../api';
import { remoteFolder, sshAlias } from '../utils';

// What the viewer can do with a workspace over SSH, and the dialog state the controls share.
export interface RemoteAccessActions extends RemoteAccess {
  // The alias the plugin routes, built from the cluster name and undefined without one.
  alias: string | undefined;
  // The folder the editor links open, where the workspace's storage is mounted.
  folder: string;
  // The setup dialog, and the editor it was last opened for (undefined from the setup entry); the editor outlives
  // the open flag so the dialog keeps its title through the closing transition.
  dialog: { open: boolean; editor: Editor | undefined };
  openDialog: (editor?: Editor) => void;
  closeDialog: () => void;
}

export function useRemoteAccessActions(workspace: Workspace): RemoteAccessActions {
  const remoteAccess = useRemoteAccess(workspace);
  const { clusterName } = remoteAccess;
  const [dialog, setDialog] = useState<{ open: boolean; editor: Editor | undefined }>({ open: false, editor: undefined });
  const alias = clusterName === undefined ? undefined : sshAlias(workspace, clusterName);
  // Closed when the SSH route goes away: the dialog unmounts without its onClose, and a flag left true would reopen
  // it by itself once the route is back.
  if (dialog.open && clusterName === undefined) setDialog({ ...dialog, open: false });
  return {
    ...remoteAccess,
    alias,
    folder: remoteFolder(workspace),
    dialog,
    openDialog: (editor) => setDialog({ open: true, editor }),
    closeDialog: () => setDialog((current) => ({ ...current, open: false })),
  };
}
