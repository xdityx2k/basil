"""Presses the recordings of other musicians: all equally loud, small enough for the web, with the name of who made them.

python tools/pressings.py <folder with free-music and freepd> client/public/music

The recordings are free for any use. free-music is github.com/amirxafz/free-music (HoliznaCC0, CC0) and freepd is github.com/0lhi/freepd,
a copy of freepd.com. Which song is on which record is in client/src/data/library.json, and this writes the length of each one there.
"""
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

LIBRARY = Path(__file__).parent.parent / 'client' / 'src' / 'data' / 'library.json'
LOUD = -16.7  # LUFS, as loud as the songs from tools/records.py
SOURCES = {
    'morning-coffee': 'free-music/music/lofi/morning-coffee',
    'something-in-the-air': 'free-music/music/lofi/something-in-the-air',
    'laundry-on-the-wire': 'free-music/music/lofi/laundry-on-the-wire',
    'waves': 'free-music/music/lofi/waves',
    'first-snow': 'free-music/music/lofi/first-snow',
    'snow-drift': 'free-music/music/lofi/snow-drift',
    '2-hour-delay': 'free-music/music/lofi/2-hour-delay',
    'winter-blues': 'free-music/music/sad/winter-blues',
    'a-little-shade': 'free-music/music/lofi/a-little-shade',
    'come-again': 'free-music/music/lofi/come-again',
    'pretty-little-lies': 'free-music/music/lofi/pretty-little-lies',
    'poor-but-happy': 'free-music/music/lofi/poor-but-happy',
    'champ-de-tournesol': 'freepd/Romance/Champ de tournesol',
    'la-citadelle': 'freepd/Romance/La Citadelle',
    'landras-dream': "freepd/Romance/Landra's Dream",
    'night-in-venice': 'freepd/Romance/Night in Venice',
    'red-hair-blue-sky': 'freepd/Zoned/Monplaisir - Relaxing Ukulele - 01 Red Hair, Blue Sky',
    'sincere-love': 'freepd/Zoned/Monplaisir - Relaxing Ukulele - 02 Sincere Love',
    'time-gap': 'freepd/Zoned/Monplaisir - Relaxing Ukulele - 03 Time Gap',
    'stay-quiet': 'freepd/Zoned/Monplaisir - Relaxing Ukulele - 05 Stay Quiet',
    'a-waltz-for-naseem': 'freepd/Miscellaneous/A Waltz For Naseem',
    'painting-room': 'freepd/Miscellaneous/Painting Room',
    'magic-in-the-garden': 'freepd/Scoring/Magic in the Garden',
    'the-celebrated-minuet': 'freepd/Miscellaneous/The Celebrated Minuet',
    'lovely-piano-song': 'freepd/Romance/Lovely Piano Song',
    'horizon-flare': 'freepd/Romance/Horizon Flare',
    'nostalgic-piano': 'freepd/Romance/Nostalgic Piano',
    'isolation-waltz': 'freepd/Romance/Isolation Waltz',
    'martini-sunset': 'freepd/Miscellaneous/Martini Sunset',
    'flutey-jazz': 'freepd/Miscellaneous/Flutey Jazz',
    'midnight-in-the-green-house': 'freepd/World/Midnight in the Green House',
    'relaxing-ballad': 'freepd/Upbeat/Relaxing Ballad',
    'infinite-wonder': 'freepd/Miscellaneous/Infinite Wonder',
    'romantic-inspiration': 'freepd/Romance/Romantic Inspiration',
    'shining-stars': 'freepd/Romance/Shining Stars',
    'chill-awash': 'freepd/Zoned/Chill Awash',
    'adding-the-sun': 'freepd/Miscellaneous/Adding the Sun',
    'study-and-relax': 'freepd/Miscellaneous/Study and Relax',
    'be-chillin': 'freepd/Upbeat/Be Chillin',
    'city-sunshine': 'freepd/Upbeat/City Sunshine',
}


def ffmpeg(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', *args], capture_output=True, text=True, check=True).stderr


def press(folder, out, song, by):
    source, made = f'{folder}/{SOURCES[song["id"]]}.mp3', f'{out}/{song["id"]}.mp3'
    # No silence before the first note, or after the last.
    trim = 'silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse'
    heard = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', ffmpeg('-i', source, '-af', f'{trim},ebur128', '-f', 'null', '-'))[-1])
    louder = f'{trim},volume={LOUD - heard:.2f}dB,alimiter=limit=0.89:level=false'
    tags = ['-map_metadata', '-1', '-metadata', f'title={song["name"]}', '-metadata', f'artist={song.get("by", by)}']
    ffmpeg('-i', source, '-vn', '-af', louder, '-ar', '44100', '-ac', '2', *tags, '-b:a', '96k', '-abr', '1', made)
    length = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', made], capture_output=True, text=True)
    song['seconds'] = round(float(length.stdout), 1)
    print(f'{song["id"]:30} {heard:6.1f} LUFS {song["seconds"]:6.1f} s', flush=True)


if __name__ == '__main__':
    folder, out = sys.argv[1:]
    library = json.loads(LIBRARY.read_text())
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(press, folder, out, song, r['by']) for r in library for song in r['songs'] if song['id'] in SOURCES]
        for job in jobs:
            job.result()
    LIBRARY.write_text(json.dumps(library, indent=2, ensure_ascii=False) + '\n')
