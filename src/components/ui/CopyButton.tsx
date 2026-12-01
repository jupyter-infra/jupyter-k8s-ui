import { useState } from 'react';
import { Button, IconButton, Portal, Snackbar, Tooltip } from '@mui/material';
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
function CopyStatus({ state }: { state: CopyState }) {
  return (
    <span role="status" className={styles.visuallyHidden}>
      {copyOutcome(state)?.label}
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
      <CopyStatus state={state} />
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
      <CopyStatus state={state} />
    </>
  );
}

// How long a copy toast stays up, long enough to read its sentence; a button's own icon needs only a glance.
export const COPY_TOAST_MS = 4000;

interface CopyToastProps {
  state: CopyState;
  // What the toast says for each outcome, naming what was copied.
  copied: string;
  failed: string;
}

// The outcome of a copy whose control is gone when it lands, such as a menu entry that closes on the click. The
// toast sits in a live region that is always mounted, so screen readers announce its text when it appears.
export function CopyToast({ state, copied, failed }: CopyToastProps) {
  // The last outcome keeps the text through the closing transition.
  const [last, setLast] = useState<CopyState>(state);
  if (state !== 'idle' && state !== last) setLast(state);
  return (
    // In a portal: an ancestor with a transform, such as a card on hover, would anchor the fixed toast to itself.
    <Portal>
      <div role="status">
        {/* The content's default role is alert, a second live region inside this one. */}
        <Snackbar open={state !== 'idle'} message={last === 'failed' ? failed : copied} slotProps={{ content: { role: 'presentation' } }} />
      </div>
    </Portal>
  );
}
