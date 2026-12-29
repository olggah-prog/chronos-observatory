// Draws the icons of the app into frontend/public/icons: node tools/build_icons.cjs. Needs Playwright.
const { chromium } = require('playwright')
const path = require('node:path')

const at = (turn, r) => [256 + r * Math.cos(turn * Math.PI / 180), 256 - r * Math.sin(turn * Math.PI / 180)].map(value => value.toFixed(1))
const line = (turn, from, to, look) => `<path d="M${at(turn, from)} L${at(turn, to)}" ${look}/>`

// The wheel: its ring with the twelve signs, the horizon, and the Sun above it.
function icon(scale) {
  const signs = Array.from({ length: 12 }, (_, i) => line(i * 30, 150, 182, 'stroke="#aeb9ca" stroke-width="5"')).join('')
  const [x, y] = at(52, 88)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><radialGradient id="sky"><stop offset="0" stop-color="#14233a"/><stop offset="1" stop-color="#050b14"/></radialGradient></defs>
    <rect width="512" height="512" fill="url(#sky)"/><g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="none">
    <circle cx="256" cy="256" r="182" stroke="#dfe6f0" stroke-width="6"/><circle cx="256" cy="256" r="150" stroke="#dfe6f0" stroke-width="4"/>${signs}
    ${line(0, -150, 150, 'stroke="#aeb9ca" stroke-width="4" stroke-dasharray="12 12"')}
    <circle cx="${x}" cy="${y}" r="27" stroke="#e3c069" stroke-width="7"/><circle cx="${x}" cy="${y}" r="6" fill="#e3c069"/></g></svg>`
}

(async () => {
  const browser = await chromium.launch()
  for (const [name, size, scale] of [['apple-touch-icon', 180, 1.08], ['icon-192', 192, 1.08], ['icon-512', 512, 1.08], ['icon-maskable-512', 512, 0.9]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px}</style>${icon(scale)}`)
    await page.screenshot({ path: path.join(__dirname, '../frontend/public/icons', `${name}.png`) })
  }
  await browser.close()
})()
