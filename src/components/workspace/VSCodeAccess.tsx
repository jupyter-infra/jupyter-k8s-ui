import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Link, Stack, Tooltip, Typography } from '@mui/material';
import type { ButtonProps } from '@mui/material';
import { Check, ContentCopy, ErrorOutline, Terminal } from '@mui/icons-material';
import type { Workspace } from '../../types';
import { strings } from '../../constants';
import { useCopyToClipboard, type CopyState } from '../../hooks';
import { kubectlOpenCommand, sshAlias, sshCommand, sshConfigCommand, vscodeRemoteLink } from '../../utils';
import { NamespacedLink } from '../ui/NamespacedLink';
import VSCodeLogo from '../../assets/logos/vscode.svg?react';
import styles from './VSCodeAccess.module.css';

interface RemoteAccessProps {
  workspace: Workspace;
  // The cluster name the Kubectl Access page is configured with, the label of the user's SSH entry.
  clusterName: string;
}

type ButtonStyle = Pick<ButtonProps, 'size' | 'variant'>;

// The link is an anchor: the browser hands the vscode: scheme to the desktop app itself, and the link can be
// copied. The dialog opens alongside, because a page cannot tell whether the setup it describes is done.
export function OpenInVSCodeButton({ workspace, clusterName, size, variant }: RemoteAccessProps & ButtonStyle) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const alias = sshAlias(workspace, clusterName);
  const link = vscodeRemoteLink(alias);
  return (
    <>
      <Button
        component="a"
        href={link}
        onClick={() => setDialogOpen(true)}
        size={size}
        variant={variant}
        color="primary"
        startIcon={<VSCodeLogo width={18} height={18} aria-hidden="true" focusable="false" />}
      >
        {strings.vscode.open}
      </Button>
      <VSCodeSetupDialog open={dialogOpen} onClose={() => setDialogOpen(false)} workspace={workspace} clusterName={clusterName} alias={alias} link={link} />
    </>
  );
}

// The outcome of the last copy, shown in place of a button's idle label and icon.
const copyOutcome = (state: CopyState) =>
  state === 'copied'
    ? { label: strings.common.copied, icon: <Check fontSize="small" />, color: 'success' as const }
    : state === 'failed'
      ? { label: strings.common.copyFailed, icon: <ErrorOutline fontSize="small" />, color: 'error' as const }
      : undefined;

export function CopySshCommandIconButton({ workspace, clusterName }: RemoteAccessProps) {
  const [copyState, copy] = useCopyToClipboard();
  const outcome = copyOutcome(copyState);
  return (
    <Tooltip title={outcome?.label ?? strings.vscode.copySsh}>
      <IconButton
        size="small"
        onClick={() => copy(sshCommand(sshAlias(workspace, clusterName)))}
        aria-label={outcome?.label ?? strings.vscode.copySsh}
        color={outcome?.color ?? 'default'}
      >
        {outcome?.icon ?? <Terminal fontSize="small" />}
      </IconButton>
    </Tooltip>
  );
}

export function CopySshCommandButton({ workspace, clusterName, size, variant }: RemoteAccessProps & ButtonStyle) {
  const [copyState, copy] = useCopyToClipboard();
  const outcome = copyOutcome(copyState);
  return (
    <Button
      size={size}
      variant={variant}
      color={outcome?.color ?? 'primary'}
      startIcon={outcome?.icon ?? <Terminal fontSize="small" />}
      onClick={() => copy(sshCommand(sshAlias(workspace, clusterName)))}
    >
      {outcome?.label ?? strings.vscode.copySsh}
    </Button>
  );
}

function CommandBlock({ command }: { command: string }) {
  const [copyState, copy] = useCopyToClipboard();
  const outcome = copyOutcome(copyState);
  return (
    <Stack direction="row" alignItems="center" gap={1} className={styles.command}>
      <code className={styles.code}>{command}</code>
      <Tooltip title={outcome?.label ?? strings.common.copy}>
        <IconButton
          size="small"
          onClick={() => copy(command)}
          aria-label={outcome?.label ?? strings.vscode.copyCommand(command)}
          color={outcome?.color ?? 'default'}
        >
          {outcome?.icon ?? <ContentCopy fontSize="small" />}
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

interface VSCodeSetupDialogProps extends RemoteAccessProps {
  open: boolean;
  onClose: () => void;
  alias: string;
  link: string;
}

function VSCodeSetupDialog({ open, onClose, workspace, clusterName, alias, link }: VSCodeSetupDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="vscode-dialog-title">
      <DialogTitle id="vscode-dialog-title">{strings.vscode.dialogTitle}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          {strings.vscode.dialogIntro}
        </Typography>
        <ol className={styles.steps}>
          <li>
            <Typography variant="body2">
              {strings.vscode.stepEditorBefore}{' '}
              <Link href={strings.vscode.vscodeUrl} target="_blank" rel="noopener">
                {strings.vscode.stepEditorLink}
              </Link>{' '}
              {strings.vscode.stepEditorMid}{' '}
              <Link href={strings.vscode.remoteSshUrl} target="_blank" rel="noopener">
                {strings.vscode.stepExtensionLink}
              </Link>
              .
            </Typography>
          </li>
          <li>
            <Typography variant="body2">
              {strings.vscode.stepKubectlBefore}{' '}
              <Link component={NamespacedLink} to="/kubectl">
                {strings.vscode.stepKubectlLink}
              </Link>
              .
            </Typography>
          </li>
          <li>
            <Typography variant="body2">
              {strings.vscode.stepPluginBefore}{' '}
              <Link href={strings.vscode.releasesUrl} target="_blank" rel="noopener">
                {strings.vscode.stepPluginLink}
              </Link>
              {strings.vscode.stepPluginAfter}
            </Typography>
          </li>
          <li>
            <Typography variant="body2">{strings.vscode.stepSshConfig}</Typography>
            <CommandBlock command={sshConfigCommand(clusterName)} />
          </li>
          <li>
            <Typography variant="body2">{strings.vscode.stepConnect}</Typography>
            <CommandBlock command={sshCommand(alias)} />
            <Typography variant="body2" sx={{ mt: 1.5 }}>
              {strings.vscode.stepOpenCommand}
            </Typography>
            <CommandBlock command={kubectlOpenCommand(workspace)} />
          </li>
        </ol>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
          {strings.vscode.aliasNote(clusterName.toLowerCase())}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} variant="outlined">
          {strings.common.close}
        </Button>
        <Button component="a" href={link} variant="contained">
          {strings.vscode.openAgain}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
