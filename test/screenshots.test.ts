/**
 * End-to-end check on saved temple screenshots: tesseract OCR + pixel reading +
 * decision, against what the original Rust tool (Windows OCR) read from the
 * same images. Writes annotated PNGs to test-output/.
 *
 * temple3 and temple4 were taken with the old Rust overlay's text box on
 * screen (left of the badge); temple1 and temple5 are clean, so README
 * images come from those.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { createWorker, type Worker } from 'tesseract.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { analyze, doorDir } from '../src/analyze'
import { CYAN, titleParts } from '../src/decide'
import type { Prim } from '../src/prims'
import type { RgbaImage } from '../src/image'
import { maskToReadArea } from '../src/capture'
import { type Ocr, ocrPool, tesseractOcr } from '../src/ocr'
import { renderSvg } from '../src/render'
import { DEFAULT_CONFIG } from '../src/rooms'

interface Expected {
  slots: string[]
  current: number
  choices: string[]
  connections: number
}

const CASES: Record<string, Expected> = {
  temple1: {
    slots: ['Apex of Atzoatl', 'Shrine of Empowerment', 'Tempest Generator', 'Flame Workshop', 'Cellar', 'Banquet Hall', 'Explosives Room', 'Halls', 'Guardhouse', "Jeweller's Workshop", 'Cloister', 'Entrance', "Armourer's Workshop"],
    current: 4,
    choices: ['RIGHT CHANGE -> Sparring Room', 'LEFT CHANGE -> Hatchery'],
    connections: 6,
  },
  temple3: {
    slots: ['Apex of Atzoatl', 'Tempest Generator', 'Torment Cells', 'Pools of Restoration', 'Anomaly Research Lab', 'Guardhouse', "Armourer's Workshop", 'Tunnels', 'Halls', 'Vault', "Jeweller's Workshop", 'Entrance', 'Antechamber'],
    current: 6,
    choices: ['RIGHT UPGRADE -> Armoury', 'LEFT CHANGE -> Flame Workshop'],
    connections: 9,
  },
  temple4: {
    slots: ['Apex of Atzoatl', 'Hall of Mettle', 'Torment Cells', 'Pools of Restoration', 'Anomaly Research Lab', 'Guardhouse', 'Flame Workshop', 'Tunnels', 'Halls', 'Vault', "Jeweller's Workshop", 'Entrance', 'Sacrificial Chamber'],
    current: 6,
    choices: ['RIGHT UPGRADE -> Royal Forge', 'LEFT CHANGE -> Hatchery'],
    connections: 11,
  },
  // In-game 2026-12-02 (has an older badge drawn at the right edge). The last
  // incursion: upgrading Sacrificial Chamber beats a fresh Gemcutter's Workshop.
  temple6: {
    slots: ['Apex of Atzoatl', 'Storage Room', 'Cradle of Creation', 'Vault', 'Sparring Room', 'Sacrificial Chamber', 'Corruption Chamber', "Armourer's Workshop", 'Strongbox Chamber', 'Tunnels', 'Torment Cells', 'Entrance', 'Flame Workshop'],
    current: 5,
    choices: ['RIGHT UPGRADE -> Hall of Offerings', "LEFT CHANGE -> Gemcutter's Workshop"],
    connections: 15,
  },
  temple5: {
    slots: ['Apex of Atzoatl', 'Hall of Mettle', "Armourer's Workshop", 'Pools of Restoration', 'Hatchery', 'Halls', "Jeweller's Workshop", 'Locus of Corruption', 'Storage Room', 'Tombs', 'Cloister', 'Entrance', 'Workshop'],
    current: 10,
    choices: ['RIGHT CHANGE -> Sacrificial Chamber', 'LEFT CHANGE -> Vault'],
    connections: 12,
  },
}

let workers: Worker[] = []
let ocr: Ocr

beforeAll(async () => {
  // Same shape as the overlay: a pool of workers read side by side.
  workers = await Promise.all([0, 1, 2].map(() => createWorker('eng', 1, { cachePath: 'node_modules/.cache/tesseract' })))
  let n = 0
  const encode = (img: RgbaImage) => {
    const png = sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
      raw: { width: img.width, height: img.height, channels: 4 },
    }).png()
    // DUMP=1 saves every image sent to tesseract.
    if (process.env.DUMP) {
      mkdirSync('test-output/ocr', { recursive: true })
      void png.clone().toFile(`test-output/ocr/${String(n++).padStart(3, '0')}.png`)
    }
    return png.toBuffer()
  }
  ocr = ocrPool(workers.map((w) => tesseractOcr(w, encode)))
}, 120_000)

afterAll(async () => {
  await Promise.all(workers.map((w) => w.terminate()))
})

async function load(path: string): Promise<RgbaImage> {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) }
}

describe('region capture', () => {
  // Later captures only cover READ_AREA (the rest is black): the reading must not change.
  it('reads the same from the read area alone', async () => {
    const img = await load('testdata/temple6.webp')
    const keep = (log: string[]) => log.filter((l) => /^(slot|connections|current|choice|verdict|plan|cut off)/.test(l))
    const full = await analyze(img, ocr, DEFAULT_CONFIG)
    const part = await analyze(maskToReadArea(img), ocr, DEFAULT_CONFIG)
    expect(keep(part.log)).toEqual(keep(full.log))
  }, 60_000)
})

describe('screenshots', () => {
  mkdirSync('test-output', { recursive: true })
  for (const [name, want] of Object.entries(CASES)) {
    it(name, async () => {
      const path = `testdata/${name}.webp`
      const img = await load(path)
      const t0 = performance.now()
      const a = await analyze(img, ocr, DEFAULT_CONFIG)
      const ms = performance.now() - t0
      writeFileSync(`test-output/${name}.log`, `${ms.toFixed(0)} ms\n${a.log.join('\n')}\n`)
      const svg = renderSvg(a.prims, img.width, img.height)
      writeFileSync(`test-output/${name}.svg`, svg)
      await sharp(path).composite([{ input: Buffer.from(svg) }]).png().toFile(`test-output/${name}.png`)

      const slots = a.log.filter((l) => l.startsWith('slot')).map((l) => l.slice(9, 37).trim())
      expect(slots).toEqual(want.slots)
      expect(a.log).toContain(`current: ${want.current} (${want.slots[want.current]})`)
      const choices = a.log.filter((l) => l.startsWith('choice:')).map((l) => l.replace(/^choice: .*?(?=(RIGHT|LEFT) )/, ''))
      expect(choices).toEqual(want.choices)
      const conn = a.log.find((l) => l.startsWith('connections:'))!
      expect(conn.split(', ').length).toBe(want.connections)
    }, 120_000)
  }
})

/**
 * README images (README=1 npm test): real results from the clean screenshots,
 * plus an UPGRADE badge with two doors drawn by the same renderer on temple1,
 * since none of the test screenshots ends in an upgrade.
 */
