import type { ExerciseDef, ExerciseCategory } from "./types";

// ---------------------------------------------------------------------------
// Shared wording
// ---------------------------------------------------------------------------
const START_SEATED = "Asseyez-vous confortablement, l'avant-bras posé sur une table ou un coussin. Épaules relâchées, respiration lente.";
const START_UPRIGHT = "Asseyez-vous confortablement, le coude posé sur une table ou un coussin, la main levée, le pouce vers votre visage. Vous pouvez tourner la main à l'écran pour la placer comme la vôtre. Épaules relâchées, respiration lente.";
const M_HOLD_BREATH = "Bloquer la respiration ou crisper l'épaule.";
const M_FAST = "Bouger vite ou faire des à-coups en fin d'amplitude.";

const SIT_TABLE = "Table ou coussin pour soutenir l'avant-bras";
const NONE = "Aucun";

const REF_TENDON = { sets: 1, reps: 3, holdSec: 5, restSec: 30 };
const REF_FINGER = { sets: 1, reps: 3, holdSec: 5, restSec: 30 };
const REF_THUMB = { sets: 1, reps: 3, holdSec: 3, restSec: 30 };
const REF_WRIST = { sets: 1, reps: 3, holdSec: 5, restSec: 30 };
const REF_FOREARM = { sets: 1, reps: 5, holdSec: 5, restSec: 30 };

const finger = (e: Omit<ExerciseDef, "category" | "mode">): ExerciseDef => ({
  category: "finger",
  mode: "reps",
  ...e,
});
const wrist = (e: Omit<ExerciseDef, "category" | "mode">): ExerciseDef => ({
  category: "wrist",
  mode: "reps",
  ...e,
});
const crps = (e: Omit<ExerciseDef, "category">): ExerciseDef => ({
  category: "crps",
  ...e,
});
const strength = (e: Omit<ExerciseDef, "category" | "mode">): ExerciseDef => ({
  category: "strength",
  mode: "reps",
  ...e,
});

