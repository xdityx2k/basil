# Plays and records the music for the record player. Every note is made here, so the songs are ours. Run it with: npm run make:music
#
# A song is a circle: whatever still rings at the end is added to its beginning. That is why it can go round for hours without a seam.
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, lfilter, sosfilt

RATE = 44_100
BARS = 16
# The file runs on past the end of the circle, so the page can pick a loop that no encoder has touched.
OVERLAP = 1.2
OUT = Path(__file__).parent.parent / 'client' / 'public' / 'music'


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def filtered(x, kind, cut, order=2):
    return sosfilt(butter(order, cut, kind, fs=RATE, output='sos'), x)


def softly(x, start=0.004, end=0.02):
    """Nothing may begin or stop at once: that is a click."""
    a, b = int(start * RATE), int(end * RATE)
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


# --- instruments: each gives one note --------------------------------------------------------------------------------------------------


def electric_piano(note, long, loud, rng):
    t, f = clock(min(long + 1.6, 5)), hz(note)
    body = np.sin(2 * np.pi * f * t + (1.1 + 1.3 * loud) * np.exp(-t * 3.2) * np.sin(2 * np.pi * f * t))
    tine = np.sin(2 * np.pi * f * 7.02 * t) * np.exp(-t * 16) * 0.10 * loud
    x = (body + tine) * np.exp(-t * (0.7 + f / 900)) * np.where(t > long, np.exp(-(t - long) * 5), 1)
    return softly(x, 0.005) * loud


def felt_piano(note, long, loud, rng):
    t, f = clock(min(long + 2.2, 6)), hz(note)
    x = np.zeros_like(t)
    for k in range(1, 9):
        partial = f * k * np.sqrt(1 + 0.0004 * k * k)
        if partial < 5000:
            x += np.sin(2 * np.pi * partial * t + rng.random() * 6) * np.exp(-t * (0.55 + 0.42 * k + f / 700)) / k ** (2.1 - 0.5 * loud)
    # The hammer, wrapped in felt.
    knock = filtered(rng.normal(0, 1, len(t)), 'lowpass', 500) * np.exp(-t * 60) * 0.35
    return softly((x + knock) * np.where(t > long, np.exp(-(t - long) * 3.4), 1), 0.007) * loud * 0.8


def guitar(note, long, loud, rng):
    t, f = clock(2.6), hz(note)
    n = RATE / f
    whole = int(n)
    pluck = np.zeros(len(t))
    pluck[:whole] = filtered(rng.uniform(-1, 1, whole + 400), 'lowpass', 2200 + 1800 * loud)[400:]
    a = np.zeros(whole + 2)
    a[0], a[whole], a[whole + 1] = 1, -0.996 * (1 - (n - whole)) * 1.0, -0.996 * (n - whole)
    x = filtered(lfilter([1], a, pluck), 'lowpass', 3000)
    return softly(x * np.exp(-t * 1.1) * np.where(t > long, np.exp(-(t - long) * 6), 1), 0.003) * loud * 0.9


def vibraphone(note, long, loud, rng):
    t, f = clock(3.2), hz(note)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 1.3) + 0.22 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t * 7)
    return softly(x * (1 + 0.16 * np.sin(2 * np.pi * 5.2 * t)), 0.004) * loud


def kalimba(note, long, loud, rng):
    t, f = clock(1.8), hz(note)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 3.4) + 0.3 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 22)
    return softly(x, 0.003) * loud


def pad(note, long, loud, rng):
    t, f = clock(long + 1.2), hz(note)
    x = sum(np.sin(2 * np.pi * f * k * (1 + d) * t + rng.random() * 6) / k**1.7 for k in range(1, 7) for d in (-0.0022, 0.0019))
    return softly(filtered(x, 'lowpass', 900), min(1.1, long / 2), 1.1) * loud * 0.3


def bass(note, long, loud, rng):
    t, f = clock(long + 0.12), hz(note)
    glide = f * (1 - 0.03 * np.exp(-t * 40))
    x = np.sin(2 * np.pi * np.cumsum(glide) / RATE)
    x = np.tanh(1.5 * x + 0.35 * np.sin(4 * np.pi * np.cumsum(glide) / RATE)) * np.exp(-t * 0.9)
    return softly(filtered(x, 'lowpass', 420), 0.008, 0.1) * loud


def kick(loud, rng):
    t = clock(0.42)
    x = np.sin(2 * np.pi * np.cumsum(46 + 86 * np.exp(-t * 34)) / RATE)
    return softly(np.tanh(1.6 * x) * np.exp(-t * 9.5), 0.002, 0.08) * loud


