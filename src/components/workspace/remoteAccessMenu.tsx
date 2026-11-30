import { useState, type ReactNode } from 'react';
import { Divider, ListItemIcon, ListSubheader, MenuItem, Typography } from '@mui/material';
import { ContentCopy, OpenInNew, Tune } from '@mui/icons-material';
import type { Workspace } from '../../types';
import { strings, EDITORS, EDITOR_INFO } from '../../constants';
import type { Editor } from '../../constants';
import { useRemoteAccess } from '../../api';
import { useCopyToClipboard, type CopyState } from '../../hooks';
import { editorRemoteLink, openActions, sshAlias, sshCommand } from '../../utils';
import type { RemoteAccessState } from '../../utils';
import VSCodeLogo from '../../assets/logos/vscode.svg?react';

// What the viewer can do with a workspace over SSH, and the dialog and copy state the controls share.
export interface RemoteAccessActions {
  state: RemoteAccessState;
  isLoading: boolean;
  // The alias label once the viewer may connect over SSH, undefined otherwise; `alias` is built from it.
  clusterName: string | undefined;
  alias: string | undefined;
  // Every editor, in the order the controls offer them.
  editors: Editor[];
  // The setup dialog, and the editor it was last opened for (undefined from the setup entry); the editor outlives
  // the open flag so the dialog keeps its title through the closing transition.
  dialog: { open: boolean; editor: Editor | undefined };
  openDialog: (editor?: Editor) => void;
  closeDialog: () => void;
  copySsh: () => void;
  copyState: CopyState;
}

export function useRemoteAccessActions(workspace: Workspace): RemoteAccessActions {
  const { state, clusterName, isLoading } = useRemoteAccess(workspace);
  const [dialog, setDialog] = useState<{ open: boolean; editor: Editor | undefined }>({ open: false, editor: undefined });
  const [copyState, copy] = useCopyToClipboard();
  const alias = clusterName === undefined ? undefined : sshAlias(workspace, clusterName);
  return {
    state,
    isLoading,
    clusterName,
    alias,
    editors: [...EDITORS],
    dialog,
    openDialog: (editor) => setDialog({ open: true, editor }),
    closeDialog: () => setDialog((current) => ({ ...current, open: false })),
    copySsh: () => {
      if (alias !== undefined) void copy(sshCommand(alias));
    },
    copyState,
  };
}

export function editorIcon(editor: Editor): ReactNode {
  return editor === 'vscode' ? <VSCodeLogo width={18} height={18} aria-hidden="true" focusable="false" /> : <OpenInNew fontSize="small" />;
}

// The Remote access section of a card's menu: the editors that are not the primary, the copy and the setup entries.
// Empty without the SSH route, so the menu is unchanged for every other card.
export function remoteAccessMenuItems(actions: RemoteAccessActions, browser: boolean, closeMenu: () => void): ReactNode[] {
  const alias = actions.alias;
  if (alias === undefined) return [];
  const { editors } = openActions({ browser, ssh: true });
  return [
    <Divider key="remote-access-divider" />,
    <ListSubheader key="remote-access-header" disableSticky>
      {strings.remote.remoteAccess}
    </ListSubheader>,
    ...editors.map((editor) => (
      <MenuItem
        key={editor}
        component="a"
        href={editorRemoteLink(editor, alias)}
        onClick={() => {
          closeMenu();
          actions.openDialog(editor);
        }}
      >
        <ListItemIcon>{editorIcon(editor)}</ListItemIcon>
        <Typography variant="body2">{strings.remote.openIn(EDITOR_INFO[editor].name)}</Typography>
      </MenuItem>
    )),
    <MenuItem
      key="copy-ssh"
      onClick={() => {
        closeMenu();
        actions.copySsh();
      }}
    >
      <ListItemIcon>
        <ContentCopy fontSize="small" />
      </ListItemIcon>
      <Typography variant="body2">{strings.remote.copySsh}</Typography>
    </MenuItem>,
    <MenuItem
      key="setup"
      onClick={() => {
        closeMenu();
        actions.openDialog();
      }}
    >
      <ListItemIcon>
        <Tune fontSize="small" />
      </ListItemIcon>
      <Typography variant="body2">{strings.remote.setup}</Typography>
    </MenuItem>,
  ];
}
