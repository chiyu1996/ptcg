"""Original 120 BPM shop theme and Foley. All sounds are synthesized here at 48 kHz."""
from pathlib import Path
import wave

import numpy as np

SR = 48_000
LENGTH = 40
OUT = Path(__file__).resolve().parents[2] / ".cache/trailer/evidence/mix.wav"
TAU = 2 * np.pi
rng = np.random.default_rng(92647)
music, fx, room = np.zeros((3, SR * LENGTH, 2))


def times(length):
    return np.arange(round(length * SR)) / SR


def pitch(note):
    return 440 * 2 ** ((note - 69) / 12)


def env(t, attack=.003, release=.025):
    return np.minimum(t / attack, 1) * np.minimum((len(t) / SR - t) / release, 1)


def bandpass(y, lo, hi):
    f = np.fft.rfftfreq(len(y), 1 / SR)
    gain = 1 / np.sqrt((1 + (lo / np.maximum(1, f))**4) * (1 + (f / hi)**6))
    gain[0] = 0
    return np.fft.irfft(np.fft.rfft(y) * gain, n=len(y))


def noise(t, lo, hi):
    y = bandpass(rng.standard_normal(len(t)), lo, hi)
    return y / np.std(y)


def put(at, y, volume, pan=0, send=.1, bus=music):
    start = round(at * SR)
    y = y[:len(bus) - start] * volume
    end = start + len(y)
    for channel, gain in enumerate((np.sqrt(.5 - pan / 2), np.sqrt(.5 + pan / 2))):
        bus[start:end, channel] += y * gain
        if send:
            room[start:end, channel] += y * gain * send


def glide(at, f1, f2, length, volume, pan=0, send=.14, decay=1.5, bus=fx):
    t = times(length)
    phase = TAU * (f1 * t + (f2 - f1) * t**2 / (2 * length))
    put(at, np.sin(phase) * env(t, .002, min(length / 3, .04)) *
        np.exp(-decay * t / length), volume, pan, send, bus)


def key(at, note, length, volume, pan=0, voice="keys", bus=music):
    """A soft FM electric piano, triangle/pulse soloist, mallet and picked bass."""
    t = times(length)
    p = TAU * pitch(note) * t
    if voice == "keys":
        y = np.sin(p + .82 * np.sin(2 * p) * np.exp(-14 * t)) + .18 * np.sin(2.005 * p)
        y *= (.72 * np.exp(-2.7 * t) + .28) * env(t, .006, min(length / 3, .09))
    elif voice == "lead":
        p += .12 * np.sin(34 * t) * np.minimum(t * 4, 1) + .8 * np.exp(-130 * t)
        y = np.sin(p) + .29 * np.sin(2 * p) + .13 * np.sin(3 * p) - .09 * np.sin(5 * p)
        y *= (.66 + .34 * np.exp(-15 * t)) * env(t, .009, .028)
        put(at + .375, y, volume * .18, -.56, .2, bus)
        put(at + .625, y, volume * .085, .58, .2, bus)
    elif voice == "bell":
        y = np.sin(p) + .3 * np.sin(2.004 * p) + .15 * np.sin(3.02 * p) * np.exp(-13 * t)
        y *= np.exp(-4.4 * t / length) * env(t, .002)
    else:
        p += 1.2 * (1 - np.exp(-95 * t))
        y = np.sin(p) + (.42 * np.sin(p * 2) + .24 * np.sin(p * 3) +
                         .16 * np.sin(p * 4)) * np.exp(-6 * t)
        y *= np.exp(-1.5 * t) * env(t, .004)
    put(at, y, volume, pan, .025 if voice == "bass" else .23, bus)


def hit(at, length, lo, hi, volume, pan=0, bus=fx, send=.12):
    t = times(length)
    y = noise(t, lo, hi) * np.exp(-4.7 * t / length) * env(t, .0007, min(.01, length / 3))
    put(at, y, volume, pan, send, bus)


def kick(at, gain=1):
    t = times(.31)
    p = TAU * (53 * t + 2.9 * (1 - np.exp(-48 * t)))
    put(at, (np.sin(p) + .18 * np.sin(2 * p)) * np.exp(-12 * t) * env(t, .001),
        .64 * gain, send=.015)
    hit(at, .031, 700, 3100, .062 * gain, bus=music)