def snare(loud, rng):
    t = clock(0.32)
    noise = filtered(filtered(rng.normal(0, 1, len(t)), 'highpass', 900), 'lowpass', 5200)
    x = noise * np.exp(-t * 19) * 0.42 + np.sin(2 * np.pi * 186 * t) * np.exp(-t * 26) * 0.5
    return softly(x, 0.0025, 0.08) * loud


def rim(loud, rng):
    t = clock(0.12)
    return softly((np.sin(2 * np.pi * 820 * t) + 0.5 * np.sin(2 * np.pi * 1730 * t)) * np.exp(-t * 60), 0.002) * loud * 0.7


def hat(loud, rng, long=0.05):
    t = clock(0.22)
    noise = filtered(filtered(rng.normal(0, 1, len(t)), 'highpass', 6200, 4), 'lowpass', 11000)
    return softly(noise * np.exp(-t / long), 0.0018, 0.06) * loud


def brush(loud, rng):
    t = clock(0.5)
    noise = filtered(filtered(rng.normal(0, 1, len(t)), 'highpass', 1800), 'lowpass', 6500)
    return softly(noise * np.sin(np.pi * np.clip(t / 0.34, 0, 1)) ** 2, 0.05, 0.1) * loud * 0.6


# --- the tape ------------------------------------------------------------------------------------------------------------------------


class Tape:
    """Four tracks on a circle of tape."""

    def __init__(self, seconds, rng):
        self.n, self.rng = int(seconds * RATE), rng
        self.tracks = {k: np.zeros((self.n, 2)) for k in ('keys', 'lead', 'bass', 'drums')}

    def add(self, track, sound, at, pan=0.0):
        where = (int(at * RATE) + np.arange(len(sound))) % self.n
        angle = (pan + 1) * np.pi / 4
        for side, much in enumerate((np.cos(angle), np.sin(angle))):
            np.add.at(self.tracks[track][:, side], where, sound * much * 1.414)

    def round(self, x, response):
        """A filter or a room, applied round the circle, so it has no beginning either."""
        size = self.n
        return np.fft.irfft(np.fft.rfft(x, axis=0) * response, size, axis=0)

    def tone(self, x, low=0, high=20000, steep=2):
        f = np.fft.rfftfreq(self.n, 1 / RATE)[:, None]
        response = 1 / np.sqrt(1 + (f / high) ** (2 * steep))
        if low:
            response = response * (f / low) ** steep / np.sqrt(1 + (f / low) ** (2 * steep))
        return self.round(x, response)

    def room(self, x, seconds, bright=3200):
        t = clock(seconds)
        tail = np.zeros((self.n, 2))
        for side in (0, 1):
            tail[: len(t), side] = filtered(self.rng.normal(0, 1, len(t)), 'lowpass', bright) * np.exp(-t * 6.2 / seconds) * np.clip(t / 0.02, 0, 1)
        tail /= np.sqrt((tail**2).sum(0))
        return self.round(x, np.fft.rfft(tail, axis=0))

    def mix(self, kicks, wet, dark, duck):
        t = self.tracks
        # Everything steps back a little for each kick.
        dip = np.ones(self.n)
        shape = 1 - duck * np.exp(-clock(0.34) * 11) * np.clip(clock(0.34) / 0.006, 0, 1)
        for at in kicks:
            dip[(int(at * RATE) + np.arange(len(shape))) % self.n] = shape
        music = (t['keys'] + t['lead']) * dip[:, None]
        music = self.tone(music, 110, dark) + self.room(self.tone(music, 220), 1.7) * wet
        low = self.tone(t['bass'], 32, 500) * dip[:, None]
        drums = self.tone(t['drums'], 34, 8200) + self.room(self.tone(t['drums'], 300), 0.5) * 0.10
        x = music + low + drums
        # Tape: it wavers a little, rounds off the peaks and has no very high tones.
        cycles = round(self.n / RATE * 0.55), round(self.n / RATE * 5.1)
        a = np.arange(self.n) * 2 * np.pi / self.n
        shift = 34 * np.sin(cycles[0] * a) + 1.6 * np.sin(cycles[1] * a)
        at = np.arange(self.n) + shift
        whole = np.floor(at).astype(int)
        part = (at - whole)[:, None]
        x = x[whole % self.n] * (1 - part) + x[(whole + 1) % self.n] * part
        x /= np.sqrt((x**2).mean())
        x = np.tanh(x * 0.30) / 0.30
        x = self.tone(x, 30, 9500, 3)
        x *= 0.115 / np.sqrt((x**2).mean())
        return np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + 0.3 * np.tanh((np.abs(x) - 0.6) / 0.3)), x)


