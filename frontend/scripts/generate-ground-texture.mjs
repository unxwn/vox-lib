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
 *
 * **`--preview` draws candidates for the owner and touches nothing under
 * `src/`** (014 research R7, R8). It writes three variants of the worn ground,
 * light, medium and heavy, to `frontend/scripts/out/` (gitignored): for each a
 * thinned and broken plate and four bitmaps: `tone` (a gentle unevenness,
 * 1536 px), `wear` (worn patches with a rim of dirt, 768 px), `grit` (dust and
 * flecks, 241 px at one to one, a prime, so it repeats against nothing else),
 * and `light` (the lamp's lit layer), and a
 * `preview-<variant>.html` that lays them over `--ground` with the stamped
 * name, under the real `ground.css`. Then, from the repository root, for each
 * page:
 *
 *   pnpm --filter frontend exec playwright screenshot \
 *     --viewport-size=1440,900 --wait-for-timeout=600 \
 *     file://$PWD/frontend/scripts/out/preview-light.html light-1440.png
 *
 * Each variant is one parameter block, and the approved block becomes the
 * constants of the real run.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const tokens = readFileSync(join(here, '..', 'src', 'styles', 'tokens.css'), 'utf8')
const brand = readFileSync(join(here, '..', 'src', 'brand.ts'), 'utf8')
const output = join(here, '..', 'src', 'assets', 'ground-plate.svg')
const previewDir = join(here, 'out')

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

const DOMINANT = -0.42
const LIP_OFFSET = [0.5, 0.7]
const BUCKETS = [0.35, 0.5, 0.65, 0.8]

/** One decimal, which is all the eye can tell apart at this size and half the bytes. */
const round = (value) => Math.round(value * 10) / 10
/** `0.5` as `.5`, which every SVG parser reads and which saves a byte a number. */
const short = (value) => String(round(value)).replace(/^(-?)0\./, '$1.')

// The plate

/**
 * Today's plate, as a parameter block. The worn variants below override it, and
 * every parameter that is switched off here consumes no random number, so this
 * block draws the same file the generator always has.
 */
const TODAY = {
  lines: { count: 6, lipOpacity: 1 },
  pits: { count: 950, radius: [0.3, 1.1], lit: 0.45, litOpacity: 0.8 },
  // lipScale: lip opacity as a share of the cut's. lipShare: the share of long
  // scratches that have a lip at all. lipWidth: the lip's width against the cut's.
  // dash: [run range, gap range] in px, or null for an unbroken stroke.
  // rubWeight: 0 places marks uniformly, 1 only where the plate is rubbed.
  long: {
    count: 34,
    length: [100, 450],
    width: [0.5, 0.85],
    opacity: [0.35, 0.8],
    lipScale: 1,
    lipShare: 1,
    lipWidth: 1,
    dash: null,
    rubWeight: 0,
  },
  stray: {
    count: 26,
    length: [40, 230],
    width: [0.5, 0.85],
    opacity: [0.3, 0.6],
    lipScale: 1,
    lipShare: 1,
    lipWidth: 1,
    dash: null,
    rubWeight: 0,
  },
  short: { count: 380, length: [3, 25], width: 0.6, lipScale: 1, rubWeight: 0 },
}

/**
 * Draws the plate as SVG text. `rubAt(x, y)` is the rub field from 0 to 1 at a
 * point of the tile, which weights where marks fall; it is not called when no
 * weight asks for it.
 */
function drawPlate(p, rubAt) {
  let state = SEED
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const between = (low, high) => low + next() * (high - low)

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

  /** A centre for a mark, drawn again until the rub field accepts it. */
  function place(weight) {
    for (;;) {
      const cx = between(0, TILE)
      const cy = between(0, TILE)

      if (weight === 0 || next() < 1 - weight + weight * rubAt(cx, cy)) {
        return [cx, cy]
      }
    }
  }

  /** A straight or slightly bowed scratch: its end points and the one control point. */
  function scratch(length, angle, bow, weight) {
    const [cx, cy] = place(weight)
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

  // Horizontal interference lines: a full-width rect or two, very faint.
  const lines = []
  for (let index = 0; index < p.lines.count; index++) {
    const y = between(0, TILE)
    const height = between(0.5, 1.5)
    const lit = next() < 0.5
    const colour = lit ? CUT : LIP
    const opacity = between(0.1, 0.22) * (colour === LIP ? p.lines.lipOpacity : 1)

    for (const [, dy] of copies({ minX: 0, maxX: TILE, minY: y, maxY: y + height })) {
      lines.push(
        `<rect y="${short(y + dy)}" width="${TILE}" height="${short(height)}" fill="${colour}" fill-opacity="${short(opacity)}"/>`,
      )
    }
  }

  // Pits and specks.
  const pits = { [CUT]: [], [LIP]: [] }
  for (let index = 0; index < p.pits.count; index++) {
    const x = between(0, TILE)
    const y = between(0, TILE)
    const radius = between(...p.pits.radius)
    const colour = next() < p.pits.lit ? LIP : CUT

    for (const [dx, dy] of copies({
      minX: x - radius,
      maxX: x + radius,
      minY: y - radius,
      maxY: y + radius,
    })) {
      pits[colour].push(
        `<circle cx="${short(x + dx)}" cy="${short(y + dy)}" r="${short(radius)}"/>`,
      )
    }
  }

  /** A seeded run of dashes and gaps, longer than any scratch it is drawn on. */
  function dashes([runs, gaps], length) {
    const parts = []
    let total = 0

    while (total < length * 1.1) {
      const run = between(...runs)
      const gap = between(...gaps)
      parts.push(short(run), short(gap))
      total += run + gap
    }

    return parts.join(' ')
  }

  // Long scratches and strays: each its own path pair, with its own width and opacity.
  const strokes = []
  function addStroked(spec, angleOf, bow) {
    for (let index = 0; index < spec.count; index++) {
      const length = between(...spec.length)
      const mark = scratch(length, angleOf(), bow, spec.rubWeight)
      const width = between(...spec.width)
      const opacity = between(...spec.opacity)
      const lipped = spec.lipShare >= 1 || next() < spec.lipShare
      const dash = spec.dash === null ? '' : ` stroke-dasharray="${dashes(spec.dash, length)}"`

      for (const [dx, dy] of copies(boxOf(mark))) {
        const path = (colour, ox, oy, w, o) =>
          `<path d="M${short(mark.x1 + dx + ox)} ${short(mark.y1 + dy + oy)}Q${short(mark.qx + dx + ox)} ${short(mark.qy + dy + oy)} ${short(mark.x2 + dx + ox)} ${short(mark.y2 + dy + oy)}" stroke="${colour}" stroke-width="${short(w)}" stroke-opacity="${short(o)}"${dash}/>`

        // The lip first and the cut over it, so the cut is the sharper edge.
        if (lipped) {
          strokes.push(path(LIP, ...LIP_OFFSET, width * spec.lipWidth, opacity * spec.lipScale))
        }
        strokes.push(path(CUT, 0, 0, width, opacity))
      }
    }
  }

  addStroked(p.long, () => DOMINANT + between(-0.15, 0.15), 0.02)
  addStroked(p.stray, () => between(0, Math.PI), 0.04)

  // Short scratches: one path per colour and bucket of opacity, as relative line segments.
  const shorts = new Map()
  for (let index = 0; index < p.short.count; index++) {
    const angle = next() < 0.5 ? DOMINANT + between(-0.3, 0.3) : between(0, Math.PI)
    const mark = scratch(between(...p.short.length), angle, 0, p.short.rubWeight)
    const bucket = BUCKETS[Math.floor(next() * BUCKETS.length)]

    for (const [dx, dy] of copies(boxOf(mark))) {
      for (const [colour, ox, oy] of [
        [LIP, ...LIP_OFFSET],
        [CUT, 0, 0],
      ]) {
        const opacity = colour === LIP ? bucket * p.short.lipScale : bucket
        const key = `${colour}|${short(opacity)}`
        const segments = shorts.get(key) ?? []

        segments.push(
          `M${short(mark.x1 + dx + ox)} ${short(mark.y1 + dy + oy)}l${short(mark.x2 - mark.x1)} ${short(mark.y2 - mark.y1)}`,
        )
        shorts.set(key, segments)
      }
    }
  }

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}" viewBox="0 0 ${TILE} ${TILE}">`,
    ...lines,
    `<g fill="${CUT}" fill-opacity="${short(p.pits.litOpacity)}">${pits[CUT].join('')}</g>`,
    `<g fill="${LIP}" fill-opacity="${short(p.pits.litOpacity)}">${pits[LIP].join('')}</g>`,
    `<g fill="none" stroke-width="${short(p.short.width)}" stroke-linecap="round">`,
    ...[...shorts].map(([key, segments]) => {
      const [colour, opacity] = key.split('|')
      return `<path d="${segments.join('')}" stroke="${colour}" stroke-opacity="${opacity}"/>`
    }),
    `</g>`,
    `<g fill="none" stroke-linecap="round">${strokes.join('')}</g>`,
    `</svg>`,
  ]

  return parts.join('\n') + '\n'
}

