# Social videos

Scripts that make the daily TikTok / Facebook Reels videos. Not part of the website.

```
git clone --depth 1 https://github.com/jcrossland123/games-site /tmp/gs
bash /tmp/gs/social/setup.sh
python3 /tmp/gs/social/daily.py            # today (New York time)
python3 /tmp/gs/social/daily.py 2026-12-01 # a specific day
```

Schedule (one video a day): up to 2026-12-06, Mon/Fri Say What?, Tue/Sun Daily Dash, Wed/Sat Where in the World, Thu Rent Check.
From 2026-12-07, 2 videos a day (slot 1 ~8am, slot 2 ~5pm), cycling Say What? -> Daily Dash -> Where in the World -> Rent Check -> How Many? -> Which Came First? -> Hivemind, so each game gets 2 a week. Run `python3 social/daily.py YYYY-MM-DD 1` and `... 2`; output is /tmp/ggg/out/<date>-<slot>.mp4 + .txt. Change PER_DAY in daily.py to post more.
Hivemind and How Many? videos use a question from the previous day's game, so they never spoil today's.
From 2026-12-01, Say What?, Rent Check, Where in the World (and from 2026-12-07 Hivemind, How Many? and Which Came First?) videos end on "Time's up! Comment your answer" and the next post's caption gives the answer ("✅ Last post's answer"). Daily Dash still shows its answers. Set GGG_REVEAL=1 for the old style.
Output goes to /tmp/ggg/out/<date>.mp4 plus a caption in <date>.txt.

Weekly LONG video (60s+, to test TikTok's 1-minute monetization rule against the short ones): `python3 social/long.py YYYY-MM-DD` for each Wednesday from 2026-12-09. It posts in the evening as an extra post and rotates Which Came First? (8 matchups) -> How Many? (6 questions) -> Daily Dash (10 questions). Answers are shown after each round.
Needs network access to github.com and upload.wikimedia.org.
