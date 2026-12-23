import type { ExerciseDef, ExerciseCategory, L } from "./types";

const l = (en: string, fr: string): L => ({ en, fr });

// ---------------------------------------------------------------------------
// Shared wording
// ---------------------------------------------------------------------------
const STOP_STANDARD = l(
  "Stop and rest if you feel sharp, shooting or rising pain, new numbness or tingling, or if the hand changes colour or temperature. Stop and contact your surgeon if the thumb or a finger crackles painfully or suddenly will not bend or straighten. A mild, bearable increase in discomfort that settles within a few hours is usually considered acceptable — follow your own therapist's guidance.",
  "Arrêtez et reposez-vous en cas de douleur vive, lancinante ou croissante, de nouvel engourdissement ou fourmillement, ou si la main change de couleur ou de température. Arrêtez et contactez votre chirurgien si le pouce ou un doigt craque douloureusement ou ne peut soudainement plus se plier ou se tendre. Une gêne légère et supportable qui disparaît en quelques heures est généralement jugée acceptable — suivez les consignes de votre propre thérapeute.",
);
const START_SEATED = l(
  "Sit comfortably with your forearm supported on a table or cushion. Shoulders relaxed, breathing slow.",
  "Asseyez-vous confortablement, l'avant-bras posé sur une table ou un coussin. Épaules relâchées, respiration lente.",
);
const START_UPRIGHT = l(
  "Sit comfortably with your elbow on a table or cushion and your hand up, thumb toward your face. You can turn the hand on screen to match yours. Shoulders relaxed, breathing slow.",
  "Asseyez-vous confortablement, le coude posé sur une table ou un coussin, la main levée, le pouce vers votre visage. Vous pouvez tourner la main à l'écran pour la placer comme la vôtre. Épaules relâchées, respiration lente.",
);
const R_NO_FORCE = l(
  "Move only within a comfortable range. Do not force the joint or push with the other hand unless your therapist has taught you to.",
  "Bougez uniquement dans une amplitude confortable. Ne forcez pas l'articulation et ne poussez pas avec l'autre main, sauf si votre thérapeute vous l'a appris.",
);
const R_NO_LOAD = l(
  "No weights or resistance: resistance training has not been cleared.",
  "Aucun poids ni résistance : le renforcement n'a pas été autorisé.",
);
const R_CRPS_PACE = l(
  "With CRPS, short and frequent practice is usually preferred to long sessions. Do not exercise through significant pain.",
  "Avec un SDRC, une pratique courte et fréquente est généralement préférée aux longues séances. Ne vous exercez pas malgré une douleur importante.",
);
const R_THERAPIST = l(
  "Discuss this technique with a CRPS-experienced therapist before adding it to your routine. It is an option, not a prescription, and it does not guarantee improvement.",
  "Discutez de cette technique avec un thérapeute expérimenté dans le SDRC avant de l'ajouter à votre routine. C'est une option, pas une prescription, et elle ne garantit pas d'amélioration.",
);
const R_LOCKED = l(
  "LOCKED until fracture healing AND resistance training are confirmed by your surgeon, and this specific exercise is recorded as permitted.",
  "VERROUILLÉ tant que la consolidation de la fracture ET le renforcement ne sont pas confirmés par votre chirurgien, et que cet exercice précis n'est pas enregistré comme autorisé.",
);
const M_HOLD_BREATH = l("Holding your breath or tensing the shoulder.", "Bloquer la respiration ou crisper l'épaule.");
const M_FAST = l("Moving quickly or bouncing at the end of the range.", "Bouger vite ou faire des à-coups en fin d'amplitude.");
const M_PUSH_PAIN = l("Pushing through pain to 'get more range'.", "Forcer malgré la douleur pour « gagner de l'amplitude ».");

const SIT_TABLE = l("Table or cushion to support the forearm", "Table ou coussin pour soutenir l'avant-bras");
const NONE = l("None", "Aucun");

const REF_TENDON = { sets: 1, reps: 3, holdSec: 3, restSec: 30, label: l("3–5 sequences", "3 à 5 séquences") };
const REF_FINGER = { sets: 1, reps: 3, holdSec: 3, restSec: 30, label: l("3–5 repetitions", "3 à 5 répétitions") };
const REF_THUMB = { sets: 1, reps: 3, holdSec: 2, restSec: 30, label: l("3 rounds", "3 tours") };
const REF_WRIST = { sets: 1, reps: 3, holdSec: 3, restSec: 30, label: l("3–5 repetitions", "3 à 5 répétitions") };
const REF_FOREARM = { sets: 1, reps: 5, holdSec: 3, restSec: 30, label: l("5 repetitions", "5 répétitions") };

const finger = (e: Omit<ExerciseDef, "category" | "requiresResistance" | "phase" | "mode">): ExerciseDef => ({
  category: "finger",
  requiresResistance: false,
  phase: 1,
  mode: "reps",
  ...e,
});
const wrist = (e: Omit<ExerciseDef, "category" | "requiresResistance" | "phase" | "mode">): ExerciseDef => ({
  category: "wrist",
  requiresResistance: false,
  phase: 1,
  mode: "reps",
  ...e,
});
const crps = (e: Omit<ExerciseDef, "category" | "requiresResistance" | "therapistDiscussion">): ExerciseDef => ({
  category: "crps",
  requiresResistance: false,
  therapistDiscussion: true,
  ...e,
});
const strength = (e: Omit<ExerciseDef, "category" | "requiresResistance" | "phase" | "mode">): ExerciseDef => ({
  category: "strength",
  requiresResistance: true,
  phase: 3,
  mode: "reps",
  ...e,
});

