import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Stack, Typography } from '@mui/material';
import type { ButtonProps } from '@mui/material';
import type { Workspace } from '../../types';
import { strings } from '../../constants';
import { useAuth } from '../../context';
import { useClusterAccess } from '../../api';
import { kubectlOpenCommand, remoteAccessState, sshAlias, sshCommand, sshConfigCommand, vscodeRemoteLink } from '../../utils';
import type { RemoteAccessState } from '../../utils';
import { NamespacedLink } from '../ui/NamespacedLink';
import { CopyButton, CopyIconButton } from '../ui/CopyButton';
import VSCodeLogo from '../../assets/logos/vscode.svg?react';
import styles from './RemoteAccess.module.css';

interface RemoteAccessProps {
  workspace: Workspace;
  // The label of the user's SSH entry, the cluster name the Kubectl Access page is configured with.
  clusterName: string;
}

type ButtonStyle = Pick<ButtonProps, 'size' | 'variant'>;

// The link is an anchor: the browser hands the vscode: scheme to the desktop app itself, and the link can be
// copied. The dialog opens alongside, because a page cannot tell whether the setup it describes is done.
export function OpenInVSCodeButton({ workspace, clusterName, size, variant }: RemoteAccessProps & ButtonStyle) {
  const [dialogOpen, setDialogOpen] = useState(false);
  return (
    <>
      <Button
        component="a"
        href={vscodeRemoteLink(sshAlias(workspace, clusterName))}
        onClick={() => setDialogOpen(true)}
        size={size}
        variant={variant}
        color="primary"
        startIcon={<VSCodeLogo width={18} height={18} aria-hidden="true" focusable="false" />}
      >
        {strings.vscode.open}
      </Button>
      <SetupDialog open={dialogOpen} onClose={() => setDialogOpen(false)} workspace={workspace} clusterName={clusterName} />
    </>
  );
}

export function CopySshCommandButton({ workspace, clusterName, iconOnly = false, size, variant }: RemoteAccessProps & ButtonStyle & { iconOnly?: boolean }) {
  const text = sshCommand(sshAlias(workspace, clusterName));
  return iconOnly ? (
    <CopyIconButton text={text} label={strings.vscode.copySsh} />
  ) : (
    <CopyButton text={text} label={strings.vscode.copySsh} size={size} variant={variant} />
  );
}

const REMOTE_ACCESS_TEXT: Record<Exclude<RemoteAccessState, 'ssh'>, string> = {
  pending: strings.vscode.remoteAccessPending,
  ownerOnly: strings.vscode.remoteAccessOwnerOnly,
  platform: strings.vscode.remoteAccessPlatform,
  none: strings.vscode.remoteAccessDisabled,
};

// The detail page's Remote access value: the controls when the viewer may connect over SSH, otherwise the reason
// there is no button. Without an alias label the plugin command stands in for the link, since the page cannot
// build the alias; while the cluster access answer is still on its way the row stays empty rather than painting
// the command and swapping it for the controls.
export function RemoteAccessValue({ workspace, clusterName }: { workspace: Workspace; clusterName: string | undefined }) {
  const { user } = useAuth();
  const state = remoteAccessState(workspace, user?.k8sUser);
  const { isLoading } = useClusterAccess(state === 'ssh');
  if (state !== 'ssh') return <>{REMOTE_ACCESS_TEXT[state]}</>;
  if (isLoading) return null;
  if (clusterName === undefined) return <CommandBlock command={kubectlOpenCommand(workspace)} />;
  return (
    <Stack direction="row" alignItems="center" justifyContent="flex-end" gap={0.5} flexWrap="wrap">
      <OpenInVSCodeButton workspace={workspace} clusterName={clusterName} size="small" variant="outlined" />
      <CopySshCommandButton workspace={workspace} clusterName={clusterName} iconOnly />
    </Stack>
  );
}

function CommandBlock({ command }: { command: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={1} className={styles.command}>
      <code className={styles.code}>{command}</code>
      <CopyIconButton text={command} label={strings.common.copyCommand(command)} />
    </Stack>
  );
}

function SetupDialog({ open, onClose, workspace, clusterName }: RemoteAccessProps & { open: boolean; onClose: () => void }) {
  const alias = sshAlias(workspace, clusterName);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{strings.vscode.open}</DialogTitle>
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
            <Typography variant="body2" sx={{ mb: 0.75 }}>
              {strings.vscode.stepSshConfig}
            </Typography>
            <CommandBlock command={sshConfigCommand(clusterName)} />
          </li>
          <li>
            <Typography variant="body2" sx={{ mb: 0.75 }}>
              {strings.vscode.stepConnect}
            </Typography>
            <CommandBlock command={sshCommand(alias)} />
            <Typography variant="body2" sx={{ mt: 1.5, mb: 0.75 }}>
              {strings.vscode.stepOpenCommand}
            </Typography>
            <CommandBlock command={kubectlOpenCommand(workspace)} />
          </li>
        </ol>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
          {strings.vscode.aliasNote(clusterName)}
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} variant="outlined">
          {strings.common.close}
        </Button>
        <Button component="a" href={vscodeRemoteLink(alias)} variant="contained">
          {strings.vscode.open}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
