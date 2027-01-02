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
  typography: string;
  layout: string;
  codeFont: string;
  readingWidth: string;
  density: string;
  activeItem: string;
  narrow: string;
  normal: string;
  wide: string;
  compact: string;
  relaxed: string;
  bar: string;
  background: string;
  outputAdvanced: string;
  none: string;
  custom: string;
  customHint: string;
  baseHint: string;
  sample: string;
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
  components: string;
  newPage: string;
  pageTitle: string;
  description: string;
  pageExample: string;
  summary: string;
  navigation: string;
  copyMarkdown: string;
  start: string;
  guide: string;
  tip: string;
  tipBody: string;
  home: string;
  gallery: string;
  openPreset: string;
  presetHint: string;
  badPreset: string;
  apply: string;
  copyLink: string;
  copyPreset: string;
  getCode: string;
  fullPreview: string;
  closePreview: string;
  loading: string;
  failed: string;
  retry: string;
  output: string;
  outputIntro: string;
  command: string;
  entry: string;
  entryCustom: string;
  entryBase: string;
  css: string;
  cssEntry: string;
  copy: string;
}

const pages = {
  app: 'Docs',
  showcase: 'Showcase',
  releases: 'Releases',
  wiki: 'Wiki',
  terraform: 'Terraform',
  openapi: 'OpenAPI',
  bruno: 'Bruno'
};

