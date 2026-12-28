# HandRecovery

**Ouvrir l'application : https://bluekeyapp.github.io/handrecovery/**

Application personnelle (PWA), faite pour une seule personne, de suivi de la rééducation à long terme de la **main et du poignet** (gauche ou droite) après une blessure ou une opération, y compris avec algodystrophie (SDRC). Le profil est rempli sur le téléphone, et rien n'est autorisé par défaut. En français par défaut (anglais disponible), thème clair et sombre, pensée pour le téléphone.

> HandRecovery est un outil de suivi et d'accompagnement. Elle ne pose pas de diagnostic, ne traite pas et ne remplace jamais un chirurgien, un médecin, un kinésithérapeute ou un ergothérapeute.

## L'installer sur l'iPhone

1. Ouvrir le lien ci-dessus dans Safari, bouton Partager → « Sur l'écran d'accueil ».
2. Après la première visite, l'application fonctionne aussi hors connexion.

Tout est enregistré uniquement dans le téléphone : pas de compte, rien n'est envoyé sur Internet. Le code est public, il ne doit donc jamais contenir d'information médicale personnelle.

## Fonctionnalités

| Domaine | Dossier |
| --- | --- |
| Accueil : séance du jour, alertes, douleur, prochain rendez-vous | `src/app/page.tsx` |
| Bibliothèque de 28 exercices avec une main 3D animée et état de verrouillage | `src/app/exercises`, `src/lib/exercises.ts`, `src/components/HandIllustration.tsx`, `src/lib/handPoses.ts` (positions), `src/lib/hand3d.ts` (rendu) |
| Routine quotidienne et séance guidée (minuteur, répétitions, repos, pause, arrêt en cas de douleur, bilan) | `src/app/routine`, `src/app/session` |
| Rythme des exercices : une seule horloge pour le minuteur et la main en 3D, 3 à 5 s tenues dans chaque position | `src/lib/pace.ts`, `src/lib/player.ts` |
| Journal douleur et symptômes, graphiques, alertes | `src/app/symptoms`, `src/lib/alerts.ts` |
| Mesures de mobilité, initial vs actuel, photos et vidéos privées | `src/app/mobility` |
| Renforcement et haltères (verrouillés sans autorisation) | `src/app/strength`, `src/lib/safety.ts` |
| Séances enregistrées : corriger, supprimer ; reprise d'une séance interrompue | `src/app/history`, `src/lib/sessions.ts` |
| Rapports hebdomadaires et mensuels, export PDF | `src/app/reports`, `src/lib/report.ts`, `src/lib/pdf.ts` |
| Autorisations médicales, questions au chirurgien, documents, rendez-vous | `src/app/records` |
| Rappels, export agenda (.ics), sauvegarde/restauration, CSV, suppression totale | `src/app/settings`, `src/lib/reminders.ts`, `src/lib/backup.ts` |

Technologies : Next.js (export statique), React, TypeScript, Tailwind CSS v4, Dexie (IndexedDB), Recharts, jsPDF, Vitest.

## Règles de sécurité

Toutes les règles sont dans `src/lib/safety.ts` et testées dans `tests/safety.test.ts` :

- Les exercices de renforcement ne se déverrouillent que si la consolidation de la fracture est enregistrée comme **confirmée**, que le renforcement est enregistré comme **autorisé** (par qui, à quelle date) et que l'exercice précis est coché comme permis. Rien ne se déverrouille avec le temps.
- Un haltère n'est utilisable que si une charge maximale a été enregistrée et qu'il ne la dépasse pas. 1 kg n'est pas considéré comme sans danger par défaut. Les sauts importants (1→2 kg, 2→5 kg) affichent toujours un avertissement, et l'application ne propose jamais le poids suivant.
- L'option « charge réduite » ne fait que diminuer les exercices. L'absence de progrès n'augmente jamais l'intensité.
- Un signe possible de tendon ou d'infection reste affiché tant que vous n'avez pas indiqué en avoir parlé à un soignant.
- Les alertes (`src/lib/alerts.ts`) conseillent de réduire la charge, ou de consulter en cas de douleur soudaine et intense, de gonflement rapide, d'engourdissement ou de faiblesse nouvelle, ou de changement de couleur ou de température. Elles ne posent pas de diagnostic.
- Les techniques pour le SDRC (imagerie motrice graduée, thérapie miroir…) sont présentées comme des options à discuter avec un thérapeute formé au SDRC.

## Données et confidentialité

- Tout est stocké dans IndexedDB, dans le navigateur. Pas de compte, pas de serveur, pas de statistiques, aucun appel à un service tiers.
- Les sauvegardes sont des fichiers JSON que vous téléchargez vous-même ; photos et documents n'y sont inclus que si vous le choisissez.
- Le profil commence vide. Les réponses (main, autorisation de bouger) sont demandées à la première ouverture et restent sur l'appareil.

## Pour les développeurs

Node.js 20 ou plus récent.

```bash
npm install
npm run dev        # serveur de développement sur http://localhost:3000
npm run build      # export statique dans ./out + service worker (hors connexion)
npm start          # sert ./out sur http://localhost:3000
npm test           # tests unitaires (sécurité, alertes, stockage, rapports, PDF, CSV)
npm run typecheck
```

Chaque push sur `main` reconstruit et publie le site sur GitHub Pages (`.github/workflows/deploy.yml`). La variable `BASE_PATH` (par ex. `/handrecovery`) permet de servir l'application depuis un sous-dossier.

## Limites connues

- **Rappels** : les notifications web ne fonctionnent que si l'application est ouverte ou installée et que le navigateur les autorise. Sur iPhone, il faut l'installer sur l'écran d'accueil (iOS 16.4+). Pour des rappels fiables, utilisez « Ajouter à mon agenda (.ics) » dans Réglages.
- **Sons** : pendant une séance, un son marque chaque étape (les iPhone ne laissent pas les applications web vibrer). Cela met la musique en pause ; réglable au début de chaque exercice (`src/lib/cues.ts`).
- **Mesures** : les mesures à partir de photos ou vidéos sont des estimations, pas des mesures cliniques au goniomètre.
- **Main en 3D** : elle montre le mouvement de façon simplifiée et ne remplace pas la démonstration d'un thérapeute. Modèle de main : `@webxr-input-profiles/assets` (licence MIT, `public/models/hand-left.LICENSE.md`) ; `node scripts/build-hand.mjs` régénère `public/models/hand.bin`.
- **Données sur un seul appareil** : effacer les données du navigateur ou désinstaller supprime tout. Faites des sauvegardes régulières.
- **PDF** : polices intégrées (caractères latins uniquement) ; quelques symboles sont simplifiés (`≥` devient `>=`).
- Les répétitions indiquées sont des valeurs de départ prudentes, pas des prescriptions. Le programme d'un clinicien est toujours prioritaire.
