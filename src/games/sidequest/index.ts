import type { GameDefinition, GameInstance } from '../../core/game';
import { BAND_NAMES, MAX_TRIES, WORD_LENGTH, bounds, feedback, generate, type Band, type SidequestPuzzle } from './logic';
import { SOLUTIONS, isAccepted, normalize } from './words';

export { feedback } from './logic';
export type { Feedback } from './logic';

export type { SidequestPuzzle } from './logic';

interface SidequestState {
  guesses: string[];
}

/** Thermomètre : cinq barres pleines pour brûlant, une seule pour glacial (la forme porte l'information en plus de la couleur). */
const bar = (band: Band): string => '▰'.repeat(5 - band) + '▱'.repeat(band);

const ROWS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];

const CSS = `
.sq { display: grid; gap: 0.75rem; }
.sq-bounds { margin: 0; font-weight: 600; }
.sq-bounds span { font-variant-numeric: tabular-nums; letter-spacing: 0.08em; }
.sq-history { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
.sq-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.75rem; }
.sq-word { display: grid; grid-template-columns: repeat(5, 2.4rem); gap: 0.25rem; }
.sq-cell { display: flex; align-items: center; justify-content: center; min-height: 2.6rem; border: 2px solid var(--border); border-radius: 0.5rem; font-weight: 700; font-size: 1.25rem; line-height: 1; background: var(--card); }
.sq-cell.empty { opacity: 0.45; }
.sq-temp { display: flex; align-items: center; gap: 0.5rem; flex: 1 1 9rem; min-width: 0; padding: 0.35rem 0.6rem; border: 2px solid var(--border); border-radius: 0.5rem; font-weight: 600; }
.sq-bar { letter-spacing: 0.05em; font-size: 1.05rem; }
.sq-dir { margin-left: auto; font-weight: 400; font-size: 0.9rem; white-space: nowrap; }
.sq-temp.b0 { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
.sq-temp.b1 { border-color: var(--accent); border-width: 3px; }
.sq-temp.b2 { border-color: var(--accent); border-style: dashed; }
.sq-temp.b3 { border-style: dotted; opacity: 0.9; }
.sq-temp.b4 { border-style: dotted; opacity: 0.75; }
.sq-temp.found { background: var(--accent); color: var(--accent-fg); border-color: var(--accent); }
.sq-form { display: flex; gap: 0.5rem; }
.sq-input { flex: 1; min-width: 0; font: inherit; font-size: 1.25rem; letter-spacing: 0.3em; text-transform: uppercase; padding: 0.5rem 0.75rem; border: 2px solid var(--border); border-radius: 0.6rem; background: var(--bg); color: var(--fg); }
.sq-msg { min-height: 1.5rem; margin: 0; font-weight: 600; }
.sq-kb { display: grid; gap: 0.35rem; }
.sq-kb-row { display: flex; gap: 0.25rem; justify-content: center; }
.sq-key { flex: 1 1 0; min-width: 0; padding: 0.4rem 0; min-height: 2.75rem; font-size: 1rem; font-weight: 600; }
.sq-key.wide { flex: 1.6 1 0; font-size: 0.8rem; }
.sq-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (max-width: 26rem) { .sq-word { grid-template-columns: repeat(5, 2.1rem); } .sq-cell { min-height: 2.3rem; font-size: 1.1rem; } .sq-key { padding: 0.25rem 0; } }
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
  generate,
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
    intro.textContent =
      `Trouvez le mot caché de ${WORD_LENGTH} lettres en ${MAX_TRIES} essais. Pas de lettres colorées : chaque essai donne une ` +
      'température alphabétique. Plus il y a peu de mots à deviner entre votre mot et le mot caché dans le dictionnaire, ' +
      'plus c’est chaud ; la flèche dit si le mot caché vient avant ▲ ou après ▼ dans l’alphabet.';
    const boundsEl = document.createElement('p');
    boundsEl.className = 'sq-bounds';
    boundsEl.setAttribute('aria-live', 'polite');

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

    const renderBounds = (): void => {
      const { after, before } = bounds(guesses.slice(0, shown), target);
      boundsEl.replaceChildren();
      if (guesses.slice(0, shown).includes(target)) {
        boundsEl.textContent = `Le mot caché est ${target}.`;
        return;
      }
      const w = (word: string): HTMLSpanElement => {
        const e = document.createElement('span');
        e.textContent = word;
        return e;
      };
      boundsEl.append('Le mot caché vient ');
      if (after) boundsEl.append('après ', w(after));
      if (after && before) boundsEl.append(' et ');
      if (before) boundsEl.append('avant ', w(before));
      if (!after && !before) boundsEl.append('quelque part dans l’alphabet');
      boundsEl.append('.');
    };

    const addRow = (guess: string): void => {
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
      barEl.textContent = bar(fb.band);
      const name = document.createElement('span');
      name.className = 'sq-name';
      name.textContent = fb.found ? 'trouvé' : BAND_NAMES[fb.band];
      temp.append(barEl, name);
      if (!fb.found) {
        const dirEl = document.createElement('span');
        dirEl.className = 'sq-dir';
        dirEl.textContent = fb.dir > 0 ? '▼ après' : '▲ avant';
        temp.append(dirEl);
      }
      const label = document.createElement('span');
      label.className = 'sq-sr';
      label.textContent = fb.found
        ? `Essai ${shown} : ${guess}. Trouvé.`
        : `Essai ${shown} : ${guess}. Température : ${BAND_NAMES[fb.band]}. Le mot caché vient ${fb.dir > 0 ? 'après' : 'avant'} ${guess}.`;
      grid.append(word, temp);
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
      addRow(guess);
      fillEmptyRows();
      renderBounds();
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
