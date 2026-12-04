---
title: Documentation
description: Une couche Nuxt qui transforme le dossier docs d’un dépôt en un site de documentation versionné et multi-dépôts.
icon: lucide:book-open-text
navigation: false
---

Tout ce que fait duxt, en quatre parties. Commencez à gauche si vous découvrez
le projet, ou allez directement à la partie qui vous intéresse.

## Démarrer

::page-cards{path="/getting-started"}
::

## Concepts

Les pages de démarrage vous mènent de rien à un site qui tourne. Celles-ci
expliquent ce que sont les pièces, où se trouvent les jointures, et pourquoi
chacune est construite ainsi.

::page-cards{path="/concepts"}
::

## Guides

Chaque page ici accomplit une tâche et se termine par une liste de contrôle. Le
modèle qui les sous-tend est dans les [Concepts](/concepts/layers) ; chaque clé
qu’elles définissent est dans la [Référence](/reference/configuration).

::page-cards{path="/guides"}
::

## Référence

Ce qu’un consommateur peut écrire, appeler ou surcharger. **Un nom documenté ici
fait partie de la surface publique** : le renommer est un changement cassant de
la couche, et c’est ce qui rend ces pages dignes de confiance.

::page-cards{path="/reference"}
::

### Composables

Auto-importées, comme tout composable dans une couche Nuxt — aucune ligne
d’import.

Chaque page nomme la signature, ce qui revient, et la seule chose à son sujet
qui ne saute pas aux yeux à la lecture du type de retour.

#### Configuration et contenu

Commencez ici dans un composant remplacé : ces cinq-là répondent à « que dit ce
site » et « de quoi cette page fait-elle partie ».

#### Chemins et versions

Un chemin de documentation et une URL ne sont pas la même chaîne : l’URL porte
la locale, le dépôt et la version. Ces quatre-là sont la jointure entre les
deux.

#### Expérience de lecture

Tout ce qui fait que le site se comporte comme un endroit où quelqu’un lit,
plutôt que comme un ensemble de documents.

### Composants — Page

La provenance, le contrôle de copie, le bloc de retours et la carte autour d’un
bloc de code.

### Points de terminaison

Tout cela est généré à partir des mêmes collections que celles dont les pages
sont issues — rien de tout cela ne peut donc diverger de ce qui est publié.

Tout ce que lit un modèle, et pourquoi il y a deux fichiers llms, est dans
[Lecteurs machines](/concepts/machine-readers).

## Extensions

Une extension est un layer Nuxt publié à côté de duxt plutôt qu'à l'intérieur.
Un site qui en veut une l'ajoute à `extends` à côté de `@kirchdev/duxt` ; un
site qui n'en veut pas n'embarque rien de son code. Chaque page en installe une.
Ce sur quoi elles reposent se trouve dans [Hooks](/reference/hooks).

::page-cards{path="/add-ons"}
::

Deux choses n’y figurent pas, délibérément. Contribuer à duxt lui-même est
décrit dans
[`CONTRIBUTING.md`](https://github.com/kirchDev/duxt/blob/main/CONTRIBUTING.md),
et les décisions derrière la couche sont consignées dans les
[Décisions d’architecture](/adr/decision-log).

Ce sur quoi la couche repose, et ce dont elle s’inspire, se trouve dans les
[Remerciements](/credits).
