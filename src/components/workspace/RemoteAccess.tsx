import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Stack, Typography } from '@mui/material';
import type { ButtonProps } from '@mui/material';
import { OpenInNew, Tune } from '@mui/icons-material';
import type { Workspace } from '../../types';
import { strings, DEFAULT_EDITOR, EDITOR_INFO } from '../../constants';
import type { Editor } from '../../constants';
import { editorOrder, editorRemoteLink, kubectlOpenCommand, openActions, sshAlias, sshCommand, sshConfigCommand } from '../../utils';
import { editorIcon, type RemoteAccessActions } from './remoteAccessMenu';
import type { RemoteAccessState } from '../../utils';
import { NamespacedLink } from '../ui/NamespacedLink';
import { CopyButton, CopyIconButton } from '../ui/CopyButton';
import styles from './RemoteAccess.module.css';

const REMOTE_ACCESS_TEXT: Record<Exclude<RemoteAccessState, 'ssh'>, string> = {
  pending: strings.remote.remoteAccessPending,
  ownerOnly: strings.remote.remoteAccessOwnerOnly,
  platform: strings.remote.remoteAccessPlatform,
  none: strings.remote.remoteAccessDisabled,
};

// The setup dialog behind a set of controls, rendered once next to them; nothing without an SSH route to set up.
export function RemoteAccessDialog({ workspace, actions }: { workspace: Workspace; actions: RemoteAccessActions }) {
  if (actions.clusterName === undefined) return null;
  return (
    <SetupDialog
      open={actions.dialog.open}
      onClose={actions.closeDialog}
      workspace={workspace}
      clusterName={actions.clusterName}
      editor={actions.dialog.editor}
    />
  );
}

interface OpenPrimaryButtonProps {
  actions: RemoteAccessActions;
  // Whether the viewer can open the workspace in a browser now.
  browser: boolean;
  onOpenBrowser: () => void;
  browserLabel: string;
  size?: ButtonProps['size'];
  variant?: ButtonProps['variant'];
}

// The workspace's native way in: the browser for an app with a browser UI, else VS Code. The editor button is a
// link, so the browser hands the scheme to the desktop app; its click also opens the setup dialog (the page's
// RemoteAccessDialog), since a page cannot tell whether the machine is set up. Nothing renders when the viewer has
// no way in.
export function OpenPrimaryButton({ actions, browser, onOpenBrowser, browserLabel, size, variant }: OpenPrimaryButtonProps) {
  const { primary } = openActions({ browser, ssh: actions.alias !== undefined });
  if (primary === undefined) return null;
  if (primary.kind === 'browser') {
    return (
      <Button size={size} variant={variant} color="primary" startIcon={<OpenInNew fontSize="small" />} onClick={onOpenBrowser}>
        {browserLabel}
      </Button>
    );
  }
  if (actions.alias === undefined) return null;
  return (
    <Button
      component="a"
      href={editorRemoteLink(primary.editor, actions.alias)}
      onClick={() => actions.openDialog(primary.editor)}
      size={size}
      variant={variant}
      color="primary"
      startIcon={editorIcon(primary.editor)}
    >
      {strings.remote.openIn(EDITOR_INFO[primary.editor].name)}
    </Button>
  );
}

