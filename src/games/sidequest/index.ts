import type { GameDefinition, GameInstance } from '../../core/game';
import { MAX_TRIES, WORD_LENGTH, score, type Clue } from './logic';
import { SOLUTIONS, isAccepted, normalize } from './words';

export { score } from './logic';
export type { Clue } from './logic';

export interface SidequestPuzzle {
  target: string;
}

interface SidequestState {
  guesses: string[];
}

const LABEL: Record<Clue, string> = {
  place: 'bien placée',
  ailleurs: 'présente ailleurs',
  absente: 'absente',
};
/** Formes distinctes en plus des couleurs : disque, losange, croix. */
const SHAPE: Record<Clue, string> = { place: '●', ailleurs: '◆', absente: '✕' };
const RANK: Record<Clue, number> = { absente: 0, ailleurs: 1, place: 2 };

const ROWS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];

const CSS = `
.sq { display: grid; gap: 0.75rem; }
.sq-legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0; padding: 0; list-style: none; font-size: 0.9rem; color: var(--muted); }
.sq-history { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
.sq-row { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.35rem; }
.sq-cell { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 3.25rem; border: 2px solid var(--border); border-radius: 0.6rem; font-weight: 700; font-size: 1.35rem; line-height: 1.1; background: var(--card); }
.sq-cell small { font-size: 0.8rem; font-weight: 400; }
.sq-cell.empty { opacity: 0.45; }
.sq-cell.place { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
.sq-cell.ailleurs { border-style: dashed; border-color: var(--accent); border-width: 3px; }
.sq-cell.absente { opacity: 0.75; border-style: dotted; }
.sq-form { display: flex; gap: 0.5rem; }
.sq-input { flex: 1; min-width: 0; font: inherit; font-size: 1.25rem; letter-spacing: 0.3em; text-transform: uppercase; padding: 0.5rem 0.75rem; border: 2px solid var(--border); border-radius: 0.6rem; background: var(--bg); color: var(--fg); }
.sq-msg { min-height: 1.5rem; margin: 0; font-weight: 600; }
.sq-kb { display: grid; gap: 0.35rem; }
.sq-kb-row { display: flex; gap: 0.25rem; justify-content: center; }
.sq-key { flex: 1 1 0; min-width: 0; padding: 0.4rem 0; min-height: 2.75rem; font-size: 1rem; font-weight: 600; }
.sq-key.wide { flex: 1.6 1 0; font-size: 0.8rem; }
.sq-key.place { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
.sq-key.ailleurs { border-style: dashed; border-color: var(--accent); }
.sq-key.absente { opacity: 0.7; text-decoration: line-through; }
.sq-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (max-width: 26rem) { .sq-cell { min-height: 2.75rem; font-size: 1.15rem; } .sq-key { padding: 0.25rem 0; } }
`;

function ensureStyle(): void {
  if (document.getElementById('sq-style')) return;
  const s = document.createElement('style');
  s.id = 'sq-style';
  s.textContent = CSS;
  document.head.appendChild(s);
}

function isState(x: unknown): x is SidequestState {
  return (
    typeof x === 'object' &&
    x !== null &&
    Array.isArray((x as SidequestState).guesses) &&
    (x as SidequestState).guesses.every((g) => typeof g === 'string')
  );
}

