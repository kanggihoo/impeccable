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
      <div id="stripes" style="height:30px;background:repeating-linear-gradient(45deg,red 0 2px,blue 2px 4px)"></div>
      <script src="http://localhost:${port}/live.js?token=${token}"></script>
    </body>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  await page.goto('http://127.0.0.1:' + server.address().port + '/?secret=private#/items/9?filter=hidden');
  const panel = page.locator('#impeccable-live-review');
  const detect = page.locator('#impeccable-live-detect-toggle');
  const review = page.locator('#impeccable-live-review-toggle');
  const pick = page.locator('#impeccable-live-pick-toggle');
  const addNote = async (selector, note) => {
    if (await pick.getAttribute('data-active') !== 'true') await panel.getByText('Pick 켜기').click();
    await page.locator(selector).click();
    const input = panel.getByRole('textbox');
    await input.pressSequentially(note);
    assert.equal(await input.inputValue(), note);
    await panel.getByText('메모 담기').click();
  };
  await review.click();
  await panel.getByText(/polling 없음/).waitFor();
  await addNote('#headline', 'Old note');
  const edit = panel.getByRole('button', { name: '수정', exact: true });
  const input = panel.getByRole('textbox');
  await edit.click();
  assert.equal(await input.inputValue(), 'Old note');
  await input.fill('Cancelled');
  await panel.getByText('취소', { exact: true }).click();
  assert.equal(await panel.locator('.queue .item p').innerText(), 'Old note');
  await edit.click();
  await input.fill('Title case');
  await panel.getByText('닫기').click();
  await review.click();
  assert.equal(await input.inputValue(), 'Title case');
  assert.equal(await panel.getByText('복사', { exact: true }).isDisabled(), true);
  await panel.getByText('수정 저장').click();
  assert.equal(await panel.locator('.queue .item').count(), 1);
  await panel.getByText('빼기').click();
  await panel.getByText('실행 취소').click();
  assert.equal(await panel.locator('.queue .item p').innerText(), 'Title case');
  await panel.getByText('닫기').click();
  await detect.click();
  await panel.getByText(/bounce-easing/).first().waitFor();
  await panel.getByText(/페이지 전체/).first().waitFor();
  const hint = panel.getByText(/위치 후보 · .*stripes/);
  await hint.click();
  await page.locator('.impeccable-spotlight-backdrop.impeccable-visible').waitFor();
  await hint.click();
  await page.locator('.impeccable-spotlight-backdrop.impeccable-visible').waitFor({ state: 'detached' });
  const jump = panel.locator('.target').filter({ hasText: 'motion' });
  await jump.click();
  await page.locator('.impeccable-spotlight').first().waitFor({ state: 'attached' });
  await jump.click();
  await page.locator('.impeccable-spotlight').first().waitFor({ state: 'detached' });
  const include = panel.locator('article').filter({ hasText: 'bounce-easing' }).getByRole('button');
  await include.click();
  await addNote('body > button:first-of-type', 'Button 1');
  assert.equal(await page.evaluate(() => !!window.clicked), false);
  assert.equal(await panel.locator('.queue .item').count(), 3);
  await panel.locator('.queue .row').filter({ hasText: 'bounce-easing' }).getByText('빼기').click();
  assert.equal(await include.getAttribute('aria-pressed'), 'false');
  await include.click();
  await detect.click();
  const send = panel.getByText('선택한 3건 보내기');
  await page.evaluate(() => location.hash = '/other');
  await send.click();
  assert.equal(requests.length, 0);
  await page.evaluate(() => location.hash = '/items/9?filter=hidden');
  // A new node matching a previously unique selector is not the same target.
  await page.evaluate(() => {
    window.oldHeading = document.getElementById('headline');
    window.oldHeading.replaceWith(window.oldHeading.cloneNode(true));
  });
  await send.click();
  assert.equal(requests.length, 0);
  await page.evaluate(() => document.getElementById('headline').replaceWith(window.oldHeading));

  await page.route('**/events?*', route => route.request().method() === 'POST'
    ? route.abort() : route.continue(), { times: 1 });
  await send.click();
  await send.waitFor();
  assert.equal(requests.length, 1);
  await send.click();
  await panel.getByText('선택한 0건 보내기').waitFor();
  assert.equal(requests.length, 2);
  assert.equal(requests[0].message, requests[1].message);
  const event = JSON.parse(runEngineSync('live-poll', ['--types=steer', '--timeout=5000'], { cwd }));
  assert.equal(event.type, 'steer');
  assert.equal(event.message, requests[1].message);
  assert.match(event.pageUrl, /\/#\/items\/9$/);
  assert.doesNotMatch(event.pageUrl, /secret|filter/);
  const items = JSON.parse(event.message.split('\n').slice(1).join('\n'));
  assert.deepEqual(items.map(row => row.source), ['Pick', 'Pick', 'Detect']);
  assert.equal(items[0].note, 'Title case');
  assert.match(items[1].selector, /button:nth-of-type\(1\)/);
  assert.equal(items[2].rule, 'bounce-easing');
  assert.doesNotMatch(event.message, /outerHTML|cssCustomProperties|onclick/);
  runEngineSync('live-poll', ['--reply', event.id, 'steer_done', 'Test only. No changes.'], { cwd });
  await page.locator('#impeccable-live-page-chat-input:enabled').waitFor({ state: 'attached' });
  await page.evaluate(() => {
    const stripes = document.getElementById('stripes');
    const other = stripes.cloneNode(true);
    other.id = 'another';
    stripes.after(other);
  });
  await detect.click();
  await panel.getByText(/repeating-stripes-gradient/).first().waitFor();
  assert.equal(await hint.count(), 0, 'two candidates must not imply a unique location');
  await page.setViewportSize({ width: 390, height: 844 });
  const before = await panel.boundingBox();
  await panel.getByText('위치 이동').click();
  const after = await panel.boundingBox();
  assert.ok(after.y > before.y && after.y + after.height < 844);
  assert.equal(await page.evaluate(() => window.innerWidth), 390);
  await page.setViewportSize({ width: 1280, height: 720 });
  await panel.getByText('닫기').click();
  await page.locator('#headline').click();
  await page.locator('#impeccable-live-selection-pill').waitFor();
});