// ---------------------------------------------------------------------------
// Category 1 — Finger mobility
// ---------------------------------------------------------------------------
const FINGER: ExerciseDef[] = [
  finger({
    id: "tendon-gliding",
    name: "Glissement des tendons",
    area: "Doigts – tendons fléchisseurs",
    objective: "Aider les tendons des doigts à coulisser sur toute leur course pour limiter la raideur et favoriser la fermeture du poing.",
    steps: [
      "Main tendue : doigts tendus et serrés, poignet neutre.",
      "Poing en crochet : pliez les articulations du milieu et du bout, gardez les grosses articulations droites.",
      "Poing complet : enroulez toutes les articulations.",
      "Table : pliez uniquement les grosses articulations, doigts tendus comme une table.",
      "Poing à plat : pliez les grosses articulations et celles du milieu, bouts des doigts tendus.",
      "Revenez à la main tendue. C'est une séquence.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: [
      "Enchaîner trop vite au lieu de marquer une pause dans chaque position.",
      "Laisser le poignet se plier en avant pour faciliter le poing.",
    ],
    start: START_UPRIGHT,
    reference: REF_TENDON,
    illustration: "tendon-glide",
    repUnit: "séquence",
  }),
  finger({
    id: "hook-fist",
    name: "Poing en crochet",
    area: "Doigts – articulations du milieu et du bout",
    objective: "Isoler le mouvement des articulations du milieu et du bout des doigts.",
    steps: [
      "Commencez doigts tendus, poignet neutre.",
      "Pliez les articulations du milieu et du bout pour enrouler les doigts vers leur base.",
      "Gardez les grosses articulations droites. Tenez quelques secondes.",
      "Redressez lentement les doigts.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Plier aussi les grosses articulations.", M_FAST],
    start: START_UPRIGHT,
    reference: REF_FINGER,
    illustration: "hook-fist",
  }),
  finger({
    id: "tabletop",
    name: "Position en table",
    area: "Doigts – grosses articulations (MCP)",
    objective: "Améliorer la flexion des articulations de base en gardant les doigts tendus.",
    steps: [
      "Commencez doigts tendus.",
      "Pliez uniquement les grosses articulations, les doigts pointent vers l'avant comme une table.",
      "Gardez les articulations du milieu et du bout tendues. Tenez quelques secondes.",
      "Redressez lentement les doigts.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Enrouler le bout des doigts.", M_HOLD_BREATH],
    start: START_UPRIGHT,
    reference: REF_FINGER,
    illustration: "tabletop",
  }),
  finger({
    id: "straight-fist",
    name: "Poing à plat",
    area: "Doigts – articulations de base et du milieu",
    objective: "Faire glisser le tendon fléchisseur superficiel en pliant les articulations de base et du milieu.",
    steps: [
      "Commencez doigts tendus.",
      "Pliez les articulations de base et du milieu en gardant le bout des doigts tendu.",
      "Dirigez le bout des doigts vers la base de la paume.",
      "Tenez, puis redressez lentement.",
    ],
    difficulty: 2,
    equipment: NONE,
    mistakes: ["Plier les articulations du bout des doigts."],
    start: START_UPRIGHT,
    reference: REF_FINGER,
    illustration: "straight-fist",
  }),
  finger({
    id: "gentle-fist",
    name: "Fermeture douce du poing",
    area: "Toutes les articulations des doigts",
    objective: "S'entraîner à fermer la main vers le poing dans une amplitude confortable.",
    steps: [
      "Ouvrez la main complètement mais doucement.",
      "Enroulez lentement tous les doigts vers la paume.",
      "Arrêtez-vous à une légère sensation d'étirement — ne serrez pas.",
      "Tenez quelques secondes, puis ouvrez lentement.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Serrer fort en fin de mouvement.", M_FAST],
    start: START_UPRIGHT,
    reference: REF_FINGER,
    illustration: "gentle-fist",
  }),
  finger({
    id: "finger-bending",
    name: "Flexion individuelle des doigts",
    area: "Chaque doigt séparément",
    objective: "Améliorer le mouvement indépendant et le contrôle de chaque doigt.",
    steps: [
      "Main levée, pouce vers vous, doigts tendus mais détendus.",
      "Pliez l'index vers la paume pendant que les autres restent détendus.",
      "Redressez-le, puis recommencez avec le majeur, l'annulaire et l'auriculaire.",
      "Un passage par les quatre doigts compte pour une répétition.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Garder les autres doigts raides — laissez-les détendus.", M_FAST],
    start: START_UPRIGHT,
    reference: REF_FINGER,
    illustration: "finger-bend",
  }),
  finger({
    id: "thumb-opposition",
    name: "Opposition du pouce",
    area: "Pouce et bouts des doigts",
    objective: "Améliorer la mobilité du pouce et la capacité à toucher chaque bout de doigt.",
    steps: [
      "Ouvrez la main, poignet détendu.",
      "Touchez le bout de l'index avec le bout du pouce en formant un « O ».",
      "Ouvrez, puis touchez le majeur, l'annulaire et l'auriculaire à tour de rôle.",
      "Si un doigt ne peut pas être atteint, allez aussi loin que possible.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Appuyer fort les bouts des doigts l'un contre l'autre.", "Plier le doigt vers le pouce au lieu de bouger le pouce."],
    start: START_UPRIGHT,
    reference: REF_THUMB,
    illustration: "thumb-opposition",
    repUnit: "tour",
  }),
  finger({
    id: "finger-spreading",
    name: "Écartement des doigts",
    area: "Doigts – mouvement latéral",
    objective: "Maintenir la capacité à écarter et rapprocher les doigts.",
    steps: [
      "Posez la main à plat sur la table, paume vers le bas.",
      "Écartez lentement les doigts aussi loin que c'est confortable.",
      "Tenez, puis rapprochez-les.",
    ],
    difficulty: 1,
    equipment: SIT_TABLE,
    mistakes: ["Décoller la paume de la table.", M_FAST],
    start: START_SEATED,
    reference: REF_FINGER,
    illustration: "finger-spread",
  }),
];