# --- songs ----------------------------------------------------------------------------------------------------------------------------
# A chord is its bass note and the notes above it. Four chords go round, four times.

SONGS = dict(
    sunday=dict(
        bpm=74, swing=0.60, keys=electric_piano, lead=guitar, beat='lazy', seed=3,
        chords=[(38, 53, 57, 60, 64), (43, 53, 57, 59, 64), (36, 52, 55, 59, 62), (33, 49, 55, 58, 64)], scale=[62, 64, 67, 69, 72, 74, 76],
    ),
    chai=dict(
        bpm=82, swing=0.62, keys=electric_piano, lead=kalimba, beat='bounce', seed=11,
        chords=[(44, 55, 60, 63, 67), (43, 53, 58, 62, 65), (36, 51, 55, 58, 62), (46, 56, 60, 62, 67)], scale=[72, 75, 77, 79, 82, 84, 87],
    ),
    rooftop=dict(
        bpm=88, swing=0.58, keys=electric_piano, lead=vibraphone, beat='head', seed=5,
        chords=[(39, 55, 58, 62, 65), (38, 54, 60, 63, 65), (43, 53, 58, 62, 69), (41, 53, 57, 60, 67)], scale=[67, 70, 72, 74, 77, 79, 82],
    ),
    keys=dict(
        bpm=66, swing=0.54, keys=felt_piano, lead=felt_piano, beat='brushes', seed=8,
        chords=[(41, 57, 60, 64, 67), (40, 55, 59, 62, 67), (38, 53, 57, 60, 64), (36, 52, 55, 59, 62)], scale=[69, 72, 74, 76, 79, 81, 84],
    ),
    monsoon=dict(
        bpm=70, swing=0.57, keys=guitar, lead=electric_piano, beat='half', seed=14, pad=True,
        chords=[(45, 55, 59, 60, 64), (41, 57, 60, 64, 67), (36, 52, 55, 59, 64), (43, 55, 59, 62, 69)], scale=[69, 71, 72, 76, 79, 81, 83],
    ),
    nightbus=dict(
        bpm=76, swing=0.60, keys=electric_piano, lead=vibraphone, beat='lazy', seed=21, pad=True,
        chords=[(42, 57, 61, 64, 68), (38, 54, 57, 61, 64), (47, 57, 61, 62, 66), (37, 53, 59, 61, 64)], scale=[66, 68, 69, 73, 76, 78, 80],
    ),
    planes=dict(
        bpm=92, swing=0.60, keys=guitar, lead=kalimba, beat='bounce', seed=30,
        chords=[(36, 55, 59, 62, 64), (45, 55, 60, 64, 71), (41, 57, 60, 64, 67), (43, 57, 59, 62, 64)], scale=[72, 74, 76, 79, 81, 84, 86],
    ),
    bluehour=dict(
        bpm=62, swing=0.55, keys=felt_piano, lead=vibraphone, beat='half', seed=42, pad=True,
        chords=[(46, 57, 60, 62, 65), (43, 58, 62, 65, 69), (39, 55, 58, 62, 65), (41, 55, 58, 60, 65)], scale=[70, 72, 74, 77, 79, 82, 84],
    ),
)  # fmt: skip

# Where the drums fall in a bar, in beats. The last number is how hard.
BEATS = dict(
    lazy=dict(kick=[(0, 1), (1.75, 0.5), (2.5, 0.85)], snare=[(1, 0.9), (3, 0.95)], hat=8),
    bounce=dict(kick=[(0, 1), (0.75, 0.55), (2.5, 0.9)], snare=[(1, 0.85), (3, 0.9)], hat=8, rim=[(3.75, 0.4)]),
    head=dict(kick=[(0, 1), (1.5, 0.6), (2, 0.8), (3.75, 0.45)], snare=[(1, 0.95), (3, 1)], hat=8),
    half=dict(kick=[(0, 1), (2.75, 0.5)], snare=[(2, 0.8)], hat=4, rim=[(3.5, 0.35)]),
    brushes=dict(kick=[(0, 0.5), (2.5, 0.35)], snare=[], hat=0, brush=[(0.95, 0.5), (1.95, 0.35), (2.95, 0.5), (3.95, 0.3)]),
)


