import type { Rng } from '../../core/seed.js';

export type ColumnId = 'bug' | 'feature' | 'doc';

export interface Column {
  id: ColumnId;
  label: string;
  /** Premiers mots reconnus (sans accent, minuscules) : l'indice qui désigne cette colonne. */
  cues: readonly string[];
}

export const COLUMNS: readonly Column[] = [
  { id: 'bug', label: 'Bug', cues: ['corriger', 'regression', 'plantage', 'reparer'] },
  { id: 'feature', label: 'Fonctionnalité', cues: ['ajouter', 'creer', 'permettre', 'integrer'] },
  { id: 'doc', label: 'Doc', cues: ['documenter', 'rediger', 'decrire', 'illustrer'] },
];

export interface SprintCard {
  /** Indice dans le catalogue : identifiant stable pour la reprise. */
  id: number;
  text: string;
  column: ColumnId;
}

export interface SprintPuzzle {
  cards: SprintCard[];
}

export const CARDS_PER_COLUMN = 4;
/** Pénalité par erreur, en secondes (affichée ; chaque erreur compte comme un coup). */
export const PENALTY_SECONDS = 5;

/** Catalogue : chaque carte commence par un verbe-indice qui désigne une seule colonne. */
export const CATALOG: readonly { text: string; column: ColumnId }[] = [
  { text: 'Corriger le bouton Envoyer qui ne répond plus au clic', column: 'bug' },
  { text: 'Corriger l’erreur 500 à la connexion', column: 'bug' },
  { text: 'Régression : les filtres se réinitialisent au rechargement', column: 'bug' },
  { text: 'Plantage de l’application à l’ouverture d’un fichier vide', column: 'bug' },
  { text: 'Corriger la date affichée un jour trop tôt', column: 'bug' },
  { text: 'Réparer le doublon de notifications par e-mail', column: 'bug' },
  { text: 'Corriger le texte coupé sur petit écran', column: 'bug' },
  { text: 'Plantage au téléversement d’une image trop lourde', column: 'bug' },
  { text: 'Régression : le tri alphabétique ignore les accents', column: 'bug' },
  { text: 'Réparer le lien de réinitialisation du mot de passe expiré', column: 'bug' },
  { text: 'Corriger le total du panier faux avec un code promo', column: 'bug' },
  { text: 'Régression : le mode sombre rend le texte illisible', column: 'bug' },
  { text: 'Ajouter un export CSV des tâches', column: 'feature' },
  { text: 'Créer un tableau de bord des statistiques d’équipe', column: 'feature' },
  { text: 'Permettre de glisser-déposer les cartes entre colonnes', column: 'feature' },
  { text: 'Ajouter la recherche plein texte dans les commentaires', column: 'feature' },
  { text: 'Intégrer la connexion avec un compte professionnel', column: 'feature' },
  { text: 'Créer des modèles de projet réutilisables', column: 'feature' },
  { text: 'Permettre d’assigner une tâche à plusieurs personnes', column: 'feature' },
  { text: 'Ajouter un raccourci clavier pour créer une carte', column: 'feature' },
  { text: 'Intégrer les rappels dans le calendrier', column: 'feature' },
  { text: 'Créer un thème sombre en option', column: 'feature' },
  { text: 'Permettre de dupliquer un tableau entier', column: 'feature' },
  { text: 'Ajouter un indicateur de progression par lot', column: 'feature' },
  { text: 'Documenter l’installation en local pas à pas', column: 'doc' },
  { text: 'Rédiger le guide de contribution du dépôt', column: 'doc' },
  { text: 'Décrire les variables d’environnement dans le README', column: 'doc' },
  { text: 'Documenter les routes de l’API publique', column: 'doc' },
  { text: 'Illustrer le parcours d’inscription avec des captures', column: 'doc' },
  { text: 'Rédiger la FAQ pour les nouveaux arrivants', column: 'doc' },
  { text: 'Décrire la procédure de déploiement en production', column: 'doc' },
  { text: 'Documenter les conventions de nommage des branches', column: 'doc' },
  { text: 'Rédiger les notes de version de décembre', column: 'doc' },
  { text: 'Illustrer l’architecture avec un schéma à jour', column: 'doc' },
  { text: 'Décrire le fonctionnement du système de permissions', column: 'doc' },
  { text: 'Rédiger la politique de gestion des incidents', column: 'doc' },
];

/** Normalise le premier mot d'un texte (minuscules, sans accent ni ponctuation). */
export function firstWord(text: string): string {
  const w = text.trim().split(/[\s:]+/)[0] ?? '';
  return w.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Colonnes dont un indice correspond au texte de la carte. */
export function matchingColumns(text: string): ColumnId[] {
  const word = firstWord(text);
  return COLUMNS.filter((c) => c.cues.includes(word)).map((c) => c.id);
}

export function generate(rng: Rng): SprintPuzzle {
  const picked: SprintCard[] = [];
  for (const col of COLUMNS) {
    const pool = CATALOG.map((c, id) => ({ ...c, id })).filter((c) => c.column === col.id);
    picked.push(...rng.shuffle(pool).slice(0, CARDS_PER_COLUMN));
  }
  return { cards: rng.shuffle(picked) };
}

/**
 * Nombre d'affectations valides (borné par `limit`, défaut 2) : produit, pour chaque carte, du
 * nombre de colonnes que son indice désigne, à condition que sa bonne colonne en fasse partie.
 * 1 = unique.
 */
export function solve(puzzle: SprintPuzzle, limit = 2): number {
  if (limit <= 0) return 0;
  let count = 1;
  for (const card of puzzle.cards) {
    const cols = matchingColumns(card.text);
    if (!cols.includes(card.column)) return 0;
    count *= cols.length;
    if (count >= limit) return limit;
  }
  return count;
}

export function isCorrect(card: SprintCard, column: ColumnId): boolean {
  return card.column === column;
}

/** Un rangement tenté : [id de la carte, indice de la colonne dans `COLUMNS`]. */
export type Placement = readonly [card: number, column: number];

/** Borne du journal (12 cartes, erreurs comprises) : sert aussi de limite de taille côté serveur. */
export const MAX_PLACEMENTS = 300;

/**
 * Rejoue un journal de rangements depuis une partie neuve. Chaque rangement vise une carte encore à ranger ; un
 * mauvais rangement compte une erreur et la carte reste. Renvoie null si le journal est invalide.
 */
export function replayPlacements(
  puzzle: SprintPuzzle,
  log: readonly Placement[],
): { placed: number[]; errors: number } | null {
  if (log.length > MAX_PLACEMENTS) return null;
  const byId = new Map(puzzle.cards.map((c) => [c.id, c]));
  const placed: number[] = [];
  let errors = 0;
  for (const [id, col] of log) {
    const card = byId.get(id);
    const column = COLUMNS[col];
    if (!card || !column || placed.includes(id) || placed.length === puzzle.cards.length) return null;
    if (isCorrect(card, column.id)) placed.push(id);
    else errors++;
  }
  return { placed, errors };
}