// The wear fields (preview)

const WEAR = 192

/** A lattice value in [0, 1), the same for the same cell and seed. */
function lattice(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 2 ** 32
}

/** Periodic value noise: cells wrap at `period`, so the tile repeats without a seam. */
function valueNoise(u, v, period, seed) {
  const x = (((u % 1) + 1) % 1) * period
  const y = (((v % 1) + 1) % 1) * period
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
  const fx = fade(x - ix)
  const fy = fade(y - iy)
  const at = (cx, cy) => lattice(cx % period, cy % period, seed)
  const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx
  const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx

  return top + (bottom - top) * fy
}

/** Fractional Brownian motion of value noise, doubling the period each octave, in [0, 1]. */
function fbm(u, v, period, octaves, gain, seed) {
  let sum = 0
  let weight = 0
  let amplitude = 1

  for (let octave = 0; octave < octaves; octave++) {
    sum += amplitude * valueNoise(u, v, period * 2 ** octave, seed + octave * 101)
    weight += amplitude
    amplitude *= gain
  }

  return sum / weight
}

const smooth = (low, high, value) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}

/** The value below which `share` of the values lie. */
function percentile(values, share) {
  const sorted = Float32Array.from(values).sort()
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]
}

// The PNG encoder (preview)

/** Alpha quantised to 64 levels, which the eye cannot tell apart and which compresses far better. */
const quantise = (alpha) =>
  Math.round((Math.round(Math.min(1, Math.max(0, alpha)) * 63) * 255) / 63)

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const out = Buffer.alloc(body.length + 8)

  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)

  return out
}

