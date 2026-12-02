import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Stack, Typography } from '@mui/material';
import type { Workspace } from '../../types';
import { strings, EDITORS, EDITOR_INFO } from '../../constants';
import type { Editor } from '../../constants';
import { editorOrder, editorRemoteLink, kubectlOpenCommand, sshAlias, sshCommand, sshConfigCommand } from '../../utils';
import type { RemoteAccessActions } from '../../hooks';
import { editorIcon } from '../icons/editorIcon';
import { hasBrowserUI } from '../icons/appTypeLogo';
import type { RemoteAccessState } from '../../utils';
import { NamespacedLink } from '../ui/NamespacedLink';
import { CopyIconButton } from '../ui/CopyButton';
import styles from './RemoteAccess.module.css';

const REMOTE_ACCESS_TEXT: Record<Exclude<RemoteAccessState, 'ssh' | 'pending'>, string> = {
  ownerOnly: strings.remote.remoteAccessOwnerOnly,
  platform: strings.remote.remoteAccessPlatform,
  none: strings.remote.remoteAccessDisabled,
};

// The setup dialog behind a set of controls, rendered once next to them; nothing without an SSH route to set up.
export function RemoteAccessDialog({ workspace, actions }: { workspace: Workspace; actions: RemoteAccessActions }) {
  if (actions.clusterName === undefined) return null;
  return <SetupDialog workspace={workspace} clusterName={actions.clusterName} actions={actions} />;
}

const EDITOR_BUTTON_SX = {
  minWidth: 0,
  backgroundColor: 'background.paper',
  color: 'text.primary',
  borderColor: 'divider',
  '& .MuiButton-startIcon': { mr: 0.75 },
  '&:hover': { borderColor: 'text.secondary', backgroundColor: 'action.hover' },
} as const;

interface EditorButtonsProps {
  actions: RemoteAccessActions;
  alias: string;
  size?: 'small' | 'medium';
}

// One button per editor, with its logo and its name. A button is a link, so the browser hands the scheme to the
// desktop app; its click also opens the setup dialog, since a page cannot tell whether the machine is set up.
function EditorButtons({ actions, alias, size = 'small' }: EditorButtonsProps) {
  return (
    <>
      {EDITORS.map((editor) => (
        <Button
          key={editor}
          component="a"
          href={editorRemoteLink(editor, alias)}
          aria-label={strings.remote.openIn(EDITOR_INFO[editor].name)}
          onClick={() => actions.openDialog(editor)}
          size={size}
          variant="outlined"
          color="inherit"
          startIcon={editorIcon(editor, size === 'small' ? 16 : 18)}
          sx={EDITOR_BUTTON_SX}
        >
          {EDITOR_INFO[editor].name}
        </Button>
      ))}
    </>
  );
}

// The editors a workspace opens in, under one caption; nothing without the SSH route. The dialog the buttons open
// is the page's RemoteAccessDialog.
export function OpenInEditors({ actions, size }: { actions: RemoteAccessActions; size?: 'small' | 'medium' }) {
  const { alias } = actions;
  if (alias === undefined) return null;
  return (
    <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
      <WayCaption>{strings.remote.openInCaption}</WayCaption>
      <EditorButtons actions={actions} alias={alias} size={size} />
    </Stack>
  );
}

// Why a running workspace offers the viewer no way in, for the detail page's Remote access row. Undefined where
// there is nothing to explain: a browser app has its web open, and no workspace has a way in while it is not
// running. Undefined too while the viewer's identity is on its way, so the row never paints a reason and swaps it.
export function remoteAccessReason(workspace: Workspace, actions: RemoteAccessActions): string | undefined {
  if (actions.isLoading || actions.state === 'ssh' || actions.state === 'pending') return undefined;
  if (hasBrowserUI(workspace.spec.appType)) return undefined;
  return REMOTE_ACCESS_TEXT[actions.state];
}

// The content of the detail page's Remote access panel: each way in under its caption, the editors and the command
// for a terminal, then the link to the setup both need. Without an alias label the plugin command stands in, since
// the page cannot build the alias, and the setup dialog has no alias to show.
export function RemoteAccessControls({ workspace, actions }: { workspace: Workspace; actions: RemoteAccessActions }) {
  const { alias } = actions;
  return (
    <div className={styles.ways}>
      {alias !== undefined && (
        <>
          <WayCaption>{strings.remote.openInCaption}</WayCaption>
          <Stack direction="row" gap={1} flexWrap="wrap">
            <EditorButtons actions={actions} alias={alias} size="medium" />
          </Stack>
        </>
      )}
      <WayCaption>{strings.remote.terminalCaption}</WayCaption>
      <CommandBlock command={alias !== undefined ? sshCommand(alias) : kubectlOpenCommand(workspace)} />
      {alias !== undefined && (
        <Link component="button" variant="caption" onClick={() => actions.openDialog()} className={styles.setupLink}>
          {strings.remote.setup}
        </Link>
      )}
    </div>
  );
}

