import { useId, useState } from 'react';
import { Avatar, IconButton, ListItemIcon, ListSubheader, Menu, MenuItem, Tooltip, Typography } from '@mui/material';
import { Check } from '@mui/icons-material';
import { strings, EDITORS, EDITOR_INFO } from '../../constants';
import { setPreferredEditor, usePreferredEditor } from '../../hooks';
import styles from './Layout.module.css';

interface UserMenuProps {
  username: string;
}

// The profile menu holds the viewer's settings for this browser; today the editor that opens workspaces over SSH.
export function UserMenu({ username }: UserMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const preferred = usePreferredEditor();
  const menuId = useId();
  return (
    <>
      <Tooltip title={username}>
        <IconButton
          size="small"
          aria-label={strings.a11y.userMenu(username)}
          aria-haspopup="menu"
          aria-expanded={anchor !== null}
          aria-controls={anchor !== null ? menuId : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <Avatar className={styles.avatar} alt={username}>
            {username.charAt(0).toUpperCase()}
          </Avatar>
        </IconButton>
      </Tooltip>
      <Menu id={menuId} anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}>
        <ListSubheader disableSticky>{strings.remote.editorPreference}</ListSubheader>
        {EDITORS.map((editor) => (
          <MenuItem
            key={editor}
            role="menuitemradio"
            aria-checked={editor === preferred}
            selected={editor === preferred}
            onClick={() => {
              setPreferredEditor(editor);
              setAnchor(null);
            }}
          >
            <ListItemIcon>{editor === preferred ? <Check fontSize="small" /> : null}</ListItemIcon>
            <Typography variant="body2">{EDITOR_INFO[editor].name}</Typography>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
