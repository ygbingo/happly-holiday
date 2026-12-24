"""Render the 1888 Bemis edition of Jingle Bells. Requires NumPy and FFmpeg."""

from pathlib import Path
import subprocess

import numpy as np


# J. Pierpont, arr. G. W. Bemis. O. Ditson & Co., 1888, p. 109 (public domain).
# https://files.hawaii.gov/dags/archives/M93/M93-17-135_o.pdf#page=112
# First verse and chorus. Each step is a sixteenth note; '-' holds and '.' rests.
# Upper-case letters denote octave 4, lower-case octave 5. F is sharp throughout.
verse = [
    "D-B-A-G-D---..DD", "D-B-A-G-E---....",
    "E-c-B-A-F---....", "d-d-c-A-B---G-..",
    "D-B-A-G-D---....", "D-B-A-G-E---..E-",
    "E-c-B-A-d-d-d-d-", "e-d-c-A-G-----..",
]
chorus = ["B-B-B---B-B-B---", "B-d-G--AB-----..", "c-c-c--cc-B-B-BB"]
voice = verse + chorus + ["B-A-A-G-A-d-----"] + chorus + ["d-d-c-A-G-----.."]

# Guitar pitches use sounding octaves 2, 3 and 4 (an octave below the staff).
# Each cell is an eighth note. The bass voice can sustain under the chords.
g = ["G2", "G3B3G4", "G3B3G4", "G3B3G4"]
g_run = ["G2", "D4B4", "C4A4", "B3G4"]
c = ["C3", "G3C4E4", "G3C4E4", "G3C4E4"]
am = ["A2", "A3C4E4", "A3C4E4", "A3C4E4"]
d7 = ["D3", "A3C4F4", "A3C4F4", "A3C4F4"]
a7 = ["A2", "A3#4G4", "A3#4G4", "A3#4G4"]  # # is C sharp
guitar = [
    g_run + g, g_run + c, am + d7, d7 + g,
    g_run + g, g_run + c, am + d7, d7 + g,
    g + g, g + g, c + g, a7 + ["D3D4F4", "C4E4", "B3D4", "A3C4"],
    g + g, g + g, c + g, d7 + g[:3] + [""],
]

RATE = 44100
BEAT = 60 / 98
FRAMES = round(len(voice) * 4 * BEAT * RATE)
SEMITONES = {"C": 0, "#": 1, "D": 2, "E": 4, "F": 6, "G": 7, "A": 9, "B": 11}
rng = np.random.default_rng(1888)
mix = np.zeros((FRAMES, 2))


def play(name, start, duration, strength, bell=False, chorus=False):
    note, octave = name
    key = 12 * (int(octave) + 1) + SEMITONES[note]
    hz = 440 * 2 ** ((key - 69) / 12)
    t = np.arange(round((duration + 1.5) * RATE)) / RATE
    phase = 2 * np.pi * hz * t
    if bell:
        # Tuned tine, with more of the glassy upper modes in the chorus.
        modes = [(1, 1, .55), (2.002, .29, .27), (3, .06, .15),
                 (4.09, .15, .085), (5.42, .22 if chorus else .11, .16),
                 (8.22, .09, .069), (11.64, .09, .034)]
        p = sum(level * np.sin(phase * freq) * np.exp(-t / tau)
                for freq, level, tau in modes)
        p *= (1 - np.exp(-t / .002)) * np.exp(-np.maximum(t - duration, 0) / .24)
        pan = (key - 68) * .021 + .08
    else:
        # Plucked string, damped when the next note starts.
        p = np.zeros_like(t)
        position = rng.uniform(.15, .21)
        for n in range(1, 18):
            level = np.sin(n * np.pi * position) / n ** 1.55
            p += level * np.sin(phase * n * (1 + .00003 * n * n)) * np.exp(-t * (2.4 + n))
        p *= (1 - np.exp(-t / .003)) * np.exp(-np.maximum(t - duration, 0) / .055)
        pan = np.clip((key - 57) * .024, -.36, .34) - .08
    event = p[:, None] * strength * rng.uniform(.95, 1.04) * np.sqrt([1 - pan, 1 + pan])
    # Wrap the decay across the loop seam.
    pos = round(start * RATE) % FRAMES
    count = min(FRAMES - pos, len(p))
    mix[pos:pos + count] += event[:count]
    mix[:len(p) - count] += event[count:]


def render():
    assert len(voice) == len(guitar)
    for bar, (line, chords) in enumerate(zip(voice, guitar)):
        assert len(line) == 16 and len(chords) == 8
        for i, note in enumerate(line):
            if note in "-.":
                continue
            rest = line[i+1:]
            length = 1 + len(rest) - len(rest.lstrip("-"))
            t = (4 * bar + i / 4) * BEAT
            pitch = note.upper() + ("5" if note.islower() else "4")
            level = [1, .75, .86, .79, .94, .75, .86, .79][i % 8]
            play(pitch, t, length * BEAT / 4, level, bell=True, chorus=bar >= 8)

        for i, chord in enumerate(chords):
            for j in range(0, len(chord), 2):
                t = (4 * bar + i / 2) * BEAT + .003 * j
                bass = i % 4 == 0 and j == 0
                length = 1 if bass else .5
                if bass and i == 0 and bar in (0, 1, 4, 5):
                    length = .5
                if bass and i == 4 and bar == 11:
                    length = 2
                play(chord[j:j+2], t, length * BEAT, 1.12 if bass else .37)

    # Circular convolution preserves the room tail at the loop point.
    mono = np.fft.rfft(mix.mean(axis=1))
    for channel in mix.T:
        t = np.arange(2 * RATE) / RATE
        impulse = rng.normal(size=len(t)) * np.exp(-t * 4) * np.clip((t - .03) * 40, 0, 1)
        impulse = np.convolve(impulse, np.hanning(19), "same")
        impulse *= .42 / np.linalg.norm(impulse)
        channel += np.fft.irfft(mono * np.fft.rfft(impulse, FRAMES), FRAMES)
    mix[:] *= .44 / np.abs(mix).max()
    target = Path(__file__).resolve().parents[2] / "public/audio/jingle-bells.mp3"
    target.parent.mkdir(exist_ok=True, parents=True)
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE),
        "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-q:a", "4",
        "-metadata", "title=Jingle Bells", "-metadata", "composer=J. Pierpont",
        "-metadata", "comment=G. W. Bemis, O. Ditson & Co., 1888, p. 109", str(target),
    ], input=mix.astype("<f4").tobytes(), check=True)


if __name__ == "__main__":
    render()
