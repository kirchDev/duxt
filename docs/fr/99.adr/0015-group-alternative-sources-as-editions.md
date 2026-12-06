---
title: Regrouper des sources alternatives en éditions
description: Marquer des sources existantes comme la même documentation dans un autre langage ou une autre stack, un groupe par site.
status: accepted
date: 2026-12-03
navigation: false
---

# ADR-0015 — Regrouper des sources alternatives en éditions

## Contexte

Un framework documenté dans plusieurs langages (PHP, Go, Rust) a besoin d’un site où chaque langage est son propre arbre, avec ses propres versions et sa propre navigation, et où un lecteur peut passer à la page correspondante dans un autre langage. duxt sert plusieurs dépôts et plusieurs versions, mais rien n’indique que deux sources sont la même documentation pour une autre stack. Un sélecteur, des pages correspondantes et une recherche limitée à une édition ont besoin de cette information. Dans duxt, « langue » désigne déjà la locale, et `flavor` est déjà pris sur une source.

## Décision

Nous regroupons des sources existantes en éditions sous une seule clé de premier niveau, `editions`. Une édition désigne une source par le `slug` que celle-ci revendique déjà ; elle n’ajoute ni nouveau type de source ni nouveau hook. Un site a un seul groupe. Chaque édition est servie sous son propre préfixe, la première comprise, afin qu’aucune ne passe pour l’édition principale. La première entrée est l’édition principale, et une URL sans préfixe d’édition redirige (301) vers le même chemin dans celle-ci. La compilation refuse une édition qui ne désigne aucune source, une source listée deux fois et une source d’édition sans `slug`, et elle consigne l’édition de chaque collection dans le manifeste résolu.

## Conséquences

Libellé, ordre et édition principale vivent dans une seule liste au lieu d’être dispersés entre les entrées de source. Un site sans éditions se compile et se sert exactement comme avant. Ajouter des éditions à un site existant place son arbre principal sous un préfixe ; la redirection maintient les anciens liens, au prix d’une règle de route par page. Un second axe, comme langage × plateforme, reste hors de portée tant qu’aucun consommateur n’en a besoin, car ce serait un produit cartésien de collections.