// ---------------------------------------------------------------------------
// Category 2 — Wrist mobility
// ---------------------------------------------------------------------------
const WRIST_EDGE = "Posez l'avant-bras sur une table, la main dépassant du bord, paume vers le bas, doigts détendus.";
const WRIST: ExerciseDef[] = [
  wrist({
    id: "wrist-flexion",
    name: "Flexion du poignet",
    area: "Poignet – flexion vers le bas",
    objective: "Améliorer la flexion du poignet vers le bas (paume vers l'avant-bras).",
    steps: [
      WRIST_EDGE,
      "Laissez la main descendre lentement aussi loin que c'est confortable.",
      "Tenez quelques secondes.",
      "Revenez en position neutre (main dans l'axe de l'avant-bras).",
    ],
    difficulty: 1,
    equipment: SIT_TABLE,
    mistakes: ["Décoller l'avant-bras de la table.", "Serrer les doigts.", M_FAST],
    start: START_SEATED,
    reference: REF_WRIST,
    illustration: "wrist-flexion",
  }),
  wrist({
    id: "wrist-extension",
    name: "Extension du poignet",
    area: "Poignet – extension vers le haut",
    objective: "Améliorer le relevé de la main (dos de la main vers l'avant-bras).",
    steps: [
      WRIST_EDGE,
      "Relevez lentement le dos de la main aussi loin que c'est confortable.",
      "Gardez les doigts détendus et légèrement fléchis.",
      "Tenez quelques secondes, puis redescendez en position neutre.",
    ],
    difficulty: 2,
    equipment: SIT_TABLE,
    mistakes: ["Tendre fort les doigts pour relever la main.", "Décoller le coude de la table."],
    start: START_SEATED,
    reference: REF_WRIST,
    illustration: "wrist-extension",
  }),
  wrist({
    id: "radial-deviation",
    name: "Inclinaison radiale",
    area: "Poignet – vers le côté du pouce",
    objective: "Améliorer le mouvement latéral du poignet vers le pouce.",
    steps: [
      "Posez l'avant-bras et la main à plat sur la table, paume vers le bas.",
      "Sans bouger l'avant-bras, faites glisser la main vers le côté du pouce.",
      "Tenez brièvement, revenez au centre.",
    ],
    difficulty: 1,
    equipment: SIT_TABLE,
    mistakes: ["Bouger tout l'avant-bras au lieu du poignet.", M_FAST],
    start: START_SEATED,
    reference: REF_WRIST,
    illustration: "radial-deviation",
  }),
  wrist({
    id: "ulnar-deviation",
    name: "Inclinaison ulnaire",
    area: "Poignet – vers le côté de l'auriculaire",
    objective: "Améliorer le mouvement latéral du poignet vers l'auriculaire.",
    steps: [
      "Posez l'avant-bras et la main à plat sur la table, paume vers le bas.",
      "Sans bouger l'avant-bras, faites glisser la main vers le côté de l'auriculaire.",
      "Tenez brièvement, revenez au centre.",
    ],
    difficulty: 1,
    equipment: SIT_TABLE,
    mistakes: ["Décoller la main de la table.", M_FAST],
    start: START_SEATED,
    reference: REF_WRIST,
    illustration: "ulnar-deviation",
  }),
  wrist({
    id: "pronation",
    name: "Pronation de l'avant-bras",
    area: "Avant-bras – rotation paume vers le bas",
    objective: "Améliorer la rotation de la paume vers le bas.",
    steps: [
      "Asseyez-vous, coude plié à 90° et collé contre le corps.",
      "Commencez pouce vers le haut.",
      "Tournez lentement la paume vers le sol aussi loin que c'est confortable.",
      "Tenez, puis revenez pouce vers le haut.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Laisser le coude s'éloigner du corps.", "Lever l'épaule pour compenser la rotation."],
    start: "Asseyez-vous droit, coude contre le corps et plié à 90°.",
    reference: REF_FOREARM,
    illustration: "pronation",
  }),
  wrist({
    id: "supination",
    name: "Supination de l'avant-bras",
    area: "Avant-bras – rotation paume vers le haut",
    objective: "Améliorer la rotation de la paume vers le haut.",
    steps: [
      "Asseyez-vous, coude plié à 90° et collé contre le corps.",
      "Commencez pouce vers le haut.",
      "Tournez lentement la paume vers le plafond aussi loin que c'est confortable.",
      "Tenez, puis revenez pouce vers le haut.",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Laisser le coude s'éloigner du corps.", "Pencher le buste pour compenser la rotation."],
    start: "Asseyez-vous droit, coude contre le corps et plié à 90°.",
    reference: REF_FOREARM,
    illustration: "supination",
  }),
];

// ---------------------------------------------------------------------------
// Category 3 — CRPS rehabilitation
// ---------------------------------------------------------------------------
const CRPS: ExerciseDef[] = [
  crps({
    id: "desensitisation",
    name: "Désensibilisation douce",
    area: "Peau de la main et du poignet",
    objective: "Aider progressivement la peau à tolérer le toucher ordinaire.",
    steps: [
      "Choisissez une matière très douce que vous tolérez bien (soie, coton…).",
      "Commencez sur une zone moins sensible, comme l'avant-bras.",
      "Caressez légèrement en allant vers la main.",
      "Changez de matière quand vous le souhaitez.",
    ],
    difficulty: 1,
    equipment: "Tissus doux (soie, coton, serviette douce)",
    mistakes: ["Appuyer au lieu d'effleurer."],
    start: "Installez-vous au calme.",
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0 },
    illustration: "desensitisation",
    mode: "timed",
  }),
  crps({
    id: "texture-exposure",
    name: "Exposition à des textures confortables",
    area: "Main – tolérance au toucher",
    objective: "Explorer différentes textures confortables.",
    steps: [
      "Préparez 3 à 4 textures, de la plus douce à la légèrement plus ferme.",
      "Touchez la plus douce avec le bout des doigts pendant un court moment.",
      "Passez ensuite à la suivante.",
    ],
    difficulty: 1,
    equipment: "Sélection de textures (tissu, serviette, éponge)",
    mistakes: ["Aller trop vite d'une texture à l'autre."],
    start: "Installez-vous au calme avec les textures à portée de main.",
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0 },
    illustration: "texture",
    mode: "timed",
  }),
  crps({
    id: "motor-imagery",
    name: "Imagerie motrice graduée – mouvement imaginé",
    area: "Cerveau – planification du mouvement",
    objective: "Répéter mentalement des mouvements sans bouger la main.",
    steps: [
      "Posez les deux mains confortablement et fermez les yeux si vous le souhaitez.",
      "Imaginez votre main gauche s'ouvrir et se fermer lentement, sans la bouger.",
      "Imaginez d'autres mouvements simples (faire un signe, toucher chaque doigt avec le pouce).",
    ],
    difficulty: 1,
    equipment: NONE,
    mistakes: ["Crisper la main pendant que vous imaginez le mouvement."],
    start: "Asseyez-vous ou allongez-vous au calme.",
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0 },
    illustration: "motor-imagery",
    mode: "timed",
  }),
  crps({
    id: "laterality",
    name: "Reconnaissance main gauche/droite",
    area: "Cerveau – latéralité de la main",
    objective: "S'entraîner à reconnaître rapidement si une main représentée est gauche ou droite.",
    steps: [
      "Ouvrez l'entraînement intégré depuis cette fiche.",
      "Pour chaque image, touchez Gauche ou Droite aussi vite et justement que possible.",
      "Votre précision et votre temps de réponse sont enregistrés pour suivre l'évolution.",
    ],
    difficulty: 1,
    equipment: "Cette application (entraînement intégré)",
    mistakes: ["Bouger vos mains pour trouver la réponse."],
    start: "Asseyez-vous confortablement, mains au repos.",
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0 },
    illustration: "laterality",
    mode: "timed",
  }),
  crps({
    id: "mirror-therapy",
    name: "Thérapie miroir",
    area: "Cerveau – rétroaction visuelle",
    objective: "Observer le reflet de la main droite en mouvement pour qu'il semble être la main gauche qui bouge.",
    steps: [
      "Placez une boîte miroir ou un miroir entre vos mains, face réfléchissante vers la main droite.",
      "Cachez la main gauche derrière le miroir.",
      "Regardez le reflet en bougeant doucement la main droite.",
    ],
    difficulty: 2,
    equipment: "Boîte miroir ou miroir vertical",
    mistakes: ["Regarder la main cachée plutôt que le reflet."],
    start: "Retirez montre et bagues de la main droite pour que le reflet ressemble à la main gauche.",
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0 },
    illustration: "mirror",
    mode: "timed",
  }),
  crps({
    id: "functional-movement",
    name: "Mouvements fonctionnels doux",
    area: "Main entière – usage quotidien",
    objective: "Intégrer doucement la main gauche dans des tâches quotidiennes légères.",
    steps: [
      "Choisissez une tâche : tourner une page, saisir une éponge, tenir une tasse à deux mains.",
      "Utilisez la main gauche lentement et avec attention.",
      "Passez à une autre tâche.",
    ],
    difficulty: 1,
    equipment: "Objets légers du quotidien",
    mistakes: ["Laisser l'autre main faire tout le travail."],
    start: "Dégagez un espace sur la table et rassemblez des objets légers.",
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0 },
    illustration: "functional",
    mode: "timed",
  }),
];

