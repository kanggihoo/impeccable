import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createFakeAgent } from '../tests/live-e2e/agent.mjs';
import { bootFixtureSession } from '../tests/live-e2e/session.mjs';
import { waitForHandshake, pickElement, setCount, clickGo, waitForCycling, waitForBarHidden } from '../tests/live-e2e/ui.mjs';

test('×4 shows four alternatives in place and accepts the fourth', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const agent = createFakeAgent();
  const generate = agent.generateVariants;
  agent.generateVariants = async (event, context) => {
    assert.equal(event.count, 4);
    const result = await generate(event, context);
    result.variants.push({ innerHtml: '<h1 class="hero-title">Fourth choice</h1>', params: [] });
    return result;
  };
  const { page, teardown } = await bootFixtureSession({
    name: 'static-html',
    fixtureRoot: fileURLToPath(new URL('../tests/live-e2e/fixtures/static-html/', import.meta.url)),
    fixture: {
      config: { files: ['index.html'], insertBefore: '</body>', commentSyntax: 'html' },
      runtime: {
        install: ['true'],
        devCommand: ['python3', '-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'],
        readyPattern: 'Serving HTTP on 127\\.0\\.0\\.1 port (\\d+)',
        readyTimeoutMs: 30000,
      },
    },
    browser, agent,
    wrapTarget: () => ({ tag: 'h1', classes: 'hero-title' }),
    log: msg => t.diagnostic(msg),
  });
  try {
    await waitForHandshake(page);
    await pickElement(page, 'h1.hero-title');
    await setCount(page, 4);
    await clickGo(page);
    await waitForCycling(page, 4, { timeout: 12000 });
    const counter = page.locator('#impeccable-live-variant-counter');
    await counter.filter({ hasText: '1/4' }).waitFor({ timeout: 4000 });
    for (const n of [2, 3, 4]) {
      await page.keyboard.press('ArrowRight');
      await counter.filter({ hasText: n + '/4' }).waitFor({ timeout: 4000 });
    }
    await page.getByText('Fourth choice').waitFor({ timeout: 4000 });
    await page.keyboard.press('Enter');
    await waitForBarHidden(page);
    assert.equal(await page.locator('h1.hero-title:visible').innerText(), 'Fourth choice');
  } finally {
    await teardown();
  }
});