const messages: Record<string, CreateMessages & typeof pages> = {
  'en-GB': {
    ...pages,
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
    typography: 'Typography',
    layout: 'Layout',
    codeFont: 'Code font',
    readingWidth: 'Reading width',
    density: 'Spacing',
    activeItem: 'Active menu item',
    narrow: 'Narrow',
    normal: 'Normal',
    wide: 'Wide',
    compact: 'Compact',
    relaxed: 'Relaxed',
    bar: 'Bar',
    background: 'Background',
    outputAdvanced:
      'Code fonts and layout settings require duxt 0.34 or later.',
    none: 'None',
    custom: 'Custom',
    sample: 'Pick a colour from the screen',
    baseHint:
      'Choose a background for each mode. Cards, text and borders follow it.',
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
    components: 'Components',
    newPage: 'New page',
    pageTitle: 'Title',
    description: 'Description',
    pageExample: 'Quickstart',
    summary: 'Install the project and run it locally.',
    navigation: 'Show in navigation',
    copyMarkdown: 'Copy Markdown',
    start: 'Get started',
    guide: 'Build your first documentation site with Nuxt and duxt.',
    tip: 'Page order',
    tipBody: 'Number your Markdown files to set their order in the sidebar.',
    home: 'Home',
    gallery: 'Gallery',
    openPreset: 'Open preset',
    presetHint:
      'A code like --preset d3Rb changes only the theme. A shared link also restores the view and light or dark mode.',
    badPreset: 'This duxt preset is invalid.',
    apply: 'Apply preset',
    copyLink: 'Copy link',
    copyPreset: 'Copy preset',
    getCode: 'Get code',
    fullPreview: 'Expand preview',
    closePreview: 'Exit full preview',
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
    entryBase:
      'For a custom base, add this stylesheet alongside the theme settings above.',
    css: 'Custom colours as CSS',
    cssEntry: 'Then add it to nuxt.config.ts.',
    copy: 'Copy {name}'
  },
  'de-DE': {
    ...pages,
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
    typography: 'Typografie',
    layout: 'Layout',
    codeFont: 'Code-Schrift',
    readingWidth: 'Lesebreite',
    density: 'Abstände',
    activeItem: 'Aktiver Menüpunkt',
    narrow: 'Schmal',
    normal: 'Normal',
    wide: 'Breit',
    compact: 'Kompakt',
    relaxed: 'Luftig',
    bar: 'Balken',
    background: 'Fläche',
    outputAdvanced:
      'Für Code-Schrift und Layout brauchst du duxt 0.34 oder neuer.',
    none: 'Keiner',
    custom: 'Eigene',
    sample: 'Farbe vom Bildschirm aufnehmen',
    baseHint:
      'Wähle die Hintergründe für Hell und Dunkel. Karten, Text und Rahmen passen sich an.',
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
    components: 'Komponenten',
    newPage: 'Neue Seite',
    pageTitle: 'Titel',
    description: 'Beschreibung',
    pageExample: 'Schnellstart',
    summary: 'Installiere das Projekt und starte es lokal.',
    navigation: 'In der Navigation anzeigen',
    copyMarkdown: 'Markdown kopieren',
    start: 'Erste Schritte',
    guide: 'Erstelle deine erste Dokumentation mit Nuxt und duxt.',
    tip: 'Reihenfolge der Seiten',
    tipBody:
      'Nummeriere deine Markdown-Dateien, um die Reihenfolge in der Seitenleiste festzulegen.',
    home: 'Startseite',
    gallery: 'Galerie',
    openPreset: 'Preset öffnen',
    presetHint:
      'Ein Code wie --preset d3Rb ändert nur das Theme. Ein geteilter Link stellt auch die Ansicht und den Hell- oder Dunkelmodus wieder her.',
    badPreset: 'Dieses duxt-Preset ist ungültig.',
    apply: 'Preset anwenden',
    copyLink: 'Link kopieren',
    copyPreset: 'Preset kopieren',
    getCode: 'Code anzeigen',
    fullPreview: 'Vorschau vergrößern',
    closePreview: 'Vollbild verlassen',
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
    entryBase:
      'Für die eigene Grundfarbe brauchst du zusätzlich zu den Einstellungen oben dieses Stylesheet.',
    css: 'Eigene Farben als CSS',
    cssEntry: 'Trage es danach in nuxt.config.ts ein.',
    copy: '{name} kopieren'
  },
  'es-ES': {
    ...pages,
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
    typography: 'Tipografía',
    layout: 'Diseño',
    codeFont: 'Fuente del código',
    readingWidth: 'Ancho de lectura',
    density: 'Espaciado',
    activeItem: 'Elemento de menú activo',
    narrow: 'Estrecho',
    normal: 'Normal',
    wide: 'Ancho',
    compact: 'Compacto',
    relaxed: 'Amplio',
    bar: 'Barra',
    background: 'Fondo',
    outputAdvanced:
      'La fuente del código y los ajustes de diseño requieren duxt 0.34 o posterior.',
    none: 'Ninguno',
    custom: 'Propio',
    sample: 'Tomar un color de la pantalla',
    baseHint:
      'Elige el fondo de cada modo. Las tarjetas, el texto y los bordes se adaptan.',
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
    components: 'Componentes',
    newPage: 'Nueva página',
    pageTitle: 'Título',
    description: 'Descripción',
    pageExample: 'Inicio rápido',
    summary: 'Instala el proyecto y ejecútalo en local.',
    navigation: 'Mostrar en la navegación',
    copyMarkdown: 'Copiar Markdown',
    start: 'Primeros pasos',
    guide: 'Crea tu primer sitio de documentación con Nuxt y duxt.',
    tip: 'Orden de las páginas',
    tipBody:
      'Numera tus archivos Markdown para ordenarlos en la barra lateral.',
    home: 'Inicio',
    gallery: 'Galería',
    openPreset: 'Abrir ajuste',
    presetHint:
      'Un código como --preset d3Rb solo cambia el tema. Un enlace compartido también restaura la vista y el modo claro u oscuro.',
    badPreset: 'Este ajuste de duxt no es válido.',
    apply: 'Aplicar ajuste',
    copyLink: 'Copiar enlace',
    copyPreset: 'Copiar ajuste',
    getCode: 'Ver código',
    fullPreview: 'Ampliar vista previa',
    closePreview: 'Salir de pantalla completa',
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
    entryBase:
      'Para un color base propio, añade esta hoja de estilos además de la configuración anterior.',
    css: 'Colores propios como CSS',
    cssEntry: 'Después, añádela a nuxt.config.ts.',
    copy: 'Copiar {name}'
  },
  'fr-FR': {
    ...pages,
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
    typography: 'Typographie',
    layout: 'Mise en page',
    codeFont: 'Police du code',
    readingWidth: 'Largeur de lecture',
    density: 'Espacement',
    activeItem: 'Élément du menu actif',
    narrow: 'Étroite',
    normal: 'Normale',
    wide: 'Large',
    compact: 'Compact',
    relaxed: 'Aéré',
    bar: 'Barre',
    background: 'Fond',
    outputAdvanced:
      'La police du code et les réglages de mise en page nécessitent duxt 0.34 ou une version ultérieure.',
    none: 'Aucun',
    custom: 'Perso',
    sample: 'Prélever une couleur à l’écran',
    baseHint:
      'Choisissez le fond de chaque mode. Les cartes, le texte et les bordures s’adaptent.',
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
    components: 'Composants',
    newPage: 'Nouvelle page',
    pageTitle: 'Titre',
    description: 'Description',
    pageExample: 'Démarrage rapide',
    summary: 'Installez le projet et lancez-le en local.',
    navigation: 'Afficher dans la navigation',
    copyMarkdown: 'Copier le Markdown',
    start: 'Bien démarrer',
    guide: 'Créez votre premier site de documentation avec Nuxt et duxt.',
    tip: 'Ordre des pages',
    tipBody:
      'Numérotez vos fichiers Markdown pour les ordonner dans la barre latérale.',
    home: 'Accueil',
    gallery: 'Galerie',
    openPreset: 'Ouvrir',
    presetHint:
      'Un code comme --preset d3Rb modifie uniquement le thème. Un lien partagé rétablit aussi la vue et le mode clair ou sombre.',
    badPreset: 'Ce préréglage duxt est invalide.',
    apply: 'Appliquer',
    copyLink: 'Copier le lien',
    copyPreset: 'Copier le préréglage',
    getCode: 'Voir le code',
    fullPreview: 'Agrandir l’aperçu',
    closePreview: 'Quitter le plein écran',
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
    entryBase:
      'Pour une couleur de base personnalisée, ajoutez cette feuille de style aux réglages ci-dessus.',
    css: 'Couleurs personnalisées en CSS',
    cssEntry: 'Ajoutez-la ensuite à nuxt.config.ts.',
    copy: 'Copier {name}'
  },
  'pt-PT': {
    ...pages,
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
    typography: 'Tipografia',
    layout: 'Disposição',
    codeFont: 'Tipo de letra do código',
    readingWidth: 'Largura de leitura',
    density: 'Espaçamento',
    activeItem: 'Item de menu ativo',
    narrow: 'Estreita',
    normal: 'Normal',
    wide: 'Larga',
    compact: 'Compacto',
    relaxed: 'Amplo',
    bar: 'Barra',
    background: 'Fundo',
    outputAdvanced:
      'O tipo de letra do código e as definições de disposição requerem duxt 0.34 ou posterior.',
    none: 'Nenhum',
    custom: 'Próprio',
    sample: 'Escolher uma cor do ecrã',
    baseHint:
      'Escolhe o fundo de cada modo. Os cartões, o texto e os contornos adaptam-se.',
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
    components: 'Componentes',
    newPage: 'Nova página',
    pageTitle: 'Título',
    description: 'Descrição',
    pageExample: 'Início rápido',
    summary: 'Instala o projeto e executa-o localmente.',
    navigation: 'Mostrar na navegação',
    copyMarkdown: 'Copiar Markdown',
    start: 'Primeiros passos',
    guide: 'Cria o teu primeiro site de documentação com Nuxt e duxt.',
    tip: 'Ordem das páginas',
    tipBody:
      'Numera os ficheiros Markdown para definir a ordem na barra lateral.',
    home: 'Início',
    gallery: 'Galeria',
    openPreset: 'Abrir preset',
    presetHint:
      'Um código como --preset d3Rb só altera o tema. Uma ligação partilhada também repõe a vista e o modo claro ou escuro.',
    badPreset: 'Este preset duxt é inválido.',
    apply: 'Aplicar preset',
    copyLink: 'Copiar ligação',
    copyPreset: 'Copiar preset',
    getCode: 'Ver código',
    fullPreview: 'Ampliar pré-visualização',
    closePreview: 'Sair do ecrã inteiro',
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
    entryBase:
      'Para uma cor de base própria, junta esta folha de estilos às definições acima.',
    css: 'Cores próprias em CSS',
    cssEntry: 'Depois, adiciona-a ao nuxt.config.ts.',
    copy: 'Copiar {name}'
  }
};

/** The texts in the reader's language, for either form of English or Portuguese. */
export function createMessages(locale: string) {
  const [language] = locale.split('-');
  const code = Object.keys(messages).find((key) =>
    key.startsWith(`${language}-`)
  );
  return messages[locale] ?? messages[code ?? 'en-GB']!;
}

/** Fills `{name}` in a text. */
export const fillMessage = (text: string, values: Record<string, string>) =>
  text.replaceAll(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
