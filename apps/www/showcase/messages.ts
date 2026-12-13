export const showcaseLabels = {
  'en-GB': 'Showcase',
  'de-DE': 'Showcase',
  'es-ES': 'Galería',
  'fr-FR': 'Vitrine',
  'pt-PT': 'Galeria'
};

const messages = {
  'en-GB': {
    hero: 'sites built with duxt',
    singularHero: 'site built with duxt',
    intro:
      'Explore how teams and communities document their projects with duxt.',
    search: 'Search sites',
    sort: 'Sort sites',
    order: ['Newest first', 'Oldest first', 'Name A–Z', 'Name Z–A'],
    official: 'Official',
    community: 'Community',
    categories: [
      'Library',
      'Framework',
      'CLI',
      'Product',
      'Infrastructure',
      'Community site'
    ],
    filters: 'Filter sites',
    multi: 'Hold Ctrl or ⌘ to select multiple filters.',
    clear: 'Clear all',
    submit: 'Get your site listed',
    empty: 'No sites match these filters.',
    guide:
      'Site operators can submit a public duxt site. Provide a public source repository or the duxt generator tag, confirm that you operate the site, and consent to a screenshot and weekly checks.',
    add: 'Add a site',
    update: 'Update or remove a site'
  },
  'de-DE': {
    hero: 'Websites mit duxt',
    singularHero: 'Website mit duxt',
    intro:
      'Entdecke, wie Teams und Communities ihre Projekte mit duxt dokumentieren.',
    search: 'Websites suchen',
    sort: 'Websites sortieren',
    order: ['Neueste zuerst', 'Älteste zuerst', 'Name A–Z', 'Name Z–A'],
    official: 'Offiziell',
    community: 'Community',
    categories: [
      'Bibliothek',
      'Framework',
      'CLI',
      'Produkt',
      'Infrastruktur',
      'Community-Website'
    ],
    filters: 'Websites filtern',
    multi: 'Halte Strg oder ⌘ gedrückt, um mehrere Filter auszuwählen.',
    clear: 'Alles zurücksetzen',
    submit: 'Website eintragen',
    empty: 'Keine Website entspricht diesen Filtern.',
    guide:
      'Betreiber können eine öffentliche duxt-Website einreichen. Gib ein öffentliches Repository oder das duxt-Generator-Tag an, weise den Betrieb der Website nach und stimme einem Screenshot sowie wöchentlichen Prüfungen zu.',
    add: 'Website hinzufügen',
    update: 'Website aktualisieren oder entfernen'
  },
  'es-ES': {
    hero: 'sitios creados con duxt',
    singularHero: 'sitio creado con duxt',
    intro:
      'Descubre cómo los equipos y las comunidades documentan sus proyectos con duxt.',
    search: 'Buscar sitios',
    sort: 'Ordenar sitios',
    order: ['Más recientes', 'Más antiguos', 'Nombre A–Z', 'Nombre Z–A'],
    official: 'Oficial',
    community: 'Comunidad',
    categories: [
      'Biblioteca',
      'Framework',
      'CLI',
      'Producto',
      'Infraestructura',
      'Sitio de la comunidad'
    ],
    filters: 'Filtrar sitios',
    multi: 'Mantén pulsado Ctrl o ⌘ para seleccionar varios filtros.',
    clear: 'Borrar todo',
    submit: 'Incluye tu sitio',
    empty: 'Ningún sitio coincide con estos filtros.',
    guide:
      'Los operadores pueden enviar un sitio público hecho con duxt. Indica un repositorio público o la etiqueta de generador de duxt, acredita que operas el sitio y autoriza una captura y comprobaciones semanales.',
    add: 'Añadir un sitio',
    update: 'Actualizar o retirar un sitio'
  },
  'fr-FR': {
    hero: 'sites créés avec duxt',
    singularHero: 'site créé avec duxt',
    intro:
      'Découvrez comment les équipes et les communautés documentent leurs projets avec duxt.',
    search: 'Rechercher des sites',
    sort: 'Trier les sites',
    order: ['Plus récents', 'Plus anciens', 'Nom A–Z', 'Nom Z–A'],
    official: 'Officiel',
    community: 'Communauté',
    categories: [
      'Bibliothèque',
      'Framework',
      'CLI',
      'Produit',
      'Infrastructure',
      'Site communautaire'
    ],
    filters: 'Filtrer les sites',
    multi: 'Maintenez Ctrl ou ⌘ pour sélectionner plusieurs filtres.',
    clear: 'Tout effacer',
    submit: 'Référencer votre site',
    empty: 'Aucun site ne correspond à ces filtres.',
    guide:
      'Les exploitants peuvent proposer un site duxt public. Indiquez un dépôt public ou la balise de générateur duxt, prouvez que vous exploitez le site et autorisez une capture et des vérifications hebdomadaires.',
    add: 'Ajouter un site',
    update: 'Mettre à jour ou retirer un site'
  },
  'pt-PT': {
    hero: 'sites criados com duxt',
    singularHero: 'site criado com duxt',
    intro:
      'Descobre como as equipas e as comunidades documentam os seus projetos com duxt.',
    search: 'Pesquisar sites',
    sort: 'Ordenar sites',
    order: ['Mais recentes', 'Mais antigos', 'Nome A–Z', 'Nome Z–A'],
    official: 'Oficial',
    community: 'Comunidade',
    categories: [
      'Biblioteca',
      'Framework',
      'CLI',
      'Produto',
      'Infraestrutura',
      'Site da comunidade'
    ],
    filters: 'Filtrar sites',
    multi: 'Mantém Ctrl ou ⌘ premido para selecionar vários filtros.',
    clear: 'Limpar tudo',
    submit: 'Inclui o teu site',
    empty: 'Nenhum site corresponde a estes filtros.',
    guide:
      'Os responsáveis podem propor um site duxt público. Indica um repositório público ou a etiqueta de gerador do duxt, comprova que geres o site e autoriza uma captura e verificações semanais.',
    add: 'Adicionar um site',
    update: 'Atualizar ou retirar um site'
  }
};

export function showcaseLanguage(locale: string): keyof typeof showcaseLabels {
  if (locale === 'pt-BR') return 'pt-PT';
  if (Object.hasOwn(showcaseLabels, locale))
    return locale as keyof typeof showcaseLabels;
  return 'en-GB';
}

export function showcaseMessages(locale: string) {
  return messages[showcaseLanguage(locale)];
}
