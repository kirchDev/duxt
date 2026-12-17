import type {
  GalleryConfig,
  GalleryKind,
  GalleryLabel
} from '../types/gallery.ts';

const messages = {
  'en-GB': {
    title: 'Showcase',
    hero: 'entries',
    singularHero: 'entry',
    intro: '',
    search: 'Search entries',
    sort: 'Sort entries',
    sortFields: ['Date added', 'Name'],
    ascending: 'Ascending',
    descending: 'Descending',
    official: 'Official',
    community: 'Community',
    filters: 'Filter entries',
    multi: 'Hold Ctrl or ⌘ to select multiple filters.',
    clear: 'Clear all',
    empty: 'No entries match these filters.',
    noEntries: 'There are no entries yet.',
    submit: 'Submit an entry',
    ask: 'Is an entry missing?',
    bandHint: 'Suggest an entry for the directory.',
    bandAction: 'Submit an entry',
    none: 'No entries found',
    guide: 'Suggest an entry for the directory.',
    add: 'Submit an entry'
  },
  'de-DE': {
    title: 'Galerie',
    hero: 'Einträge',
    singularHero: 'Eintrag',
    intro: '',
    search: 'Einträge suchen',
    sort: 'Einträge sortieren',
    sortFields: ['Hinzugefügt', 'Name'],
    ascending: 'Aufsteigend',
    descending: 'Absteigend',
    official: 'Offiziell',
    community: 'Community',
    filters: 'Einträge filtern',
    multi: 'Halte Strg oder ⌘ gedrückt, um mehrere Filter auszuwählen.',
    clear: 'Alles zurücksetzen',
    empty: 'Keine Einträge entsprechen diesen Filtern.',
    noEntries: 'Es gibt noch keine Einträge.',
    submit: 'Eintrag vorschlagen',
    ask: 'Fehlt ein Eintrag?',
    bandHint: 'Schlage einen Eintrag für das Verzeichnis vor.',
    bandAction: 'Eintrag vorschlagen',
    none: 'Keine Einträge gefunden',
    guide: 'Schlage einen Eintrag für das Verzeichnis vor.',
    add: 'Eintrag vorschlagen'
  },
  'es-ES': {
    title: 'Galería',
    hero: 'entradas',
    singularHero: 'entrada',
    intro: '',
    search: 'Buscar entradas',
    sort: 'Ordenar entradas',
    sortFields: ['Fecha de alta', 'Nombre'],
    ascending: 'Ascendente',
    descending: 'Descendente',
    official: 'Oficial',
    community: 'Comunidad',
    filters: 'Filtrar entradas',
    multi: 'Mantén pulsado Ctrl o ⌘ para seleccionar varios filtros.',
    clear: 'Borrar todo',
    empty: 'Ninguna entrada coincide con estos filtros.',
    noEntries: 'Aún no hay entradas.',
    submit: 'Proponer una entrada',
    ask: '¿Falta una entrada?',
    bandHint: 'Sugiere una entrada para el directorio.',
    bandAction: 'Proponer una entrada',
    none: 'No se encontraron entradas',
    guide: 'Sugiere una entrada para el directorio.',
    add: 'Proponer una entrada'
  },
  'fr-FR': {
    title: 'Vitrine',
    hero: 'entrées',
    singularHero: 'entrée',
    intro: '',
    search: 'Rechercher des entrées',
    sort: 'Trier les entrées',
    sortFields: ['Date d’ajout', 'Nom'],
    ascending: 'Croissant',
    descending: 'Décroissant',
    official: 'Officiel',
    community: 'Communauté',
    filters: 'Filtrer les entrées',
    multi: 'Maintenez Ctrl ou ⌘ pour sélectionner plusieurs filtres.',
    clear: 'Tout effacer',
    empty: 'Aucune entrée ne correspond à ces filtres.',
    noEntries: 'Il n’y a encore aucune entrée.',
    submit: 'Proposer une entrée',
    ask: 'Il manque une entrée ?',
    bandHint: 'Suggérez une entrée pour l’annuaire.',
    bandAction: 'Proposer une entrée',
    none: 'Aucune entrée trouvée',
    guide: 'Suggérez une entrée pour l’annuaire.',
    add: 'Proposer une entrée'
  },
  'pt-PT': {
    title: 'Galeria',
    hero: 'entradas',
    singularHero: 'entrada',
    intro: '',
    search: 'Pesquisar entradas',
    sort: 'Ordenar entradas',
    sortFields: ['Data de adição', 'Nome'],
    ascending: 'Ascendente',
    descending: 'Descendente',
    official: 'Oficial',
    community: 'Comunidade',
    filters: 'Filtrar entradas',
    multi: 'Mantém Ctrl ou ⌘ premido para selecionar vários filtros.',
    clear: 'Limpar tudo',
    empty: 'Nenhuma entrada corresponde a estes filtros.',
    noEntries: 'Ainda não há entradas.',
    submit: 'Propor uma entrada',
    ask: 'Falta uma entrada?',
    bandHint: 'Sugere uma entrada para o diretório.',
    bandAction: 'Propor uma entrada',
    none: 'Nenhuma entrada encontrada',
    guide: 'Sugere uma entrada para o diretório.',
    add: 'Propor uma entrada'
  }
};

export type GalleryMessages = (typeof messages)['en-GB'];
type Language = keyof typeof messages;

function language(locale: string): Language {
  if (locale === 'pt-BR') return 'pt-PT';
  return Object.hasOwn(messages, locale) ? (locale as Language) : 'en-GB';
}

export function galleryMessages(
  locale: string,
  overrides: GalleryConfig['messages']
): GalleryMessages {
  const fallback = language(locale);
  return {
    ...messages[fallback],
    ...overrides?.[fallback],
    ...overrides?.[locale]
  };
}

export function galleryLabel(
  label: GalleryLabel | undefined,
  locale: string,
  fallback: string
) {
  if (typeof label === 'string') return label;
  return (
    label?.[locale] ?? label?.[language(locale)] ?? label?.['en-GB'] ?? fallback
  );
}

export function galleryPackageLabel(name: string, prefix?: string) {
  return prefix && name.startsWith(prefix) ? name.slice(prefix.length) : name;
}

export const websiteKind: GalleryKind = {
  id: 'website',
  label: {
    'en-GB': 'Website',
    'de-DE': 'Website',
    'es-ES': 'Sitio web',
    'fr-FR': 'Site web',
    'pt-PT': 'Site'
  },
  icon: 'lucide:globe',
  requiresWebsite: true
};
