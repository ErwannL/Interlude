import { afterEach, describe, expect, it, vi } from 'vitest';
import { FRENCH_ACCENTS, FRENCH_WORDS } from './french-detector';
import { en } from './en';
import { fr } from './fr';
import { LANG_KEY, detectLang, getLang, hasKey, loadLang, localeOf, setLang, t, tDynamic, tIn, tn } from './index';

afterEach(() => setLang('fr', false));

const keys = (o: Record<string, string>): string[] => Object.keys(o).sort();
const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string).sort();

/** Clés dont le texte anglais est volontairement la langue cible de la bascule ou un nom propre. */
const ENGLISH_MAY_HAVE_FRENCH = new Set(['lang.switch', 'lang.switchLabel']);

describe('dictionnaires FR et EN', () => {
  it('ont exactement les mêmes clés', () => {
    expect(keys(en)).toEqual(keys(fr));
  });

  it('gardent les mêmes paramètres {nom} dans chaque clé', () => {
    for (const k of Object.keys(fr) as (keyof typeof fr)[]) {
      expect(placeholders(en[k]), k).toEqual(placeholders(fr[k]));
    }
  });

  it('proposent .one et .other ensemble', () => {
    for (const dict of [fr, en] as Record<string, string>[]) {
      for (const k of Object.keys(dict)) {
        if (k.endsWith('.one')) expect(dict[k.replace(/\.one$/, '.other')], k).toBeTypeOf('string');
        if (k.endsWith('.other')) expect(dict[k.replace(/\.other$/, '.one')], k).toBeTypeOf('string');
      }
    }
  });

  it('n’ont aucune valeur vide, sauf les résumés (légaux, notice) français', () => {
    for (const k of Object.keys(fr) as (keyof typeof fr)[]) {
      if (k.startsWith('legal.summary.') || k === 'consent.summary') {
        expect(fr[k], k).toBe('');
        expect(en[k].length, k).toBeGreaterThan(40);
      } else {
        expect(fr[k].trim(), k).not.toBe('');
        expect(en[k].trim(), k).not.toBe('');
      }
    }
  });

  it('n’ont aucun texte français dans le dictionnaire anglais (accents, mots courants)', () => {
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      if (ENGLISH_MAY_HAVE_FRENCH.has(k)) continue;
      expect(FRENCH_ACCENTS.test(en[k]), `${k}: ${en[k]}`).toBe(false);
      expect(FRENCH_WORDS.test(en[k]), `${k}: ${en[k]}`).toBe(false);
    }
  });

  it('ont un texte anglais différent du français, sauf les valeurs sans mot à traduire', () => {
    const same = (Object.keys(fr) as (keyof typeof fr)[]).filter((k) => fr[k] === en[k] && !k.startsWith('legal.summary.'));
    // Mots ou symboles identiques dans les deux langues (« Placement », « Badges », « Bug », « +5 s ») : à lister ici, jamais par oubli.
    expect(same).toEqual(['genre.pausa', 'team.badges', 'sprint.col.bug', 'sprint.penalty']);
  });
});

describe('détection et choix de la langue', () => {
  it('anglais pour en, en-US, EN-gb, en_GB ; français sinon', () => {
    for (const l of ['en', 'en-US', 'EN-gb', 'en_GB', ' en-AU ']) expect(detectLang(l), l).toBe('en');
    for (const l of ['fr', 'fr-FR', 'fr-CA', 'de-DE', 'eng', 'es', '']) expect(detectLang(l), l).toBe('fr');
  });

  it('lit le choix mémorisé, ignore une valeur inconnue ou un stockage en panne', () => {
    const store = (v: string | null) => ({ getItem: () => v });
    expect(loadLang(store('en'))).toBe('en');
    expect(loadLang(store('fr'))).toBe('fr');
    expect(loadLang(store('de'))).toBeNull();
    expect(loadLang(store(null))).toBeNull();
    expect(
      loadLang({
        getItem: () => {
          throw new Error('stockage indisponible');
        },
      }),
    ).toBeNull();
  });

  it('setLang change la langue courante et la mémorise (clé hors de l’espace interlude:v1:)', () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
    try {
      setLang('en');
      expect(getLang()).toBe('en');
      expect(saved.get(LANG_KEY)).toBe('en');
      expect(LANG_KEY.startsWith('interlude:v1:')).toBe(false);
      expect(t('home.team')).toBe('Team');
      setLang('fr');
      expect(t('home.team')).toBe('Équipe');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('setLang ne plante pas si le stockage est indisponible', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    });
    try {
      expect(() => setLang('en')).not.toThrow();
      expect(getLang()).toBe('en');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('localeOf : fr-FR et en-GB', () => {
    expect(localeOf('fr')).toBe('fr-FR');
    expect(localeOf('en')).toBe('en-GB');
    setLang('en', false);
    expect(localeOf()).toBe('en-GB');
  });
});

describe('traduction', () => {
  it('remplace les paramètres et laisse un paramètre absent tel quel', () => {
    expect(t('orqea.connected', { name: 'Alice' })).toBe('Connecté via Orqea : Alice');
    expect(tIn('en', 'orqea.connected', { name: 'Alice' })).toBe('Connected via Orqea: Alice');
    expect(t('orqea.connected')).toBe('Connecté via Orqea : {name}');
  });

  it('pluriel : 0 et 1 au singulier en français, seul 1 en anglais', () => {
    expect(tn('orqea.tasks', 0)).toBe('0 tâche en cours');
    expect(tn('orqea.tasks', 1)).toBe('1 tâche en cours');
    expect(tn('orqea.tasks', 2)).toBe('2 tâches en cours');
    setLang('en', false);
    expect(tn('orqea.tasks', 0)).toBe('0 tasks in progress');
    expect(tn('orqea.tasks', 1)).toBe('1 task in progress');
    expect(tn('orqea.tasks', 2)).toBe('2 tasks in progress');
  });

  it('clés construites : hasKey et tDynamic avec repli', () => {
    expect(hasKey('genre.pausa')).toBe(true);
    expect(hasKey('genre.inconnu')).toBe(false);
    expect(tDynamic('genre.pausa', 'x')).toBe('Placement');
    expect(tDynamic('genre.inconnu', 'repli')).toBe('repli');
  });
});
