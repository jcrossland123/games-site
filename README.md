# Games site

A plain HTML/CSS/JS site, with no build step and no database.

| Path | What it is |
|---|---|
| `index.html` | Homepage listing all games |
| `about.html` | About, privacy and removal-request page |
| `shared/site.js` | **Site settings** (studio name, domain, email, launch date, game list) plus shared helpers |
| `shared/site.css` | Shared look |
| `hivemind/` | The Hivemind game |
| `data/hivemind/questions.json` | Hivemind questions (edited via the admin page) |
| `admin/` | Admin page for adding questions (Decap CMS) |
| `netlify.toml` | Hosting settings |

## Adding a new game later
1. Create a folder, e.g. `where-in-the-world/`, with its own `index.html`.
2. Include `../shared/site.css` and `../shared/site.js` to get the shared look, streaks, sharing and countdown.
3. Set the game's `status` to `"live"` in `shared/site.js`.

## How the Hivemind daily schedule works
- Daily puzzle #1 is on `launchDate` (in `shared/site.js`). Each day uses the next 5 approved "daily" questions, top to bottom.
- Endless mode uses "practice" questions plus dailies from past days, so it never spoils upcoming puzzles.
- If you run out of daily questions it loops back to the start, so keep adding at the bottom (5 per day).

## Daily Dash and its leaderboard
- Game: `daily-dash/`. Questions: `data/daily-dash/questions.json` (also editable on the admin page). Each day uses the next 30 approved questions.
- Leaderboard: `functions/api/dash.js` runs on Cloudflare Pages Functions and stores scores in a Cloudflare D1 database.
  In Cloudflare: Pages project → Settings → Bindings → add a **D1 database** binding named `DB`. The table is created automatically.
- Scores are re-checked on the server against the real answers; nicknames are filtered; one score per player per day.

## How Many?
- Game: `how-many/`. Questions: `data/how-many/questions.json` (also editable on the admin page).
- Each day uses the next 5 approved questions, top to bottom, starting 2026-11-30. Add new ones at the bottom.
- Scoring: up to 100 points a question. Within 2% = 100, 2× off = 50, 4× off or worse = 0.

## Which Came First?
- Game: `which-came-first/`. Items: `data/which-came-first/items.json` (also editable on the admin page).
- 10 matchups a day, starting 2026-11-30. The game pairs items automatically (seeded by the day), so items can be added anywhere and content doesn't "run out". More items = more variety.
- Pairs are kept close enough in time to be a real puzzle, and approximate (circa) dates get extra room so the answer is never in doubt.
