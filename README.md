# Interlude

Mini-jeux quotidiens d'Orqea : un puzzle par jeu et par jour, identique pour toute l'équipe.
Vite + TypeScript strict, DOM natif, aucune dépendance runtime.

## Installation

```bash
nvm use        # Node 22
npm ci
npm run dev
```

## Scripts

| Script | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run lint` | ESLint (flat config, typescript-eslint) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:e2e` | Tests e2e (Playwright, build + preview automatiques) |
| `npm run build` | Typecheck puis build de production dans `dist/` |

E2E : en CI, installez le navigateur avec `npx playwright install --with-deps chromium`.
Pour utiliser un Chromium existant, définissez `PW_CHROMIUM_PATH` (hors CI, `/opt/pw-browsers/chromium` est détecté automatiquement).

## Variables d'environnement

Aucune pour l'instant.

## Déploiement

Build statique : `npm run build` produit `dist/` (chemins relatifs), servable par n'importe quel hébergeur de fichiers statiques. Hébergeur à confirmer par Fable.

## Structure

```
src/core/seed.ts      date UTC, hash cyrb53, PRNG mulberry32 (int, pick, shuffle)
src/core/timer.ts     chrono start/pause/resume/stop, horloge injectable
src/core/storage.ts   progression par jeu/jour, série de jours (localStorage validé)
src/core/session.ts   dernier état de reprise conservé à chaque sauvegarde
src/core/result.ts    texte de résultat partageable + copie presse-papier
src/core/game.ts      interface GameDefinition<Puzzle, State>
src/games/            jeux (registre dans index.ts, `demo` sert de gabarit)
src/main.ts           accueil, écran de jeu, écran de résultat
e2e/                  parcours Playwright
```

## Ajouter un jeu

Implémenter `GameDefinition` (`generate(rng)` n'utilise que le PRNG fourni, `solve` borne le nombre de solutions, `mount` appelle `onMove` / `onSolved`), puis l'ajouter à `src/games/index.ts`.

## Identité

- Charte : `src/theme.css` (jetons clair/sombre, contrastes AA vérifiés par `src/theme.test.ts`).
- Logo : `src/assets/logo.svg`, favicon `public/favicon.svg`, icônes de jeux `src/ui/icons.ts`.
- Sons doux (WebAudio, sans fichier) : désactivés par défaut, préférence dans `localStorage` (`interlude:v1:sound`).
- Pages légales (provisoires) : `#/mentions-legales`, `#/confidentialite`, `#/cgu`.