/**
 * An RGBA PNG, colour type 6, filter 1 (Sub) on every row, and no colour
 * chunks: no gAMA, iCCP or sRGB, so every browser reads the bytes as the sRGB
 * values written and the band holds on the rendered page.
 */
function encodePng(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)

  for (let row = 0; row < height; row++) {
    const at = row * (stride + 1)
    raw[at] = 1

    for (let i = 0; i < stride; i++) {
      const left = i >= 4 ? rgba[row * stride + i - 4] : 0
      raw[at + 1 + i] = (rgba[row * stride + i] - left) & 255
    }
  }

  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))

/** One pixel of a signed field: the lip colour where it is positive, the cut where negative. */
function putSigned(rgba, index, signed) {
  rgba.set([...rgb(signed > 0 ? LIP : CUT), quantise(Math.abs(signed))], index * 4)
}

// The four layers (preview)

/**
 * tone: the large scale, a gentle unevenness and no shapes. A smooth field,
 * lighter or darker than the ground by a little, shown at a size no screen
 * holds twice (1536 px), so it does not repeat in view.
 */
function tonePng(t) {
  const rgba = Buffer.alloc(t.size * t.size * 4)
  const raw = new Float32Array(t.size * t.size)

  for (let py = 0; py < t.size; py++) {
    for (let px = 0; px < t.size; px++) {
      raw[py * t.size + px] = fbm((px + 0.5) / t.size, (py + 0.5) / t.size, t.period, 3, 0.5, 31)
    }
  }

  const median = percentile(raw, 0.5)
  const spread = percentile(raw, 0.9) - percentile(raw, 0.1)

  for (let index = 0; index < raw.length; index++) {
    const s = Math.max(-1, Math.min(1, (raw[index] - median) / spread))

    putSigned(rgba, index, s > 0 ? s * t.lip : s * t.cut)
  }

  return encodePng(t.size, t.size, rgba)
}

