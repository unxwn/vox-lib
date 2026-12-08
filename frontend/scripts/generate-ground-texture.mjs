#!/usr/bin/env node
/**
 * Draws the scratched-iron plate that lies behind every page (011 research R1)
 * and writes it to `frontend/src/assets/ground-plate.svg`.
 *
 *   node frontend/scripts/generate-ground-texture.mjs
 *
 * Run by hand, output committed. It is deterministic: a seeded generator makes
 * the same plate from the same parameters, so a diff in the SVG means a
 * parameter changed and nothing else.
 *
 * **Two colours, both read from the band.** Everything is drawn in the cut (the
 * dark side of a scratch, `--ground-cut`) or the lip (the lit side,
 * `--ground-grain-hi`), parsed out of `tokens.css` rather than copied here, so
 * the plate cannot drift from the band the contrast matrix is computed
 * against. Neither colour is outside the band and nothing is drawn in any
 * other, so no pixel the plate composites over the flat ground can leave it:
 * contrast.spec.ts measures that on the rendered page.
 *
 * **It repeats without a seam.** The tile is 768 by 768 and every element is
 * drawn at each offset of -768, 0 and 768 on both axes where it reaches into
 * the tile, so a scratch that leaves one edge enters at the other.
 *
 * **Every scratch is two strokes**: the cut, and the lip a little below and to
 * the right of it (+0.5, +0.7 px), so it reads as an engraved line and not as
 * a drawn one. The long scratches run along one dominant diagonal
 * (-0.42 rad, a little under 24 degrees), the strays any way, the short ones
 * either; there are pits and specks, and a few faint horizontal lines like
 * interference on a screen.
 *
 * Elements that can share a style share a group, and the short scratches share
 * one path per bucket of opacity, so the file stays small: FR-029 caps what
 * this adds to a first load at 120 KB, and the script fails above that.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const tokens = readFileSync(join(here, '..', 'src', 'styles', 'tokens.css'), 'utf8')
const output = join(here, '..', 'src', 'assets', 'ground-plate.svg')

const TILE = 768
const SEED = 20261208
const BUDGET_BYTES = 120 * 1024

/** A colour token's value, so the plate is drawn in exactly what the band declares. */
function token(name) {
  const found = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(tokens)

  if (found === null) {
    throw new Error(`${name} is not defined in tokens.css as a six digit hex colour.`)
  }

  return found[1].toLowerCase()
}

const CUT = token('--ground-cut')
const LIP = token('--ground-grain-hi')

// A linear congruential generator, the one from Numerical Recipes.
let state = SEED
const next = () => {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return state / 2 ** 32
}
const between = (low, high) => low + next() * (high - low)

/** One decimal, which is all the eye can tell apart at this size and half the bytes. */
const round = (value) => Math.round(value * 10) / 10
/** `0.5` as `.5`, which every SVG parser reads and which saves a byte a number. */
const short = (value) => String(round(value)).replace(/^(-?)0\./, '$1.')

/** The offsets at which a shape with this box reaches into the tile. */
function copies(box) {
  const found = []

  for (const dx of [-TILE, 0, TILE]) {
    for (const dy of [-TILE, 0, TILE]) {
      if (
        box.maxX + dx >= 0 &&
        box.minX + dx <= TILE &&
        box.maxY + dy >= 0 &&
        box.minY + dy <= TILE
      ) {
        found.push([dx, dy])
      }
    }
  }

  return found
}

// --- The marks -------------------------------------------------------------

/** Horizontal interference lines: a full-width rect or two, very faint. */
const lines = []
for (let index = 0; index < 6; index++) {
  const y = between(0, TILE)
  const height = between(0.5, 1.5)
  const colour = next() < 0.5 ? CUT : LIP
  const opacity = between(0.1, 0.22)

  for (const [, dy] of copies({ minX: 0, maxX: TILE, minY: y, maxY: y + height })) {
    lines.push(
      `<rect y="${short(y + dy)}" width="${TILE}" height="${short(height)}" fill="${colour}" fill-opacity="${short(opacity)}"/>`,
    )
  }
}

/** Pits and specks: circles of 0.3 to 1.1 px, 45% of them lit. */
const pits = { [CUT]: [], [LIP]: [] }
for (let index = 0; index < 950; index++) {
  const x = between(0, TILE)
  const y = between(0, TILE)
  const radius = between(0.3, 1.1)
  const colour = next() < 0.45 ? LIP : CUT

  for (const [dx, dy] of copies({
    minX: x - radius,
    maxX: x + radius,
    minY: y - radius,
    maxY: y + radius,
  })) {
    pits[colour].push(`<circle cx="${short(x + dx)}" cy="${short(y + dy)}" r="${short(radius)}"/>`)
  }
}

