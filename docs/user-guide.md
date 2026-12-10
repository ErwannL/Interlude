# Interlude user guide

> Version française : [guide-utilisateur.md](guide-utilisateur.md)

## What is Interlude?

Interlude is Orqea’s mini-game space: *“Unwind while your agents handle your tasks.”*

- **Ten games**, one puzzle per game per day, **the same for the whole team**, to solve in 2 to 5 minutes.
- A **team ranking** per game per day, **day streaks**, a monthly **season** and **badges**.
- A **team space** to share a result and send **challenges** to a colleague.
- While you play, an “Orqea agents” panel shows your agents’ progress and tells you when a task is completed. Tick “Notify me even when the tab is in the background” in that panel to also get a browser notification (your browser then asks for permission); clicking it brings the window back. A “(1)” appears before the tab title until you have seen a finished task, and a soft chime plays if sounds are on. If notifications are blocked in your browser, the box is greyed out and only the “(1)” remains.

Interlude has **no public page**: it opens from Orqea, with your Orqea account, without signing in again. If you arrive without a session, you only see an “Interlude opens from Orqea” page (with a button to open Orqea) and the legal pages.

### Getting started

1. Open Interlude from your Orqea workspace.
2. On your first visit, read the **information notice** (data processed, purpose, retention period, your rights) and click **I accept**. “Decline and leave” signs you out and stores nothing.
3. On the home screen, **today’s programme** lists the ten games. A finished game shows ✓ and your time (✕ if missed); clicking it reopens your result.
4. The puzzle changes at **midnight UTC**. The result screen shows the time of the next puzzle in your local time.

### Language, theme, sounds, relaxed mode

- **English or French**: the interface follows your browser’s language (English if it starts with “en”, French otherwise). The **English / Français** button at the top of the home screen switches language and remembers your choice. The legal pages stay in French, preceded by an English summary. The words in **Sidequest** and **Relais** are always French words.
- **Light theme**: Interlude is dark by default; the “Light theme” button switches and remembers your choice.
- **Sounds**: soft, and can be turned on or off from the home screen.
- **Relaxed mode** (checkbox on the home screen, for **Cadence** and **Sprint**): no time pressure. Cadence slows its rhythm and widens its windows, Sprint no longer penalises mistakes. The setting applies to games you have not started yet. A relaxed result **is not ranked** and cannot be used as a challenge target, but it **counts towards your day streak** and towards the “All of today’s games” badge.
- **Mobile**: everything can be played by touch; keyboard and screen readers are supported too.

## The ten games

A timer runs during the game (hidden in relaxed mode). Your progress is saved: you can leave and resume. The ranking compares solved games first, then **time**, then **number of moves**.

### Pausa: the orchestra’s music stands

A grid (7 × 7) is split into coloured **sections** (Strings, Woodwinds, Brass…), with patterns so colour is never the only cue.

- Set up as many music stands 🎼 as the grid has rows: **one per row, one per column and one per section**.
- Two stands **never touch**, even diagonally.
- Some cells are **seats**: the number tells **how many stands surround it** (the 8 neighbouring cells). Nothing is placed on a seat.
- A click (or Space) cycles a cell from **empty** to **cross** (to remember it is ruled out) to **stand**, then back to empty. Conflicts are flagged.
- Keyboard: arrow keys to move, Space to change the state.

### Respire: the breath

Numbered markers from **1** to *N* are placed on the grid.

- Trace **a single path** that starts at 1, goes through the markers **in order**, ends on *N* and **covers every cell**.
- On a **pause** cell ⏸, the path **goes straight on**. On a **turn** cell ↱, it **turns**.
- Mouse or finger: drag. Keyboard: Enter on the 1, then the arrow keys. Backspace (or “Undo the last step”) steps back, “Start over” clears everything.

### Entracte: the staff

A grid (6 × 6) to fill with two notes: ♩ (quarter note) and ♪ (eighth note).

- **Never three identical notes in a row**, in rows and columns alike.
- The number on the edge gives the **exact count of ♩** in the row or column (not necessarily half and half).
- A few cells are already placed (clues). A click cycles a cell from empty to ♩ to ♪ and back to empty. Rules that are broken are highlighted.

### Sidequest: the hidden word

Find a **5-letter French word** in at most **8 tries**. No coloured letters: each try gives an **alphabetical temperature**.

- The temperature depends on how many words separate your try from the hidden word in the dictionary: **scorching** (at most 2 words between), **hot** (8), **warm** (25), **cold** (70), **freezing** (beyond). It is also shown by ▰▱ bars and a border style.
- An arrow says whether the hidden word comes **before ▲** or **after ▼** your try in the alphabet; a line sums up the bounds (“comes after X and before Y”).
- The word must be in the list of accepted words. Type it, or use the on-screen keyboard.

### Sprint: sorting tasks

Twelve task cards (four per column) to put in the right **kanban** column: **Bug**, **Feature** or **Docs**.

- Each card starts with a **clue verb** (“Fix”, “Add”, “Document”…) that points to a single column.
- Click a card then a column, drag it, or use the keys **1**, **2**, **3** to sort the current card.
- Each mistake **adds 5 seconds** to the timer and counts as a move (no penalty in relaxed mode).

### Relais: word by word

Go from one 4-letter French word to another **changing a single letter at each step**, each step being an existing word.

- The optimal length is shown (4 to 6 steps). You may take longer, but every word you add is a move.
- “Undo the last word” removes the last step.

