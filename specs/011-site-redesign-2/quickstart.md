# Quickstart: Site Redesign 2 and Book Notes

## Run

```bash
dotnet ef database update --project backend/src/VoxLib.Dal   # applies BookNotes
pnpm dev                                                     # API on 5080, web on 5173
```

Wait for `curl -s localhost:5080/health`, then open http://localhost:5173 once before running
browser specs (CLAUDE.md).

## See each story

1. **Player actions**: sign in, open «Стратегія і тактика лідерства», press «Слухати», expand the
   player. One row: speed, timer, note, save, skip step. Open each sheet with the keyboard
   (Tab to the item, Enter), arrow through the choices, Enter to close. Narrow the window under
   640px: the sheets rise from the bottom.
2. **Notes**: in the expanded player press «Нотатка», write, save. Switch the panel to «Нотатки»,
   press the moment, edit, delete. Close the player and see «Мої нотатки» on the book page.
   Sign in as a second account in a private window: no notes.
3. **Navigation**: at 390px press «Меню»; Tab cycles inside the drawer; Escape returns to
   «Меню». At 1280px signed in, «Моя бібліотека» ends the navigation.
4. **Catalogue and ground**: the label sits in the same corner of every cover; the gutters
   show scratches and the stamped name; under «more contrast» they disappear.

## Regenerate the ground texture

```bash
node frontend/scripts/generate-ground-texture.mjs
```

It is deterministic: unchanged parameters give identical bytes, so a diff in the SVG means a
parameter changed.

## Checks

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:unit
pnpm --filter frontend test:a11y
```