/** A straight or slightly bowed scratch: its end points and the one control point. */
function scratch(length, angle, bow) {
  const cx = between(0, TILE)
  const cy = between(0, TILE)
  const half = length / 2
  const dx = Math.cos(angle) * half
  const dy = Math.sin(angle) * half
  const bend = between(-bow, bow) * length

  return {
    x1: cx - dx,
    y1: cy - dy,
    x2: cx + dx,
    y2: cy + dy,
    qx: cx - Math.sin(angle) * bend,
    qy: cy + Math.cos(angle) * bend,
  }
}

function boxOf(mark, margin = 1.5) {
  return {
    minX: Math.min(mark.x1, mark.x2, mark.qx) - margin,
    maxX: Math.max(mark.x1, mark.x2, mark.qx) + margin,
    minY: Math.min(mark.y1, mark.y2, mark.qy) - margin,
    maxY: Math.max(mark.y1, mark.y2, mark.qy) + margin,
  }
}

const LIP_OFFSET = [0.5, 0.7]

/** Long scratches and strays: each its own path pair, with its own width and opacity. */
const strokes = []
function addStroked(count, lengthRange, widthRange, opacityRange, angleOf, bow) {
  for (let index = 0; index < count; index++) {
    const mark = scratch(between(...lengthRange), angleOf(), bow)
    const width = between(...widthRange)
    const opacity = between(...opacityRange)

    for (const [dx, dy] of copies(boxOf(mark))) {
      const path = (colour, ox, oy) =>
        `<path d="M${short(mark.x1 + dx + ox)} ${short(mark.y1 + dy + oy)}Q${short(mark.qx + dx + ox)} ${short(mark.qy + dy + oy)} ${short(mark.x2 + dx + ox)} ${short(mark.y2 + dy + oy)}" stroke="${colour}" stroke-width="${short(width)}" stroke-opacity="${short(opacity)}"/>`

      // The lip first and the cut over it, so the cut is the sharper edge.
      strokes.push(path(LIP, ...LIP_OFFSET), path(CUT, 0, 0))
    }
  }
}

const DOMINANT = -0.42
addStroked(34, [100, 450], [0.5, 0.85], [0.35, 0.8], () => DOMINANT + between(-0.15, 0.15), 0.02)
addStroked(26, [40, 230], [0.5, 0.85], [0.3, 0.6], () => between(0, Math.PI), 0.04)

/** Short scratches: one path per colour and bucket of opacity, as relative line segments. */
const BUCKETS = [0.35, 0.5, 0.65, 0.8]
const shorts = new Map()
for (let index = 0; index < 380; index++) {
  const angle = next() < 0.5 ? DOMINANT + between(-0.3, 0.3) : between(0, Math.PI)
  const mark = scratch(between(3, 25), angle, 0)
  const bucket = BUCKETS[Math.floor(next() * BUCKETS.length)]

  for (const [dx, dy] of copies(boxOf(mark))) {
    for (const [colour, ox, oy] of [
      [LIP, ...LIP_OFFSET],
      [CUT, 0, 0],
    ]) {
      const key = `${colour}|${bucket}`
      const segments = shorts.get(key) ?? []

      segments.push(
        `M${short(mark.x1 + dx + ox)} ${short(mark.y1 + dy + oy)}l${short(mark.x2 - mark.x1)} ${short(mark.y2 - mark.y1)}`,
      )
      shorts.set(key, segments)
    }
  }
}

// --- The file --------------------------------------------------------------

const parts = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}">`,
  ...lines,
  `<g fill="${CUT}" fill-opacity=".8">${pits[CUT].join('')}</g>`,
  `<g fill="${LIP}" fill-opacity=".8">${pits[LIP].join('')}</g>`,
  `<g fill="none" stroke-width=".6" stroke-linecap="round">`,
  ...[...shorts].map(([key, segments]) => {
    const [colour, bucket] = key.split('|')
    return `<path d="${segments.join('')}" stroke="${colour}" stroke-opacity="${short(Number(bucket))}"/>`
  }),
  `</g>`,
  `<g fill="none" stroke-linecap="round">${strokes.join('')}</g>`,
  `</svg>`,
]

const svg = parts.join('\n') + '\n'
const bytes = Buffer.byteLength(svg)

if (bytes > BUDGET_BYTES) {
  console.error(
    `ground-plate.svg is ${bytes} bytes, over the ${BUDGET_BYTES} FR-029 allows. ` +
      'Remove elements or round coordinates harder; do not raise the budget.',
  )
  process.exit(1)
}

writeFileSync(output, svg)
console.log(
  `ground-plate.svg: ${bytes} bytes, ${(bytes / 1024).toFixed(1)} KB (cut ${CUT}, lip ${LIP})`,
)
