---
title: Publier les paquets sur une seule ligne de versions
description: La couche et ses couches compagnes partagent une ligne de versions liée et une seule pull request de publication ; seuls les paquets modifiés sont publiés.
status: accepted
date: 2026-12-07
navigation: false
---

Remplace en partie
[ADR-0011](/adr/0011-host-the-provider-layers-in-a-turborepo-monorepo) : le
monorepo, sa structure et les tags par composant restent ; les paquets partagent
une seule ligne de versions et release-me remplace release-please.

## Contexte

ADR-0011 faisait de chaque paquet sa propre unité de publication et rejetait une
version partagée, parce qu’elle republierait des paquets inchangés sous un
nouveau numéro. Les couches compagnes sont compilées et testées contre la couche
dans la même vérification, et chacune portait un numéro qui ne disait rien de la
couche avec laquelle elle était publiée.

## Décision

Nous publions `@kirchdev/duxt` et ses couches compagnes comme une famille liée
avec release-me. Une publication prend la version la plus haute de la famille
plus l’incrément, et seuls les paquets modifiés sont publiés. Tous passent par
une seule pull request de publication. Chaque paquet garde son propre tag
`<name>@vX.Y.Z`.

## Conséquences

Les paquets publiés ensemble portent le même numéro : une version dit donc
lesquels appartiennent à une même publication. Un paquet inchangé n’est pas
republié, ce qui était l’objection à une version partagée. Un paquet saute donc
des numéros, et un trou dans ses publications ne signifie rien.

Une couche compagne peut être publiée sans la couche : la version la plus
récente de la famille n’est donc pas toujours une version de la couche. Ce qui
cherche la dernière publication doit lire les tags de toute la famille.

Le trusted publisher de chaque paquet sur npm nomme le fichier du workflow de
publication : le renommer arrête la publication tant que npm n’est pas modifié
aussi.

## Alternatives envisagées

**Des versions indépendantes**, comme dans ADR-0011. Chaque numéro est exact
pour son paquet, et aucun ne dit avec quelle publication de la couche il est
sorti.

**Une version fixe pour tous les paquets.** La plus simple à lire, mais elle
republie des paquets que personne n’a modifiés.
