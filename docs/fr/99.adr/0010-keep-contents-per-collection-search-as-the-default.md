---
title: Conserver la recherche par collection de Content comme défaut
description: Un index unique sur toutes les sources a été mesuré face à la recherche à un index par collection de Content et n'est pas le défaut de la couche ; le hook de build en fait plutôt une couche fournisseur.
status: accepted
date: 2026-09-12
navigation: false
---

## Contexte

La recherche, c'est un index par collection. `useDuxtSearch()` appelle le
`useSearchCollection()` de Content une fois par source active, ce qui télécharge
le `sql_dump.txt` de cette collection et construit un index FTS5 dans le
navigateur au-dessus de SQLite en WASM. Trois reproches découlent de cette seule
forme :

- **La charge grandit avec le modèle.** Un dump par collection active, et les
  collections se multiplient en sources × versions × langues. Le multi-source
  est la proposition de duxt, et la recherche la paie linéairement.
- **Les sources ne peuvent pas être classées les unes contre les autres.**
  Chaque base classe à l'intérieur d'elle-même, d'où `interleave()` qui alterne
  les listes par source : la position est la seule chose comparable qui existe.
- **Aucune tolérance aux fautes de frappe sur le chemin principal.** FTS5 fait
  correspondre des termes et des préfixes, jamais des approximations, si bien
  que `useFuzzySearch()` porte un second index sur les mêmes sections et se
  charge à chaque échec.

[Pagefind](https://pagefind.app/) répond en principe aux trois : un index
découpé dont le navigateur ne prend qu'une tranche, une liste classée unique
avec des filtres et — en tant que défaut de Starlight — la réponse du projet
comparable le plus proche. Son API Node prend des enregistrements plutôt que du
HTML construit, donc `addCustomRecord` consomme directement
`duxt:search:records`, et la couche n'a jamais à imposer une stratégie de rendu
aux sites qui l'étendent.

Cela a été mesuré plutôt que débattu, sur le contenu réel de `www/` : 33
collections, 2 918 pages, **11 937 enregistrements** en cinq langues et quatre
versions. `scripts/search-index-bench.ts` a calculé les chiffres ci-dessous, et
`tests/search-index-bench.test.ts` fixe la règle avec laquelle ils ont été lus.

Voir [la mesure](https://github.com/kirchDev/duxt/blob/dev/apps/www/scripts/search-index-bench.md).

## Décision

**La recherche par collection de Content reste le défaut de la couche.**
Pagefind n'est pas adopté comme ce que duxt livre.

Des trois problèmes, un index unique en résout un entièrement, un autre
seulement à l'intérieur d'une langue, et il aggrave le troisième — tout en
ajoutant une loi de croissance du nombre de fichiers qui se heurte à la
plateforme où le site de la couche se déploie lui-même. On change un défaut pour
un gain net, pas pour un échange, et deux sur trois est une autre forme, pas une
meilleure.

**Pagefind reste disponible, en couche et non en défaut.**
`duxt:search:records` a été ouvert exactement pour cela, et la mesure a confirmé
que le contrat n'a besoin d'aucune adaptation : `url`, `title`, `content`,
`source`, `version` et `locale` se projettent champ par champ sur
`addCustomRecord`, et les filtres qui en sortent sont les identités de source et
les libellés de version que duxt calcule déjà. Qui veut un index unique écrit
`extends: ['@kirchdev/duxt', 'duxt-pagefind']` et paie le nombre de fichiers en
connaissance de cause.

**La règle survit au candidat.** `searchIndexVerdict`, dans
`scripts/search-index-bench.ts`, énonce les six conditions qu'un remplaçant doit
remplir — charge nettement moindre, sources classées ensemble, tolérance aux
fautes préservée, uniquement au build, binaires couvrant `engines`, sortie sous
le plafond de fichiers du déploiement — et renvoie celles qu'un candidat manque.
Le « non » de cet ADR est une valeur que cette fonction renvoie.

## Conséquences

Les lecteurs gardent une recherche qui télécharge davantage puis répond hors
ligne, et gardent la tolérance aux fautes qu'apporte Fuse. Le reproche sur la
charge reste non résolu : qui rassemble beaucoup de sources paie toujours par
collection active, et c'est la raison la plus forte d'y revenir.

Y revenir coûte peu et les termes sont écrits. Que Pagefind acquière la
correspondance floue, ou émette ses fragments en moins de fichiers, et deux
conditions basculent ; un candidat indexant toutes les langues dans un seul
espace de recherche en ferait basculer une troisième. Relancez le banc d'essai
plutôt que de replaider le dossier — et consignez un nouvel ADR qui remplace
celui-ci, car ces enregistrements ne font que s'ajouter.

Rien de tout cela ne contraint un service externe. Meilisearch et Typesense
répondent aux trois reproches et n'ont jamais été candidats à un *défaut*, parce
qu'un défaut ne peut pas exiger d'un consommateur qu'il opère ou achète un
service ; ils consomment le même hook.