def snare(at, gain=1):
    glide(at, 212, 150, .14, .25 * gain, decay=3, bus=music)
    hit(at, .19, 980, 7400, .13 * gain, bus=music, send=.29)
    for i in range(3):
        hit(at + i * .009, .057, 880, 2400, .077 * gain, (i - 1) * .4, music)


def groove(at, bar):
    for beat in ([0, .75, 1, 1.625] if bar % 2 == 0 else [0, .375, 1, 1.375]):
        kick(at + beat, 1 if beat % 1 == 0 else .71)
    for beat in [.508, 1.508]:
        snare(at + beat)
    snare(at + (1.772 if bar % 2 else .9), .29)
    for i in range(16):
        if i % 4 == 1:
            continue
        length = .19 if i in [6, 14] else .069
        hit(at + .125 * i + (i % 2) * .014, length, 5100, 12200,
            [.039, 0, .056, .024][i % 4] * rng.uniform(.82, 1.06), (-1)**i * .36, music)


# Chord voicings leave the fundamental to the syncopated bass.
F = (41, [57, 60, 64, 67])
G = (43, [55, 59, 64, 69])
Em = (40, [55, 59, 62, 66])
Am = (45, [55, 59, 60, 64])
E7 = (40, [56, 59, 62, 64])


def vamp(at, chord, bar):
    root, notes = chord
    groove(at, bar)
    for beat, length, gain in [(0, .44, .11), (.637, .17, .087), (1.25, .27, .105),
                               (1.769, .16, .074)]:
        for i, note in enumerate(notes):
            key(at + beat + .006 * i, note, length, gain, (i - 1.5) * .39)
    pickup = 11 if chord == F else 7 if bar % 2 else 10
    for beat, n, length in [(0, 0, .34), (.39, 12, .11), (.75, 7, .18), (1, 0, .22),
                            (1.27, 12, .16), (1.645, pickup, .25)]:
        key(at + beat, root + n, length, .35 if n == 0 else .265, voice="bass")


def phrase(at, notes):
    # Positions and lengths in sixteenth notes, slightly swung.
    for pos, note, dur in notes:
        key(at + pos / 8 + .014 * (pos % 2), note, dur / 8 - .016, .162, .1, "lead")


def theme():
    for bar, chord in enumerate([F, G, Em, Am, F, G, Em, Am]):
        vamp(3 + bar * 2, chord, bar)
    hook = [(0, 76, 3), (3, 72, 2), (6, 69, 2), (8, 67, 3), (11, 69, 2), (14, 72, 2)]
    phrase(3, hook)
    phrase(5, [(0, 74, 3), (3, 76, 1), (4, 74, 3), (8, 71, 2), (10, 67, 3)])
    phrase(7, [(4, 67, 2), (6, 71, 1), (7, 74, 3), (11, 71, 3)])
    phrase(9, [(0, 72, 5), (6, 69, 3), (10, 64, 2), (12, 67, 2), (14, 69, 2)])
    phrase(11, hook)
    phrase(13, [(0, 74, 3), (4, 71, 3), (7, 74, 1), (8, 79, 4), (13, 76, 2)])
    phrase(15, [(0, 78, 3), (3, 74, 2), (6, 71, 3), (10, 74, 3), (14, 67, 2)])
    phrase(17, [(0, 69, 4), (5, 72, 2), (7, 76, 3), (12, 72, 2), (14, 69, 2)])


def heartbeat(at, level):
    for offset, factor in [(0, 1), (.167, .64)]:
        glide(at + offset, 90, 43, .22, .57 * factor * level, send=.21, decay=2.7)
        hit(at + offset, .14, 85, 270, .09 * factor * level)


def sweep(at, length, volume, pan=0):
    t = times(length)
    y = noise(t, 350, 3200) * np.sin(.5 * np.pi * t / length)**3 * env(t, .02, .04)
    put(at, y, volume, pan, .27, fx)