/**
 * wear: patches where the coating has gone, small and with a crisp edge, in
 * the lip colour with a fine mottle; and along the outside of each edge a rim
 * where dirt has gathered, in the cut, with a dirty film of its own between
 * them. One signed field, so the colour changes only where alpha passes
 * through zero. Returns the PNG and the patch field, which the light and the
 * scratches follow.
 */
function wearLayer(w) {
  const size = WEAR * WEAR
  const raw = new Float32Array(size)
  const film = new Float32Array(size)

  for (let py = 0; py < WEAR; py++) {
    for (let px = 0; px < WEAR; px++) {
      const u = (px + 0.5) / WEAR
      const v = (py + 0.5) / WEAR
      const wu = u + (fbm(u, v, 3, 2, 0.5, 9001) - 0.5) * 2 * w.warp
      const wv = v + (fbm(u, v, 3, 2, 0.5, 9002) - 0.5) * 2 * w.warp

      raw[py * WEAR + px] = fbm(wu, wv, w.period, 4, w.gain, 77)
      film[py * WEAR + px] = fbm(wu, wv, w.film.period, 3, 0.6, 11)
    }
  }

  const edge = percentile(raw, w.from)
  const full = percentile(raw, w.from + w.crisp)
  const rimOut = percentile(raw, Math.max(0, w.from - w.rim.width))
  const filmLow = percentile(film, w.film.from)
  const filmHigh = percentile(film, w.film.to)
  const patch = new Float32Array(size)
  const rgba = Buffer.alloc(size * 4)

  for (let py = 0; py < WEAR; py++) {
    for (let px = 0; px < WEAR; px++) {
      const index = py * WEAR + px
      const u = (px + 0.5) / WEAR
      const v = (py + 0.5) / WEAR
      const mottle = Math.min(1, Math.max(0, (fbm(u, v, 36, 2, 0.6, 5150) - 0.5) * 2.4 + 0.5))
      const inside = smooth(edge, full, raw[index])
      const rim = smooth(rimOut, edge, raw[index]) * (1 - inside)
      const dirt = smooth(filmLow, filmHigh, film[index]) * (1 - inside)
      const lit = inside * w.rub * (1 - w.mottle + w.mottle * mottle)
      const dark = Math.max(rim * w.rim.max * (0.6 + 0.4 * mottle), dirt * w.film.max)

      patch[index] = inside
      putSigned(rgba, index, lit - dark)
    }
  }

  return { png: encodePng(WEAR, WEAR, rgba), patch }
}

/**
 * grit: dust and fine flecks, one or two pixels each, shown at one to one and
 * at a prime size so it repeats against nothing else. Sparse, so it
 * compresses; wraps at the edges, so it has no seam.
 */
function gritPng(g) {
  const rgba = Buffer.alloc(g.size * g.size * 4)
  // A hash of the pixel and not a running generator: a generator read in
  // raster order leaves a lattice in the pixels, and a lattice of dots is
  // exactly what dust is not.
  const roll = (x, y, which) => lattice(x, y, 7000 + which)
  const set = (x, y, signed) => {
    const index = (((y % g.size) + g.size) % g.size) * g.size + (((x % g.size) + g.size) % g.size)
    const was = rgba[index * 4 + 3]

    if (was === 0 || quantise(Math.abs(signed)) > was) {
      putSigned(rgba, index, signed)
    }
  }

  for (let y = 0; y < g.size; y++) {
    for (let x = 0; x < g.size; x++) {
      const kind = roll(x, y, 0)

      if (kind < g.lip) {
        const alpha = (0.3 + 0.7 * roll(x, y, 1) ** 2) * g.lipMax
        set(x, y, alpha)

        if (roll(x, y, 2) < g.clump) {
          set(x + 1, y, alpha * 0.6)
          set(x, y + 1, alpha * 0.5)
        }
      } else if (kind < g.lip + g.cut) {
        const alpha = 0.5 + 0.5 * roll(x, y, 1)
        set(x, y, -alpha)

        if (roll(x, y, 2) < g.clump) {
          set(x + 1, y, -alpha * 0.7)
          set(x + 1, y + 1, -alpha * 0.5)
        }
      }
    }
  }

  return encodePng(g.size, g.size, rgba)
}

