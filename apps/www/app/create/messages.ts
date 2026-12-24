/** Names of presets, commands and files stay as they are written in code. */
interface CreateMessages {
  title: string;
  intro: string;
  controls: string;
  base: string;
  accent: string;
  radius: string;
  body: string;
  heading: string;
  code: string;
  none: string;
  custom: string;
  customHint: string;
  light: string;
  dark: string;
  shuffle: string;
  reset: string;
  incomplete: string;
  invalid: string;
  contrast: string;
  kept: string;
  and: string;
  preview: string;
  previewMode: string;
  loading: string;
  failed: string;
  retry: string;
  output: string;
  outputIntro: string;
  command: string;
  entry: string;
  entryCustom: string;
  css: string;
  cssEntry: string;
  copy: string;
}

const messages: Record<string, CreateMessages> = {
  'en-GB': {
    title: 'Create your theme',
    intro:
      'Try the presets of duxt on a real documentation page, then take the configuration with you.',
    controls: 'Theme',
    base: 'Base colour',
    accent: 'Accent',
    radius: 'Radius',
    body: 'Text font',
    heading: 'Heading font',
    code: 'Code colours',
    none: 'None',
    custom: 'Your own',
    customHint: 'An opaque hex or oklch colour for each mode.',
    light: 'Light',
    dark: 'Dark',
    shuffle: 'Shuffle',
    reset: 'Reset',
    incomplete: 'Enter a colour for: {modes}.',
    invalid:
      'Not a colour duxt accepts: {modes}. Use a value such as #4f46e5 or oklch(0.55 0.2 265).',
    contrast:
      'Too little contrast: {modes}. The lowest is {ratio}:1, and 4.5:1 is needed.',
    kept: 'The preview and the configuration keep the last accepted value.',
    and: '{light} and {dark}',
    preview: 'Preview',
    previewMode: 'Mode of the preview',
    loading: 'The preview is loading.',
    failed:
      'The preview did not load. The controls and the configuration still work.',
    retry: 'Try again',
    output: 'Use this theme',
    outputIntro:
      'Create a site from the starter, or open one that uses duxt 0.29 or later.',
    command: 'Create the site',
    entry:
      'Paste this entry at the start of the duxt object in app/app.config.ts. The rest of the file stays as it is.',
    entryCustom:
      'The entry above already sets your accent. To keep the colour in CSS as well, create this stylesheet.',
    css: 'Your accent as CSS',
    cssEntry: 'Then add it to nuxt.config.ts.',
    copy: 'Copy {name}'
  },
  'de-DE': {
    title: 'Theme gestalten',
    intro:
      'Probiere die Presets von duxt auf einer echten Dokumentationsseite aus und nimm die Konfiguration mit.',
    controls: 'Theme',
    base: 'Grundfarbe',
    accent: 'Akzent',
    radius: 'Eckenradius',
    body: 'Schrift für Text',
    heading: 'Schrift für Überschriften',
    code: 'Codefarben',
    none: 'Keiner',
    custom: 'Eigener',
    customHint: 'Für jeden Modus eine deckende Farbe als Hex- oder oklch-Wert.',
    light: 'Hell',
    dark: 'Dunkel',
    shuffle: 'Zufällig',
    reset: 'Zurücksetzen',
    incomplete: 'Hier fehlt eine Farbe: {modes}.',
    invalid:
      'Diese Farbe nimmt duxt nicht an: {modes}. Möglich ist zum Beispiel #4f46e5 oder oklch(0.55 0.2 265).',
    contrast:
      'Zu wenig Kontrast: {modes}. Der niedrigste Wert ist {ratio}:1, nötig sind 4.5:1.',
    kept: 'Vorschau und Konfiguration behalten den zuletzt angenommenen Wert.',
    and: '{light} und {dark}',
    preview: 'Vorschau',
    previewMode: 'Modus der Vorschau',
    loading: 'Die Vorschau wird geladen.',
    failed:
      'Die Vorschau wurde nicht geladen. Auswahl und Konfiguration funktionieren weiter.',
    retry: 'Erneut versuchen',
    output: 'Dieses Theme verwenden',
    outputIntro:
      'Lege eine Website aus dem Starter an oder öffne eine, die duxt 0.29 oder neuer verwendet.',
    command: 'Website anlegen',
    entry:
      'Füge diesen Eintrag am Anfang des duxt-Objekts in app/app.config.ts ein. Der Rest der Datei bleibt, wie er ist.',
    entryCustom:
      'Der Eintrag oben setzt deinen Akzent bereits. Soll die Farbe auch in deinem CSS stehen, lege dieses Stylesheet an.',
    css: 'Dein Akzent als CSS',
    cssEntry: 'Trage es danach in nuxt.config.ts ein.',
    copy: '{name} kopieren'
  },
  'es-ES': {
    title: 'Crea tu tema',
    intro:
      'Prueba los ajustes de duxt en una página de documentación real y llévate la configuración.',
    controls: 'Tema',
    base: 'Color base',
    accent: 'Acento',
    radius: 'Radio',
    body: 'Fuente del texto',
    heading: 'Fuente de los títulos',
    code: 'Colores del código',
    none: 'Ninguno',
    custom: 'Propio',
    customHint: 'Un color opaco en hex u oklch para cada modo.',
    light: 'Claro',
    dark: 'Oscuro',
    shuffle: 'Aleatorio',
    reset: 'Restablecer',
    incomplete: 'Falta un color: {modes}.',
    invalid:
      'duxt no acepta este color: {modes}. Usa un valor como #4f46e5 u oklch(0.55 0.2 265).',
    contrast:
      'Contraste insuficiente: {modes}. El más bajo es {ratio}:1 y se necesita 4.5:1.',
    kept: 'La vista previa y la configuración conservan el último valor aceptado.',
    and: '{light} y {dark}',
    preview: 'Vista previa',
    previewMode: 'Modo de la vista previa',
    loading: 'La vista previa se está cargando.',
    failed:
      'La vista previa no se ha cargado. Los controles y la configuración siguen funcionando.',
    retry: 'Reintentar',
    output: 'Usa este tema',
    outputIntro:
      'Crea un sitio con la plantilla inicial o abre uno que use duxt 0.29 o posterior.',
    command: 'Crear el sitio',
    entry:
      'Pega esta entrada al principio del objeto duxt en app/app.config.ts. El resto del archivo no cambia.',
    entryCustom:
      'La entrada anterior ya define tu acento. Si también quieres el color en tu CSS, crea esta hoja de estilos.',
    css: 'Tu acento en CSS',
    cssEntry: 'Después, añádela a nuxt.config.ts.',
    copy: 'Copiar {name}'
  },
  'fr-FR': {
    title: 'Créez votre thème',
    intro:
      'Essayez les préréglages de duxt sur une vraie page de documentation, puis emportez la configuration.',
    controls: 'Thème',
    base: 'Couleur de base',
    accent: 'Accent',
    radius: 'Arrondi',
    body: 'Police du texte',
    heading: 'Police des titres',
    code: 'Couleurs du code',
    none: 'Aucun',
    custom: 'Le vôtre',
    customHint: 'Une couleur opaque en hex ou oklch pour chaque mode.',
    light: 'Clair',
    dark: 'Sombre',
    shuffle: 'Au hasard',
    reset: 'Réinitialiser',
    incomplete: 'Il manque une couleur : {modes}.',
    invalid:
      'duxt n’accepte pas cette couleur : {modes}. Utilisez une valeur comme #4f46e5 ou oklch(0.55 0.2 265).',
    contrast:
      'Contraste insuffisant : {modes}. Le plus faible est de {ratio}:1, il faut 4.5:1.',
    kept: 'L’aperçu et la configuration gardent la dernière valeur acceptée.',
    and: '{light} et {dark}',
    preview: 'Aperçu',
    previewMode: 'Mode de l’aperçu',
    loading: 'L’aperçu se charge.',
    failed:
      'L’aperçu ne s’est pas chargé. Les réglages et la configuration fonctionnent toujours.',
    retry: 'Réessayer',
    output: 'Utilisez ce thème',
    outputIntro:
      'Créez un site à partir du modèle de départ, ou ouvrez-en un qui utilise duxt 0.29 ou une version ultérieure.',
    command: 'Créer le site',
    entry:
      'Collez cette entrée au début de l’objet duxt dans app/app.config.ts. Le reste du fichier ne change pas.',
    entryCustom:
      'L’entrée ci-dessus définit déjà votre accent. Pour garder aussi la couleur dans votre CSS, créez cette feuille de style.',
    css: 'Votre accent en CSS',
    cssEntry: 'Ajoutez-la ensuite à nuxt.config.ts.',
    copy: 'Copier {name}'
  },
  'pt-PT': {
    title: 'Criar o tema',
    intro:
      'Experimenta as predefinições do duxt numa página de documentação real e leva a configuração contigo.',
    controls: 'Tema',
    base: 'Cor de base',
    accent: 'Destaque',
    radius: 'Raio',
    body: 'Tipo de letra do texto',
    heading: 'Tipo de letra dos títulos',
    code: 'Cores do código',
    none: 'Nenhum',
    custom: 'Próprio',
    customHint: 'Uma cor opaca em hex ou oklch para cada modo.',
    light: 'Claro',
    dark: 'Escuro',
    shuffle: 'Aleatório',
    reset: 'Repor',
    incomplete: 'Falta uma cor: {modes}.',
    invalid:
      'O duxt não aceita esta cor: {modes}. Usa um valor como #4f46e5 ou oklch(0.55 0.2 265).',
    contrast:
      'Contraste insuficiente: {modes}. O mais baixo é {ratio}:1 e são necessários 4.5:1.',
    kept: 'A pré-visualização e a configuração mantêm o último valor aceite.',
    and: '{light} e {dark}',
    preview: 'Pré-visualização',
    previewMode: 'Modo da pré-visualização',
    loading: 'A pré-visualização está a carregar.',
    failed:
      'A pré-visualização não carregou. Os controlos e a configuração continuam a funcionar.',
    retry: 'Tentar novamente',
    output: 'Usar este tema',
    outputIntro:
      'Cria um site a partir do modelo inicial ou abre um que use o duxt 0.29 ou posterior.',
    command: 'Criar o site',
    entry:
      'Cola esta entrada no início do objeto duxt em app/app.config.ts. O resto do ficheiro fica como está.',
    entryCustom:
      'A entrada acima já define o teu destaque. Para teres a cor também no teu CSS, cria esta folha de estilos.',
    css: 'O teu destaque em CSS',
    cssEntry: 'Depois, adiciona-a ao nuxt.config.ts.',
    copy: 'Copiar {name}'
  }
};

export const createLabels = {
  'en-GB': 'Create',
  'de-DE': 'Gestalten',
  'es-ES': 'Crear',
  'fr-FR': 'Créer',
  'pt-PT': 'Criar'
};

/** The texts in the reader's language, for either form of English or Portuguese. */
export function createMessages(locale: string): CreateMessages {
  const [language] = locale.split('-');
  const code = Object.keys(messages).find((key) =>
    key.startsWith(`${language}-`)
  );
  return messages[locale] ?? messages[code ?? 'en-GB']!;
}

/** Fills `{name}` in a text. */
export const fillMessage = (text: string, values: Record<string, string>) =>
  text.replaceAll(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
