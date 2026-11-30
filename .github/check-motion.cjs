const assert = require('node:assert/strict');

async function movingFrames(page, target, name, samples = 5) {
  const frames = new Set();
  for (let i = 0; i < samples; i++) {
    const image = await target.screenshot({ timeout: 3000 });
    frames.add(image.toString('base64'));
    await page.waitForTimeout(90);
  }
  console.log('MOTION', name, frames.size + '/' + samples + ' distinct screenshots');
  assert.ok(frames.size > 1, name + ' stayed visually static');
}

module.exports = async function checkMotion(page) {
  const failures = [];
  async function check(name, run) {
    try { await run(); } catch (error) { failures.push(name + ': ' + error.message); }
  }

  await page.goto('/catalog');
  await check('Border beam', async () => {
    const save = page.locator('.save-animal[aria-pressed="false"]').first();
    const name = await save.getAttribute('aria-label');
    await save.scrollIntoViewIfNeeded();
    const clip = await save.boundingBox();
    await save.click();
    const flash = page.locator('.shelter-save-flash');
    await flash.waitFor({ state: 'attached' });
    const frames = new Set();
    for (let i = 0; i < 3; i++) {
      frames.add((await page.screenshot({ clip })).toString('base64'));
      await page.waitForTimeout(80);
    }
    console.log('MOTION Border beam', frames.size + '/3 distinct screenshots');
    assert.ok(frames.size > 1, 'Border beam stayed visually static');
    await page.locator('.shelter-save-flash').waitFor({ state: 'detached' });
    assert.ok(name);
  });

  await page.goto('/catalog/45');
  await check('Metal ring', async () => {
    const seal = page.locator('.shelter-apply-seal');
    await seal.scrollIntoViewIfNeeded();
    await seal.hover();
    console.log('MOTION metal fallback', await page.locator('[data-metal-fx-unsupported]').count());
    await movingFrames(page, page.locator('.public-animal-action :is(.metal-fx-root, .metal-fx-fallback)'), 'Metal ring');
  });

  await check('Gallery wave', async () => {
    const next = page.locator('.gallery-thumbs button').nth(1);
    await next.waitFor();
    const image = page.locator('.gallery-frame img');
    await image.scrollIntoViewIfNeeded();
    await page.evaluate(async src => {
      const img = new Image(); img.src = src; await img.decode();
    }, await next.locator('img').getAttribute('src'));
    await next.evaluate(button => button.click());
    await movingFrames(page, page.locator('.gallery-frame'), 'Gallery wave', 4);
    await next.press('ArrowLeft');
    assert.equal(await page.locator('.gallery-thumbs button').first().getAttribute('aria-pressed'), 'true');
  });

  await page.route('**/api/ai/status', route => route.fulfill({ json: {configured:true} }));
  let release;
  const answer = new Promise(resolve => { release = resolve; });
  await page.route('**/api/ai/chat', async route => {
    await answer;
    await route.fulfill({ contentType:'application/x-ndjson', body:'{"type":"delta","text":"测试回复"}\n{"type":"done"}\n' });
  });
  await page.goto('/assistant');
  const cat = page.locator('.shelter-assistant-cat canvas').first();
  await check('Idle cat', () => movingFrames(page, cat, 'Idle cat', 7));
  try {
    await page.locator('#assistant-question').fill('测试等待状态');
    await page.getByRole('button', { name:'发送', exact:true }).click();
    await check('Working cat', () => movingFrames(page, cat, 'Working cat', 7));
    await check('Thinking orb', () => movingFrames(page, page.locator('.assistant-messages .shelter-orb'), 'Thinking orb'));
  } finally { release(); }
  await page.getByText('测试回复', {exact:true}).waitFor();
  assert.equal(await page.locator('.assistant-messages .shelter-orb').count(), 0);
  assert.deepEqual(failures, []);
};
