// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { relaisGame } from './index';

const puzzle = { start: 'PAIN', end: 'MAIL', optimal: 2 };

function setup(resume?: unknown) {
  const root = document.createElement('div');
  document.body.append(root);
  const calls = { moves: 0, solved: 0, states: [] as unknown[] };
  relaisGame.mount(
    root,
    puzzle,
    { onMove: () => calls.moves++, onSolved: () => calls.solved++, onState: (s) => calls.states.push(s) },
    resume === undefined ? undefined : { resume },
  );
  const input = root.querySelector('input') as HTMLInputElement;
  const message = root.querySelector('[aria-live]') as HTMLElement;
  const submit = (value: string): void => {
    input.value = value;
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  };
  const words = (): string[] => [...root.querySelectorAll('.relais-word:not(.is-goal)')].map((li) => li.textContent ?? '');
  return { root, calls, input, message, submit, words };
}

describe('mount Relais', () => {
  it('refuse un mot invalide, accepte un mot valide', () => {
    const { calls, message, submit, words } = setup();
    submit('ZZZZ');
    expect(message.textContent).toContain('une lettre');
    expect(calls.moves).toBe(0);
    expect(words()).toEqual(['PAIN']);

    submit('PAIX');
    expect(calls.moves).toBe(1);
    expect(words()).toEqual(['PAIN', 'PAIX']);
    expect(calls.states.at(-1)).toEqual({ chain: ['PAIN', 'PAIX'] });
  });

  it('normalise la saisie (accents décomposés, casse) après coup, sans limite de longueur brute', () => {
    const { input, submit, words } = setup();
    expect(input.maxLength).toBeLessThan(0); // pas de maxLength
    submit('pâix'.normalize('NFD'));
    expect(words()).toEqual(['PAIN', 'PAIX']);
  });

  it('onSolved quand la chaîne atteint l’arrivée', () => {
    const { calls, submit } = setup({ chain: ['PAIN', 'MAIN'] });
    expect(calls.solved).toBe(0); // MAIN n'est pas l'arrivée
    submit('MAIL');
    expect(calls.solved).toBe(1);
  });

  it('une reprise déjà résolue appelle onSolved', () => {
    const { calls } = setup({ chain: ['PAIN', 'MAIN', 'MAIL'] });
    expect(calls.solved).toBe(1);
  });

  it('annule le dernier mot', () => {
    const { root, submit, words } = setup();
    submit('PAIX');
    (root.querySelector('button.btn:not(.primary)') as HTMLButtonElement).click();
    expect(words()).toEqual(['PAIN']);
  });
});