def tension():
    for at in (.04, .92, 1.69, 2.32):
        heartbeat(at, 1)
    for at, length, notes in [(0, 2.93, [40, 47, 53, 56]), (19, 4, [45, 52, 59, 60]),
                              (23, 2.07, [41, 48, 56, 60]), (25, 2.61, [40, 47, 53, 56])]:
        t = times(length)
        for i, n in enumerate(notes):
            p = TAU * pitch(n) * t
            y = np.sin(p) + .46 * np.sin(1.004 * p) + .13 * np.sin(2 * p)
            put(at, y * env(t, .28, .19) * (.67 - .27 * np.cos(4 * np.pi * t)),
                .106, (i - 1.5) * .29, .35)
    key(.18, 76, 2.4, .16, -.2, "bell")
    key(1.68, 77, 1.3, .105, .25, "bell")
    sweep(1.94, 1.06, .105)
    for i in range(17):
        at = 19 + i * .5
        hit(at, .042, 1900, 5400, .068, (-1)**i * .32)
        glide(at, 1050 if i % 2 else 810, 660, .043, .079, (-1)**i * .32, decay=3)
        if i % 2 == 0 or i > 11:
            heartbeat(at, .81)
        root = 45 if i < 8 else 41 if i < 12 else 40
        for j in range(1 if i < 8 else 2 if i < 12 else 4):
            n = [0, 12, 7, 12][(i + j) % 4]
            key(at + j * .125, root + n, .139, .176, voice="bass")
    for at, n in [(19, 76), (19.75, 72), (20.5, 71), (21, 69), (22, 64),
                  (23, 72), (23.75, 68), (24.5, 65), (25, 64), (26, 68), (26.5, 71)]:
        key(at, n, .94, .154, -.22, "bell")
    sweep(25.7, 1.83, .114)
    for i in range(12):
        snare(26 + .125 * i, .1 + .035 * i)


def sparkle(at, notes, volume=.18, spacing=.063):
    for i, n in enumerate(notes):
        key(at + i * spacing, n, .94, volume * .93**i, -.42 + .84 * i / len(notes),
            "bell", fx)


def card(at, index):
    side = (-1)**index
    sweep(at - .093, .095, .134, side * -.48)
    hit(at, .104, 1600, 8100, .112, side * .43)
    glide(at, 425, 146, .072, .279, side * .34)
    hit(at + .027, .07, 460, 1780, .11)


def stamp(at, level):
    for offset, freq, pan in [(0, 185, -.19), (.016, 510, .18), (.046, 286, .27)]:
        glide(at + offset, freq, freq * .7, .13, .25 * level, pan, .26, 4)
        hit(at + offset, .083, 660, 4800, .14 * level, pan, send=.26)
    glide(at, 110, 38, .38, .53 * level, decay=2.9)


def actions():
    # Door latch and two-note door chime.
    hit(2.961, .13, 710, 2950, .146, -.31)
    sparkle(3, [88, 84], .2, .165)
    # Opening foil: slow wrinkles give way to a dense, moving band of short tears.
    for at, length, count in [(6.68, .22, 15), (6.97, .5, 89)]:
        for x in sorted(rng.random(count)):
            hit(at + x * length, rng.uniform(.012, .055), rng.uniform(1200, 2600),
                rng.uniform(4800, 10000), rng.uniform(.035, .106), x - .5)
    sweep(6.9, .53, .093)
    hit(7.46, .19, 890, 5500, .134, .4)
    for i, n in enumerate([71, 72, 76, 79, 81]):
        at = 8.5 + i * .5
        card(at, i)
        key(at + .019, n, .36, .15, .21, "bell", fx)
    sweep(10.48, .54, .088)
    sparkle(11, [69, 72, 76, 79, 84, 88, 91, 96], .244, .049)
    hit(11, 1.5, 4300, 11000, .063, .42)
    for i in range(5):
        card(13.4 + i * .057, i)
    sparkle(13.56, [71, 74, 79, 83], .18)
    stamp(15, .84)
    for at, base, pan in [(16, 500, -.39), (16.54, 370, .39)]:
        glide(at, base, base * 1.32, .096, .173, pan)
        glide(at + .119, base * 1.2, base * .97, .12, .179, pan)
    stamp(17.977, .51)
    sparkle(18, [81, 88, 93], .259, .099)
    for i in range(7):
        hit(18.19 + .036 * i, .066, 1740, 6430, .071, rng.uniform(-.4, .4))
    glide(18.83, 490, 63, .29, .23)
    card(23.4, 0)
    # Loupe, scanner, then a half-second pause before the counterfeit stamp.
    glide(25, 399, 942, .15, .171)
    glide(25.17, 946, 886, .16, .14)
    card(26.37, 1)
    hit(26.94, .065, 1700, 5500, .093, .1)
    for i in range(3):
        glide(27 + .126 * i, 780, 795, .083, .206, send=.07, decay=.4)
    stamp(28, 1.82)
    hit(28, .64, 135, 1910, .108, send=.38)
    for f in [220, 277.18, 330]:
        glide(28.09, f, f * .54, .91, .222, send=.46)
    heartbeat(29.24, 1)
    for i in range(4):
        glide(30 + i * .185, 619 if i % 2 else 465, 587 if i % 2 else 440,
              .18, .17, .31 - i * .2, .24, .4)
    sweep(30.27, .73, .133)


