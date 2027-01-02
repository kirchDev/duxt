import code from '#build/create-code';
import { prepareFramedPage } from '../../../www/app/create/renderer';
import { previewTokens } from '../../../www/app/create/output';
import { decodePreset } from '../../../www/app/create/preset';

/** Only the preview loads fonts and code colours. Never accept CSS from a message. */
export function prepareDemo(
  colorMode: { preference: string; value: string },
  changed: (mode: string) => void
) {
  const { apply } = prepareFramedPage(code);
  let selected = colorMode.value;
  watch(
    () => colorMode.value,
    (mode) => {
      if (mode !== selected) changed(mode);
    }
  );
  return (value: unknown, mode: unknown) => {
    if (mode !== 'light' && mode !== 'dark') return;
    const preset = decodePreset(value);
    if (!preset) return;
    selected = mode;
    colorMode.preference = mode;
    apply(previewTokens(preset.selection), preset.selection.code);
  };
}
