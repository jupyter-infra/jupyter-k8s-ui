import { useParams } from 'react-router-dom';
import { useNamespacedNavigate, useRemoteAccessActions } from '../hooks';
import { NamespacedLink } from '../components';
import { Typography, Button, Chip, CircularProgress, Box, Stack, Paper, Tooltip } from '@mui/material';
import {
  ArrowBack,
  PlayArrow,
  Stop,
  OpenInNew,
  Edit,
  Tune,
  Speed,
  Memory,
  DeveloperBoard,
  Storage,
  CheckCircle,
  Error as ErrorIcon,
  Schedule,
  Info,
} from '@mui/icons-material';
import { useWorkspace, useStartWorkspace, useStopWorkspace } from '../api';
import { useAuth } from '../context';
import {
  isOwner as checkIsOwner,
  getWorkspaceStatus,
  getWorkspaceStatusLabel,
  getStatusChipColor,
  getWorkspaceOwner,
  isOwnerOrPublic,
  acceleratorLimits,
  formatCpuCores,
  formatMemoryGiB,
} from '../utils';
import { RemoteAccessControls, RemoteAccessDialog, RemoteAccessReason } from '../components/workspace/RemoteAccess';
import { hasBrowserUI } from '../components/icons/appTypeLogo';
import type { Workspace, WorkspaceCondition } from '../types';
import { strings, ACCELERATOR_LABELS } from '../constants';
import styles from './WorkspaceDetail.module.css';

function getConditionIcon(type: string, status: string) {
  if (status === 'True') {
    if (type === 'Available') return <CheckCircle sx={{ color: 'success.main' }} />;
    if (type === 'Progressing') return <Schedule sx={{ color: 'info.main' }} />;
    if (type === 'Degraded') return <ErrorIcon sx={{ color: 'error.main' }} />;
  }
  return <Info sx={{ color: 'text.disabled' }} />;
}

function ConditionCard({ condition }: { condition: WorkspaceCondition }) {
  const isActive = condition.status === 'True';
  return (
    <Paper className={`${styles.conditionCard} ${isActive ? styles.conditionActive : ''}`} elevation={0}>
      <Stack direction="row" alignItems="flex-start" gap={1.5}>
        {getConditionIcon(condition.type, condition.status)}
        <Box>
          <Typography variant="subtitle2">{condition.type}</Typography>
          <Typography variant="body2" color="text.secondary">
            {condition.reason}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {condition.message}
          </Typography>
        </Box>
      </Stack>
    </Paper>
  );
}

function InfoRow({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <Stack direction="row" className={styles.infoRow}>
      <Typography variant="body2" color="text.secondary" className={styles.infoLabel} component="div">
        {label}
      </Typography>
      <Typography variant="body2" className={styles.infoValue} component="div">
        {value}
      </Typography>
    </Stack>
  );
}

export function WorkspaceDetail() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNamespacedNavigate();
  const { data: workspace, isLoading, error } = useWorkspace(name ?? '');

  if (isLoading) {
    return (
      <Box className={styles.loadingContainer}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !workspace) {
    return (
      <Box className={styles.container}>
        <Button startIcon={<ArrowBack />} onClick={() => navigate('/')}>
          {strings.common.back}
        </Button>
        <Paper className={styles.errorCard}>
          <Typography color="error">{error?.message ?? 'Workspace not found'}</Typography>
        </Paper>
      </Box>
    );
  }

  return <WorkspaceDetailContent workspace={workspace} />;
}

