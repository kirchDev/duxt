import { applyInitialTheme } from '../../../www/app/create/initial-theme';
import { previewTokens } from '../../../www/app/create/output';
import { decodePreset } from '../../../www/app/create/preset';

// Only the editor supplies a preset. A direct visit keeps the site's theme.
if (window.parent !== window) {
  const params = new URLSearchParams(location.search);
  const preset = decodePreset(params.get('duxt-preview'));
  if (preset) {
    const mode = params.get('mode') === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-demo-preview', '');
    applyInitialTheme(document, mode, previewTokens(preset.selection)[mode]);
  }
}