def play(song):
    rng = np.random.default_rng(song['seed'])
    beat = 60 / song['bpm']
    tape = Tape(BARS * 4 * beat, rng)

    def when(bar, b, loose=0.006):
        """Off the beat a little late, which is the swing, and never exactly on time."""
        whole, part = divmod(b, 0.5)
        late = (song['swing'] - 0.5) * 0.5 if round(whole) % 2 else 0
        return max(0, ((bar * 4) + b + late) * beat + rng.normal(0, loose))

    kicks = []
    motif = [(b, rng.integers(0, 7)) for b in (0.5, 1, 1.5, 2.5, 3, 3.5) if rng.random() < 0.62]
    answer = [(b, rng.integers(0, 7)) for b in (0, 0.5, 1.5, 2, 3) if rng.random() < 0.6]
    drums = BEATS[song['beat']]
    for bar in range(BARS):
        part = bar // 4  # A quiet start, two full rounds, and one where the beat rests.
        root, *upper = song['chords'][bar % 4]
        # Keys: a chord, and a softer push before the third beat.
        for b, loud, long in ((0, 0.62, 1.9), (2.5, 0.36, 1.2)) if song['keys'] is not guitar else ((0, 0.6, 2),):
            for i, n in enumerate(upper):
                sound = song['keys'](n, long * beat, loud * rng.uniform(0.85, 1.05), rng)
                tape.add('keys', sound, when(bar, b) + i * 0.012 * (1 + (b == 0)), (i - 1.5) * 0.22)
        if song['keys'] is guitar:
            for i, b in enumerate((1, 1.5, 2, 2.5, 3, 3.5)):
                if rng.random() < 0.8:
                    tape.add('keys', guitar(upper[[1, 3, 2, 0, 3, 1][i]], beat, rng.uniform(0.3, 0.5), rng), when(bar, b), rng.uniform(-0.4, 0.4))
        if song.get('pad'):
            for i, n in enumerate(upper):
                tape.add('keys', pad(n, 4 * beat, 0.34, rng), bar * 4 * beat, (i - 1.5) * 0.5)
        # Bass: the root, and a way to the next one.
        following = song['chords'][(bar + 1) % 4][0]
        if part:
            for b, n, long, loud in ((0, root, 1.4, 0.95), (2.5, root + (7 if root < 43 else 0), 0.8, 0.7), (3.5, following + (1 if following < root else -1), 0.45, 0.45)):
                if b != 3.5 or rng.random() < 0.6:
                    tape.add('bass', bass(n, long * beat, loud * 0.62, rng), when(bar, b, 0.003))
        else:
            tape.add('bass', bass(root, 3 * beat, 0.5, rng), when(bar, 0, 0.003))
        # The melody says something, says it again, and then answers.
        line = {0: [], 1: motif if bar % 2 == 0 else answer[:2], 2: motif if bar % 4 != 3 else answer, 3: answer if bar % 2 else motif[:2]}[part]
        for b, step in line:
            n = song['scale'][step]
            tape.add('lead', song['lead'](n, 1.2 * beat, rng.uniform(0.26, 0.42), rng), when(bar, b, 0.012), rng.uniform(-0.3, 0.3))
        # Drums
        resting = part == 3 and bar % 4 < 2
        if part == 0 and bar < 2:
            continue
        for b, loud in [] if resting else drums['kick']:
            at = when(bar, b, 0.002)
            kicks.append(at)
            tape.add('drums', kick(loud * 0.72, rng), at)
        for b, loud in [] if resting else drums['snare']:
            tape.add('drums', snare(loud * 0.5, rng), when(bar, b) + 0.012, 0.05)
        for b, loud in drums.get('rim', []):
            tape.add('drums', rim(loud * 0.4, rng), when(bar, b), -0.3)
        for b, loud in drums.get('brush', []):
            tape.add('drums', brush(loud * 0.5, rng), when(bar, b), 0.2)
        for i in range(drums['hat']):
            b = i * 4 / drums['hat']
            tape.add('drums', hat((0.11 if i % 2 == 0 else 0.065) * rng.uniform(0.7, 1.1), rng, 0.05 if i != 7 else 0.09), when(bar, b), 0.25)
    return tape.mix(kicks, wet=0.30 if song['keys'] is not felt_piano else 0.42, dark=5200, duck=0.22)


def save(name, x):
    ring = np.concatenate([x, x[: int(OVERLAP * RATE)]])
    OUT.mkdir(parents=True, exist_ok=True)
    command = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-']
    subprocess.run([*command, '-c:a', 'libmp3lame', '-q:a', '5', str(OUT / f'{name}.mp3')], input=ring.astype(np.float32).tobytes(), check=True)
    print(name, round(len(x) / RATE, 4), 'seconds', flush=True)


if __name__ == '__main__':
    for name in sys.argv[1:] or SONGS:
        save(name, play(SONGS[name]))