// The page once the workspace is loaded; the remote access state is read once here and shared by the Remote access
// panel, the Information row and the dialog.
function WorkspaceDetailContent({ workspace }: { workspace: Workspace }) {
  const navigate = useNamespacedNavigate();
  const { user } = useAuth();
  const startMutation = useStartWorkspace();
  const stopMutation = useStopWorkspace();
  const remote = useRemoteAccessActions(workspace);
  // The panel holds the remote access actions; without any, the Information table states the reason instead.
  const sshOffered = !remote.isLoading && remote.state === 'ssh';

  const workspaceStatus = getWorkspaceStatus(workspace);
  const { label: statusLabel } = getWorkspaceStatusLabel(workspace);
  const accessURL = workspace.status?.accessURL;
  const isRunning = workspace.spec.desiredStatus === 'Running';
  const owner = getWorkspaceOwner(workspace);
  const ownerMatch = checkIsOwner(owner, user?.k8sUser);
  const canOpen = workspaceStatus === 'Running' && accessURL && isOwnerOrPublic(workspace, user?.k8sUser) && hasBrowserUI(workspace.spec.appType);

  const handleStart = () => startMutation.mutate(workspace.metadata.name);
  const handleStop = () => stopMutation.mutate(workspace.metadata.name);
  const handleOpen = () => {
    if (accessURL) window.open(accessURL, '_blank');
  };

  return (
    <Box className={styles.container}>
      <Button startIcon={<ArrowBack />} onClick={() => navigate('/')} className={styles.backButton}>
        {strings.common.back}
      </Button>

      <Stack direction="row" alignItems="center" justifyContent="space-between" className={styles.header}>
        <Box>
          <Typography variant="h4">{workspace.spec.displayName ?? workspace.metadata.name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {workspace.metadata.name}
          </Typography>
        </Box>
        <Stack direction="row" gap={1} flexWrap="wrap">
          {/* Advanced edit is offered only to the owner and only while Stopped, to
              avoid mutating a live workspace's spec (for now). */}
          {ownerMatch && workspaceStatus === 'Stopped' && (
            <Button
              variant="outlined"
              startIcon={<Edit />}
              component={NamespacedLink}
              to={`/workspace/${workspace.metadata.name}/edit`}
              namespace={workspace.metadata.namespace}
            >
              {strings.workspace.edit}
            </Button>
          )}
          {ownerMatch &&
            (isRunning ? (
              <Button variant="outlined" startIcon={<Stop />} onClick={handleStop} disabled={stopMutation.isPending}>
                {strings.workspace.stop}
              </Button>
            ) : (
              <Button variant="contained" startIcon={<PlayArrow />} onClick={handleStart} disabled={startMutation.isPending}>
                {strings.workspace.start}
              </Button>
            ))}
          {canOpen && (
            <Button variant="contained" startIcon={<OpenInNew />} onClick={handleOpen}>
              {strings.workspace.openWorkspace}
            </Button>
          )}
        </Stack>
      </Stack>

      <Stack direction="row" gap={3} className={styles.content}>
        <Box className={styles.mainColumn}>
          {sshOffered && (
            <Paper className={styles.section} elevation={0}>
              <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
                <Typography variant="h6" className={styles.sectionTitle}>
                  {strings.remote.remoteAccess}
                </Typography>
                {remote.alias !== undefined && (
                  <Button size="small" startIcon={<Tune fontSize="small" />} onClick={() => remote.openDialog()}>
                    {strings.remote.setup}
                  </Button>
                )}
              </Stack>
              <RemoteAccessControls workspace={workspace} actions={remote} />
            </Paper>
          )}
          <Paper className={styles.section} elevation={0}>
            <Typography variant="h6" className={styles.sectionTitle}>
              {strings.workspace.detailConditions}
            </Typography>
            <Stack gap={1.5}>
              {workspace.status?.conditions?.map((condition) => <ConditionCard key={condition.type} condition={condition} />) ?? (
                <Typography variant="body2" color="text.secondary">
                  No conditions available
                </Typography>
              )}
            </Stack>
          </Paper>
        </Box>

        <Box className={styles.sideColumn}>
          <Paper className={styles.section} elevation={0}>
            <Typography variant="h6" className={styles.sectionTitle}>
              {strings.workspace.detailInfo}
            </Typography>
            <Stack gap={1}>
              <InfoRow label="Status" value={<Chip size="small" label={statusLabel} color={getStatusChipColor(workspaceStatus)} />} />
              <InfoRow label={strings.namespace.label} value={<Chip size="small" label={workspace.metadata.namespace} variant="outlined" />} />
              <InfoRow
                label="Image"
                value={
                  workspace.spec.image ? (
                    <Tooltip title={workspace.spec.image}>
                      <Chip size="small" label={workspace.spec.image.split('/').pop()} variant="outlined" />
                    </Tooltip>
                  ) : (
                    '—'
                  )
                }
              />
              <InfoRow label="Template" value={<Chip size="small" label={workspace.spec.templateRef?.name ?? 'none'} variant="outlined" />} />
              <InfoRow label="Access" value={<Chip size="small" label={workspace.spec.accessType === 'Public' ? 'Public' : 'Private'} variant="outlined" />} />
              {!sshOffered && <InfoRow label={strings.remote.remoteAccess} value={<RemoteAccessReason actions={remote} />} />}
              <InfoRow
                label="Idle shutdown"
                value={
                  workspace.spec.idleShutdown?.enabled ? (
                    `${workspace.spec.idleShutdown.idleTimeoutInMinutes} minutes`
                  ) : (
                    <Chip size="small" label="Disabled" variant="outlined" />
                  )
                }
              />
              <InfoRow label="Created" value={new Date(workspace.metadata.creationTimestamp ?? '').toLocaleDateString()} />
            </Stack>
          </Paper>

          <Paper className={styles.section} elevation={0}>
            <Typography variant="h6" className={styles.sectionTitle}>
              {strings.workspace.sectionResources}
            </Typography>
            <Stack gap={1}>
              <InfoRow
                label={
                  <Stack direction="row" alignItems="center" gap={0.5}>
                    <Speed sx={{ fontSize: 16 }} /> CPU
                  </Stack>
                }
                value={workspace.spec.resources?.limits?.cpu ? formatCpuCores(workspace.spec.resources.limits.cpu) : '—'}
              />
              <InfoRow
                label={
                  <Stack direction="row" alignItems="center" gap={0.5}>
                    <Memory sx={{ fontSize: 16 }} /> Memory
                  </Stack>
                }
                value={workspace.spec.resources?.limits?.memory ? formatMemoryGiB(workspace.spec.resources.limits.memory) : '—'}
              />
              {acceleratorLimits(workspace.spec.resources?.limits).map(([key, count]) => (
                <InfoRow
                  key={key}
                  label={
                    <Tooltip title={key}>
                      <Stack direction="row" alignItems="center" gap={0.5}>
                        <DeveloperBoard sx={{ fontSize: 16 }} /> {ACCELERATOR_LABELS[key] ?? key}
                      </Stack>
                    </Tooltip>
                  }
                  value={count}
                />
              ))}
              <InfoRow
                label={
                  <Stack direction="row" alignItems="center" gap={0.5}>
                    <Storage sx={{ fontSize: 16 }} /> Storage
                  </Stack>
                }
                value={workspace.spec.storage?.size ? formatMemoryGiB(workspace.spec.storage.size) : '—'}
              />
            </Stack>
          </Paper>
        </Box>
      </Stack>
      <RemoteAccessDialog workspace={workspace} actions={remote} />
    </Box>
  );
}
