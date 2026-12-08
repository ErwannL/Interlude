import type { GameCallbacks, GameDefinition, GameInstance, MountOptions } from '../../core/game';
import { generate, normalize, solve, validateStep } from './logic';
import type { RelaisPuzzle } from './logic';
import './relais.css';

export type { RelaisPuzzle };

interface RelaisState {
  chain: string[];
}

/** Reprise : n'accepte qu'une chaîne cohérente avec le puzzle, sinon repart du départ. */
function restoreChain(puzzle: RelaisPuzzle, resume: unknown): string[] {
  const raw = (resume as Partial<RelaisState> | null | undefined)?.chain;
  if (!Array.isArray(raw) || raw[0] !== puzzle.start) return [puzzle.start];
  for (let i = 1; i < raw.length; i++) {
    const prev: unknown = raw[i - 1];
    const next: unknown = raw[i];
    if (typeof prev !== 'string' || typeof next !== 'string' || validateStep(prev, next) !== null) {
      return [puzzle.start];
    }
  }
  const chain = raw as string[];
  // Une chaîne qui a déjà atteint l'arrivée est tronquée à ce point.
  const endIndex = chain.indexOf(puzzle.end);
  return endIndex === -1 ? chain : chain.slice(0, endIndex + 1);
}

function mount(
  container: HTMLElement,
  puzzle: RelaisPuzzle,
  callbacks: GameCallbacks,
  options?: MountOptions,
): GameInstance {
  let chain = restoreChain(puzzle, options?.resume);

  const root = document.createElement('div');
  root.className = 'relais';

  const intro = document.createElement('p');
  intro.className = 'relais-intro';
  intro.append(
    'Passez de ',
    strong(puzzle.start),
    ' à ',
    strong(puzzle.end),
    ' en changeant une seule lettre à chaque étape. Chaque mot doit exister.',
  );

  const optimal = document.createElement('p');
  optimal.className = 'muted relais-optimal';
  optimal.textContent = `Longueur optimale : ${puzzle.optimal} étapes.`;

  const list = document.createElement('ol');
  list.className = 'relais-chain';
  list.setAttribute('aria-label', 'Chaîne de mots');

  const form = document.createElement('form');
  form.className = 'relais-form';
  form.noValidate = true;
  const label = document.createElement('label');
  label.htmlFor = 'relais-input';
  label.textContent = 'Mot suivant (4 lettres)';
  const input = document.createElement('input');
  input.id = 'relais-input';
  input.type = 'text';
  input.autocomplete = 'off';
  input.autocapitalize = 'characters';
  input.spellcheck = false;
  input.setAttribute('inputmode', 'text');
  input.setAttribute('enterkeyhint', 'go');
  input.setAttribute('aria-describedby', 'relais-message');
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'btn primary';
  submit.textContent = 'Valider';
  const row = document.createElement('div');
  row.className = 'relais-row';
  row.append(input, submit);
  form.append(label, row);

  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'btn';
  undo.textContent = 'Annuler le dernier mot';

  const message = document.createElement('p');
  message.id = 'relais-message';
  message.className = 'relais-message';
  message.setAttribute('aria-live', 'polite');

  root.append(intro, optimal, list, form, undo, message);
  container.append(root);

  function strong(text: string): HTMLElement {
    const el = document.createElement('strong');
    el.textContent = text;
    return el;
  }

  const current = (): string => chain[chain.length - 1] as string;
  const isSolved = (): boolean => current() === puzzle.end;

  function render(): void {
    list.replaceChildren(
      ...chain.map((word, i) => {
        const li = document.createElement('li');
        li.className = 'relais-word';
        if (i === 0) li.classList.add('is-start');
        if (word === puzzle.end) li.classList.add('is-end');
        li.textContent = word;
        return li;
      }),
    );
    if (!isSolved()) {
      const goal = document.createElement('li');
      goal.className = 'relais-word is-goal';
      goal.textContent = puzzle.end;
      goal.setAttribute('aria-label', `Objectif : ${puzzle.end}`);
      list.append(goal);
    }
    const solved = isSolved();
    input.disabled = solved;
    submit.disabled = solved;
    undo.disabled = solved || chain.length <= 1;
  }

  function emitState(): void {
    callbacks.onState?.({ chain } satisfies RelaisState);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSolved()) return;
    const word = normalize(input.value);
    const error = validateStep(current(), word);
    if (error) {
      message.textContent = error;
      message.classList.add('is-error');
      input.select();
      return;
    }
    chain = [...chain, word];
    input.value = '';
    message.classList.remove('is-error');
    callbacks.onMove();
    const steps = chain.length - 1;
    if (word === puzzle.end) {
      message.textContent =
        steps === puzzle.optimal
          ? `Bravo ! Arrivé en ${steps} coups, c’est l’optimum.`
          : `Terminé en ${steps} coups (optimum : ${puzzle.optimal}).`;
      render();
      emitState();
      callbacks.onSolved();
      return;
    }
    message.textContent = `« ${word} » ajouté (${steps} coup${steps > 1 ? 's' : ''}).`;
    render();
    emitState();
    input.focus();
  });

  undo.addEventListener('click', () => {
    if (chain.length <= 1 || isSolved()) return;
    const removed = chain[chain.length - 1] as string;
    chain = chain.slice(0, -1);
    message.textContent = `« ${removed} » retiré.`;
    message.classList.remove('is-error');
    render();
    emitState();
    input.focus();
  });

  render();
  if (isSolved()) callbacks.onSolved();
  else input.focus();

  return { destroy: () => container.replaceChildren() };
}

export const relaisGame: GameDefinition<RelaisPuzzle, RelaisState> = {
  id: 'relais',
  name: 'Relais',
  icon: '🔗',
  generate,
  solve,
  mount,
};
