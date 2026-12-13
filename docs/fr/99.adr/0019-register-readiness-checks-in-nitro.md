---
title: Enregistrer les vérifications de disponibilité dans Nitro
description: Les couches Nuxt contribuent aux vérifications à l’exécution via un hook Nitro typé.
status: accepted
date: 2026-12-13
---

## Contexte

Les couches facultatives Meilisearch et Typesense gèrent la configuration de leurs services. L'opérateur autorise explicitement les sondes. La requête et le délai sont connus à l'exécution.

## Décision

Nitro appelle `duxt:health:checks` une fois par requête de disponibilité. Meilisearch et Typesense enregistrent leurs vérifications quand l'option est activée. La couche de test des extensions enregistre sa propre vérification pour `check:extensions`.

Le noyau exécute les fonctions, contrôle le délai et combine les statuts pour produire la réponse. Chaque fonction reçoit l'événement H3 et un signal d'annulation. Le journal du serveur conserve les raisons.

## Conséquences

Un échec du service de recherche contribue `warn`. Un échec de Content contribue `fail`. La sonde de vie reste indépendante.