def finale():
    vamp(31, F, 0)
    vamp(33, G, 1)
    phrase(31, [(0, 69, 2), (3, 72, 2), (6, 76, 2), (9, 79, 3), (12, 76, 4)])
    phrase(33, [(0, 74, 2), (3, 76, 2), (6, 79, 2), (8, 83, 2), (10, 81, 2), (12, 79, 4)])
    sparkle(31, [72, 76, 81, 84], .19)
    stamp(32.25, 1.12)
    card(33.5, 0)
    sparkle(33.5, [67, 71, 74, 79], .204)
    sweep(34.54, .55, .103)
    for i, n in enumerate([64, 68, 71, 74, 76, 80]):
        snare(35 + i * .125, .4 + .116 * i)
        key(35 + .125 * i, n, .22, .172, .1, "lead")
    key(35, E7[0], .72, .35, voice="bass")
    kick(35)
    kick(36)
    stamp(36, .78)
    hit(36, 1.93, 3600, 9000, .073, -.42)
    for at, notes in [(36, [45, 52, 55, 60, 64, 71]), (37.5, [45, 52, 57, 60, 64, 69])]:
        for i, note in enumerate(notes):
            key(at + .019 * i, note, 2.1, .159, (i - 2.5) * .24)
    phrase(36, [(0, 76, 3), (3, 72, 2), (6, 69, 2), (8, 67, 3), (12, 69, 6)])
    sparkle(37.5, [69, 72, 76, 81, 88, 93], .206, .081)
    kick(37.5, .85)


def render():
    theme()
    tension()
    actions()
    finale()
    # Give the foil, register and reveal room in the midrange.
    for start, end, gain in [(6.7, 7.5, .63), (10.95, 11.42, .74), (17.98, 18.45, .68),
                             (23.3, 23.64, .72), (27, 27.44, .62)]:
        a, b = round(start * SR), round(end * SR)
        music[a-2400:b+4800] *= np.interp(np.arange(a-2400, b+4800),
            [a-2400, a, b, b+4800], [1, gain, gain, 1])[:, None]
    mix = music + fx
    for i in range(2):
        t = times(.99)
        impulse = noise(t, 340, 5800) * np.exp(-6.3 * t)
        impulse[:960] = 0
        impulse /= np.linalg.norm(impulse)
        n = 1 << (len(mix) + len(impulse) - 2).bit_length()
        wet = np.fft.irfft(np.fft.rfft(room[:, i] + .43 * room[:, 1-i], n)
                           * np.fft.rfft(impulse, n))
        mix[:, i] += wet[:len(mix)] * .72
        mix[:, i] = bandpass(mix[:, i], 33, 16700)
        mix[:, i] += .25 * bandpass(mix[:, i], 1100, 11000)
    mix[:240] *= np.linspace(0, 1, 240)[:, None]
    mix[-SR:] *= np.linspace(1, 0, SR)[:, None]**1.6
    # Gentle saturation on occasional transients, with headroom for AAC encoding.
    mix = .86 * np.tanh(mix * 1.16)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT), "wb") as wav:
        wav.setparams((2, 2, SR, 0, "NONE", "not compressed"))
        wav.writeframes(np.rint(mix * 32767).astype("<i2").tobytes())
    rms = np.sqrt(np.mean(mix.reshape(LENGTH, SR, 2)**2, axis=(1, 2)))
    print(f"{OUT}: {len(mix)/SR:.3f}s, stereo {SR} Hz, peak {20*np.log10(abs(mix).max()):.2f} dBFS")
    print("Per-second RMS dBFS:", np.rint(20*np.log10(rms)).astype(int))


if __name__ == "__main__":
    render()
