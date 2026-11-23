import { Check, ErrorOutline } from '@mui/icons-material';
import { strings } from '../../constants';
import type { CopyState } from '../../hooks';

// The label, icon and color a copy button shows for the outcome of its last copy; undefined while idle.
export function copyOutcome(state: CopyState) {
  if (state === 'copied') return { label: strings.common.copied, icon: <Check fontSize="small" />, color: 'success' as const };
  if (state === 'failed') return { label: strings.common.copyFailed, icon: <ErrorOutline fontSize="small" />, color: 'error' as const };
  return undefined;
}
