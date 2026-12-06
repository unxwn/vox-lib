# Quickstart: Verifying Audio Playback

**Feature**: `specs/005-audio-playback/` | **Date**: 2026-11-23

How to run this feature and how each success criterion is proved. Shapes and wording live in the
contracts; this file says what to run and what to expect.

## Prerequisites

Everything runs inside the dev container. This feature changes the image and the storage
configuration, so a container built before it needs **one rebuild**:

- `.devcontainer/Dockerfile` installs `ffmpeg` and `espeak-ng`;
- `.devcontainer/seaweedfs-s3.json` limits anonymous reads to the covers bucket;
- `.devcontainer/docker-compose.yml` creates the `vox-lib-audio` bucket;
- `.devcontainer/post-create.sh` generates the stand-in recordings (about a minute).

```bash
# In VS Code: Dev Containers: Rebuild Container. Then:
ls .dev-recordings/recordings/*.mp3 | wc -l          # 8
pnpm dev                                             # API on :5080, web on :5173
curl -s localhost:5080/health                        # {"status":"ok",...}
```

The API log shows `Stored 8 recordings.` on the first start after the recordings are generated,
which is the rebuild that brings this feature in, and nothing about recordings on later starts.
Later rebuilds log nothing either: `.dev-recordings/` and the storage volume both survive a
rebuild, generation skips a chapter already made, and the API skips an object already stored.

### One time: reseed an existing development database

The catalogue seeder fills only an empty catalogue, and the database volume from before this
feature holds «Стратегія і тактика лідерства» as one chapter with no recording (research R12).
Accounts survive this; listening positions and the old catalogue do not.

```bash
(cd frontend && node -e "
const { Client } = require('pg')
const c = new Client({ connectionString: 'postgresql://voxlib:voxlib@localhost:5432/voxlib' })
c.connect().then(() => c.query('TRUNCATE books, authors CASCADE')).then(() => c.end())")
# Restart the API (stop pnpm dev and start it again). Then:
curl -s localhost:5080/api/books/stratehiia-i-taktyka-liderstva | jq '.chapterCount, .hasRecording'
# 8
# true
```

## Storage is private, and addresses expire

```bash
KEY=$(jq -r '.[0].chapters[0].recordingKey' backend/src/VoxLib.Dal/Seed/books.json)

# Unsigned: refused for audio, still allowed for covers (research R3).
curl -s -o /dev/null -w '%{http_code}\n' "localhost:9000/vox-lib-audio/$KEY"          # 403
curl -s -o /dev/null -w '%{http_code}\n' \
  localhost:9000/vox-lib-covers/covers/stratehiia-i-taktyka-liderstva-160.webp       # 200
```

A signed address, through the API, needs a session. Sign in at http://localhost:5173/sign-in,
copy the `vox_lib_session` cookie from the browser's developer tools, then:

```bash
COOKIE='vox_lib_session=...'
curl -s -o /dev/null -w '%{http_code}\n' \
  localhost:5080/api/books/stratehiia-i-taktyka-liderstva/chapters/1/recording       # 401
GRANT=$(curl -s -H "Cookie: $COOKIE" \
  localhost:5080/api/books/stratehiia-i-taktyka-liderstva/chapters/1/recording)
echo "$GRANT" | jq .expiresInSeconds                                                  # 900
URL=$(echo "$GRANT" | jq -r .url)
curl -s -o /dev/null -w '%{http_code}\n' "$URL"                                       # 200
curl -s -o /dev/null -w '%{http_code}\n' -H 'Range: bytes=1000000-1000099' "$URL"    # 206
# Fifteen minutes later, the same command answers 403 (SC-005).
```

That storage itself honours expiry was measured in research R2 with a 5-second lifetime; repeat it
with `node` and the probe described there if SeaweedFS is ever upgraded.

## Automated checks

```bash
dotnet test backend/VoxLib.slnx                      # endpoint tests, including the new Listening/ ones
pnpm --filter frontend test:unit                     # Ukrainian time in words
pnpm --filter frontend test:a11y                     # browser suite, needs pnpm dev running
pnpm format:check && pnpm lint && pnpm build         # as CI runs them
dotnet format backend/VoxLib.slnx --verify-no-changes
```