// ---------------------------------------------------------------------------
// Category 4 — Strength rehabilitation
// ---------------------------------------------------------------------------
const STRENGTH: ExerciseDef[] = [
  strength({
    id: "str-wrist-flexion",
    name: "Flexion du poignet avec légère résistance",
    area: "Muscles fléchisseurs du poignet",
    objective: "Renforcer les fléchisseurs du poignet.",
    steps: [
      "Avant-bras soutenu, paume vers le haut, main dépassant du bord.",
      "En tenant la charge, enroulez lentement le poignet vers le haut.",
      "Redescendez lentement en quelques secondes.",
    ],
    difficulty: 2,
    equipment: "Haltère",
    mistakes: [M_FAST],
    start: START_SEATED,
    illustration: "dumbbell-flexion",
  }),
  strength({
    id: "str-wrist-extension",
    name: "Extension du poignet avec légère résistance",
    area: "Muscles extenseurs du poignet",
    objective: "Renforcer les extenseurs du poignet.",
    steps: [
      "Avant-bras soutenu, paume vers le bas, main dépassant du bord.",
      "En tenant la charge, relevez lentement le dos de la main.",
      "Redescendez lentement.",
    ],
    difficulty: 2,
    equipment: "Haltère",
    mistakes: [M_FAST, "Serrer très fort l'haltère."],
    start: START_SEATED,
    illustration: "dumbbell-extension",
  }),
  strength({
    id: "str-deviation",
    name: "Inclinaisons radiale et ulnaire avec résistance",
    area: "Poignet – muscles latéraux",
    objective: "Renforcer le contrôle latéral du poignet.",
    steps: [
      "Debout ou assis, bras le long du corps, tenez la charge comme un marteau.",
      "Inclinez lentement la main vers le pouce, puis redescendez.",
    ],
    difficulty: 2,
    equipment: "Haltère",
    mistakes: [M_FAST, "Balancer le bras."],
    start: "Debout ou assis droit, bras relâché le long du corps, pouce vers l'avant.",
    illustration: "dumbbell-deviation",
  }),
  strength({
    id: "str-grip",
    name: "Rééducation de la préhension",
    area: "Main – muscles de la préhension",
    objective: "Reconstruire progressivement la force de préhension.",
    steps: [
      "Tenez une balle en mousse souple ou un outil de préhension.",
      "Serrez doucement, tenez brièvement, relâchez lentement.",
    ],
    difficulty: 2,
    equipment: "Balle en mousse souple / outil de préhension",
    mistakes: [M_FAST],
    start: START_SEATED,
    illustration: "grip",
  }),
  strength({
    id: "str-finger-resistance",
    name: "Renforcement des doigts contre résistance",
    area: "Fléchisseurs et extenseurs des doigts",
    objective: "Renforcer l'ouverture et la fermeture des doigts.",
    steps: [
      "Placez un élastique léger autour des doigts et du pouce.",
      "Ouvrez lentement les doigts contre l'élastique, puis refermez.",
    ],
    difficulty: 2,
    equipment: "Élastique léger",
    mistakes: [M_FAST],
    start: START_SEATED,
    illustration: "finger-resistance",
  }),
  strength({
    id: "str-putty",
    name: "Exercices avec pâte thérapeutique souple",
    area: "Doigts et main",
    objective: "Développer la force des doigts avec une résistance souple et réglable.",
    steps: [
      "Roulez la pâte la plus souple en boule.",
      "Serrez doucement, pincez avec chaque doigt et le pouce, puis roulez-la de nouveau.",
    ],
    difficulty: 1,
    equipment: "Pâte thérapeutique souple",
    mistakes: [M_FAST],
    start: START_SEATED,
    illustration: "putty",
  }),
  strength({
    id: "str-functional-grip",
    name: "Exercices de préhension fonctionnelle",
    area: "Main entière – tâches quotidiennes",
    objective: "S'entraîner aux prises du quotidien avec des charges légères.",
    steps: [
      "Entraînez-vous à ouvrir un couvercle desserré, porter un sac léger, essorer doucement un chiffon.",
    ],
    difficulty: 2,
    equipment: "Objets du quotidien",
    mistakes: [M_FAST],
    start: START_SEATED,
    illustration: "functional-grip",
  }),
  strength({
    id: "str-forearm",
    name: "Renforcement de l'avant-bras",
    area: "Muscles rotateurs de l'avant-bras",
    objective: "Renforcer la rotation paume vers le haut et vers le bas.",
    steps: [
      "Coude contre le corps plié à 90°, tenez la charge par une extrémité.",
      "Tournez lentement la paume vers le bas, puis vers le haut.",
    ],
    difficulty: 3,
    equipment: "Haltère",
    mistakes: [M_FAST, "Tenir le poids par l'extrémité éloignée (augmente le bras de levier)."],
    start: "Asseyez-vous droit, coude contre le corps et plié à 90°.",
    illustration: "forearm-rotation-weight",
  }),
];

export const EXERCISES: ExerciseDef[] = [...FINGER, ...WRIST, ...CRPS, ...STRENGTH];

export const EXERCISE_MAP: Record<string, ExerciseDef> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id: string): ExerciseDef | undefined {
  return EXERCISE_MAP[id];
}

export const CATEGORY_LABEL: Record<ExerciseCategory, string> = {
  finger: "Mobilité des doigts",
  wrist: "Mobilité du poignet",
  crps: "Rééducation SDRC",
  strength: "Renforcement",
};

export const CATEGORY_ORDER: ExerciseCategory[] = ["finger", "wrist", "crps", "strength"];

/** Starting routine: everything except strength work, which needs equipment and is one tap away in Routine. */
export const DEFAULT_ROUTINE_IDS = EXERCISES.filter((e) => e.category !== "strength").map((e) => e.id);

/** Done in every session: hospital leaflets ask for the same few movements several times a day. */
export const CORE_IDS = ["tendon-gliding", "thumb-opposition", "wrist-flexion", "wrist-extension", "pronation", "supination"];
/** The three steps of motor imagery, in the order used by the studies. */
export const SDRC_STEPS = ["laterality", "motor-imagery", "mirror-therapy"];