export const sidequestGame: GameDefinition<SidequestPuzzle, SidequestState> = {
  id: 'sidequest',
  name: 'Sidequest',
  icon: '🔎',
  generate: (rng) => ({ target: rng.pick(SOLUTIONS) }),
  // Le mot caché est l'unique solution : valide s'il appartient aux solutions.
  solve: (puzzle) => (SOLUTIONS.includes(puzzle.target) ? 1 : 0),
  mount(container, puzzle, callbacks, options): GameInstance {
    ensureStyle();
    const target = puzzle.target;
    const guesses: string[] = [];
    if (isState(options?.resume)) {
      for (const g of options.resume.guesses) {
        const w = normalize(g);
        if (guesses.includes(target)) break; // rien après une victoire
        if (w.length === WORD_LENGTH && isAccepted(w) && guesses.length < MAX_TRIES) guesses.push(w);
      }
    }
    let over = false;
    let shown = 0;

    const root = document.createElement('div');
    root.className = 'sq';

    const intro = document.createElement('p');
    intro.textContent = `Trouvez le mot caché de ${WORD_LENGTH} lettres en ${MAX_TRIES} essais.`;
    const legend = document.createElement('ul');
    legend.className = 'sq-legend';
    for (const c of ['place', 'ailleurs', 'absente'] as Clue[]) {
      const li = document.createElement('li');
      li.textContent = `${SHAPE[c]} ${LABEL[c]}`;
      legend.appendChild(li);
    }

    const history = document.createElement('ol');
    history.className = 'sq-history';
    history.setAttribute('aria-label', 'Historique des essais');
    history.setAttribute('aria-live', 'polite');

    const form = document.createElement('form');
    form.className = 'sq-form';
    form.noValidate = true;
    const input = document.createElement('input');
    input.className = 'sq-input';
    input.type = 'text';
    input.maxLength = WORD_LENGTH;
    input.autocomplete = 'off';
    input.autocapitalize = 'characters';
    input.spellcheck = false;
    input.setAttribute('aria-label', `Votre mot de ${WORD_LENGTH} lettres`);
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn primary';
    submit.textContent = 'Valider';
    form.append(input, submit);

    const msg = document.createElement('p');
    msg.className = 'sq-msg';
    msg.setAttribute('role', 'status');

    const kb = document.createElement('div');
    kb.className = 'sq-kb';
    kb.setAttribute('role', 'group');
    kb.setAttribute('aria-label', 'Clavier');
    const keyButtons = new Map<string, HTMLButtonElement>();
    const keyBtn = (label: string, aria: string, cls = ''): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn sq-key ${cls}`.trim();
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      return b;
    };
    ROWS.forEach((letters, idx) => {
      const row = document.createElement('div');
      row.className = 'sq-kb-row';
      if (idx === 2) {
        const enter = keyBtn('Entrer', 'Entrer', 'wide');
        enter.addEventListener('click', () => submitGuess());
        row.appendChild(enter);
      }
      for (const l of letters) {
        const b = keyBtn(l, l);
        b.addEventListener('click', () => {
          if (over || input.value.length >= WORD_LENGTH) return;
          input.value += l;
          input.focus();
        });
        keyButtons.set(l, b);
        row.appendChild(b);
      }
      if (idx === 2) {
        const back = keyBtn('⌫', 'Effacer', 'wide');
        back.addEventListener('click', () => {
          input.value = input.value.slice(0, -1);
          input.focus();
        });
        row.appendChild(back);
      }
      kb.appendChild(row);
    });

    const keyState = new Map<string, Clue>();
    const renderKeys = (): void => {
      for (const [l, b] of keyButtons) {
        const c = keyState.get(l);
        b.classList.remove('place', 'ailleurs', 'absente');
        b.setAttribute('aria-label', l);
        if (c) {
          b.classList.add(c);
          b.setAttribute('aria-label', `${l}, ${LABEL[c]}`);
        }
      }
    };

    const addRow = (guess: string): void => {
      const clues = score(guess, target);
      shown += 1;
      const li = document.createElement('li');
      const grid = document.createElement('div');
      grid.className = 'sq-row';
      clues.forEach((c, i) => {
        const letter = guess[i] as string;
        const cell = document.createElement('span');
        cell.className = `sq-cell ${c}`;
        const sh = document.createElement('small');
        sh.setAttribute('aria-hidden', 'true');
        sh.textContent = SHAPE[c];
        const sr = document.createElement('span');
        sr.className = 'sq-sr';
        sr.textContent = ` ${LABEL[c]}`;
        cell.append(letter, sh, sr);
        grid.appendChild(cell);
        const prev = keyState.get(letter);
        if (prev === undefined || RANK[c] > RANK[prev]) keyState.set(letter, c);
      });
      const label = document.createElement('span');
      label.className = 'sq-sr';
      label.textContent = `Essai ${shown} : ${guess}. `;
      li.append(label, grid);
      history.appendChild(li);
    };

    const fillEmptyRows = (): void => {
      history.querySelectorAll('.sq-empty').forEach((n) => n.remove());
      for (let r = shown; r < MAX_TRIES; r++) {
        const li = document.createElement('li');
        li.className = 'sq-empty';
        li.setAttribute('aria-hidden', 'true');
        const grid = document.createElement('div');
        grid.className = 'sq-row';
        for (let i = 0; i < WORD_LENGTH; i++) {
          const cell = document.createElement('span');
          cell.className = 'sq-cell empty';
          cell.textContent = '·';
          grid.appendChild(cell);
        }
        li.appendChild(grid);
        history.appendChild(li);
      }
    };

    const finish = (): void => {
      over = true;
      input.disabled = true;
      submit.disabled = true;
      kb.querySelectorAll('button').forEach((b) => (b.disabled = true));
    };

    const afterGuess = (guess: string, live: boolean): void => {
      history.querySelectorAll('.sq-empty').forEach((n) => n.remove());
      addRow(guess);
      fillEmptyRows();
      renderKeys();
      if (guess === target) {
        finish();
        msg.textContent = live ? `Bravo, le mot était ${target} !` : `Résolu : ${target}.`;
        if (live) callbacks.onSolved();
      } else if (shown >= MAX_TRIES) {
        finish();
        msg.textContent = `Perdu. Le mot caché était ${target}.`;
        if (live) callbacks.onFailed?.();
      }
    };

    function submitGuess(): void {
      if (over) return;
      const guess = normalize(input.value);
      if (guess.length !== WORD_LENGTH) {
        msg.textContent = `Il faut ${WORD_LENGTH} lettres.`;
        input.focus();
        return;
      }
      if (!isAccepted(guess)) {
        msg.textContent = `« ${guess} » n’est pas dans la liste de mots.`;
        input.focus();
        return;
      }
      msg.textContent = '';
      guesses.push(guess);
      input.value = '';
      callbacks.onMove();
      callbacks.onState?.({ guesses: [...guesses] } satisfies SidequestState);
      afterGuess(guess, true);
      if (!over) input.focus();
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitGuess();
    });
    input.addEventListener('input', () => {
      input.value = normalize(input.value).slice(0, WORD_LENGTH);
    });

    root.append(intro, legend, history, form, msg, kb);
    container.appendChild(root);
    fillEmptyRows();
    for (const g of guesses) afterGuess(g, false);
    // Reprise d'une partie déjà terminée : l'hôte doit en être informé.
    if (over) {
      if (guesses[guesses.length - 1] === target) callbacks.onSolved();
      else callbacks.onFailed?.();
    }
    renderKeys();

    return { destroy: () => container.replaceChildren() };
  },
};
