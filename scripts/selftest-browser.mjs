import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import config from '../astro.config.mjs';

const base = process.env.UUM_PREVIEW_URL || 'http://127.0.0.1:4321';
const output = process.env.UUM_REVIEW_DIR || 'D:/cppsoft/codex/ChatGPT/UU&Mixt!/验收/2026-11-29';
await mkdir(output, { recursive: true });
const channel = process.env.UUM_BROWSER_CHANNEL || (process.platform === 'win32' ? 'chrome' : undefined);
const browser = await chromium.launch({ channel, headless: true });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('pageerror', (error) => errors.push(error.message));
await page.addInitScript(() => {
  localStorage.setItem('uum-mode', 'dark');
  window.__copied = [];
  document.addEventListener('DOMContentLoaded', () => { window.uumCopyText = async (text) => { window.__copied.push(text); return true; }; });
});

function expect(value, message) { assert.ok(value, message); console.log('PASS', message); }
async function noOverflow() { return await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1); }
try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const [path, name] of [['/', 'entry'], ['/uu/', 'uu'], ['/mixt/', 'mixt']]) {
      await page.goto(base + path); await page.waitForLoadState('networkidle');
      expect(await noOverflow(), name + ' no horizontal overflow at ' + viewport.width);
      await page.screenshot({ path: output + '/' + name + '-' + viewport.width + '-dark.png' });
      await page.locator('[data-action="toggle-mode"]').click();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: output + '/' + name + '-' + viewport.width + '-light.png' });
      expect(await noOverflow(), name + ' light mode fits at ' + viewport.width);
    }
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.goto(base + '/');
  await page.locator('.entry-card--uu').evaluate(e => e.click());
  expect(await page.locator('.stage.s1').count(), 'entry expands folded author cards');
  const selectedRotation = await page.locator('.entry-card--uu').evaluate(e => getComputedStyle(e).transform);
  expect(selectedRotation !== 'none', 'expanded author cards remain tilted');
  await page.locator('.entry-card--mixt').evaluate(e => e.click());
  expect(await page.locator('.stage.s2').count(), 'second click flips selected author card');
  await page.waitForTimeout(1500);
  await page.goto(base + '/'); await page.waitForLoadState('networkidle');
  await page.locator('.entry-card--uu').evaluate(e => e.click());
  await page.keyboard.press('Escape');
  expect(await page.locator('.stage.s0').count() === 1, 'Escape folds author cards');
  await page.locator('.entry-card--uu').evaluate(e => e.click());
  await page.locator('.entry-card--mixt').evaluate(e => e.click());
  expect(await page.locator('.stage.s2').count(), 'second click selects and flips Mixt card');
  await page.waitForURL('**/mixt/');
  expect(true, 'entry transition arrives at selected author');

  const articlePath = '/mixt/posts/cve-2022-0847/';
  await page.goto(base + articlePath); await page.waitForLoadState('networkidle');
  expect(!(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.includes('/vendor/mermaid-')))), 'ordinary article does not download Mermaid');
  for (const viewport of [{width:1440,height:1000}, {width:390,height:844}]) {
    await page.setViewportSize(viewport);
    await page.goto(base + articlePath); await page.waitForLoadState('networkidle');
    await page.locator('[data-focus-mode]').click();
    expect(await page.evaluate(() => document.documentElement.classList.contains('focus-mode')), 'focus mode enters at ' + viewport.width);
    expect(await page.locator('.site-header').isHidden() && await page.locator('.toc').isHidden(), 'focus mode hides header and TOC');
    expect(await page.locator('main.page > .page').evaluate(e => getComputedStyle(e).paddingTop === '0px'), 'focus mode avoids nested top padding');
    expect(await noOverflow(), 'focus mode fits viewport');
    await page.waitForTimeout(220);
    await page.screenshot({path:output+'/focus-'+viewport.width+'.png'});
    await page.locator('.focus-exit').click();
    expect(await page.locator('.site-header').isVisible(), 'focus mode exits by button');
    await page.keyboard.press('f');
    expect(await page.locator('.focus-exit').count() === 1, 'F enters focus');
    await page.keyboard.press('Escape');
    expect(await page.locator('.focus-exit').count() === 0, 'Escape exits focus');
  }

  await page.setViewportSize({width:1440,height:1000});
  await page.goto(base + articlePath); await page.waitForLoadState('networkidle');
  const first = page.locator('.code-block').first();
  const original = await first.evaluate((b) => b._codeLines.join('\n'));
  await first.locator('[data-action="copy-code"]').click();
  expect(await page.evaluate(() => window.__copied.at(-1)) === original, 'copy code excludes injected line numbers');
  await first.locator('.code-line-link').nth(1).click();
  await first.locator('.code-line-link').nth(4).click({modifiers:['Shift']});
  expect(await first.locator('.line.is-selected').count() === 4, 'Shift selects inclusive line range');
  await first.locator('[data-action="copy-code"]').click();
  expect(await page.evaluate(() => window.__copied.at(-1)) === original.split('\n').slice(1,5).join('\n'), 'copy selected range contains original text');
  await first.locator('[data-action="link-code-range"]').click();
  const link = await page.evaluate(() => window.__copied.at(-1));
  expect(link.endsWith('#code-1L2-L5'), 'range link preserves selected bounds');
  await page.goto(link); await page.waitForLoadState('networkidle');
  expect(await page.locator('#code-1 .line.is-selected').count() === 4, 'opening range link restores highlighting');
  expect(await page.locator('#code-1L2').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>0&&r.bottom<innerHeight;}), 'range link scrolls to selected line');
  await first.locator('[data-action="wrap-code"]').click();
  expect(await first.evaluate(e=>e.classList.contains('wrap-code')), 'code wrap toggles');
  await first.locator('[data-action="collapse-code"]').click();
  expect(await first.locator('pre').isHidden(), 'code collapses');
  await first.locator('[data-action="collapse-code"]').click();
  expect(await first.locator('pre').isVisible(), 'code expands');
  await first.locator('[data-action="collapse-code"]').click();
  await page.evaluate(() => { location.hash = 'code-1L3-L5'; });
  await page.waitForFunction(() => document.querySelector('#code-1 [data-action="collapse-code"]').getAttribute('aria-expanded') === 'true');
  expect(await first.locator('pre').isVisible() && await first.locator('[data-action="collapse-code"]').textContent() === '折叠', 'range navigation expands code and restores button state');
  await page.keyboard.press('Escape');
  expect(await first.locator('.line.is-selected').count() === 0, 'Escape clears code selection');

  const md = [
    '## 图表演示', '这是一份本地浏览器验收样例。',
    '### 流程图', '```mermaid\nflowchart LR\n A[客户端] --> B{缓存命中?}\n B -->|是| C[返回内容]\n B -->|否| D[服务器]\n```',
    '#### 时序图', '```mermaid\nsequenceDiagram\n participant C as 客户端\n participant S as 服务器\n C->>S: 请求文章\n S-->>C: Markdown 页面\n```',
    '##### 状态图', '```mermaid\nstateDiagram-v2\n [*] --> Reading\n Reading --> Focus: F\n Focus --> Reading: Escape\n```',
    '###### 代码演示', '```js\nconst first = 1;\nconst second = 2;\nconsole.log(first + second);\n```',
    '```mermaid\nflowchart LR\n invalid[\n```',
  ].join('\n\n');
  const processor = await createMarkdownProcessor(config.markdown);
  const rendered = await processor.render(md);
  const template = await readFile('dist' + articlePath + 'index.html', 'utf8');
  const start = template.indexOf('<div class="prose"');
  const proseStart = template.indexOf('>', start)+1;
  const end = template.indexOf('<nav class="post-nav"', proseStart);
  expect(start>=0&&end>proseStart, 'browser fixture uses actual article shell');
  const tail = template.slice(proseStart,end);
  const lastClose = tail.lastIndexOf('</div>');
  const fixture = template.slice(0,proseStart)+rendered.code+tail.slice(lastClose)+template.slice(end);
  await page.route('**/__reading-fixture/', route=>route.fulfill({contentType:'text/html',body:fixture}));
  await page.goto(base + '/__reading-fixture/'); await page.waitForLoadState('networkidle');
  for(let i=0;i<3;i++) {
    await page.locator('.diagram-figure').nth(i).scrollIntoViewIfNeeded();
    await page.waitForFunction(i=>document.querySelectorAll('.diagram-figure')[i].dataset.state==='ready',i);
  }
  expect(await page.locator('.diagram-canvas svg').count() === 3, 'flowchart, sequence and state diagrams render');
  expect(await page.locator('.diagram-source .code-block').count() === 0, 'Mermaid source stays separate from enhanced code');
  await page.locator('.diagram-figure').first().locator('[data-action="diagram-copy"]').click();
  expect((await page.evaluate(()=>window.__copied.at(-1))).startsWith('flowchart LR'), 'diagram source copies');
  await page.locator('.diagram-figure').first().locator('[data-action="diagram-fullscreen"]').click();
  expect(await page.locator('.diagram-dialog').isVisible(), 'diagram preview opens');
  await page.waitForFunction(()=>{ const e=document.querySelector('.diagram-dialog img');return e&&e.complete&&e.naturalWidth>0; });
  expect(true, 'diagram preview image loads');
  await page.keyboard.press('Escape');
  expect(await page.locator('.diagram-dialog').count() === 0, 'diagram preview closes with Escape');
  await page.locator('[data-action="toggle-mode"]').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.diagram-figure')].slice(0,3).every(f=>f.dataset.state==='ready'&&f.dataset.mode===document.documentElement.dataset.mode.replace('light','default')));
  expect(true, 'rendered diagrams follow light/dark mode');
  await page.locator('.diagram-figure').last().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelectorAll('.diagram-figure')[3].dataset.state==='error');
  expect(await page.locator('.diagram-figure').last().locator('details').evaluate(e=>e.open), 'invalid diagram exposes readable source');
  await page.setViewportSize({width:390,height:844});
  await page.locator('.diagram-figure').first().scrollIntoViewIfNeeded();
  expect(await noOverflow(), 'diagrams fit mobile width');
  await page.screenshot({path:output+'/diagrams-mobile.png'});
  expect(errors.length === 0, 'no uncaught browser errors: '+errors.join(';'));
  console.log('Browser acceptance passed. Screenshots:', output);
} finally { await browser.close(); }