// ---------------------------------------------------------------------------
// Category 1 — Finger mobility
// ---------------------------------------------------------------------------
const FINGER: ExerciseDef[] = [
  finger({
    id: "tendon-gliding",
    name: l("Tendon gliding", "Glissement des tendons"),
    area: l("Fingers – flexor tendons", "Doigts – tendons fléchisseurs"),
    objective: l(
      "Help the finger tendons glide through their full path to limit stiffness and support fist closure.",
      "Aider les tendons des doigts à coulisser sur toute leur course pour limiter la raideur et favoriser la fermeture du poing.",
    ),
    steps: [
      l("Straight hand: fingers straight and together, wrist neutral.", "Main tendue : doigts tendus et serrés, poignet neutre."),
      l("Hook fist: bend the middle and end finger joints, keep the big knuckles straight.", "Poing en crochet : pliez les articulations du milieu et du bout, gardez les grosses articulations droites."),
      l("Full fist: curl all joints into a fist, only as far as is comfortable.", "Poing complet : enroulez toutes les articulations, seulement jusqu'où c'est confortable."),
      l("Tabletop: bend only at the big knuckles, fingers straight like a table.", "Table : pliez uniquement les grosses articulations, doigts tendus comme une table."),
      l("Straight fist: bend the big and middle knuckles, keep fingertips straight.", "Poing à plat : pliez les grosses articulations et celles du milieu, bouts des doigts tendus."),
      l("Return to the straight hand. That is one sequence.", "Revenez à la main tendue. C'est une séquence."),
    ],
    repDurationSec: 20,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [
      l("Rushing between positions instead of pausing in each.", "Enchaîner trop vite au lieu de marquer une pause dans chaque position."),
      l("Letting the wrist bend forward to make the fist easier.", "Laisser le poignet se plier en avant pour faciliter le poing."),
      M_PUSH_PAIN,
    ],
    start: START_UPRIGHT,
    stop: STOP_STANDARD,
    reference: REF_TENDON,
    illustration: "tendon-glide",
    repUnit: l("sequence", "séquence"),
  }),
  finger({
    id: "hook-fist",
    name: l("Hook fist", "Poing en crochet"),
    area: l("Fingers – middle and end joints", "Doigts – articulations du milieu et du bout"),
    objective: l("Isolate the movement of the middle and end finger joints.", "Isoler le mouvement des articulations du milieu et du bout des doigts."),
    steps: [
      l("Start with the fingers straight, wrist neutral.", "Commencez doigts tendus, poignet neutre."),
      l("Bend the middle and end joints so the fingertips curl toward the base of the fingers.", "Pliez les articulations du milieu et du bout pour enrouler les doigts vers leur base."),
      l("Keep the big knuckles straight. Hold for a few seconds.", "Gardez les grosses articulations droites. Tenez quelques secondes."),
      l("Slowly straighten the fingers.", "Redressez lentement les doigts."),
    ],
    repDurationSec: 8,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Bending at the big knuckles too.", "Plier aussi les grosses articulations."), M_FAST],
    start: START_UPRIGHT,
    stop: STOP_STANDARD,
    reference: REF_FINGER,
    illustration: "hook-fist",
  }),
  finger({
    id: "tabletop",
    name: l("Tabletop position", "Position en table"),
    area: l("Fingers – big knuckles (MCP joints)", "Doigts – grosses articulations (MCP)"),
    objective: l("Improve bending at the base knuckles while the fingers stay straight.", "Améliorer la flexion des articulations de base en gardant les doigts tendus."),
    steps: [
      l("Start with the fingers straight.", "Commencez doigts tendus."),
      l("Bend only at the big knuckles so the fingers point forward like a tabletop.", "Pliez uniquement les grosses articulations, les doigts pointent vers l'avant comme une table."),
      l("Keep the middle and end joints straight. Hold a few seconds.", "Gardez les articulations du milieu et du bout tendues. Tenez quelques secondes."),
      l("Return slowly to straight.", "Redressez lentement les doigts."),
    ],
    repDurationSec: 8,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Curling the fingertips.", "Enrouler le bout des doigts."), M_HOLD_BREATH],
    start: START_UPRIGHT,
    stop: STOP_STANDARD,
    reference: REF_FINGER,
    illustration: "tabletop",
  }),
  finger({
    id: "straight-fist",
    name: l("Straight fist", "Poing à plat"),
    area: l("Fingers – big and middle knuckles", "Doigts – articulations de base et du milieu"),
    objective: l("Glide the superficial flexor tendon by bending the base and middle joints.", "Faire glisser le tendon fléchisseur superficiel en pliant les articulations de base et du milieu."),
    steps: [
      l("Start with the fingers straight.", "Commencez doigts tendus."),
      l("Bend the big and middle knuckles, keeping the fingertips straight.", "Pliez les articulations de base et du milieu en gardant le bout des doigts tendu."),
      l("Aim the finger pads toward the base of the palm, only as far as comfortable.", "Dirigez le bout des doigts vers la base de la paume, seulement jusqu'où c'est confortable."),
      l("Hold, then straighten slowly.", "Tenez, puis redressez lentement."),
    ],
    repDurationSec: 8,
    difficulty: 2,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Bending the fingertip joints.", "Plier les articulations du bout des doigts."), M_PUSH_PAIN],
    start: START_UPRIGHT,
    stop: STOP_STANDARD,
    reference: REF_FINGER,
    illustration: "straight-fist",
  }),
  finger({
    id: "gentle-fist",
    name: l("Gentle fist closure", "Fermeture douce du poing"),
    area: l("All finger joints", "Toutes les articulations des doigts"),
    objective: l("Practise closing the hand toward a fist within a comfortable range.", "S'entraîner à fermer la main vers le poing dans une amplitude confortable."),
    steps: [
      l("Open the hand fully but gently.", "Ouvrez la main complètement mais doucement."),
      l("Slowly curl all fingers toward the palm.", "Enroulez lentement tous les doigts vers la paume."),
      l("Stop where you feel a gentle stretch — do not squeeze.", "Arrêtez-vous à une légère sensation d'étirement — ne serrez pas."),
      l("Hold a few seconds, then open slowly.", "Tenez quelques secondes, puis ouvrez lentement."),
    ],
    repDurationSec: 8,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD, l("This is not a grip exercise — do not squeeze.", "Ce n'est pas un exercice de serrage — ne serrez pas.")],
    mistakes: [l("Squeezing hard at the end of the movement.", "Serrer fort en fin de mouvement."), M_FAST],
    start: START_UPRIGHT,
    stop: STOP_STANDARD,
    reference: REF_FINGER,
    illustration: "gentle-fist",
  }),
  finger({
    id: "finger-bending",
    name: l("Individual finger bending", "Flexion individuelle des doigts"),
    area: l("Each finger separately", "Chaque doigt séparément"),
    objective: l("Improve independent movement and control of each finger.", "Améliorer le mouvement indépendant et le contrôle de chaque doigt."),
    steps: [
      l("Hold the hand up, thumb toward you, fingers straight but relaxed.", "Main levée, pouce vers vous, doigts tendus mais détendus."),
      l("Bend the index finger toward the palm while the others stay relaxed.", "Pliez l'index vers la paume pendant que les autres restent détendus."),
      l("Straighten it, then repeat with the middle, ring and little fingers.", "Redressez-le, puis recommencez avec le majeur, l'annulaire et l'auriculaire."),
      l("One pass through all four fingers is one repetition.", "Un passage par les quatre doigts compte pour une répétition."),
    ],
    repDurationSec: 16,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Holding the other fingers stiffly — let them relax.", "Garder les autres doigts raides — laissez-les détendus."), M_FAST],
    start: START_UPRIGHT,
    stop: STOP_STANDARD,
    reference: REF_FINGER,
    illustration: "finger-bend",
  }),
  finger({
    id: "thumb-opposition",
    name: l("Thumb opposition", "Opposition du pouce"),
    area: l("Thumb and fingertips", "Pouce et bouts des doigts"),
    objective: l("Improve thumb mobility and the ability to touch each fingertip.", "Améliorer la mobilité du pouce et la capacité à toucher chaque bout de doigt."),
    steps: [
      l("Open the hand, wrist relaxed.", "Ouvrez la main, poignet détendu."),
      l("Touch the thumb tip to the index fingertip, making an 'O'.", "Touchez le bout de l'index avec le bout du pouce en formant un « O »."),
      l("Open, then touch the middle, ring and little fingertips in turn.", "Ouvrez, puis touchez le majeur, l'annulaire et l'auriculaire à tour de rôle."),
      l("If a finger cannot be reached, go only as far as is comfortable.", "Si un doigt ne peut pas être atteint, allez seulement jusqu'où c'est confortable."),
    ],
    repDurationSec: 12,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Pressing the fingertips together hard.", "Appuyer fort les bouts des doigts l'un contre l'autre."), l("Bending the finger down to meet the thumb instead of moving the thumb.", "Plier le doigt vers le pouce au lieu de bouger le pouce.")],
    start: START_UPRIGHT,
    stop: STOP_STANDARD,
    reference: REF_THUMB,
    illustration: "thumb-opposition",
    repUnit: l("round", "tour"),
  }),
  finger({
    id: "finger-spreading",
    name: l("Finger spreading", "Écartement des doigts"),
    area: l("Fingers – side-to-side movement", "Doigts – mouvement latéral"),
    objective: l("Maintain the ability to spread and close the fingers.", "Maintenir la capacité à écarter et rapprocher les doigts."),
    steps: [
      l("Place the hand flat on the table, palm down.", "Posez la main à plat sur la table, paume vers le bas."),
      l("Slowly spread the fingers apart as far as is comfortable.", "Écartez lentement les doigts aussi loin que c'est confortable."),
      l("Hold, then bring them back together.", "Tenez, puis rapprochez-les."),
    ],
    repDurationSec: 8,
    difficulty: 1,
    equipment: SIT_TABLE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Lifting the palm off the table.", "Décoller la paume de la table."), M_FAST],
    start: START_SEATED,
    stop: STOP_STANDARD,
    reference: REF_FINGER,
    illustration: "finger-spread",
  }),
];

