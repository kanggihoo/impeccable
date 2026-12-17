import { createServer } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { startLiveServer, stopLiveServer, runEngineSync } from '../tests/live-e2e/session.mjs';

test('Live review uses the real browser detector and helper', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'impeccable-review-'));
  t.after(() => {
    stopLiveServer(cwd);
    rmSync(cwd, { recursive: true, force: true });
  });
  const { port, token } = startLiveServer(cwd);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  const requests = [];
  page.on('request', req => {
    if (req.method() !== 'POST' || !req.url().includes('/events?')) return;
    const { type, message } = req.postDataJSON();
    if (type === 'steer' || type === 'generate') requests.push({ type, message });
  });
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<!doctype html><body>
      <h1 id="headline">Title</h1>
      <button onclick="window.clicked=true" style="height:40px">Action</button>
      <button style="height:40px">Action</button>
      <div id="motion" style="width:120px;height:50px;transition:transform .5s cubic-bezier(.34,1.56,.64,1)">Motion</div>
      <div style="height:30px;background:repeating-linear-gradient(45deg,red 0 2px,blue 2px 4px)"></div>
      <script src="http://localhost:${port}/live.js?token=${token}"></script>
    </body>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  const panel = page.locator('#impeccable-live-review');
  const detect = page.locator('#impeccable-live-detect-toggle');
  await detect.click();
  await panel.getByText(/bounce-easing/).first().waitFor();
  await panel.getByText(/페이지 전체/).first().waitFor();
  const jump = panel.locator('.target').filter({ hasText: 'motion' });
  await jump.click();
  await page.locator('.impeccable-spotlight').first().waitFor({ state: 'attached' });
  await jump.click();
  await page.locator('.impeccable-spotlight').first().waitFor({ state: 'detached' });
  assert.equal(requests.length, 0);
});
