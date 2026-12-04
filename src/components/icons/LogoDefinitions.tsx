import VSCodeLogo from '../../assets/logos/vscode.svg?react';
import KiroLogo from '../../assets/logos/kiro.svg?react';
import { sharedLogoId } from './sharedLogo';

// The one definition of each shared logo, rendered once at the root of the app. Zero-sized, never `display: none` or
// `visibility: hidden`: Chrome and Firefox stop applying a mask or a filter whose definition is hidden.
export function LogoDefinitions() {
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
      <VSCodeLogo id={sharedLogoId('vscode')} />
      <KiroLogo id={sharedLogoId('kiro')} />
    </svg>
  );
}
