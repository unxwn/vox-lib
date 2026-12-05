# Contract: Development recordings

**Feature**: `specs/005-audio-playback/` | **Date**: 2026-11-23

The generator that gives the development catalogue something to play without committing a
recording of any catalogue work (FR-035 to FR-038). Measurements and alternatives are in
[research.md](../research.md), R10 and R11.

## Command

```bash
backend/src/VoxLib.Dal/Seed/generate-recordings.sh          # from the repository root
```

No arguments. Exit status 0 when every chapter with a `recordingKey` has a valid file, non-zero
otherwise. Run by `.devcontainer/post-create.sh` on every container create, where a failure only
warns, and runnable by hand at any time.

## Input

`backend/src/VoxLib.Dal/Seed/books.json`, read with `jq`. Every chapter that carries
`recordingKey` is generated, using its `title` and `runningTimeSeconds`. Today that is the eight
chapters of «Стратегія і тактика лідерства», 44 254 seconds in all. The chapter list is never
written into the script: `books.json` is the one source, and `content.md` is its human-readable
mirror.

## Output

```
.dev-recordings/                          repository root, gitignored
└── recordings/
    ├── <uuid>.mp3                         path = the chapter's recordingKey
    └── <uuid>.mp3.meta                    voice, spoken label and duration it was generated from
```

Each file:

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| Container    | MP3, MPEG-2 Layer III, with an `Info` (CBR) header                           |
| Bitrate      | 32 kbps, constant                                                            |
| Channels     | mono                                                                         |
| Sample rate  | 22 050 Hz                                                                    |
| Duration     | `runningTimeSeconds`, within 0.1 s by `ffprobe`                              |
| Content      | sine at 220 Hz, volume 0.03, under one spoken marker at the start of every minute |
| Marker       | "{label}." at 0:00; "{label}. Minute {n}." at minute n                       |
| Label        | «Вступ» is "Introduction", «Частина N, розділ M» is "Part N, chapter M", any other title "Chapter {position}" |
| Voice        | `espeak-ng -v en-us`, speed 160                                              |

## Guarantees

- **Offline.** Nothing is downloaded and no service is called. `ffmpeg` and `espeak-ng` come from
  the dev container image.
- **Idempotent.** A chapter whose file exists and whose `.meta` matches its current label and
  duration is skipped. A changed title or duration regenerates that chapter only.
- **Parallel.** Chapters are generated concurrently, bounded by the number of processors.
- **Never committed.** `.dev-recordings/` is in `.gitignore`. Nothing under `backend/` or
  `frontend/` holds audio.
- **Not uploaded by the script.** The API's `RecordingSeeder` uploads what it finds, per object,
  on every start (contract [audio-storage.md](./audio-storage.md)).

## Verification

```bash
# Every chapter present, at its declared duration.
jq -r '.[] | .chapters[] | select(.recordingKey) | "\(.recordingKey) \(.runningTimeSeconds)"' \
  backend/src/VoxLib.Dal/Seed/books.json |
while read -r key seconds; do
  actual=$(ffprobe -v error -show_entries format=duration -of csv=p=0 ".dev-recordings/$key")
  echo "$key declared=$seconds actual=$actual"
done

# No audio file is tracked by git anywhere.
git ls-files | grep -E -i '\.(mp3|m4a|m4b|opus|ogg|flac|wav)$' && echo "FAIL" || echo "none tracked"
```