function WayCaption({ children }: { children: string }) {
  return (
    <Typography variant="caption" color="text.secondary" component="span">
      {children}
    </Typography>
  );
}

export function CommandBlock({ command }: { command: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={1} className={styles.command}>
      <code className={styles.code}>{command}</code>
      <CopyIconButton text={command} label={strings.common.copyCommand(command)} />
    </Stack>
  );
}

interface SetupDialogProps {
  workspace: Workspace;
  // The label of the viewer's SSH entry, the cluster name the Kubectl Access page is configured with.
  clusterName: string;
  actions: RemoteAccessActions;
}

// The setup steps a page cannot check: the editor, kubectl, the plugin, the SSH entry. An editor the viewer clicked
// comes first in the editor list and names the title and the final button; opened from the setup entry, the dialog
// ends with every editor's button.
export function SetupDialog({ workspace, clusterName, actions }: SetupDialogProps) {
  const { open, editor } = actions.dialog;
  const alias = sshAlias(workspace, clusterName);
  const editors = editorOrder(editor);
  const editorName = editor && EDITOR_INFO[editor].name;
  return (
    <Dialog open={open} onClose={actions.closeDialog} maxWidth="sm" fullWidth>
      <DialogTitle>{editorName ? strings.remote.openIn(editorName) : strings.remote.setupTitle}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          {editorName ? strings.remote.dialogIntro(editorName) : strings.remote.setupIntro}
        </Typography>
        <ol className={styles.steps}>
          <li>
            <Typography variant="body2">
              {strings.remote.stepEditorBefore}{' '}
              {editors.map((id, index) => (
                <EditorMention key={id} editor={id} last={index === editors.length - 1} />
              ))}{' '}
              {strings.remote.stepExtensionBefore}{' '}
              {editors.map((id, index) => (
                <ExtensionMention key={id} editor={id} last={index === editors.length - 1} />
              ))}
            </Typography>
          </li>
          <li>
            <Typography variant="body2">
              {strings.remote.stepKubectlBefore}{' '}
              <Link component={NamespacedLink} to="/kubectl">
                {strings.remote.stepKubectlLink}
              </Link>
              .
            </Typography>
          </li>
          <li>
            <Typography variant="body2">
              {strings.remote.stepPluginBefore}{' '}
              <Link href={strings.remote.pluginInstallUrl} target="_blank" rel="noopener">
                {strings.remote.stepPluginLink}
              </Link>
              {strings.remote.stepPluginAfter}
            </Typography>
          </li>
          <li>
            <Typography variant="body2" sx={{ mb: 0.75 }}>
              {strings.remote.stepSshConfig}
            </Typography>
            <CommandBlock command={sshConfigCommand(clusterName)} />
          </li>
          <li>
            <Typography variant="body2" sx={{ mb: 0.75 }}>
              {strings.remote.stepConnect(editorName)}
            </Typography>
            <CommandBlock command={sshCommand(alias)} />
            <Typography variant="body2" sx={{ mt: 1.5, mb: 0.75 }}>
              {strings.remote.stepOpenCommand}
            </Typography>
            <CommandBlock command={kubectlOpenCommand(workspace, editor)} />
          </li>
        </ol>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
          {strings.remote.aliasNote(clusterName)}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, justifyContent: editor ? 'flex-end' : 'space-between' }}>
        <Button onClick={actions.closeDialog} variant="outlined">
          {strings.common.close}
        </Button>
        {editor && editorName ? (
          <Button component="a" href={editorRemoteLink(editor, alias)} variant="contained">
            {strings.remote.openIn(editorName)}
          </Button>
        ) : (
          <OpenInEditors actions={actions} size="medium" />
        )}
      </DialogActions>
    </Dialog>
  );
}

// One editor in the install sentence: its download link and the separator after it ("VS Code, Cursor, or Kiro.").
function EditorMention({ editor, last }: { editor: Editor; last: boolean }) {
  const info = EDITOR_INFO[editor];
  return (
    <>
      {last && `${strings.remote.stepEditorLast} `}
      <Link href={info.downloadUrl} target="_blank" rel="noopener">
        {info.name}
      </Link>
      {last ? '.' : ', '}
    </>
  );
}

// One editor's Remote-SSH extension in the install step: its identifier, linked where its gallery has a public page.
function ExtensionMention({ editor, last }: { editor: Editor; last: boolean }) {
  const { name, extension } = EDITOR_INFO[editor];
  const id = <code className={styles.inlineCode}>{extension.id}</code>;
  return (
    <>
      {extension.url ? (
        <Link href={extension.url} target="_blank" rel="noopener">
          {id}
        </Link>
      ) : (
        id
      )}
      {` ${strings.remote.stepExtensionFor} ${name}`}
      {last ? '.' : ', '}
    </>
  );
}