The browser suite shares one client address and the API rate-limits accounts, so running it
several times in a row can fail account specs with a 429; restarting the API resets the limiter
(CLAUDE.md). After a restart, wait until `curl -s localhost:5080/health` answers and open one page
on `localhost:5173` before running the suite: a page rendered before the API is up leaves Vite
replaying a `fetch failed` overlay to the first browser that connects (CLAUDE.md).

## Success criteria

| SC     | How it is proved                                                                                                    | Where                                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| SC-001 | From the focused «Слухати», one activation; `playing` fires within 3 s                                               | `frontend/tests/a11y/player.spec.ts`                     |
| SC-002 | Seek to 11 040 s in «Частина 1, розділ 1»; `playing` fires within 3 s                                               | `frontend/tests/a11y/player-controls.spec.ts`           |
| SC-003 | Ten in-site navigations while playing: the same `<audio>` element, never paused, `currentTime` strictly increasing   | `frontend/tests/a11y/player.spec.ts`                     |
| SC-004 | A storage `403` mid-play and an expired grant both recover at the same time ±1 s with no action; manual: the longest chapter end to end with a one-hour pause | `frontend/tests/a11y/player-recovery.spec.ts`; manual |
| SC-005 | Grant shape (`X-Amz-Expires=900`, one key), `401` anonymous, `404` for books without recording; storage expiry above | `backend/tests/VoxLib.Api.Tests/Listening/RecordingAccessTests.cs`; this file |
| SC-006 | axe, zero critical and zero serious, signed in and signed out, with the player present; manual screen reader pass  | `player.spec.ts`, `player-controls.spec.ts`; [manual](#manual-passes) |
| SC-007 | Lock screen and media keys                                                                                           | [manual](#manual-passes); handlers invoked in `player-media-session.spec.ts` |
| SC-008 | Two contexts, one account: listen in A, open the book in B, the offer names the chapter and a point within 30 s     | `frontend/tests/a11y/listening-position.spec.ts`         |
| SC-009 | Close the page mid-play; the saved point is within 30 s of the last `currentTime`                                    | `listening-position.spec.ts`                             |
| SC-010 | Seed and storage checks below                                                                                        | `CatalogueSeedTests.cs`, `RecordingAvailabilityTests.cs`; this file |

### SC-010 by hand

First run the two checks under "Verification" in
[contracts/dev-recordings.md](./contracts/dev-recordings.md): every chapter's `actual` duration
is its `declared` one to within a tenth of a second, and git tracks no audio file
(`none tracked`). Then:

```bash
curl -s localhost:5080/api/books | jq -r '.items[].slug' | while read -r slug; do
  echo "$slug $(curl -s localhost:5080/api/books/$slug | jq .hasRecording)"
done
# stratehiia-i-taktyka-liderstva true, every other book false
```

Listen to a minute boundary in any chapter: the marker names the chapter and the minute (FR-037).

## Manual passes

Recorded in `manual-verification.md` when the feature is implemented, in the form
`004-site-shell` used. Each is a list of acceptance scenarios with a result per platform.

1. **Screen readers** (SC-006): VoiceOver on iOS Safari, TalkBack on Android Chrome, NVDA or
   VoiceOver on desktop. Every acceptance scenario of User Stories 1 and 2, without sight or a
   pointing device. Confirm in particular that a focused position slider is silent while audio
   plays (research R14) and that «Пауза»/«Відтворити» are understood as state.
2. **Lock screen and headphones** (SC-007): iOS Safari, Android Chrome, one desktop browser.
   Record which of play, pause, skip back, skip forward, previous, next and position each platform
   shows (research R15), whether the book title appears, and whether the cover appears.
3. **Speed on iOS** (research R16): play at 2.5× and 3×; record whether speech is audible and
   pitch natural.
4. **Recovery on iOS Safari** (research R4): with the network inspector or a proxy, let a grant
   expire mid-chapter and record whether the recovery is audible.
5. **Long chapter** (SC-004): «Частина 1, розділ 1» from start to end with a one-hour pause in
   the middle, signed in, no action. The spoken markers make progress checkable by ear.
