/**
 * Internationalisation minimale d'Interlude : deux langues (français par défaut, anglais), un dictionnaire typé par
 * langue, aucune dépendance. La langue vient, dans l'ordre : du choix mémorisé (bascule FR/EN), de `navigator.language`
 * (anglais si elle commence par « en »), sinon du français. Les textes sont lus au moment de l'affichage : changer de
 * langue recharge la page (voir `toggleLang` dans main.ts).
 */
import { hasOwn } from '../core/compat.js';
import { en } from './en.js';
import { fr, type MessageKey } from './fr.js';

export type Lang = 'fr' | 'en';
export type { MessageKey } from './fr.js';

/** Clé de stockage de la langue : hors de l'espace `interlude:v1:` pour survivre à l'effacement des données de session. */
export const LANG_KEY = 'interlude:lang';
export const LANGS: readonly Lang[] = ['fr', 'en'];

const DICTIONARIES: Readonly<Record<Lang, Readonly<Record<MessageKey, string>>>> = { fr, en };

export function isLang(v: unknown): v is Lang {
  return v === 'fr' || v === 'en';
}

/** Langue choisie par le navigateur : « en », « en-US »… donnent l'anglais ; tout le reste le français. */
export function detectLang(navigatorLanguage: string | undefined = (globalThis as { navigator?: { language?: string } }).navigator?.language): Lang {
  return typeof navigatorLanguage === 'string' && /^en(?:[-_]|$)/i.test(navigatorLanguage.trim()) ? 'en' : 'fr';
}

/** Choix mémorisé du joueur, ou null. */
export function loadLang(store?: LangStore): Lang | null {
  try {
    const v = (store ?? browserStore()).getItem(LANG_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

/** Le strict nécessaire de `Storage` (ce module est aussi compilé pour le serveur, sans types du DOM). */
interface LangStore {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
}

function browserStore(): LangStore {
  return (globalThis as unknown as { localStorage: LangStore }).localStorage;
}

let current: Lang | null = null;

/** Langue courante (résolue à la première lecture). */
export function getLang(): Lang {
  current ??= loadLang() ?? detectLang();
  return current;
}

/** Change la langue ; `persist` la mémorise dans localStorage (échec silencieux si le stockage est indisponible). */
export function setLang(lang: Lang, persist = true): void {
  current = lang;
  if (persist) {
    try {
      browserStore().setItem?.(LANG_KEY, lang);
    } catch {
      /* stockage indisponible : choix non mémorisé */
    }
  }
}

/** Locale BCP 47 pour les dates et heures. */
export function localeOf(lang: Lang = getLang()): string {
  return lang === 'en' ? 'en-GB' : 'fr-FR';
}

export type Params = Readonly<Record<string, string | number>>;

function fill(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (hasOwn(params, name) ? String(params[name]) : m));
}

/** Texte traduit dans une langue donnée (serveur : la langue vient de la requête, jamais d'un état global). */
export function tIn(lang: Lang, key: MessageKey, params?: Params): string {
  return fill(DICTIONARIES[lang][key], params);
}

/** Texte traduit dans la langue courante, `{nom}` remplacé par `params.nom`. */
export function t(key: MessageKey, params?: Params): string {
  return tIn(getLang(), key, params);
}

/** Vrai si `key` est une clé de dictionnaire (pour les clés construites : genre d'un jeu, section d'orchestre…). */
export function hasKey(key: string): key is MessageKey {
  return hasOwn(fr, key);
}

type PluralBase = MessageKey extends infer K ? (K extends `${infer B}.one` ? B : never) : never;

/** Pluriel : lit `<base>.one` ou `<base>.other` ; en français 0 et 1 sont au singulier, en anglais seul 1 l'est. */
export function tn(base: PluralBase, n: number, params?: Params): string {
  const one = getLang() === 'fr' ? n < 2 : n === 1;
  return t(`${base}.${one ? 'one' : 'other'}` as MessageKey, { n, ...params });
}

/** Texte d'un jeu, d'une section… dont la clé est construite ; repli sur `fallback` si elle n'existe pas. */
export function tDynamic(key: string, fallback: string, params?: Params): string {
  return hasKey(key) ? t(key, params) : fallback;
}
