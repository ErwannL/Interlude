import type { GameDefinition, GameInstance } from '../../core/game';
import { type MessageKey, t } from '../../i18n';
import { meter, piece, settle } from '../../ui/pieces';
import './sidequest.css';
import { MAX_TRIES, WORD_LENGTH, bounds, feedback, generate, type SidequestPuzzle } from './logic';
import { SOLUTIONS, isAccepted, normalize } from './words';

export { feedback } from './logic';
export type { Feedback } from './logic';

export type { SidequestPuzzle } from './logic';

interface SidequestState {
  guesses: string[];
}

const ROWS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];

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
  generate,
  // Le mot caché est l'unique solution : valide s'il appartient aux solutions.
  solve: (puzzle) => (SOLUTIONS.includes(puzzle.target) ? 1 : 0),
  mount(container, puzzle, callbacks, options): GameInstance {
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
    intro.textContent = t('sidequest.intro', { len: WORD_LENGTH, tries: MAX_TRIES });
    const boundsEl = document.createElement('p');
    boundsEl.className = 'sq-bounds';
    boundsEl.setAttribute('aria-live', 'polite');

    const history = document.createElement('ol');
    history.className = 'sq-history';
    history.setAttribute('aria-label', t('sidequest.history'));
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
    input.setAttribute('aria-label', t('sidequest.input', { len: WORD_LENGTH }));
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn primary';
    submit.textContent = t('sidequest.submit');
    form.append(input, submit);

    const msg = document.createElement('p');
    msg.className = 'sq-msg';
    msg.setAttribute('role', 'status');

    const kb = document.createElement('div');
    kb.className = 'sq-kb';
    kb.setAttribute('role', 'group');
    kb.setAttribute('aria-label', t('sidequest.keyboard'));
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
        const enter = keyBtn(t('sidequest.enter'), t('sidequest.enter'), 'wide');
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
        const back = keyBtn('', t('sidequest.erase'), 'wide');
        back.append(piece('backspace'));
        back.addEventListener('click', () => {
          input.value = input.value.slice(0, -1);
          input.focus();
        });
        row.appendChild(back);
      }
      kb.appendChild(row);
    });

    const renderBounds = (): void => {
      const { after, before } = bounds(guesses.slice(0, shown), target);
      boundsEl.replaceChildren();
      if (guesses.slice(0, shown).includes(target)) {
        boundsEl.textContent = t('sidequest.found', { word: target });
        return;
      }
      const w = (word: string): HTMLSpanElement => {
        const e = document.createElement('span');
        e.textContent = word;
        return e;
      };
      boundsEl.append(t('sidequest.comes'));
      if (after) boundsEl.append(t('sidequest.after'), w(after));
      if (after && before) boundsEl.append(t('sidequest.and'));
      if (before) boundsEl.append(t('sidequest.before'), w(before));
      if (!after && !before) boundsEl.append(t('sidequest.anywhere'));
      boundsEl.append('.');
    };

    const addRow = (guess: string, live = false): void => {
      const fb = feedback(guess, target);
      shown += 1;
      const li = document.createElement('li');
      const grid = document.createElement('div');
      grid.className = 'sq-row';
      const word = document.createElement('span');
      word.className = 'sq-word';
      word.setAttribute('aria-hidden', 'true');
      for (const letter of guess) {
        const cell = document.createElement('span');
        cell.className = 'sq-cell';
        cell.textContent = letter;
        word.appendChild(cell);
      }
      const temp = document.createElement('span');
      temp.className = fb.found ? 'sq-temp found' : `sq-temp b${fb.band}`;
      temp.setAttribute('aria-hidden', 'true');
      const barEl = document.createElement('span');
      barEl.className = 'sq-bar';
      barEl.append(meter(5 - fb.band));
      const name = document.createElement('span');
      name.className = 'sq-name';
      const bandName = t(`sidequest.band.${fb.band}` as MessageKey);
      name.textContent = fb.found ? t('sidequest.foundShort') : bandName;
      temp.append(barEl, name);
      if (!fb.found) {
        const dirEl = document.createElement('span');
        dirEl.className = 'sq-dir';
        dirEl.textContent = fb.dir > 0 ? t('sidequest.dirAfter') : t('sidequest.dirBefore');
        temp.append(dirEl);
      }
      const label = document.createElement('span');
      label.className = 'sq-sr';
      label.textContent = fb.found
        ? t('sidequest.srFound', { n: shown, word: guess })
        : t('sidequest.srTry', { n: shown, word: guess, band: bandName, dir: fb.dir > 0 ? t('sidequest.srAfter') : t('sidequest.srBefore') });
      grid.append(word, temp);
      li.append(label, grid);
      history.appendChild(li);
      if (live) settle(grid);
    };

    const fillEmptyRows = (): void => {
      history.querySelectorAll('.sq-empty').forEach((n) => n.remove());
      for (let r = shown; r < MAX_TRIES; r++) {
        const li = document.createElement('li');
        li.className = 'sq-empty';
        li.setAttribute('aria-hidden', 'true');
        const grid = document.createElement('div');
        grid.className = 'sq-row';
        const word = document.createElement('span');
        word.className = 'sq-word';
        for (let i = 0; i < WORD_LENGTH; i++) {
          const cell = document.createElement('span');
          cell.className = 'sq-cell empty';
          cell.textContent = '·';
          word.appendChild(cell);
        }
        grid.appendChild(word);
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
      addRow(guess, live);
      fillEmptyRows();
      renderBounds();
      if (guess === target) {
        finish();
        msg.textContent = live ? t('sidequest.win', { word: target }) : t('sidequest.solved', { word: target });
        if (live) callbacks.onSolved();
      } else if (shown >= MAX_TRIES) {
        finish();
        msg.textContent = t('sidequest.lose', { word: target });
        if (live) callbacks.onFailed?.();
      }
    };

    function submitGuess(): void {
      if (over) return;
      const guess = normalize(input.value);
      if (guess.length !== WORD_LENGTH) {
        msg.textContent = t('sidequest.needLetters', { len: WORD_LENGTH });
        input.focus();
        return;
      }
      if (!isAccepted(guess)) {
        msg.textContent = t('sidequest.notListed', { word: guess });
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

    root.append(intro, boundsEl, history, form, msg, kb);
    container.appendChild(root);
    fillEmptyRows();
    for (const g of guesses) afterGuess(g, false);
    // Reprise d'une partie déjà terminée : l'hôte doit en être informé.
    if (over) {
      if (guesses[guesses.length - 1] === target) callbacks.onSolved();
      else callbacks.onFailed?.();
    }
    renderBounds();

    return { destroy: () => container.replaceChildren() };
  },
};
