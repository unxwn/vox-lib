#!/usr/bin/env bash
# Generates the development stand-in recordings: for every chapter in books.json
# that carries a recordingKey, an MP3 of exactly the chapter's running time, a
# quiet tone under a spoken marker at the start of every minute, so seeking and
# chapter changes can be checked by ear (FR-037). Offline: ffmpeg and espeak-ng
# only. Never committed: the output directory is gitignored (FR-036).
#
# The markers are English: espeak-ng's English voice is far clearer than its
# Ukrainian one, and the markers are a development aid, not product content.
#
# Idempotent. A chapter is regenerated only when its file is missing or the
# label and duration it was made from have changed. The API's RecordingSeeder
# uploads the files; this script never touches storage.
#
# Contract: specs/005-audio-playback/contracts/dev-recordings.md
set -euo pipefail

SEED_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SEED_DIR/../../../.." && pwd)"
BOOKS="$SEED_DIR/books.json"
OUT="${DEV_RECORDINGS_DIR:-$REPO_ROOT/.dev-recordings}"
VOICE="en-us"

for tool in ffmpeg ffprobe espeak-ng jq; do
  command -v "$tool" >/dev/null 2>&1 || { echo "generate-recordings: '$tool' is not installed" >&2; exit 1; }
done

# The spoken name of a chapter: «Вступ» and «Частина N, розділ M» in English,
# anything else as "Chapter <position>".
label() {
  local title="$1" position="$2"
  if [ "$title" = "Вступ" ]; then
    echo "Introduction"
  elif [[ "$title" =~ ^Частина\ ([0-9]+),\ розділ\ ([0-9]+)$ ]]; then
    echo "Part ${BASH_REMATCH[1]}, chapter ${BASH_REMATCH[2]}"
  else
    echo "Chapter $position"
  fi
}

# One chapter: key, title, position and seconds arrive as arguments so xargs
# can run several at once.
generate() {
  local key="$1" title="$2" position="$3" seconds="$4"
  local target="$OUT/$key" meta="$OUT/$key.meta"
  local name
  name="$(label "$title" "$position")"
  # The voice is recorded too, so changing it regenerates every chapter.
  local expected="$VOICE|$name|$seconds"

  if [ -f "$target" ] && [ -f "$meta" ] && [ "$(cat "$meta")" = "$expected" ]; then
    return 0
  fi

  local work
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' RETURN

  local minutes=$(((seconds + 59) / 60))
  local inputs=() filter="" joined=""

  for ((m = 0; m < minutes; m++)); do
    local text="$name. Minute $m."
    [ "$m" -eq 0 ] && text="$name."
    espeak-ng -v "$VOICE" -s 160 -w "$work/$m.wav" "$text"
    inputs+=(-i "$work/$m.wav")
    filter+="[$m:a]apad=whole_dur=60[p$m];"
    joined+="[p$m]"
  done

  # Pad every marker to a minute, join them, mix in the tone and cut to the
  # exact duration. One encode for the whole chapter: encoding per minute and
  # joining the MP3s would add encoder padding, and a click, at every marker.
  filter+="${joined}concat=n=$minutes:v=0:a=1[speech];"
  filter+="sine=frequency=220:sample_rate=22050,volume=0.03[tone];"
  filter+="[speech][tone]amix=inputs=2:duration=first:normalize=0,atrim=end=$seconds[out]"

  mkdir -p "$(dirname "$target")"

  # CBR with an Info header, so a browser's byte-offset estimate for a seek is
  # exact rather than approximate.
  ffmpeg -hide_banner -loglevel error -y "${inputs[@]}" -filter_complex "$filter" \
    -map "[out]" -ac 1 -ar 22050 -c:a libmp3lame -b:a 32k "$work/out.mp3"

  mv "$work/out.mp3" "$target"
  printf '%s' "$expected" >"$meta"
  echo "generated $key ($name, ${seconds}s)"
}
export -f label generate
export OUT VOICE

jq -j '.[].chapters[] | select(.recordingKey) | "\(.recordingKey)\u0000\(.title)\u0000\(.position)\u0000\(.runningTimeSeconds)\u0000"' "$BOOKS" |
  xargs -0 -n 4 -P "$(nproc)" bash -c 'set -euo pipefail; generate "$0" "$1" "$2" "$3"'
