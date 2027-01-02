/** Also inlined in local previews. Keep this function self-contained. */
export function applyInitialTheme(
  doc: Document,
  mode: string,
  values: Record<string, string>
) {
  const root = doc.documentElement;
  root.setAttribute('data-create-framed', '');
  const theme = (
    doc.defaultView as unknown as {
      __NUXT_COLOR_MODE__?: { value: string; preference: string };
    }
  ).__NUXT_COLOR_MODE__;
  if (theme) theme.value = theme.preference = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.classList.toggle('light', mode === 'light');
  if (!values) return;
  const style = doc.createElement('style');
  style.id = 'create-initial-colours';
  style.textContent = ':root {}';
  doc.head.append(style);
  const rule = style.sheet?.cssRules[0] as CSSStyleRule | undefined;
  for (const [name, value] of Object.entries<string>(values))
    rule?.style.setProperty('--' + name, value);
}