/**
 * light: the lip colour, alpha a floor of glow everywhere (the lamp behind
 * the coating, which shows through even where it is whole) plus the rest
 * through the worn patches, times the light's cap.
 */
function lightPng(l, patch) {
  const rgba = Buffer.alloc(WEAR * WEAR * 4)

  for (let index = 0; index < WEAR * WEAR; index++) {
    rgba.set([...rgb(LIP), quantise((l.floor + (1 - l.floor) * patch[index]) * l.max)], index * 4)
  }

  return encodePng(WEAR, WEAR, rgba)
}

// The variants (preview)

/*
 * One parameter block each, in the four layers.
 *   tone  size, period: the pixels and the cells of the smooth field; lip, cut:
 *         the alpha of its lightest and darkest, in the band's two colours.
 *   wear  period: cells of the patch field over the tile; from: the share of
 *         the tile that is not worn; crisp: how much further the edge takes to
 *         be fully worn; rub: the lip alpha of a worn patch; mottle: how much
 *         of it breaks up. rim: width (a share of the tile) and alpha of the
 *         dirt along the edge. film: the dirty film between patches.
 *   grit  size: tile in pixels; lip, cut: the share of pixels that are a fleck
 *         or a speck of dust; lipMax: a fleck's alpha cap; clump: the share
 *         that are two or three pixels.
 *   light max: the cap of the lamp's lit layer; floor: the share of it that
 *         shows through a whole coating.
 *   plate a TODAY block with these differences: lipScale, lipShare, lipWidth
 *         thin the lit side of the scratches, dash breaks them into runs,
 *         rubWeight puts more of them where the plate is worn.
 */
