---
title: Publier le journal des versions une seule fois
description: Le journal des versions est construit une fois à partir de la version par défaut et servi sans version ; les copies par version redirigent.
status: accepted
date: 2026-12-04
navigation: false
---

# ADR-0017 — Publier le journal des versions une seule fois

## Contexte

Depuis septembre 2026, une section de journal des versions était publiée par version de la documentation : chaque version lisait son propre `CHANGELOG.md` et le servait à l’intérieur de cette version, si bien que `/v2.x/releases` se trouvait à côté de `/v2.x/guides`, et chaque version devait fournir le fichier. Le but était qu’un lecteur qui change de version reste dans le journal. En pratique, la liste des versions publiées portait son propre sélecteur de version, qui demande « quelle version des versions ? » sur la page qui est la liste des versions (#220).

## Décision

Nous construirons une section de journal des versions une seule fois, à partir du `CHANGELOG.md` de la version par défaut, et la servirons à une URL sans version. Le type `changelog` redevient `global`. Les URL des copies par version répondent par un 301 : la page d’une version publiée vers la même, et tout ce pour quoi le journal n’a pas de page vers son aperçu, dans la langue du lecteur. Aucune clé de configuration ne ramène les copies.

## Conséquences

Un journal des versions ne fait que s’allonger : le fichier de la version par défaut contient déjà chaque version qu’avait une copie plus ancienne, et rien de ce qu’un lecteur pouvait ouvrir n’est perdu. Le sélecteur de version disparaît du journal par la règle qui le masque déjà là où il n’y a qu’une version. Une version autre que celle par défaut n’a plus besoin de `CHANGELOG.md`. Un lecteur d’une version plus ancienne qui ouvre le journal quitte l’espace d’URL de cette version, et le sélecteur ne le garde plus dans le journal quand il change de version. Retirer les pages par version est un changement incompatible pour les sites qui les liaient, atténué par les redirections.

## Alternatives envisagées

**Masquer le sélecteur seulement sur les sections de journal.** Cela garde chaque copie par version et son obligation au build, et ajoute à la barre latérale et à la feuille mobile un cas particulier pour un seul type de section.

**Une option par section pour couper le sélecteur.** Une nouvelle configuration publique pour un problème que seul le journal a, et qui ne pourrait plus jamais être retirée.
