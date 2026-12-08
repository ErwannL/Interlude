# Interlude

Mini-jeux quotidiens d'Orqea : un puzzle par jeu et par jour, identique pour toute l'équipe.
Vite + TypeScript strict, DOM natif. Seule dépendance runtime : `zod` (validation des messages Orqea).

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

| Variable | Rôle |
|---|---|
| `VITE_ORQEA_ORIGINS` | Origines Orqea autorisées, séparées par des virgules (ex. `https://app.orqea.example`). Lue **au build**. Vide ou absente : aucune intégration (mode invité). Voir `.env.example`. |

## Déploiement

Interlude est un site statique (`npm run build` produit `dist/`, chemins relatifs, donc compatible avec le sous-chemin `/Interlude/`).
`.github/workflows/deploy.yml` publie `dist/` sur GitHub Pages à chaque push sur `claude/epic-tesla-fsj06j` (Pages > Source : GitHub Actions).
Définir la variable de dépôt Actions `VITE_ORQEA_ORIGINS` (Settings > Secrets and variables > Actions > Variables) avec l'origine d'Orqea, sinon l'intégration est inactive.

## Intégration Orqea (iframe + postMessage)

Orqea embarque Interlude dans une iframe ; le jeton Orqea arrive par `postMessage`. Tous les messages portent `v: 1` et sont validés avec zod (`src/orqea/protocol.ts`).

| Message | Sens | Contenu |
|---|---|---|
| `interlude:ready` | Interlude vers parent | `{ v, type }`, envoyé au chargement |
| `orqea:auth` | parent vers Interlude | `token`, `expiresAt` (ms epoch), `user { id, displayName }`, `team { id, name }` |
| `orqea:agent-progress` | parent vers Interlude | `tasks[] { id, title, progress 0..1 }` (remplace la liste précédente) |
| `orqea:task-done` | parent vers Interlude | `taskId`, `title` |

Séquence : Orqea attend `interlude:ready`, puis envoie `orqea:auth`, puis `orqea:agent-progress` / `orqea:task-done` au fil de l'eau (renvoyer `orqea:auth` renouvelle le jeton).

Sécurité :

- Origines : liste blanche `VITE_ORQEA_ORIGINS`. Un message est ignoré si son `origin` n'est pas listé, si sa source n'est pas la fenêtre parente directe ou si la validation zod échoue. Jamais de `'*'` : `interlude:ready` est envoyé avec un `targetOrigin` explicite pour chaque origine autorisée.
- Jeton : en mémoire uniquement (variable de module `src/orqea/session.ts`), jamais dans `localStorage` ni dans l'URL ; effacé à `expiresAt` (un jeton déjà expiré est refusé). `orqea:agent-progress` et `orqea:task-done` sont ignorés sans session valide.
- Les textes reçus (nom, titres) sont insérés via `textContent`.
- Côté Orqea : définir `frame-ancestors`/`X-Frame-Options` selon votre politique, et n'envoyer qu'à l'origine exacte d'Interlude (`postMessage(msg, origineInterlude)`).

Mode invité : hors iframe, sans origine configurée ou sans `orqea:auth` valide, rien n'est affiché de l'intégration et tous les jeux restent entièrement jouables (progression locale).

Interface (uniquement une fois connecté) : « Connecté via Orqea : <nom> » dans l'en-tête, overlay de progression repliable (`aria-live="polite"`, sans animation avec `prefers-reduced-motion`), toast `aria-live` à chaque tâche terminée avec un son doux si les sons sont activés.

Tests : `e2e/host/orqea-host.html` simule Orqea (jamais déployé). Playwright sert Interlude sur le port 4173 (build avec `VITE_ORQEA_ORIGINS=http://localhost:4174`), l'hôte autorisé sur 4174 et un hôte hostile sur 4175.

## Structure

```
src/core/seed.ts      date UTC, hash cyrb53, PRNG mulberry32 (int, pick, shuffle)
src/core/timer.ts     chrono start/pause/resume/stop, horloge injectable
src/core/storage.ts   progression par jeu/jour, série de jours (localStorage validé)
src/core/session.ts   dernier état de reprise conservé à chaque sauvegarde
src/core/result.ts    texte de résultat partageable + copie presse-papier
src/core/game.ts      interface GameDefinition<Puzzle, State>
src/games/            jeux (registre dans index.ts, `demo` sert de gabarit)
src/orqea/            pont postMessage (protocol, bridge, session en mémoire, ui)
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
