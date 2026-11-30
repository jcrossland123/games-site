# Social videos

Scripts that make the daily TikTok / Facebook Reels videos. Not part of the website.

```
git clone --depth 1 https://github.com/jcrossland123/games-site /tmp/gs
bash /tmp/gs/social/setup.sh
python3 /tmp/gs/social/daily.py            # today (New York time)
python3 /tmp/gs/social/daily.py 2026-12-01 # a specific day
```

Schedule (one video a day): Mon/Fri Say What?, Tue/Sun Daily Dash, Wed/Sat Where in the World, Thu Rent Check.
From 2026-12-01, Say What?, Rent Check and Where in the World videos end on "Time's up! Comment your answer" and the next day's caption gives the answer. Daily Dash still shows its answers. Set GGG_REVEAL=1 for the old style.
Output goes to /tmp/ggg/out/<date>.mp4 plus a caption in <date>.txt.
Needs network access to github.com and upload.wikimedia.org.