### Focus: the pairs

A 4 × 4 grid of 16 face-down cards (8 pairs of symbols).

- Turn two cards: if they match, they stay visible; otherwise they flip back after a short moment.
- Find all the pairs in **as few moves as possible** (one move = two cards turned).

### Cadence: the rhythm

A sequence of 20 beats that **speeds up**.

- The first tap (click, touch or Space) **starts the sequence**. Then tap when the marker reaches the **green zone**. If you reduce motion (system preference), a ○ → ● indicator replaces the marker.
- Each beat accepts a tap within ±140 ms. Taps outside a window count as **stray taps**: button-mashing does not pay.
- You need **70%** accuracy (hits minus stray taps, out of the number of beats).
- Relaxed mode: rhythm twice as slow, windows of ±300 ms.

### Esquisse: the hidden picture

A nonogram (grid 8 to 10 cells wide): each number on the edge is the **length of a block of consecutive black cells**, in order.

- One click: **black** cell; two: **cross** (known empty cell); three: empty.
- The clues of a row or column are greyed out and struck through once satisfied.

### Passerelles: the bridges

Numbered islands are placed on a grid.

- Join them with **straight bridges** (horizontal or vertical) that **never cross**, with **at most two bridges** between two islands.
- Each island must carry **as many bridges as its number**, and all islands must form **a single network**.
- Touch an island, then a neighbour: one bridge; again: two bridges; again: removed. Keyboard: Tab or arrows to change island, Space to select it, then an arrow to place a bridge; Escape deselects.

## The result screen

After each game: **Well done!** (or **Missed…**), a ready-to-share result text (`Interlude · Pausa · 2026-12-09 · 1:42 · 🔥3`), then:

- **Copy the result** to the clipboard;
- **today’s team ranking** for this game and your **streak**;
- **Share in the team space**: posts the result to the team feed;
- **Challenge a member** (solved, ranked games): creates a link to send to a colleague (see “Challenges”).

## Team

The **Team** button on the home screen opens the team space:

- **My name**: provided by your Orqea account (not editable here).
- **Day streaks**: your current streak and your best streak.
- **Season** and **Badges** (see below).
- **Today’s ranking**: for each of the ten games, the team’s results.
- **Team space**: the feed of shared results.
- **Challenges**: the challenges you sent and received, with their state (pending, won, lost, tie).
- **My Interlude account**: export your data (JSON), delete the account, sign out.

### Challenges

1. From the result screen of a solved game, click **Challenge a member** (the recipient is optional), then **Create the challenge**.
2. Send the link shown: the recipient plays **the same grid** and sees whether they **beat your score** (time, then moves). If they already played this puzzle today, their result is compared directly.
3. The verdict (won, lost, tie) is shown to the recipient, and the challenge is listed with its state in the Team space.

Games played in relaxed mode are not comparable: they cannot be used as a score to beat.

## Streaks, seasons and badges

- **Day streak**: the number of consecutive UTC days on which you solved at least one game (relaxed mode included). The streak stays alive if your last solved day is today or yesterday.
- **Season**: a UTC calendar month. The ranking resets every month; the screen shows the days left. For each game and each day, the team ranking earns points: **1st: 10 pts, 2nd: 7 pts, 3rd: 5 pts, any other player who solved it: 2 pts**, missed game: 0. Points add up over the month; relaxed games are not ranked and earn no points. Each point belongs to the puzzle’s day, not the day you played it.
- **Badges** (visible to team members, with your display name):
  - **7-day streak**: at least one game solved 7 days in a row;
  - **30-day streak**: same over 30 days;
  - **All of today’s games**: all 10 games solved on the same day;
  - **Team first**: first place in the daily ranking of a game solved by at least 2 team members (a relaxed result does not count).

  A badge you earn is announced on the result screen of the game that unlocked it.

## Privacy and your data

- **Orqea account required**: no guest mode, no local nickname. From your Orqea account, Interlude only receives your identifier, your display name and your team.
- **What the Interlude server keeps**: your results (time, moves, start times), your team feed messages, your challenges and the date of your consent. This data is used only for rankings, seasons, badges, streaks, the team feed, challenges and your agents’ progress. **No tracking, no advertising, no model training.**
- **In your browser**: the resume state of the game in progress, your solved days, your preferences (sound, theme, relaxed mode) and your language. The only cookie is a technical session cookie (`interlude_sid`, HttpOnly, 12 h). This local data is erased when you sign out or delete your account (the language is a simple display preference and is kept).
- **Retention**: until you delete your account, or 12 months without any activity (automatic deletion, provisional period).
- **Your rights**: from the **Team** screen, **export** your data (JSON file) or **delete** your account and all its data; you can withdraw your consent by deleting the account.
- The **Legal notice**, **Privacy** and **Terms of use** pages are linked at the bottom of every screen. They are in French, with an English summary, and their content is provisional.

## Troubleshooting

| Problem | What to do |
|---|---|
| “Interlude opens from Orqea” | Reopen Interlude from Orqea (the session has expired or the link is invalid). |
| “Today’s puzzle has changed” | UTC midnight passed while the tab stayed open: click “Load the new puzzle”. |
| A win does not appear in the ranking | The server checks every result by replaying your game and refuses impossible times; play normally. |
| Animations bother you | Turn on “reduce motion” in your system; Cadence switches to a fixed indicator. |
