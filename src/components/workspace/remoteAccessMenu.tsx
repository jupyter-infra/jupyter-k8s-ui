import type { KeyboardEvent, ReactNode } from 'react';
import { Divider, ListItemIcon, ListSubheader, MenuItem, Typography } from '@mui/material';
import { ContentCopy, Tune } from '@mui/icons-material';
import { strings, EDITOR_INFO } from '../../constants';
import type { RemoteAccessActions } from '../../hooks';
import { editorRemoteLink, openActions, sshCommand } from '../../utils';
import { editorIcon } from '../icons/editorIcon';

interface MenuContext {
  // Whether the viewer can open the workspace in a browser now, which makes the web Open the primary.
  browser: boolean;
  closeMenu: () => void;
  // The card's clipboard action; its outcome shows in the card's toast, outside the menu.
  copy: (text: string) => Promise<void>;
}

// A link answers Enter only, and every other entry of the menu answers Space as well.
function clickOnSpace(event: KeyboardEvent<HTMLAnchorElement>) {
  if (event.key !== ' ') return;
  event.preventDefault();
  event.currentTarget.click();
}

// The Remote access section of a card's menu: the editors that are not the primary, the copy and the setup entries.
// Empty without the SSH route, so the menu is unchanged for every other card. An array, since MUI's Menu does not
// accept a fragment as a child.
export function remoteAccessMenuItems(actions: RemoteAccessActions, { browser, closeMenu, copy }: MenuContext): ReactNode[] {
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
        onKeyDown={clickOnSpace}
      >
        <ListItemIcon>{editorIcon(editor)}</ListItemIcon>
        <Typography variant="body2">{strings.remote.openIn(EDITOR_INFO[editor].name)}</Typography>
      </MenuItem>
    )),
    <MenuItem
      key="copy-ssh"
      onClick={() => {
        closeMenu();
        void copy(sshCommand(alias));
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
