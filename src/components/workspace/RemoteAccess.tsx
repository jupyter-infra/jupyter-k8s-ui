import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Stack, Typography } from '@mui/material';
import type { Workspace } from '../../types';
import { strings, EDITOR_INFO } from '../../constants';
import type { Editor } from '../../constants';
import { useRemoteAccess } from '../../api';
import { editorOrder, editorRemoteLink, kubectlOpenCommand, sshAlias, sshCommand, sshConfigCommand } from '../../utils';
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

// The detail page's Remote access value: a copy button for the SSH command when the viewer may connect over SSH,
// otherwise the reason there is no way in. Without an alias label the plugin command stands in, since the page
// cannot build the alias. While the viewer's identity or the cluster access answer is still on its way the row stays
// empty rather than painting a reason or the plugin command and swapping it afterwards.
export function RemoteAccessValue({ workspace }: { workspace: Workspace }) {
  const { state, clusterName, isLoading } = useRemoteAccess(workspace);
  if (isLoading) return null;
  if (state !== 'ssh') return <>{REMOTE_ACCESS_TEXT[state]}</>;
  if (clusterName === undefined) return <CommandBlock command={kubectlOpenCommand(workspace)} className={styles.commandFull} />;
  return <CopyButton text={sshCommand(sshAlias(workspace, clusterName))} label={strings.remote.copySsh} size="small" variant="outlined" />;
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
  // The editor the viewer clicked; undefined when the dialog was opened from the setup entry of the menu.
  editor: Editor | undefined;
  onOpenEditor: (editor: Editor) => void;
}

// The setup steps a page cannot check: the editor, kubectl, the plugin, the SSH entry. The editor the viewer
// clicked comes first in the editor list and names the title and the final button.
export function SetupDialog({ open, onClose, workspace, clusterName, editor, onOpenEditor }: SetupDialogProps) {
  const alias = sshAlias(workspace, clusterName);
  const editors = editorOrder(editor);
  const target = editor ?? editors[0];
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
        <Button component="a" href={editorRemoteLink(target, alias)} onClick={() => onOpenEditor(target)} variant="contained">
          {strings.remote.openIn(targetName)}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// One editor in the install sentence: its download link, its Remote - SSH extension link when it installs that
// separately, and the separator its position calls for ("VS Code and its Remote - SSH extension, Cursor, or Kiro.").
function EditorMention({ editor, position }: { editor: Editor; position: 'first' | 'middle' | 'last' }) {
  const info = EDITOR_INFO[editor];
  return (
    <>
      {position === 'last' && `${strings.remote.stepEditorLast} `}
      <Link href={info.downloadUrl} target="_blank" rel="noopener">
        {info.name}
      </Link>
      {info.extensionUrl && (
        <>
          {` ${strings.remote.stepEditorExtension} `}
          <Link href={info.extensionUrl} target="_blank" rel="noopener">
            {strings.remote.stepExtensionLink}
          </Link>
        </>
      )}
      {position === 'last' ? '.' : ', '}
    </>
  );
}
