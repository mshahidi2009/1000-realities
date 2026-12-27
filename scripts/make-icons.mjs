// Draws the app icon (a glowing tree of futures) as PNGs and an SVG, with no image library.
// Run: node scripts/make-icons.mjs
// Also writes the iPhone app's icon (1024, no transparency, as Apple requires) and launch screen.
import { existsSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [5, 7, 13]
const COLORS = ['#ffc53d', '#b26bff', '#4da3ff', '#2fe0b0', '#ff4d5e', '#b26bff', '#4da3ff', '#ffc53d', '#2fe0b0']
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

// The tree, in 0..1 units, kept inside the middle so a round or squircle mask never clips it.
const now = [0.24, 0.5]
const mids = [[0.47, 0.32], [0.47, 0.5], [0.47, 0.68]]
const ends = []
mids.forEach(([, y], i) => [-0.075, 0, 0.075].forEach((d, j) => ends.push({ p: [0.74, y + d * (i === 1 ? 1 : 1) + (i - 1) * 0.02], c: COLORS[i * 3 + j], from: i })))
const lines = [
  ...mids.map((m) => ({ a: now, b: m, c: '#8fa6d6', w: 0.012 })),
  ...ends.map((e) => ({ a: mids[e.from], b: e.p, c: e.c, w: 0.008 })),
]
const dots = [{ p: now, c: '#ffc53d', r: 0.045 }, ...mids.map((m) => ({ p: m, c: '#cfd8f0', r: 0.026 })), ...ends.map((e) => ({ p: e.p, c: e.c, r: 0.028 }))]

function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}

// zoom < 1 draws the icon smaller in the middle of a plain background (the launch screen).
function render(size, { zoom = 1, alpha = true } = {}) {
  const px = Buffer.alloc(size * size * 4)
  const aa = 1.2 / (size * zoom)
  const lo = Math.floor(size * (0.5 - zoom / 2)), hi = Math.ceil(size * (0.5 + zoom / 2))
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x < lo || x >= hi || y < lo || y >= hi) {
        const i = (y * size + x) * 4
        px[i] = BG[0]; px[i + 1] = BG[1]; px[i + 2] = BG[2]; px[i + 3] = 255
        continue
      }
      const u = 0.5 + ((x + 0.5) / size - 0.5) / zoom, v = 0.5 + ((y + 0.5) / size - 0.5) / zoom
      // background: deep navy with a faint purple bloom behind the tree
      const g = Math.exp(-((u - 0.5) ** 2 + (v - 0.5) ** 2) / 0.08)
      let col = [BG[0] + 16 * g, BG[1] + 12 * g, BG[2] + 34 * g]
      const add = (c, a) => { col = col.map((k, i) => k + (c[i] - k) * Math.max(0, Math.min(1, a))) }
      const glow = (c, a) => { col = col.map((k, i) => Math.min(255, k + c[i] * a)) }
      for (const l of lines) {
        const d = segDist(u, v, l.a, l.b)
        glow(hex(l.c), 0.18 * Math.exp(-(d * d) / (l.w * l.w * 9)))
        add(hex(l.c), (l.w / 2 - d) / aa + 0.5)
      }
      for (const o of dots) {
        const d = Math.hypot(u - o.p[0], v - o.p[1])
        glow(hex(o.c), 0.55 * Math.exp(-(d * d) / (o.r * o.r * 4)))
        add(hex(o.c), (o.r - d) / aa + 0.5)
        add([255, 255, 255], ((o.r * 0.35 - d) / aa + 0.5) * 0.6)
      }
      const i = (y * size + x) * 4
      px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255
    }
  }
  return png(size, px, alpha)
}

function png(size, rgba, alpha = true) {
  if (!alpha) {
    const rgb = Buffer.alloc(size * size * 3)
    for (let p = 0; p < size * size; p++) rgba.copy(rgb, p * 3, p * 4, p * 4 + 3)
    rgba = rgb
  }
  const ch = alpha ? 4 : 3
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, c])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = alpha ? 6 : 2
  const row = size * ch
  const raw = Buffer.alloc(size * (row + 1))
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (row + 1) + 1, y * row, (y + 1) * row)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), render(size))
}

// The iPhone app (only once the ios folder exists: npx cap add ios).
const ios = new URL('../ios/App/App/Assets.xcassets/', import.meta.url)
if (existsSync(ios)) {
  writeFileSync(new URL('AppIcon.appiconset/AppIcon-512@2x.png', ios), render(1024, { alpha: false }))
  const splash = render(2732, { zoom: 0.16, alpha: false })
  for (const n of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) writeFileSync(new URL(`Splash.imageset/${n}`, ios), splash)
}

const P = (n) => (n * 100).toFixed(1)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect width="100" height="100" rx="22" fill="#05070d"/>
${lines.map((l) => `<line x1="${P(l.a[0])}" y1="${P(l.a[1])}" x2="${P(l.b[0])}" y2="${P(l.b[1])}" stroke="${l.c}" stroke-width="${P(l.w)}" stroke-linecap="round"/>`).join('\n')}
${dots.map((o) => `<circle cx="${P(o.p[0])}" cy="${P(o.p[1])}" r="${P(o.r)}" fill="${o.c}"/>`).join('\n')}
</svg>\n`
writeFileSync(new URL('../public/icon.svg', import.meta.url), svg)
console.log('icons written')
