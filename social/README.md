# Social videos

Scripts that make the daily TikTok / Facebook Reels videos. Not part of the website.

```
git clone --depth 1 https://github.com/jcrossland123/games-site /tmp/gs
bash /tmp/gs/social/setup.sh
python3 /tmp/gs/social/daily.py            # today (New York time)
python3 /tmp/gs/social/daily.py 2026-12-01 # a specific day
```

Schedule: Mon/Thu Say What?, Tue/Fri Rent Check, Wed/Sat Where in the World, Sunday off.
Output goes to /tmp/ggg/out/<date>.mp4 plus a caption in <date>.txt.
Needs network access to github.com and upload.wikimedia.org.
