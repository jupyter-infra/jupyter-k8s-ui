import { Button, IconButton, Tooltip } from '@mui/material';
import type { ButtonProps } from '@mui/material';
import { Check, ContentCopy, ErrorOutline } from '@mui/icons-material';
import { strings } from '../../constants';
import { useCopyToClipboard, type CopyState } from '../../hooks';
import styles from './CopyButton.module.css';

interface CopyProps {
  // What a click puts on the clipboard.
  text: string;
  // The control's name, saying what it copies.
  label: string;
}

// The label, icon and color a copy button shows for the outcome of its last copy; undefined while idle.
function copyOutcome(state: CopyState) {
  if (state === 'copied') return { label: strings.common.copied, icon: <Check fontSize="small" />, color: 'success' as const };
  if (state === 'failed') return { label: strings.common.copyFailed, icon: <ErrorOutline fontSize="small" />, color: 'error' as const };
  return undefined;
}

// Both variants keep their label and show the outcome as icon and color; screen readers hear it from a live
// region, since a renamed control is announced inconsistently and a user who tabs back would hear "Copied!"
// with nothing it refers to.
function CopyStatus({ outcome }: { outcome: ReturnType<typeof copyOutcome> }) {
  return (
    <span role="status" className={styles.visuallyHidden}>
      {outcome?.label}
    </span>
  );
}

export function CopyIconButton({ text, label }: CopyProps) {
  const [state, copy] = useCopyToClipboard();
  const outcome = copyOutcome(state);
  return (
    <>
      <Tooltip title={outcome?.label ?? label}>
        <IconButton size="small" onClick={() => copy(text)} aria-label={label} color={outcome?.color ?? 'default'}>
          {outcome?.icon ?? <ContentCopy fontSize="small" />}
        </IconButton>
      </Tooltip>
      <CopyStatus outcome={outcome} />
    </>
  );
}

export function CopyButton({ text, label, size, variant }: CopyProps & Pick<ButtonProps, 'size' | 'variant'>) {
  const [state, copy] = useCopyToClipboard();
  const outcome = copyOutcome(state);
  return (
    <>
      <Button
        size={size}
        variant={variant}
        color={outcome?.color ?? 'primary'}
        startIcon={outcome?.icon ?? <ContentCopy fontSize="small" />}
        onClick={() => copy(text)}
      >
        {label}
      </Button>
      <CopyStatus outcome={outcome} />
    </>
  );
}
