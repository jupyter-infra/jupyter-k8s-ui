import { Card, CardContent, Typography, IconButton, Chip, Button, Menu, MenuItem, ListItemIcon, Stack, Box, Divider } from '@mui/material';
import { PlayArrow, Stop, OpenInNew, MoreVert, Delete, Circle, Speed, Memory, DeveloperBoard, Storage, Info, Edit } from '@mui/icons-material';
import { useState } from 'react';
import { useCopyToClipboard, useNamespacedNavigate, useRemoteAccessActions } from '../../hooks';
import type { Workspace } from '../../types';
import { useStartWorkspace, useStopWorkspace, useDeleteWorkspace } from '../../api';
import { useAuth } from '../../context';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import {
  getWorkspaceStatus,
  getWorkspaceStatusLabel,
  getStatusChipColor,
  isOwner as checkIsOwner,
  getWorkspaceOwner,
  isOwnerOrPublic,
  acceleratorLimits,
  formatCpuCores,
  formatMemoryGiB,
} from '../../utils';
import { getAppTypeLogo, hasBrowserUI } from '../icons/appTypeLogo';
import { COPY_TOAST_MS, CopyToast } from '../ui/CopyButton';
import { OpenInEditors, RemoteAccessDialog } from './RemoteAccess';
import { remoteAccessMenuItems } from './remoteAccessMenu';
import { strings, ACCELERATOR_LABELS } from '../../constants';
import styles from './WorkspaceCard.module.css';

interface WorkspaceCardProps {
  workspace: Workspace;
}

