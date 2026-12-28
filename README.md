# HandRecovery

**Ouvrir l'application : https://bluekeyapp.github.io/handrecovery/**

Application personnelle (PWA), faite pour une seule personne, de suivi de la rééducation à long terme de la **main et du poignet** (gauche ou droite) après une blessure ou une opération, y compris avec algodystrophie (SDRC). Rien n'est verrouillé : tous les exercices sont disponibles. En français, thème clair et sombre, pensée pour le téléphone.

## L'installer sur l'iPhone

1. Ouvrir le lien ci-dessus dans Safari, bouton Partager → « Sur l'écran d'accueil ».
2. Après la première visite, l'application fonctionne aussi hors connexion.

Tout est enregistré uniquement dans le téléphone : pas de compte, rien n'est envoyé sur Internet, sauf vos horaires si vous activez les notifications. Le code est public, il ne doit donc jamais contenir d'information médicale personnelle.

## Fonctionnalités

| Domaine | Dossier |
| --- | --- |
| Accueil : séance du jour, routine | `src/app/page.tsx` |
| Bibliothèque de 28 exercices avec une main 3D animée | `src/app/exercises`, `src/lib/exercises.ts`, `src/components/HandIllustration.tsx`, `src/lib/handPoses.ts` (positions), `src/lib/hand3d.ts` (rendu) |
| Routine et séance guidée (minuteur, répétitions, sons, repos, pause) | `src/app/routine`, `src/app/session` |
| Contenu de chaque séance : une base à chaque fois, l'étape SDRC (gauche/droite, imagerie, miroir), les autres à tour de rôle | `src/lib/plan.ts` |
| Rythme des exercices : une seule horloge pour le minuteur et la main en 3D | `src/lib/pace.ts`, `src/lib/player.ts`, `src/lib/cues.ts` |
| Force : équipement, charges et répétitions | `src/app/strength` |
| Séances enregistrées : corriger, supprimer, reprendre | `src/app/history`, `src/lib/sessions.ts` |
| Notifications, agenda (.ics), sauvegarde, CSV, suppression totale | `src/app/settings`, `src/lib/push.ts`, `supabase/`, `src/lib/reminders.ts`, `src/lib/backup.ts` |

Technologies : Next.js (export statique), React, TypeScript, Tailwind CSS v4, Dexie (IndexedDB), Recharts, Vitest.

## Données et confidentialité

- Tout est stocké dans IndexedDB, dans le navigateur. Pas de compte, pas de statistiques.
- Seule exception, si les notifications sont activées : un service Supabase (`supabase/`) reçoit l'adresse de notification du téléphone, les horaires, le fuseau horaire et les séances du jour déjà faites. Les couper efface ces données.
- Les sauvegardes sont des fichiers JSON que vous téléchargez vous-même.
- Ce que les anciennes versions enregistraient (douleur, symptômes, questions, rendez-vous, mesures, autorisations, profil médical) n'est plus affiché, mais reste sur le téléphone et dans les sauvegardes.

## Pour les développeurs

Node.js 20 ou plus récent.

```bash
npm install
npm run dev        # serveur de développement sur http://localhost:3000
npm run build      # export statique dans ./out + service worker (hors connexion)
npm start          # sert ./out sur http://localhost:3000
npm test           # tests unitaires (rythme, rappels, stockage, CSV)
npm run typecheck
```

Chaque push sur `main` reconstruit et publie le site sur GitHub Pages (`.github/workflows/deploy.yml`). La variable `BASE_PATH` (par ex. `/handrecovery`) permet de servir l'application depuis un sous-dossier.

## Limites connues

- **Rappels** : de vraies notifications (Web Push), même application fermée. Sur iPhone, l'application doit être ouverte depuis l'écran d'accueil (iOS 16.4 ou plus récent). Chaque minute, le service cherche les séances à rappeler (`supabase/migrations`) et les envoie (`supabase/functions/rappels`). Un projet Supabase gratuit peut être mis en pause s'il reste inactif.
- **Sons** : pendant une séance, un son marque chaque étape (les iPhone ne laissent pas les applications web vibrer). Cela met la musique en pause ; réglable au début de chaque exercice (`src/lib/cues.ts`).
- **Main en 3D** : elle montre le mouvement de façon simplifiée. Modèle de main : `@webxr-input-profiles/assets` (licence MIT, `public/models/hand-left.LICENSE.md`) ; `node scripts/build-hand.mjs` régénère `public/models/hand.bin`.
- **Données sur un seul appareil** : effacer les données du navigateur ou désinstaller supprime tout. Faites des sauvegardes régulières.
