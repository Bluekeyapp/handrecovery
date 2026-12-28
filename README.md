# HandRecovery

**Ouvrir l'application : https://bluekeyapp.github.io/handrecovery/**

Application personnelle (PWA), faite pour une seule personne, de suivi de la rééducation à long terme de la **main et du poignet** (gauche ou droite) après une blessure ou une opération, y compris avec algodystrophie (SDRC). Rien n'est verrouillé : tous les exercices sont disponibles. En français, thème clair et sombre, pensée pour le téléphone.

## L'installer sur l'iPhone

1. Ouvrir le lien ci-dessus dans Safari, bouton Partager → « Sur l'écran d'accueil ».
2. Après la première visite, l'application fonctionne aussi hors connexion.

Tout est enregistré uniquement dans le téléphone : pas de compte, rien n'est envoyé sur Internet. Le code est public, il ne doit donc jamais contenir d'information médicale personnelle.

## Fonctionnalités

| Domaine | Dossier |
| --- | --- |
| Accueil : séance du jour, routine, prochain rendez-vous | `src/app/page.tsx` |
| Bibliothèque de 28 exercices avec une main 3D animée | `src/app/exercises`, `src/lib/exercises.ts`, `src/components/HandIllustration.tsx`, `src/lib/handPoses.ts` (positions), `src/lib/hand3d.ts` (rendu) |
| Routine et séance guidée (minuteur, répétitions, sons, repos, pause) | `src/app/routine`, `src/app/session` |
| Rythme des exercices : une seule horloge pour le minuteur et la main en 3D | `src/lib/pace.ts`, `src/lib/player.ts`, `src/lib/cues.ts` |
| Mesures de mobilité, photos et vidéos privées | `src/app/mobility` |
| Force : équipement, charges et répétitions | `src/app/strength` |
| Séances enregistrées : corriger, supprimer, reprendre | `src/app/history`, `src/lib/sessions.ts` |
| Rendez-vous et documents | `src/app/records` |
| Rappels, agenda (.ics), sauvegarde, CSV, suppression totale | `src/app/settings`, `src/lib/reminders.ts`, `src/lib/backup.ts` |

Technologies : Next.js (export statique), React, TypeScript, Tailwind CSS v4, Dexie (IndexedDB), Recharts, Vitest.

## Données et confidentialité

- Tout est stocké dans IndexedDB, dans le navigateur. Pas de compte, pas de serveur, pas de statistiques, aucun appel à un service tiers.
- Les sauvegardes sont des fichiers JSON que vous téléchargez vous-même ; photos et documents n'y sont inclus que si vous le choisissez.
- Ce que les anciennes versions enregistraient (douleur, symptômes, questions, autorisations, profil médical) n'est plus affiché, mais reste sur le téléphone et dans les sauvegardes.

## Pour les développeurs

Node.js 20 ou plus récent.

```bash
npm install
npm run dev        # serveur de développement sur http://localhost:3000
npm run build      # export statique dans ./out + service worker (hors connexion)
npm start          # sert ./out sur http://localhost:3000
npm test           # tests unitaires (rythme, rappels, mesures, stockage, CSV)
npm run typecheck
```

Chaque push sur `main` reconstruit et publie le site sur GitHub Pages (`.github/workflows/deploy.yml`). La variable `BASE_PATH` (par ex. `/handrecovery`) permet de servir l'application depuis un sous-dossier.

## Limites connues

- **Rappels** : les notifications web ne fonctionnent que si l'application est ouverte ou installée et que le navigateur les autorise. Sur iPhone, il faut l'installer sur l'écran d'accueil (iOS 16.4+). Pour des rappels fiables, utilisez « Ajouter à mon agenda (.ics) » dans Réglages.
- **Sons** : pendant une séance, un son marque chaque étape (les iPhone ne laissent pas les applications web vibrer). Cela met la musique en pause ; réglable au début de chaque exercice (`src/lib/cues.ts`).
- **Mesures** : les mesures à partir de photos ou vidéos sont des estimations.
- **Main en 3D** : elle montre le mouvement de façon simplifiée. Modèle de main : `@webxr-input-profiles/assets` (licence MIT, `public/models/hand-left.LICENSE.md`) ; `node scripts/build-hand.mjs` régénère `public/models/hand.bin`.
- **Données sur un seul appareil** : effacer les données du navigateur ou désinstaller supprime tout. Faites des sauvegardes régulières.
