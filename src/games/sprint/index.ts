import type { GameCallbacks, GameDefinition, GameInstance, MountOptions } from '../../core/game';
import { getLang, t, tn } from '../../i18n';
import { CATALOG_EN } from './catalog-en';
import { COLUMNS, PENALTY_SECONDS, generate, replayPlacements, solve } from './logic';
import type { ColumnId, Placement, SprintCard, SprintPuzzle } from './logic';
import './sprint.css';

export type { SprintPuzzle };

interface SprintState {
  /** Identifiants des cartes déjà rangées, dans l'ordre. */
  placed: number[];
  errors: number;
  /** Journal des rangements tentés, erreurs comprises : le serveur le rejoue pour compter erreurs et coups. */
  log: Placement[];
}

/** Reprise : le journal est rejoué ; sans journal valide, la partie repart de zéro. */
function restore(puzzle: SprintPuzzle, resume: unknown): SprintState {
  const raw = (resume as Partial<SprintState> | null | undefined)?.log;
  const valid =
    Array.isArray(raw) &&
    raw.every((e) => Array.isArray(e) && e.length === 2 && Number.isInteger(e[0]) && Number.isInteger(e[1]));
  const replay = valid ? replayPlacements(puzzle, raw as Placement[]) : null;
  return replay ? { ...replay, log: (raw as Placement[]).map(([c, k]) => [c, k] as const) } : { placed: [], errors: 0, log: [] };
}

/** Texte affiché d'une carte : le catalogue français, ou sa traduction (même indice) en anglais. */
export function cardText(card: SprintCard): string {
  return (getLang() === 'en' ? CATALOG_EN[card.id] : undefined) ?? card.text;
}

/** Libellé affiché d'une colonne. */
const columnLabel = (id: ColumnId): string => t(`sprint.col.${id}` as const);

function mount(
  container: HTMLElement,
  puzzle: SprintPuzzle,
  callbacks: GameCallbacks,
  options?: MountOptions,
): GameInstance {
  const relaxed = options?.mode === 'relaxed';
  const penaltySeconds = relaxed ? 0 : PENALTY_SECONDS;
  const state = restore(puzzle, options?.resume);
  let selectedId: number | null = null;
  let lastPlaced = -1;

  const root = document.createElement('div');
  root.className = 'sprint';
  const intro = document.createElement('p');
  const how = t('sprint.how');
  intro.textContent = relaxed ? t('sprint.introRelaxed', { how }) : t('sprint.introNormal', { how, s: PENALTY_SECONDS });
  const queue = document.createElement('ul');
  queue.className = 'sprint-queue';
  queue.setAttribute('aria-label', t('sprint.queue'));
  const columnsEl = document.createElement('div');
  columnsEl.className = 'sprint-columns';
  const message = document.createElement('p');
  message.className = 'sprint-message';
  message.setAttribute('aria-live', 'polite');
  root.append(intro, queue, columnsEl, message);
  container.append(root);

  const columnLists = new Map<ColumnId, HTMLElement>();
  COLUMNS.forEach((col, i) => {
    const btn = document.createElement('div');
    btn.className = 'sprint-col';
    btn.setAttribute('role', 'button');
    btn.tabIndex = 0;
    btn.setAttribute('aria-label', t('sprint.colLabel', { label: columnLabel(col.id), n: i + 1 }));
    const title = document.createElement('span');
    title.className = 'sprint-col-title';
    title.textContent = `${i + 1}. ${columnLabel(col.id)}`;
    const list = document.createElement('ul');
    btn.append(title, list);
    columnsEl.append(btn);
    columnLists.set(col.id, list);
    btn.addEventListener('click', () => place(col.id));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        place(col.id);
      }
    });
    btn.addEventListener('dragover', (e) => {
      e.preventDefault();
      btn.classList.add('is-over');
    });
    btn.addEventListener('dragleave', () => btn.classList.remove('is-over'));
    btn.addEventListener('drop', (e) => {
      e.preventDefault();
      btn.classList.remove('is-over');
      const id = Number(e.dataTransfer?.getData('text/plain'));
      if (Number.isInteger(id)) selectedId = id;
      place(col.id);
    });
  });

  const remaining = () => puzzle.cards.filter((c) => !state.placed.includes(c.id));
  const isSolved = (): boolean => remaining().length === 0;

  function target() {
    const rest = remaining();
    return rest.find((c) => c.id === selectedId) ?? rest[0];
  }

  function render(): void {
    const current = target();
    queue.replaceChildren(
      ...remaining().map((card) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sprint-card';
        b.draggable = true;
        b.dataset.id = String(card.id);
        if (card === current) b.classList.add('is-current');
        if (card.id === selectedId) b.classList.add('is-selected');
        b.textContent = cardText(card);
        b.addEventListener('click', () => {
          selectedId = card.id;
          render();
        });
        b.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', String(card.id)));
        li.append(b);
        return li;
      }),
    );
    for (const col of COLUMNS) {
      columnLists.get(col.id)?.replaceChildren(
        ...puzzle.cards
          .filter((c) => c.column === col.id && state.placed.includes(c.id))
          .map((c) => {
            const li = document.createElement('li');
            li.textContent = cardText(c);
            if (c.id === lastPlaced) li.className = 'just-placed';
            return li;
          }),
      );
    }
  }

  function emitState(): void {
    callbacks.onState?.({ placed: [...state.placed], errors: state.errors, log: [...state.log] } satisfies SprintState);
  }

  function place(columnId: ColumnId): void {
    if (isSolved()) return;
    const card = target();
    if (!card) return;
    callbacks.onMove();
    state.log.push([card.id, COLUMNS.findIndex((c) => c.id === columnId)]);
    if (card.column !== columnId) {
      state.errors++;
      if (penaltySeconds > 0) callbacks.onPenalty?.(penaltySeconds * 1000);
      const col = COLUMNS.find((c) => c.id === columnId);
      message.textContent = t('sprint.miss', {
        label: col ? columnLabel(col.id) : '',
        tail: relaxed ? t('sprint.noPenalty') : t('sprint.penalty', { s: PENALTY_SECONDS }),
        errors: tn('sprint.errors', state.errors),
      });
      message.classList.add('is-error');
      render();
      queue.querySelector(`[data-id="${card.id}"]`)?.classList.add('is-bounce');
      emitState();
      return;
    }
    state.placed.push(card.id);
    lastPlaced = card.id;
    selectedId = null;
    message.classList.remove('is-error');
    const left = remaining().length;
    message.textContent = left === 0 ? t('sprint.done', { errors: tn('sprint.errors', state.errors) }) : tn('sprint.left', left);
    render();
    lastPlaced = -1;
    emitState();
    if (left === 0) callbacks.onSolved();
  }

  const onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const col = /^[1-9]$/.test(e.key) ? COLUMNS[Number(e.key) - 1] : undefined;
    if (col) place(col.id);
  };
  document.addEventListener('keydown', onKey);

  render();
  if (isSolved()) {
    message.textContent = t('sprint.already');
    callbacks.onSolved();
  }

  return {
    destroy: () => {
      document.removeEventListener('keydown', onKey);
      container.replaceChildren();
    },
  };
}

export const sprintGame: GameDefinition<SprintPuzzle, SprintState> = {
  id: 'sprint',
  name: 'Sprint',
  icon: '🗂️',
  generate,
  solve,
  mount,
};