export function WorkspaceCard({ workspace }: WorkspaceCardProps) {
  const { user } = useAuth();
  const navigate = useNamespacedNavigate();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const startMutation = useStartWorkspace();
  const stopMutation = useStopWorkspace();
  const deleteMutation = useDeleteWorkspace();

  const { metadata, spec, status } = workspace;

  // Template pill: the workspace's templateRef name (if any). No-template workspaces show
  // no pill.
  const templateLabel = spec.templateRef?.name ?? null;
  const workspaceStatus = getWorkspaceStatus(workspace);
  // Color and the action buttons key on the status word, not on the chip text.
  const { label: statusLabel, title: statusTitle } = getWorkspaceStatusLabel(workspace);
  const accessURL = status?.accessURL;

  const owner = getWorkspaceOwner(workspace);
  const ownerMatch = checkIsOwner(owner, user?.k8sUser);

  const canOpen = workspaceStatus === 'Running' && accessURL && isOwnerOrPublic(workspace, user?.k8sUser) && hasBrowserUI(spec.appType);
  const remote = useRemoteAccessActions(workspace);
  const [copyState, copy] = useCopyToClipboard(COPY_TOAST_MS);
  const isRunning = spec.desiredStatus === 'Running';

  const handleOpen = () => {
    if (accessURL && canOpen) window.open(accessURL, '_blank', 'noopener,noreferrer');
  };

  const handleMenuOpen = (e: React.MouseEvent<HTMLElement>) => setAnchorEl(e.currentTarget);
  const handleMenuClose = () => setAnchorEl(null);

  const handleDeleteClick = () => {
    handleMenuClose();
    setDeleteDialogOpen(true);
  };

  const handleViewDetails = () => navigate(`/workspace/${metadata.name}`, { namespace: metadata.namespace });
  const handleEdit = () => navigate(`/workspace/${metadata.name}/edit`, { namespace: metadata.namespace });

  // Advanced edit is offered only to the owner and only while Stopped, to avoid
  // mutating a live workspace's spec (for now).
  const canEdit = ownerMatch && workspaceStatus === 'Stopped';

  const handleDeleteConfirm = () => {
    deleteMutation.mutate(metadata.name, { onSettled: () => setDeleteDialogOpen(false) });
  };

  const handleStart = () => startMutation.mutate(metadata.name);
  const handleStop = () => stopMutation.mutate(metadata.name);
  const handleCancelDelete = () => setDeleteDialogOpen(false);

  return (
    <>
      <Card className={styles.card} aria-label={strings.a11y.workspaceCard(spec.displayName ?? metadata.name, statusLabel)}>
        <CardContent className={styles.cardContent}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 2 }}>
            <Stack direction="row" gap={1.5} sx={{ flex: 1, minWidth: 0 }}>
              {/* App logo (from appType), scaled to the height of the title+name block.
                  aria-hidden (decorative) so it carries a data-testid for e2e instead. */}
              <Box className={styles.appLogo} aria-hidden="true" data-testid="workspace-app-logo">
                {getAppTypeLogo(spec.appType, 36)}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h6" component="h3" noWrap sx={{ mb: 0.5 }}>
                  {spec.displayName ?? metadata.name}
                </Typography>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {metadata.name}
                </Typography>
              </Box>
            </Stack>
            <IconButton size="small" onClick={handleMenuOpen} aria-label={strings.workspace.moreOptions}>
              <MoreVert />
            </IconButton>
          </Stack>

          <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 2.5, flexWrap: 'wrap' }}>
            <Chip
              icon={<Circle sx={{ fontSize: 8 }} />}
              label={statusLabel}
              title={statusTitle}
              size="small"
              color={getStatusChipColor(workspaceStatus)}
              variant="outlined"
            />
            <Chip label={spec.image?.split('/').pop() ?? spec.image} size="small" variant="outlined" className={styles.imageChip} title={spec.image} />
            {templateLabel && <Chip label={templateLabel} size="small" variant="outlined" className={styles.imageChip} title={templateLabel} />}
            {/* "Private" reflects accessType (who can connect) — matching the create/edit
                Private toggle, which drives accessType only. ownershipType (edit/delete
                rights) is decoupled and not surfaced here. */}
            {spec.accessType === 'OwnerOnly' && <Chip label={strings.common.private} size="small" className={styles.privateChip} />}
          </Stack>

          {/* Human units matching the form's vocabulary (spec quantities like "8Gi" parse
              to the same numbers the sliders show). Distinct glyph per resource kind:
              Speed=CPU, Memory=RAM, Storage=disk, DeveloperBoard=accelerators. */}
          <Stack direction="row" gap={2} sx={{ color: 'text.secondary', flexWrap: 'wrap' }}>
            <Stack direction="row" alignItems="center" gap={0.5}>
              <Speed sx={{ fontSize: 16 }} />
              <Typography variant="caption">{spec.resources?.limits?.cpu ? `${formatCpuCores(spec.resources.limits.cpu)} CPU` : '— CPU'}</Typography>
            </Stack>
            <Stack direction="row" alignItems="center" gap={0.5}>
              <Memory sx={{ fontSize: 16 }} />
              <Typography variant="caption">{spec.resources?.limits?.memory ? formatMemoryGiB(spec.resources.limits.memory) : '—'}</Typography>
            </Stack>
            {acceleratorLimits(spec.resources?.limits).map(([key, count]) => (
              <Stack key={key} direction="row" alignItems="center" gap={0.5}>
                <DeveloperBoard sx={{ fontSize: 16 }} />
                <Typography variant="caption">
                  {count} {ACCELERATOR_LABELS[key] ?? key}
                </Typography>
              </Stack>
            ))}
            <Stack direction="row" alignItems="center" gap={0.5}>
              <Storage sx={{ fontSize: 16 }} />
              <Typography variant="caption">{spec.storage?.size ? formatMemoryGiB(spec.storage.size) : '—'}</Typography>
            </Stack>
          </Stack>
        </CardContent>

        <Box className={styles.actions}>
          {remote.alias !== undefined && (
            <Box className={styles.editors}>
              <OpenInEditors actions={remote} />
            </Box>
          )}
          <Button size="small" startIcon={<Info fontSize="small" />} onClick={handleViewDetails} color="secondary">
            {strings.workspace.details}
          </Button>
          {canOpen && (
            <Button size="small" startIcon={<OpenInNew fontSize="small" />} onClick={handleOpen} color="primary">
              {strings.workspace.open}
            </Button>
          )}
          {canEdit && (
            <Button size="small" startIcon={<Edit fontSize="small" />} onClick={handleEdit} color="secondary">
              {strings.workspace.edit}
            </Button>
          )}
          {ownerMatch &&
            (isRunning ? (
              <Button size="small" startIcon={<Stop fontSize="small" />} onClick={handleStop} disabled={stopMutation.isPending} color="secondary">
                {strings.workspace.stop}
              </Button>
            ) : (
              <Button size="small" startIcon={<PlayArrow fontSize="small" />} onClick={handleStart} disabled={startMutation.isPending} color="primary">
                {strings.workspace.start}
              </Button>
            ))}
        </Box>

        <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleMenuClose}>
          <MenuItem onClick={handleViewDetails}>
            <ListItemIcon>
              <Info fontSize="small" />
            </ListItemIcon>
            <Typography variant="body2">{strings.workspace.viewDetails}</Typography>
          </MenuItem>
          {canEdit && (
            <MenuItem
              onClick={() => {
                handleMenuClose();
                handleEdit();
              }}
            >
              <ListItemIcon>
                <Edit fontSize="small" />
              </ListItemIcon>
              <Typography variant="body2">{strings.workspace.edit}</Typography>
            </MenuItem>
          )}
          {remoteAccessMenuItems(remote, { closeMenu: handleMenuClose, copy })}
          {/* Delete stays last, so a slip below the other entries lands outside the menu. */}
          {ownerMatch && <Divider />}
          {ownerMatch && (
            <MenuItem onClick={handleDeleteClick}>
              <ListItemIcon>
                <Delete fontSize="small" color="error" />
              </ListItemIcon>
              <Typography variant="body2" color="error">
                {strings.common.delete}
              </Typography>
            </MenuItem>
          )}
        </Menu>
        <RemoteAccessDialog workspace={workspace} actions={remote} />
        {/* The menu closes on the click, so its copy entry reports in a toast. */}
        {remote.alias !== undefined && <CopyToast state={copyState} copied={strings.remote.sshCopied} failed={strings.remote.sshCopyFailed} />}
      </Card>

      {ownerMatch && (
        <ConfirmDialog
          open={deleteDialogOpen}
          title={strings.workspace.deleteTitle}
          message={strings.workspace.deleteMessage(spec.displayName ?? metadata.name, metadata.namespace)}
          confirmLabel={strings.common.delete}
          onConfirm={handleDeleteConfirm}
          onCancel={handleCancelDelete}
          isDestructive
          isLoading={deleteMutation.isPending}
        />
      )}
    </>
  );
}