// ---------------------------------------------------------------------------
// Category 2 — Wrist mobility
// ---------------------------------------------------------------------------
const WRIST_EDGE = l(
  "Rest the forearm on a table with the hand over the edge, palm facing down, fingers relaxed.",
  "Posez l'avant-bras sur une table, la main dépassant du bord, paume vers le bas, doigts détendus.",
);
const WRIST: ExerciseDef[] = [
  wrist({
    id: "wrist-flexion",
    name: l("Wrist flexion", "Flexion du poignet"),
    area: l("Wrist – bending down", "Poignet – flexion vers le bas"),
    objective: l("Improve bending the wrist downward (palm toward forearm).", "Améliorer la flexion du poignet vers le bas (paume vers l'avant-bras)."),
    steps: [
      WRIST_EDGE,
      l("Let the hand bend down slowly as far as is comfortable.", "Laissez la main descendre lentement aussi loin que c'est confortable."),
      l("Hold for a few seconds.", "Tenez quelques secondes."),
      l("Return to neutral (hand in line with the forearm).", "Revenez en position neutre (main dans l'axe de l'avant-bras)."),
    ],
    repDurationSec: 8,
    difficulty: 1,
    equipment: SIT_TABLE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Lifting the forearm off the table.", "Décoller l'avant-bras de la table."), l("Clenching the fingers.", "Serrer les doigts."), M_FAST],
    start: START_SEATED,
    stop: STOP_STANDARD,
    reference: REF_WRIST,
    illustration: "wrist-flexion",
  }),
  wrist({
    id: "wrist-extension",
    name: l("Wrist extension", "Extension du poignet"),
    area: l("Wrist – bending up", "Poignet – extension vers le haut"),
    objective: l("Improve lifting the hand upward (back of hand toward forearm) — your most limited direction.", "Améliorer le relevé de la main (dos de la main vers l'avant-bras) — votre direction la plus limitée."),
    steps: [
      WRIST_EDGE,
      l("Slowly lift the back of the hand up as far as is comfortable.", "Relevez lentement le dos de la main aussi loin que c'est confortable."),
      l("Keep the fingers relaxed and slightly curled.", "Gardez les doigts détendus et légèrement fléchis."),
      l("Hold for a few seconds, then lower to neutral.", "Tenez quelques secondes, puis redescendez en position neutre."),
    ],
    repDurationSec: 8,
    difficulty: 2,
    equipment: SIT_TABLE,
    restrictions: [
      R_NO_FORCE,
      R_NO_LOAD,
      l("Do not lean on the hand or push the wrist back with body weight.", "Ne prenez pas appui sur la main et ne poussez pas le poignet en arrière avec le poids du corps."),
    ],
    mistakes: [l("Straightening the fingers hard to lift the hand.", "Tendre fort les doigts pour relever la main."), l("Lifting the elbow off the table.", "Décoller le coude de la table."), M_PUSH_PAIN],
    start: START_SEATED,
    stop: STOP_STANDARD,
    reference: REF_WRIST,
    illustration: "wrist-extension",
  }),
  wrist({
    id: "radial-deviation",
    name: l("Radial deviation", "Inclinaison radiale"),
    area: l("Wrist – toward the thumb side", "Poignet – vers le côté du pouce"),
    objective: l("Improve side-to-side wrist movement toward the thumb.", "Améliorer le mouvement latéral du poignet vers le pouce."),
    steps: [
      l("Rest the forearm and hand flat on the table, palm down.", "Posez l'avant-bras et la main à plat sur la table, paume vers le bas."),
      l("Keeping the forearm still, slide the hand toward the thumb side.", "Sans bouger l'avant-bras, faites glisser la main vers le côté du pouce."),
      l("Hold briefly, return to centre.", "Tenez brièvement, revenez au centre."),
    ],
    repDurationSec: 6,
    difficulty: 1,
    equipment: SIT_TABLE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Moving the whole forearm instead of the wrist.", "Bouger tout l'avant-bras au lieu du poignet."), M_FAST],
    start: START_SEATED,
    stop: STOP_STANDARD,
    reference: REF_WRIST,
    illustration: "radial-deviation",
  }),
  wrist({
    id: "ulnar-deviation",
    name: l("Ulnar deviation", "Inclinaison ulnaire"),
    area: l("Wrist – toward the little-finger side", "Poignet – vers le côté de l'auriculaire"),
    objective: l("Improve side-to-side wrist movement toward the little finger.", "Améliorer le mouvement latéral du poignet vers l'auriculaire."),
    steps: [
      l("Rest the forearm and hand flat on the table, palm down.", "Posez l'avant-bras et la main à plat sur la table, paume vers le bas."),
      l("Keeping the forearm still, slide the hand toward the little-finger side.", "Sans bouger l'avant-bras, faites glisser la main vers le côté de l'auriculaire."),
      l("Hold briefly, return to centre.", "Tenez brièvement, revenez au centre."),
    ],
    repDurationSec: 6,
    difficulty: 1,
    equipment: SIT_TABLE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Lifting the hand off the table.", "Décoller la main de la table."), M_FAST],
    start: START_SEATED,
    stop: STOP_STANDARD,
    reference: REF_WRIST,
    illustration: "ulnar-deviation",
  }),
  wrist({
    id: "pronation",
    name: l("Forearm pronation", "Pronation de l'avant-bras"),
    area: l("Forearm – turning palm down", "Avant-bras – rotation paume vers le bas"),
    objective: l("Improve turning the palm to face down.", "Améliorer la rotation de la paume vers le bas."),
    steps: [
      l("Sit with the elbow bent at 90° and tucked against your side.", "Asseyez-vous, coude plié à 90° et collé contre le corps."),
      l("Start with the thumb pointing up.", "Commencez pouce vers le haut."),
      l("Slowly turn the palm to face the floor as far as is comfortable.", "Tournez lentement la paume vers le sol aussi loin que c'est confortable."),
      l("Hold, then return to thumb-up.", "Tenez, puis revenez pouce vers le haut."),
    ],
    repDurationSec: 8,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Letting the elbow drift away from the body.", "Laisser le coude s'éloigner du corps."), l("Lifting the shoulder to fake the rotation.", "Lever l'épaule pour compenser la rotation.")],
    start: l("Sit upright, elbow at your side and bent to 90°.", "Asseyez-vous droit, coude contre le corps et plié à 90°."),
    stop: STOP_STANDARD,
    reference: REF_FOREARM,
    illustration: "pronation",
  }),
  wrist({
    id: "supination",
    name: l("Forearm supination", "Supination de l'avant-bras"),
    area: l("Forearm – turning palm up", "Avant-bras – rotation paume vers le haut"),
    objective: l("Improve turning the palm to face up.", "Améliorer la rotation de la paume vers le haut."),
    steps: [
      l("Sit with the elbow bent at 90° and tucked against your side.", "Asseyez-vous, coude plié à 90° et collé contre le corps."),
      l("Start with the thumb pointing up.", "Commencez pouce vers le haut."),
      l("Slowly turn the palm to face the ceiling as far as is comfortable.", "Tournez lentement la paume vers le plafond aussi loin que c'est confortable."),
      l("Hold, then return to thumb-up.", "Tenez, puis revenez pouce vers le haut."),
    ],
    repDurationSec: 8,
    difficulty: 1,
    equipment: NONE,
    restrictions: [R_NO_FORCE, R_NO_LOAD],
    mistakes: [l("Letting the elbow drift away from the body.", "Laisser le coude s'éloigner du corps."), l("Leaning the trunk to fake the rotation.", "Pencher le buste pour compenser la rotation.")],
    start: l("Sit upright, elbow at your side and bent to 90°.", "Asseyez-vous droit, coude contre le corps et plié à 90°."),
    stop: STOP_STANDARD,
    reference: REF_FOREARM,
    illustration: "supination",
  }),
];

