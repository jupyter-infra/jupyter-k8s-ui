import type { ReactNode } from 'react';
import { Divider, ListItemIcon, ListSubheader, MenuItem, Typography } from '@mui/material';
import { ContentCopy, Tune } from '@mui/icons-material';
import { strings } from '../../constants';
import type { RemoteAccessActions } from '../../hooks';
import { sshCommand } from '../../utils';

interface MenuContext {
  closeMenu: () => void;
  // The card's clipboard action; its outcome shows in the card's toast, outside the menu.
  copy: (text: string) => Promise<void>;
}

// The Remote access section of a card's menu, empty without the SSH route. An array, since MUI's Menu does not
// accept a fragment as a child.
export function remoteAccessMenuItems(actions: RemoteAccessActions, { closeMenu, copy }: MenuContext): ReactNode[] {
  const alias = actions.alias;
  if (alias === undefined) return [];
  return [
    <Divider key="remote-access-divider" />,
    <ListSubheader key="remote-access-header" disableSticky>
      {strings.remote.remoteAccess}
    </ListSubheader>,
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
