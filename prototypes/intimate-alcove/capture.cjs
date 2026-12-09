const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const out = path.join(__dirname, 'screenshots');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl']
  });
  const failures = [];

  async function render(name, viewport) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    page.on('pageerror', error => failures.push(name + ': ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error') failures.push(name + ' console: ' + message.text());
    });
    const response = await page.goto('http://127.0.0.1:4173/prototypes/intimate-alcove/', { waitUntil: 'networkidle', timeout: 30000 });
    assert.ok(response && response.ok(), name + ': prototype page did not load');
    await page.waitForFunction(() => window.__ALCOVE_READY__ === true, null, { timeout: 15000 });
    await page.waitForTimeout(1400);
    assert.ok(await page.locator('#alcove-controls').count(), name + ': cinematic HUD missing');
    await page.locator('#alcove-next').click();
    await page.waitForFunction(() => document.getElementById('alcove-title').textContent === 'THE DRAPERY');
    await page.locator('#alcove-prev').click();
    await page.waitForFunction(() => document.getElementById('alcove-title').textContent === 'THE ALCOVE');
    await page.waitForTimeout(900);
    const metrics = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
      return {
        canvas: !!canvas,
        width: canvas ? canvas.width : 0,
        height: canvas ? canvas.height : 0,
        webgl: !!gl,
        renderer: !!window.THREE,
        experience: !!window.__ALCOVE__,
        hud: !!document.getElementById('alcove-controls'),
        revision: window.THREE ? window.THREE.REVISION : null
      };
    });
    assert.ok(metrics.canvas && metrics.width > 0 && metrics.height > 0, name + ': canvas missing');
    assert.ok(metrics.webgl && metrics.renderer, name + ': WebGL / Three.js did not initialize');
    assert.ok(metrics.experience && metrics.hud, name + ': interactive experience did not initialize');
    await page.screenshot({ path: path.join(out, name + '.png'), fullPage: true });
    await fs.promises.writeFile(path.join(out, name + '.json'), JSON.stringify({ viewport, metrics }, null, 2));
    await page.close();
  }

  try {
    await render('alcove-mobile-390x844', { width: 390, height: 844 });
    await render('alcove-desktop-1440x900', { width: 1440, height: 900 });
    assert.deepEqual(failures, [], failures.join('\n'));
  } finally {
    await browser.close();
  }
  console.log('Rendered mobile and desktop Three.js screenshots successfully.');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