// ---------------------------------------------------------------------------
// Category 3 — CRPS rehabilitation (options to discuss with a CRPS-experienced therapist)
// ---------------------------------------------------------------------------
const CRPS: ExerciseDef[] = [
  crps({
    id: "desensitisation",
    name: l("Gentle desensitisation", "Désensibilisation douce"),
    area: l("Skin of the hand and wrist", "Peau de la main et du poignet"),
    objective: l("Gradually help the skin tolerate ordinary touch.", "Aider progressivement la peau à tolérer le toucher ordinaire."),
    steps: [
      l("Choose a very soft material you tolerate well (e.g. silk, cotton wool).", "Choisissez une matière très douce que vous tolérez bien (soie, coton…)."),
      l("Start on a less sensitive area, such as the forearm.", "Commencez sur une zone moins sensible, comme l'avant-bras."),
      l("Stroke lightly toward the hand, staying at a level that feels manageable.", "Caressez légèrement en allant vers la main, à un niveau qui reste supportable."),
      l("Keep it short. Stop before discomfort builds.", "Restez bref. Arrêtez avant que l'inconfort augmente."),
    ],
    repDurationSec: 60,
    difficulty: 1,
    equipment: l("Soft fabrics (silk, cotton wool, soft towel)", "Tissus doux (soie, coton, serviette douce)"),
    restrictions: [R_THERAPIST, R_CRPS_PACE],
    mistakes: [l("Starting with rough textures.", "Commencer par des textures rugueuses."), l("Continuing while sensitivity rises.", "Continuer alors que la sensibilité augmente.")],
    start: l("Sit somewhere calm. Rate your skin sensitivity before you start.", "Installez-vous au calme. Évaluez votre sensibilité cutanée avant de commencer."),
    stop: STOP_STANDARD,
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0, label: l("1–2 minutes, if agreed with your therapist", "1 à 2 minutes, si convenu avec votre thérapeute") },
    illustration: "desensitisation",
    phase: 1,
    mode: "timed",
  }),
  crps({
    id: "texture-exposure",
    name: l("Comfortable texture exposure", "Exposition à des textures confortables"),
    area: l("Hand – touch tolerance", "Main – tolérance au toucher"),
    objective: l("Explore a range of comfortable textures, progressing only as tolerated.", "Explorer différentes textures confortables, en progressant seulement selon la tolérance."),
    steps: [
      l("Prepare 3–4 textures ordered from softest to slightly firmer.", "Préparez 3 à 4 textures, de la plus douce à la légèrement plus ferme."),
      l("Touch the softest one with the fingertips for a short time.", "Touchez la plus douce avec le bout des doigts pendant un court moment."),
      l("Move to the next only if the previous one feels comfortable.", "Passez à la suivante seulement si la précédente est confortable."),
    ],
    repDurationSec: 60,
    difficulty: 1,
    equipment: l("Selection of textures (fabric, towel, sponge)", "Sélection de textures (tissu, serviette, éponge)"),
    restrictions: [R_THERAPIST, R_CRPS_PACE],
    mistakes: [l("Skipping ahead to uncomfortable textures.", "Passer trop vite à des textures inconfortables.")],
    start: l("Sit somewhere calm with the textures within reach.", "Installez-vous au calme avec les textures à portée de main."),
    stop: STOP_STANDARD,
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0, label: l("A few minutes, if agreed with your therapist", "Quelques minutes, si convenu avec votre thérapeute") },
    illustration: "texture",
    phase: 1,
    mode: "timed",
  }),
  crps({
    id: "motor-imagery",
    name: l("Graded motor imagery – imagined movement", "Imagerie motrice graduée – mouvement imaginé"),
    area: l("Brain – movement planning", "Cerveau – planification du mouvement"),
    objective: l("Rehearse movements mentally without moving the hand.", "Répéter mentalement des mouvements sans bouger la main."),
    steps: [
      l("Rest both hands comfortably and close your eyes if you wish.", "Posez les deux mains confortablement et fermez les yeux si vous le souhaitez."),
      l("Imagine your left hand slowly opening and closing, without moving it.", "Imaginez votre main gauche s'ouvrir et se fermer lentement, sans la bouger."),
      l("Imagine other simple movements (waving, touching the thumb to each finger).", "Imaginez d'autres mouvements simples (faire un signe, toucher chaque doigt avec le pouce)."),
      l("Stop if imagining the movement increases pain.", "Arrêtez si l'imagination du mouvement augmente la douleur."),
    ],
    repDurationSec: 60,
    difficulty: 1,
    equipment: NONE,
    restrictions: [
      R_THERAPIST,
      l("Graded motor imagery is normally done in stages (left/right recognition → imagined movement → mirror therapy) guided by a therapist.", "L'imagerie motrice graduée se fait normalement par étapes (reconnaissance gauche/droite → mouvement imaginé → thérapie miroir) guidées par un thérapeute."),
    ],
    mistakes: [l("Doing long sessions. Short, frequent sessions are usually recommended.", "Faire de longues séances. Des séances courtes et fréquentes sont généralement recommandées.")],
    start: l("Sit or lie somewhere quiet.", "Asseyez-vous ou allongez-vous au calme."),
    stop: STOP_STANDARD,
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0, label: l("A few minutes, if agreed with your therapist", "Quelques minutes, si convenu avec votre thérapeute") },
    illustration: "motor-imagery",
    phase: 1,
    mode: "timed",
  }),
  crps({
    id: "laterality",
    name: l("Left/right hand recognition", "Reconnaissance main gauche/droite"),
    area: l("Brain – hand laterality", "Cerveau – latéralité de la main"),
    objective: l("Practise quickly identifying whether a pictured hand is a left or right hand.", "S'entraîner à reconnaître rapidement si une main représentée est gauche ou droite."),
    steps: [
      l("Open the built-in recognition trainer from this card.", "Ouvrez l'entraînement intégré depuis cette fiche."),
      l("For each picture, tap Left or Right as quickly and accurately as you can.", "Pour chaque image, touchez Gauche ou Droite aussi vite et justement que possible."),
      l("Your accuracy and response time are saved to track change.", "Votre précision et votre temps de réponse sont enregistrés pour suivre l'évolution."),
    ],
    repDurationSec: 60,
    difficulty: 1,
    equipment: l("This app (built-in trainer)", "Cette application (entraînement intégré)"),
    restrictions: [R_THERAPIST],
    mistakes: [l("Moving your own hands to work out the answer.", "Bouger vos mains pour trouver la réponse.")],
    start: l("Sit comfortably, hands resting.", "Asseyez-vous confortablement, mains au repos."),
    stop: l("Stop if the task becomes distressing or increases pain.", "Arrêtez si l'exercice devient éprouvant ou augmente la douleur."),
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0, label: l("20 images, if agreed with your therapist", "20 images, si convenu avec votre thérapeute") },
    illustration: "laterality",
    phase: 1,
    mode: "timed",
  }),
  crps({
    id: "mirror-therapy",
    name: l("Mirror therapy", "Thérapie miroir"),
    area: l("Brain – visual feedback", "Cerveau – rétroaction visuelle"),
    objective: l("Watch the reflection of the moving right hand so it appears to be the left hand moving.", "Observer le reflet de la main droite en mouvement pour qu'il semble être la main gauche qui bouge."),
    steps: [
      l("Place a mirror box or mirror between your hands, reflective side facing the right hand.", "Placez une boîte miroir ou un miroir entre vos mains, face réfléchissante vers la main droite."),
      l("Hide the left hand behind the mirror.", "Cachez la main gauche derrière le miroir."),
      l("Watch the reflection while gently moving the right hand.", "Regardez le reflet en bougeant doucement la main droite."),
      l("Keep the right-hand movements easy too, especially if that hand has ever been injured.", "Gardez aussi des mouvements faciles avec la main droite, surtout si elle a déjà été blessée."),
    ],
    repDurationSec: 60,
    difficulty: 2,
    equipment: l("Mirror box or upright mirror", "Boîte miroir ou miroir vertical"),
    restrictions: [
      R_THERAPIST,
      l("Mirror therapy can sometimes increase symptoms. A therapist should guide when and how to start.", "La thérapie miroir peut parfois augmenter les symptômes. Un thérapeute doit guider quand et comment commencer."),
    ],
    mistakes: [l("Looking at the hidden hand instead of the reflection.", "Regarder la main cachée plutôt que le reflet."), l("Sessions that are too long.", "Des séances trop longues.")],
    start: l("Remove watches and rings from the right hand so the reflection looks like the left.", "Retirez montre et bagues de la main droite pour que le reflet ressemble à la main gauche."),
    stop: STOP_STANDARD,
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0, label: l("A few minutes, if agreed with your therapist", "Quelques minutes, si convenu avec votre thérapeute") },
    illustration: "mirror",
    phase: 1,
    mode: "timed",
  }),
  crps({
    id: "functional-movement",
    name: l("Gentle functional hand movement", "Mouvements fonctionnels doux"),
    area: l("Whole hand – everyday use", "Main entière – usage quotidien"),
    objective: l("Gently include the left hand in light, everyday tasks.", "Intégrer doucement la main gauche dans des tâches quotidiennes légères."),
    steps: [
      l("Pick a very light task: turning a page, picking up a sponge, holding a cup with both hands.", "Choisissez une tâche très légère : tourner une page, saisir une éponge, tenir une tasse à deux mains."),
      l("Use the left hand slowly and with attention.", "Utilisez la main gauche lentement et avec attention."),
      l("Rest between tasks.", "Reposez-vous entre les tâches."),
    ],
    repDurationSec: 60,
    difficulty: 1,
    equipment: l("Light household objects", "Objets légers du quotidien"),
    restrictions: [R_THERAPIST, R_NO_LOAD, l("Avoid heavy, hot or sharp objects.", "Évitez les objets lourds, chauds ou coupants.")],
    mistakes: [l("Choosing tasks that require force or a tight grip.", "Choisir des tâches qui demandent de la force ou une prise serrée.")],
    start: l("Clear a space on the table and gather light objects.", "Dégagez un espace sur la table et rassemblez des objets légers."),
    stop: STOP_STANDARD,
    reference: { sets: 1, reps: 1, holdSec: 0, restSec: 0, label: l("A few minutes, if agreed with your therapist", "Quelques minutes, si convenu avec votre thérapeute") },
    illustration: "functional",
    phase: 2,
    mode: "timed",
  }),
];

