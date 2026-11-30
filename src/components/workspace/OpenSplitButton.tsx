import { useId, useState } from 'react';
import { Button, ButtonGroup, Divider, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import type { ButtonProps } from '@mui/material';
import { ArrowDropDown, ContentCopy, OpenInNew, Tune } from '@mui/icons-material';
import type { Workspace } from '../../types';
import { strings, EDITOR_INFO } from '../../constants';
import type { Editor } from '../../constants';
import { useSshClusterName } from '../../api';
import { useCopyToClipboard, usePreferredEditor } from '../../hooks';
import { editorOrder, editorRemoteLink, openActions, sshAlias, sshCommand } from '../../utils';
import { CopyStatus } from '../ui/CopyButton';
import { SetupDialog } from './RemoteAccess';
import VSCodeLogo from '../../assets/logos/vscode.svg?react';
import styles from './OpenSplitButton.module.css';

interface OpenSplitButtonProps {
  workspace: Workspace;
  // Whether the viewer can open the workspace in a browser now.
  browser: boolean;
  onOpenBrowser: () => void;
  browserLabel: string;
  size?: ButtonProps['size'];
  variant?: ButtonProps['variant'];
}

// Every way into a workspace behind one control: the primary button is the workspace's native way in, the browser
// for an app with a browser UI and otherwise the viewer's editor, and the arrow lists the rest. Editor entries are
// links, so the browser hands the scheme to the desktop app; the click also opens the setup dialog, since a page
// cannot tell whether the machine is set up. Nothing renders when the viewer has no way in.
export function OpenSplitButton({ workspace, browser, onOpenBrowser, browserLabel, size, variant }: OpenSplitButtonProps) {
  const clusterName = useSshClusterName(workspace);
  const [preferred, setPreferred] = usePreferredEditor(clusterName);
  const { primary, editors } = openActions({ browser, ssh: clusterName !== undefined, editors: editorOrder(preferred) });
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<{ editor: Editor | undefined } | null>(null);
  const [copyState, copy] = useCopyToClipboard();
  const menuId = useId();
  if (!primary) return null;

  const alias = clusterName === undefined ? undefined : sshAlias(workspace, clusterName);
  const closeMenu = () => setMenuAnchor(null);
  const openEditor = (editor: Editor) => {
    setPreferred(editor);
    closeMenu();
    setDialog({ editor });
  };
  const editorIcon = (editor: Editor) =>
    editor === 'vscode' ? <VSCodeLogo width={18} height={18} aria-hidden="true" focusable="false" /> : <OpenInNew fontSize="small" />;

  return (
    <>
      <ButtonGroup size={size} variant={variant} color="primary" className={styles.group}>
        {primary.kind === 'browser' ? (
          <Button startIcon={<OpenInNew fontSize="small" />} onClick={onOpenBrowser}>
            {browserLabel}
          </Button>
        ) : (
          <Button
            component="a"
            href={editorRemoteLink(primary.editor, alias!)}
            onClick={() => openEditor(primary.editor)}
            startIcon={editorIcon(primary.editor)}
          >
            {strings.remote.openIn(EDITOR_INFO[primary.editor].name)}
          </Button>
        )}
        {alias !== undefined && (
          <Button
            aria-label={strings.remote.moreWaysToOpen}
            aria-haspopup="menu"
            aria-expanded={menuAnchor !== null}
            aria-controls={menuAnchor !== null ? menuId : undefined}
            onClick={(event) => setMenuAnchor(event.currentTarget)}
            className={styles.arrow}
          >
            <ArrowDropDown fontSize="small" />
          </Button>
        )}
      </ButtonGroup>
      {alias !== undefined && clusterName !== undefined && (
        <>
          <Menu id={menuId} anchorEl={menuAnchor} open={menuAnchor !== null} onClose={closeMenu}>
            {editors.map((editor) => (
              <MenuItem key={editor} component="a" href={editorRemoteLink(editor, alias)} onClick={() => openEditor(editor)}>
                <ListItemIcon>{editorIcon(editor)}</ListItemIcon>
                <ListItemText>{strings.remote.openIn(EDITOR_INFO[editor].name)}</ListItemText>
              </MenuItem>
            ))}
            <Divider />
            <MenuItem
              onClick={() => {
                closeMenu();
                void copy(sshCommand(alias));
              }}
            >
              <ListItemIcon>
                <ContentCopy fontSize="small" />
              </ListItemIcon>
              <ListItemText>{strings.remote.copySsh}</ListItemText>
            </MenuItem>
            <MenuItem
              onClick={() => {
                closeMenu();
                setDialog({ editor: undefined });
              }}
            >
              <ListItemIcon>
                <Tune fontSize="small" />
              </ListItemIcon>
              <ListItemText>{strings.remote.setup}</ListItemText>
            </MenuItem>
          </Menu>
          <CopyStatus state={copyState} />
          <SetupDialog
            open={dialog !== null}
            onClose={() => setDialog(null)}
            workspace={workspace}
            clusterName={clusterName}
            editor={dialog?.editor}
            onOpenEditor={setPreferred}
          />
        </>
      )}
    </>
  );
}