// The detail page's Remote access value: every editor as a link, the copy and the setup entries when the viewer may
// connect over SSH, otherwise the reason there is no way in. Without an alias label the plugin command stands in,
// since the page cannot build the alias. While the viewer's identity or the cluster access answer is still on its way
// the row stays empty rather than painting a reason or the plugin command and swapping it afterwards. The dialog
// the setup entry opens is the page's RemoteAccessDialog.
export function RemoteAccessValue({ workspace, actions }: { workspace: Workspace; actions: RemoteAccessActions }) {
  if (actions.isLoading) return null;
  if (actions.state !== 'ssh') return <>{REMOTE_ACCESS_TEXT[actions.state]}</>;
  const { alias } = actions;
  if (alias === undefined) return <CommandBlock command={kubectlOpenCommand(workspace)} className={styles.commandFull} />;
  return (
    <Stack alignItems="flex-end" gap={0.5}>
      <Typography variant="body2" component="span">
        {strings.remote.rowOpenIn}{' '}
        {actions.editors.map((editor, index) => (
          <span key={editor}>
            {index > 0 && ` ${strings.remote.separator} `}
            <Link
              href={editorRemoteLink(editor, alias)}
              aria-label={strings.remote.openIn(EDITOR_INFO[editor].name)}
              onClick={() => actions.openDialog(editor)}
            >
              {EDITOR_INFO[editor].name}
            </Link>
          </span>
        ))}
      </Typography>
      <Stack direction="row" gap={0.5} flexWrap="wrap" justifyContent="flex-end">
        <CopyButton text={sshCommand(alias)} label={strings.remote.copySsh} size="small" />
        <Button size="small" startIcon={<Tune fontSize="small" />} onClick={() => actions.openDialog()}>
          {strings.remote.setup}
        </Button>
      </Stack>
    </Stack>
  );
}

export function CommandBlock({ command, className }: { command: string; className?: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={1} className={className ? `${styles.command} ${className}` : styles.command}>
      <code className={styles.code}>{command}</code>
      <CopyIconButton text={command} label={strings.common.copyCommand(command)} />
    </Stack>
  );
}

interface SetupDialogProps {
  open: boolean;
  onClose: () => void;
  workspace: Workspace;
  // The label of the viewer's SSH entry, the cluster name the Kubectl Access page is configured with.
  clusterName: string;
  // The editor the viewer clicked; undefined when the dialog was opened from the setup entry.
  editor: Editor | undefined;
}

// The setup steps a page cannot check: the editor, kubectl, the plugin, the SSH entry. The editor the viewer
// clicked, or else VS Code, comes first in the editor list and names the title and the final button.
export function SetupDialog({ open, onClose, workspace, clusterName, editor }: SetupDialogProps) {
  const alias = sshAlias(workspace, clusterName);
  const editors = editorOrder(editor);
  const target = editor ?? DEFAULT_EDITOR;
  const targetName = EDITOR_INFO[target].name;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{editor ? strings.remote.openIn(targetName) : strings.remote.setupTitle}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          {editor ? strings.remote.dialogIntro(targetName) : strings.remote.setupIntro}
        </Typography>
        <ol className={styles.steps}>
          <li>
            <Typography variant="body2">
              {strings.remote.stepEditorBefore}{' '}
              {editors.map((id, index) => (
                <EditorMention key={id} editor={id} position={index === 0 ? 'first' : index === editors.length - 1 ? 'last' : 'middle'} />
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
              <Link href={strings.remote.releasesUrl} target="_blank" rel="noopener">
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
              {strings.remote.stepConnect(targetName)}
            </Typography>
            <CommandBlock command={sshCommand(alias)} />
            <Typography variant="body2" sx={{ mt: 1.5, mb: 0.75 }}>
              {strings.remote.stepOpenCommand}
            </Typography>
            <CommandBlock command={kubectlOpenCommand(workspace)} />
          </li>
        </ol>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
          {strings.remote.aliasNote(clusterName)}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} variant="outlined">
          {strings.common.close}
        </Button>
        <Button component="a" href={editorRemoteLink(target, alias)} variant="contained">
          {strings.remote.openIn(targetName)}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// One editor in the install sentence: its download link and the separator its position calls for
// ("VS Code, Cursor, or Kiro.").
function EditorMention({ editor, position }: { editor: Editor; position: 'first' | 'middle' | 'last' }) {
  const info = EDITOR_INFO[editor];
  return (
    <>
      {position === 'last' && `${strings.remote.stepEditorLast} `}
      <Link href={info.downloadUrl} target="_blank" rel="noopener">
        {info.name}
      </Link>
      {position === 'last' ? '.' : ', '}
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