const VARIANTS = {
  light: {
    tone: { size: 128, period: 3, lip: 0.1, cut: 0.35 },
    wear: {
      period: 14,
      gain: 0.9,
      warp: 0.08,
      from: 0.86,
      crisp: 0.09,
      rub: 0.3,
      mottle: 0.5,
      rim: { width: 0.04, max: 0.7 },
      film: { period: 14, from: 0.55, to: 0.98, max: 0.35 },
    },
    grit: { size: 241, lip: 0.012, cut: 0.03, lipMax: 0.5, clump: 0.25 },
    light: { max: 1, floor: 0.6 },
    plate: {
      lines: { count: 0 },
      pits: { count: 260, lit: 0.3, litOpacity: 0.5, radius: [0.3, 0.8] },
      long: {
        count: 24,
        lipScale: 0.5,
        lipShare: 0.6,
        lipWidth: 0.8,
        dash: [
          [40, 130],
          [6, 30],
        ],
        rubWeight: 0.3,
      },
      stray: {
        count: 16,
        lipScale: 0.5,
        lipShare: 0.6,
        lipWidth: 0.8,
        dash: [
          [25, 70],
          [6, 30],
        ],
        rubWeight: 0.3,
      },
      short: { count: 300, length: [2, 14], lipScale: 0.5, rubWeight: 0.3 },
    },
  },
  medium: {
    tone: { size: 128, period: 3, lip: 0.12, cut: 0.5 },
    wear: {
      period: 14,
      gain: 0.9,
      warp: 0.09,
      from: 0.78,
      crisp: 0.09,
      rub: 0.38,
      mottle: 0.55,
      rim: { width: 0.05, max: 0.85 },
      film: { period: 16, from: 0.5, to: 0.97, max: 0.45 },
    },
    grit: { size: 241, lip: 0.02, cut: 0.05, lipMax: 0.6, clump: 0.3 },
    light: { max: 1, floor: 0.6 },
    plate: {
      lines: { count: 0 },
      pits: { count: 320, lit: 0.25, litOpacity: 0.5, radius: [0.3, 0.9] },
      long: {
        count: 22,
        lipScale: 0.4,
        lipShare: 0.5,
        lipWidth: 0.7,
        dash: [
          [25, 90],
          [8, 40],
        ],
        rubWeight: 0.6,
      },
      stray: {
        count: 18,
        lipScale: 0.4,
        lipShare: 0.5,
        lipWidth: 0.7,
        dash: [
          [18, 50],
          [8, 36],
        ],
        rubWeight: 0.6,
      },
      short: { count: 420, length: [2, 14], lipScale: 0.45, rubWeight: 0.6 },
    },
  },
  heavy: {
    tone: { size: 128, period: 4, lip: 0.14, cut: 0.7 },
    wear: {
      period: 14,
      gain: 0.9,
      warp: 0.1,
      from: 0.66,
      crisp: 0.09,
      rub: 0.5,
      mottle: 0.6,
      rim: { width: 0.06, max: 1 },
      film: { period: 18, from: 0.4, to: 0.95, max: 0.6 },
    },
    grit: { size: 241, lip: 0.022, cut: 0.055, lipMax: 0.7, clump: 0.3 },
    light: { max: 1, floor: 0.6 },
    plate: {
      lines: { count: 0 },
      pits: { count: 300, lit: 0.2, litOpacity: 0.45, radius: [0.3, 0.9] },
      long: {
        count: 18,
        lipScale: 0.35,
        lipShare: 0.4,
        lipWidth: 0.6,
        dash: [
          [14, 60],
          [10, 50],
        ],
        rubWeight: 0.85,
      },
      stray: {
        count: 16,
        lipScale: 0.35,
        lipShare: 0.4,
        lipWidth: 0.6,
        dash: [
          [10, 36],
          [10, 40],
        ],
        rubWeight: 0.85,
      },
      short: { count: 400, length: [2, 16], lipScale: 0.4, rubWeight: 0.85 },
    },
  },
}

function merge(base, over) {
  const out = { ...base }

  for (const [key, value] of Object.entries(over)) {
    out[key] =
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? merge(base[key], value)
        : value
  }

  return out
}

const siteName = /SITE_NAME\s*=\s*'([^']*)'/.exec(brand)?.[1]

/** The page for one variant: the real ground.css over --ground, the stamped name drawn as Ground.tsx draws it. */
function previewPage({ files, lamp }) {
  const stamped = (x, y) =>
    `<text class="ground__wordmark ground__wordmark--cut" x="${x - 1}" y="${y - 1}">${siteName}</text>` +
    `<text class="ground__wordmark ground__wordmark--lip" x="${x + 1}" y="${y + 1.2}">${siteName}</text>` +
    `<text class="ground__wordmark ground__wordmark--face" x="${x}" y="${y}">${siteName}</text>`
  const layers =
    files === null
      ? ''
      : `.ground__plate {
  background-image: url('${files.plate}'), url('${files.grit}'), url('${files.wear}'), url('${files.tone}');
  background-size: 768px 768px, ${files.gritSize}px ${files.gritSize}px, 768px 768px, 1536px 1536px;
}`
  const lampStyles =
    lamp === undefined
      ? ''
      : `
/* A static rendering of the light (014 research R10): a 480 px window that
   moves with the pointer onto a lit layer that stays fixed to the viewport. */
.ground__lamp {
  position: absolute;
  left: 0;
  top: 0;
  width: 480px;
  height: 480px;
  overflow: hidden;
  border-radius: 50%;
  mask-image: radial-gradient(closest-side, #000, transparent);
  transform: translate3d(${lamp.x - 240}px, ${lamp.y - 240}px, 0);
}
.ground__lamp-glow {
  width: 100vw;
  height: 100vh;
  background-image: url('${files.light}');
  background-size: 768px 768px;
  transform: translate3d(${240 - lamp.x}px, ${240 - lamp.y}px, 0);
}
/* A stand-in for the page, so that the pointer is in a gutter. */
.column {
  position: relative;
  width: 960px;
  height: 100vh;
  margin: 0 auto;
  background: var(--surface);
}`
  const lampMarkup =
    lamp === undefined
      ? ''
      : `<div class="ground__lamp"><div class="ground__lamp-glow"></div></div>`

  return `<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<title>${lamp === undefined ? 'ground preview' : 'ground preview with the light'}</title>
<link rel="stylesheet" href="../../src/styles/tokens.css">
<link rel="stylesheet" href="../../src/styles/ground.css">
<style>
@font-face { font-family: 'Fixel Text'; src: url('../../public/fonts/fixel-text.woff2') format('woff2'); font-weight: 100 900; }
@font-face { font-family: 'Fixel Display'; src: url('../../public/fonts/fixel-display.woff2') format('woff2'); font-weight: 100 900; }
html { background-color: var(--ground); }
body { margin: 0; }
${layers}${lampStyles}
</style>
</head>
<body>
<div class="ground" aria-hidden="true">
<div class="ground__plate"></div>
${lampMarkup}
<svg class="ground__mark" aria-hidden="true" focusable="false">
<defs>
<pattern id="ground-wordmark" patternUnits="userSpaceOnUse" width="460" height="220" patternTransform="rotate(-24)">
${stamped(0, 60)}${stamped(230, 160)}${stamped(-230, 160)}
</pattern>
</defs>
<rect width="100%" height="100%" fill="url(#ground-wordmark)"/>
</svg>
</div>
${lamp === undefined ? '' : '<div class="column"></div>'}
</body>
</html>
`
}

