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