// ---------------------------------------------------------------------------
// Category 4 — Strength rehabilitation (LOCKED by default)
// ---------------------------------------------------------------------------
const NO_DOSE = l(
  "Dose to be set from your clinician's plan once resistance training is cleared.",
  "Dosage à définir selon le plan de votre clinicien une fois le renforcement autorisé.",
);
const STR_RESTR = [
  R_LOCKED,
  l("Use only the load your clinician approved. Never jump straight from 1 kg to 2 kg or from 2 kg to 5 kg.", "Utilisez uniquement la charge approuvée par votre clinicien. Ne passez jamais directement de 1 kg à 2 kg ni de 2 kg à 5 kg."),
];
const STRENGTH: ExerciseDef[] = [
  strength({
    id: "str-wrist-flexion",
    name: l("Wrist flexion with light resistance", "Flexion du poignet avec légère résistance"),
    area: l("Wrist flexor muscles", "Muscles fléchisseurs du poignet"),
    objective: l("Rebuild wrist flexor strength (only once cleared).", "Renforcer les fléchisseurs du poignet (uniquement après autorisation)."),
    steps: [
      l("Forearm supported, palm up, hand over the edge of the table.", "Avant-bras soutenu, paume vers le haut, main dépassant du bord."),
      l("Holding the approved load, slowly curl the wrist up.", "En tenant la charge approuvée, enroulez lentement le poignet vers le haut."),
      l("Lower slowly over a few seconds.", "Redescendez lentement en quelques secondes."),
    ],
    repDurationSec: 6,
    difficulty: 2,
    equipment: l("Approved light dumbbell", "Haltère léger approuvé"),
    usesDumbbell: true,
    restrictions: STR_RESTR,
    mistakes: [M_FAST, l("Using a heavier load than approved.", "Utiliser une charge plus lourde que celle approuvée.")],
    start: START_SEATED,
    stop: STOP_STANDARD,
    illustration: "dumbbell-flexion",
    repUnit: undefined,
  }),
  strength({
    id: "str-wrist-extension",
    name: l("Wrist extension with light resistance", "Extension du poignet avec légère résistance"),
    area: l("Wrist extensor muscles", "Muscles extenseurs du poignet"),
    objective: l("Rebuild wrist extensor strength (only once cleared).", "Renforcer les extenseurs du poignet (uniquement après autorisation)."),
    steps: [
      l("Forearm supported, palm down, hand over the edge of the table.", "Avant-bras soutenu, paume vers le bas, main dépassant du bord."),
      l("Holding the approved load, slowly lift the back of the hand.", "En tenant la charge approuvée, relevez lentement le dos de la main."),
      l("Lower slowly.", "Redescendez lentement."),
    ],
    repDurationSec: 6,
    difficulty: 2,
    equipment: l("Approved light dumbbell", "Haltère léger approuvé"),
    usesDumbbell: true,
    restrictions: STR_RESTR,
    mistakes: [M_FAST, l("Gripping the dumbbell very tightly.", "Serrer très fort l'haltère.")],
    start: START_SEATED,
    stop: STOP_STANDARD,
    illustration: "dumbbell-extension",
  }),
  strength({
    id: "str-deviation",
    name: l("Radial and ulnar deviation with resistance", "Inclinaisons radiale et ulnaire avec résistance"),
    area: l("Wrist – side-to-side muscles", "Poignet – muscles latéraux"),
    objective: l("Strengthen side-to-side wrist control (only once cleared).", "Renforcer le contrôle latéral du poignet (uniquement après autorisation)."),
    steps: [
      l("Stand or sit with the arm by your side, holding the approved load like a hammer.", "Debout ou assis, bras le long du corps, tenez la charge approuvée comme un marteau."),
      l("Slowly tilt the hand up toward the thumb, then lower.", "Inclinez lentement la main vers le pouce, puis redescendez."),
    ],
    repDurationSec: 6,
    difficulty: 2,
    equipment: l("Approved light dumbbell", "Haltère léger approuvé"),
    usesDumbbell: true,
    restrictions: STR_RESTR,
    mistakes: [M_FAST, l("Swinging the arm.", "Balancer le bras.")],
    start: l("Stand or sit upright with your arm relaxed by your side, thumb pointing forward.", "Debout ou assis droit, bras relâché le long du corps, pouce vers l'avant."),
    stop: STOP_STANDARD,
    illustration: "dumbbell-deviation",
  }),
  strength({
    id: "str-grip",
    name: l("Grip rehabilitation", "Rééducation de la préhension"),
    area: l("Hand – grip muscles", "Main – muscles de la préhension"),
    objective: l("Gradually rebuild grip strength (only once cleared).", "Reconstruire progressivement la force de préhension (uniquement après autorisation)."),
    steps: [
      l("Hold a soft foam ball or the grip tool your therapist recommends.", "Tenez une balle en mousse souple ou l'outil recommandé par votre thérapeute."),
      l("Squeeze gently, hold briefly, release slowly.", "Serrez doucement, tenez brièvement, relâchez lentement."),
    ],
    repDurationSec: 6,
    difficulty: 2,
    equipment: l("Soft foam ball / grip tool", "Balle en mousse souple / outil de préhension"),
    restrictions: STR_RESTR,
    mistakes: [l("Squeezing as hard as possible.", "Serrer le plus fort possible.")],
    start: START_SEATED,
    stop: STOP_STANDARD,
    illustration: "grip",
  }),
  strength({
    id: "str-finger-resistance",
    name: l("Finger resistance training", "Renforcement des doigts contre résistance"),
    area: l("Finger flexors and extensors", "Fléchisseurs et extenseurs des doigts"),
    objective: l("Strengthen finger opening and closing (only once cleared).", "Renforcer l'ouverture et la fermeture des doigts (uniquement après autorisation)."),
    steps: [
      l("Place a light rubber band around the fingers and thumb.", "Placez un élastique léger autour des doigts et du pouce."),
      l("Slowly open the fingers against the band, then close.", "Ouvrez lentement les doigts contre l'élastique, puis refermez."),
    ],
    repDurationSec: 6,
    difficulty: 2,
    equipment: l("Light rubber band", "Élastique léger"),
    restrictions: STR_RESTR,
    mistakes: [M_FAST],
    start: START_SEATED,
    stop: STOP_STANDARD,
    illustration: "finger-resistance",
  }),
  strength({
    id: "str-putty",
    name: l("Soft therapy putty exercises", "Exercices avec pâte thérapeutique souple"),
    area: l("Fingers and hand", "Doigts et main"),
    objective: l("Build finger strength with an adjustable, soft resistance (only once cleared).", "Développer la force des doigts avec une résistance souple et réglable (uniquement après autorisation)."),
    steps: [
      l("Roll the softest putty into a ball.", "Roulez la pâte la plus souple en boule."),
      l("Squeeze gently, pinch with each finger and thumb, then roll it back out.", "Serrez doucement, pincez avec chaque doigt et le pouce, puis roulez-la de nouveau."),
    ],
    repDurationSec: 10,
    difficulty: 1,
    equipment: l("Soft therapy putty", "Pâte thérapeutique souple"),
    restrictions: STR_RESTR,
    mistakes: [l("Starting with a firm putty grade.", "Commencer avec une pâte ferme.")],
    start: START_SEATED,
    stop: STOP_STANDARD,
    illustration: "putty",
  }),
  strength({
    id: "str-functional-grip",
    name: l("Functional grip exercises", "Exercices de préhension fonctionnelle"),
    area: l("Whole hand – everyday tasks", "Main entière – tâches quotidiennes"),
    objective: l("Practise everyday grips with light loads (only once cleared).", "S'entraîner aux prises du quotidien avec des charges légères (uniquement après autorisation)."),
    steps: [
      l("Practise opening a loosened jar lid, carrying a light bag, wringing a cloth gently.", "Entraînez-vous à ouvrir un couvercle desserré, porter un sac léger, essorer doucement un chiffon."),
      l("Keep loads within what your clinician approved.", "Restez dans les charges approuvées par votre clinicien."),
    ],
    repDurationSec: 10,
    difficulty: 2,
    equipment: l("Household objects", "Objets du quotidien"),
    restrictions: STR_RESTR,
    mistakes: [l("Choosing heavy objects too early.", "Choisir trop tôt des objets lourds.")],
    start: START_SEATED,
    stop: STOP_STANDARD,
    illustration: "functional-grip",
  }),
  strength({
    id: "str-forearm",
    name: l("Forearm strengthening", "Renforcement de l'avant-bras"),
    area: l("Forearm rotators", "Muscles rotateurs de l'avant-bras"),
    objective: l("Strengthen turning the palm up and down (only once cleared).", "Renforcer la rotation paume vers le haut et vers le bas (uniquement après autorisation)."),
    steps: [
      l("Elbow at your side bent to 90°, holding the approved load by one end.", "Coude contre le corps plié à 90°, tenez la charge approuvée par une extrémité."),
      l("Slowly turn the palm down, then up.", "Tournez lentement la paume vers le bas, puis vers le haut."),
    ],
    repDurationSec: 6,
    difficulty: 3,
    equipment: l("Approved light dumbbell", "Haltère léger approuvé"),
    usesDumbbell: true,
    restrictions: STR_RESTR,
    mistakes: [M_FAST, l("Holding the weight at the far end (adds leverage).", "Tenir le poids par l'extrémité éloignée (augmente le bras de levier).")],
    start: l("Sit upright, elbow at your side and bent to 90°.", "Asseyez-vous droit, coude contre le corps et plié à 90°."),
    stop: STOP_STANDARD,
    illustration: "forearm-rotation-weight",
  }),
];

export const NO_DOSE_TEXT = NO_DOSE;

export const EXERCISES: ExerciseDef[] = [...FINGER, ...WRIST, ...CRPS, ...STRENGTH];

export const EXERCISE_MAP: Record<string, ExerciseDef> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id: string): ExerciseDef | undefined {
  return EXERCISE_MAP[id];
}

export const CATEGORY_LABEL: Record<ExerciseCategory, L> = {
  finger: l("Finger mobility", "Mobilité des doigts"),
  wrist: l("Wrist mobility", "Mobilité du poignet"),
  crps: l("CRPS rehabilitation", "Rééducation SDRC"),
  strength: l("Strength rehabilitation", "Renforcement"),
};

export const CATEGORY_ORDER: ExerciseCategory[] = ["finger", "wrist", "crps", "strength"];

/** Default starting routine: gentle, unweighted active mobility. */
export const DEFAULT_ROUTINE_IDS = [
  "tendon-gliding",
  "finger-bending",
  "thumb-opposition",
  "wrist-flexion",
  "wrist-extension",
  "radial-deviation",
  "ulnar-deviation",
  "pronation",
  "supination",
];