function runPreview() {
  mkdirSync(previewDir, { recursive: true })

  const sizes = {}

  for (const [name, spec] of Object.entries(VARIANTS)) {
    const { png: wear, patch } = wearLayer(spec.wear)
    const patchAt = (x, y) =>
      patch[Math.floor((y / TILE) * WEAR) * WEAR + Math.floor((x / TILE) * WEAR)]
    const plate = drawPlate(merge(TODAY, spec.plate), patchAt)
    const tone = tonePng(spec.tone)
    const grit = gritPng(spec.grit)
    const light = lightPng(spec.light, patch)
    const files = {
      plate: `${name}-plate.svg`,
      grit: `${name}-grit.png`,
      wear: `${name}-wear.png`,
      tone: `${name}-tone.png`,
      light: `${name}-light.png`,
      gritSize: spec.grit.size,
    }

    writeFileSync(join(previewDir, files.plate), plate)
    writeFileSync(join(previewDir, files.grit), grit)
    writeFileSync(join(previewDir, files.wear), wear)
    writeFileSync(join(previewDir, files.tone), tone)
    writeFileSync(join(previewDir, files.light), light)
    writeFileSync(join(previewDir, `preview-${name}.html`), previewPage({ files }))
    sizes[name] = {
      plate: Buffer.byteLength(plate),
      tone: tone.length,
      wear: wear.length,
      grit: grit.length,
      light: light.length,
    }

    if (name === 'medium') {
      writeFileSync(
        join(previewDir, 'preview-lamp.html'),
        previewPage({ files, lamp: { x: 170, y: 300 } }),
      )
    }
  }

  writeFileSync(join(previewDir, 'preview-baseline.html'), previewPage({ files: null }))

  for (const [name, parts] of Object.entries(sizes)) {
    const total = Object.values(parts).reduce((sum, bytes) => sum + bytes, 0)
    const verdict = total > BUDGET_BYTES ? 'OVER' : 'within'

    console.log(
      `${name}: ${Object.entries(parts)
        .map(([part, bytes]) => `${part} ${bytes}`)
        .join(
          ', ',
        )}, total ${total} bytes (${(total / 1024).toFixed(1)} KB), ${verdict} the ${BUDGET_BYTES} budget`,
    )
  }
}

// --- The file --------------------------------------------------------------

if (process.argv.includes('--preview')) {
  runPreview()
} else {
  const svg = drawPlate(TODAY, () => 0)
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
}