describe.runIf(process.env.README)('README images', () => {
  it('writes docs/', async () => {
    const tile = { left: 1640, top: 595, width: 360, height: 285 }
    const upgrade: Prim = {
      type: 'badge',
      y: 610,
      margin: 8,
      s: 1,
      title: titleParts({ architect: '', kind: 'upgrade', target: null, rawTarget: '', right: true }),
      arrows: [doorDir(4, 1).dir, doorDir(4, 5).dir],
      caption: [`${doorDir(4, 1).name} + ${doorDir(4, 5).name}`, CYAN],
    }
    const upgradePng = await sharp('testdata/temple1.webp')
      .composite([{ input: Buffer.from(renderSvg([upgrade], 2000, 1125)) }])
      .png()
      .toBuffer()
    const tiles = [
      await sharp('test-output/temple5.png').extract(tile).png().toBuffer(),
      await sharp('test-output/temple3.png').extract(tile).png().toBuffer(),
      await sharp(upgradePng).extract(tile).png().toBuffer(),
      await sharp('test-output/temple4.png').extract(tile).png().toBuffer(),
    ]
    await sharp({ create: { width: 2 * tile.width + 10, height: 2 * tile.height + 10, channels: 4, background: '#0c0e12' } })
      .composite(tiles.map((input, i) => ({ input, left: (i % 2) * (tile.width + 10), top: Math.floor(i / 2) * (tile.height + 10) })))
      .png()
      .toFile('docs/badges.v8.png')
    await sharp('test-output/temple5.png').resize(1200).webp({ quality: 82 }).toFile('docs/example.v8.webp')
  })
})
