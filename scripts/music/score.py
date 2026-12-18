"""Original looping shop scores. Each token is an eighth note unless followed by
a count. C is middle C, + and - shift octaves, and a dot leaves a rest."""

# Bass, upper voicing (low to high). Keep the inner parts close between changes.
CHORDS = {
    "D":   "D-- A- D F# B",
    "D7":  "D-- A- C F# A",
    "DF":  "F#-- A- D F# A",
    "A":   "A-- G- C# E A",
    "AC":  "C#-- A- C# E B",
    "As":  "A-- G- B- D E",
    "Am":  "A-- G- C E A",
    "Bm":  "B-- A- D F# B",
    "B7":  "B-- A- D# F# B",
    "G":   "G-- B- D F# A",
    "G6":  "G-- B- D E G",
    "GB":  "B-- G- B- D G",
    "Gm":  "G-- Bb- D E G",
    "Em":  "E-- G- B- D F#",
    "E7":  "E-- G#- B- D E",
    "F#m": "F#-- A- C# E A",
    "F#7": "F#-- A#- C# E F#",
    "C":   "C-- G- B- E G",
    "Cm":  "C-- G- C Eb A",
    "Dm":  "D-- A- C F A",
    "G7":  "G-- B- D F G",
}

# A rising three-note call, answered by the lower voice. The middle eight
# moves through B minor, then the first phrase comes back over broken chords.
MORNING = [
    ("D",   ". F# A2 B A F#2"),
    ("AC",  "E3 . C# E A2"),
    ("Bm",  "F#2 D B- . D E F#"),
    ("F#m", "A3 . E2 .2"),
    ("G",   ". B D+2 E+ D+ B2"),
    ("DF",  "A3 F# . A F# D"),
    ("Em",  "E2 G2 F# E D2"),
    ("A",   "C#3 . .2 D E"),
]
DAY = MORNING + [
    ("D",   "F#2 A B . A F#2"),
    ("AC",  "E2 . A- C# E A B"),
    ("Bm",  "D+3 C#+ B A F#2"),
    ("Am",  "E2 . C E G A2"),
    ("G",   "B3 . D+ B A G"),
    ("F#m", "A2 F# E C#2 .2"),
    ("Em",  "B- D E2 G2 F# E"),
    ("F#7", "C#3 . A#- C# E2"),
    # Bridge
    ("Bm",  "D4 . F# B C#+"),
    ("F#m", "A3 F# E2 .2"),
    ("G",   "B2 A G D2 E F#"),
    ("D7",  "A3 . C+2 .2"),
    ("G",   "B2 D+2 . B A G"),
    ("Gm",  "Bb3 A G2 E2"),
    ("As",  "D2 E2 B-2 D E"),
    ("A",   "C#4 .4"),
] + MORNING[:5] + [
    ("DF",  "A2 . D+ C#+ B A F#"),
    ("Em",  "G2 . B A G E2"),
    ("A",   "C#3 E A2 .2"),
    # Quiet turnaround
    ("D",   "D4 .4"),
    ("E7",  ".2 B- E G#2 B2"),
    ("G",   "A3 G .2 D E"),
    ("A",   "C#2 .2 A-2 D E"),
]

# A gently swung mallet duet. The answering phrase lands a beat later
# each time, then the flute takes over for the excursion to C major.
WRAPPER = [
    ("G6",  "B D+ . B A2 G2"),
    ("D7",  ".2 A F# . D E F#"),
    ("Em",  "G B . G F#2 E2"),
    ("Bm",  ".2 D F# B3 ."),
    ("C",   "E G . E D2 C2"),
    ("GB",  "D2 G2 . B A G"),
    ("Am",  "E2 . C E G A2"),
    ("D7",  "F#3 . D2 .2"),
]
PACKS = WRAPPER + [
    ("G6",  "B D+ . B A2 G2"),
    ("B7",  "F#2 . B D#+2 B2"),
    ("Em",  "E+2 D+ B . G E2"),
    ("Dm",  "F2 . D F A C+2"),
    ("C",   "B C+ . B G2 E2"),
    ("GB",  "D3 . B- D G2"),
    ("Am",  "A G . E C2 D E"),
    ("G7",  "F2 D B- G-2 .2"),
    ("C",   "E3 G . B C+2"),
    ("Cm",  "Eb+3 C+ A2 . G"),
    ("Bm",  "F#2 B A . F# D2"),
    ("E7",  "E3 . G# B D+2"),
    ("Am",  "C+3 . A G E2"),
    ("D7",  "F#2 . A C+ A F#2"),
    ("G6",  "G4 .4"),
    ("D7",  ".4 D E F# A"),
] + WRAPPER[:5] + [
    ("GB",  "D2 G A B2 D+2"),
    ("Am",  "C+2 A G . E G2"),
    ("D7",  "F#2 D2 .2 D A"),
]

# A waltz for the street after closing. The familiar call now stretches
# over the bar line. The celesta echoes the melody in the final eight.
WINDOWS = [
    ("G",   "B3 A G D"),
    ("DF",  "A3 F# D2"),
    ("Em",  "E2 G B A2"),
    ("Bm",  "F#4 .2"),
    ("C",   "E3 G B2"),
    ("GB",  "D+2 B A G2"),
    ("Am",  "E3 D C2"),
    ("D7",  "D4 .2"),
]
NIGHT = WINDOWS + [
    ("G",   "B3 A G D"),
    ("F#7", "A#2 C#+2 E+2"),
    ("Bm",  "D+3 C#+ B2"),
    ("Am",  "A4 .2"),
    ("G",   "G2 B2 D+2"),
    ("D7",  "C+2 A2 F#2"),
    ("Em",  "E4 .2"),
    ("B7",  ".2 B- D# F#2"),
    ("Em",  "G3 B E+2"),
    ("Bm",  "D+3 B F#2"),
    ("C",   "E2 G2 B2"),
    ("GB",  "A G D4"),
    ("Am",  "C3 E G2"),
    ("Cm",  "Eb3 G A2"),
    ("D",   "F#4 .2"),
    ("D7",  ".2 D E F# A"),
] + WINDOWS[:5] + [
    ("GB",  "D+3 B A G"),
    ("Am",  "A3 G E2"),
    ("D7",  "F#2 D2 .2"),
]

SCORES = {"day": (96, 4, DAY), "packs": (100, 4, PACKS), "night": (84, 3, NIGHT)}
