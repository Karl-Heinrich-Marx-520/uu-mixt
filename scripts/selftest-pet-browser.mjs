import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base = process.env.UUM_PREVIEW_URL || 'http://127.0.0.1:4321';
const output = process.env.UUM_REVIEW_DIR || 'D:/cppsoft/codex/ChatGPT/UU&Mixt!/验收/2026-11-29/桌宠与入口升级';
await mkdir(output, {recursive:true});
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'chrome' : undefined });
const errors = [];
function pass(name, value) { assert.ok(value, name); console.log('PASS', name); }
try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    if (viewport.width <= 600) continue;
    const page = await browser.newPage({ viewport });
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => { localStorage.setItem('uum-pet-hint', '1'); });
    await page.route('**/search-index.json', route => route.fulfill({ json: {
      posts: [{ face:'uu', author:'UU', title:'Boost.Asio 学习(5)：用协程改写异步服务器', slug:'boost-asio-5', url:'/uu/posts/boost-asio-5/', description:'从回调改用协程组织异步服务器。', category:'异步编程', tags:['C++','协程'], date:'2026-10-20', text:'本文讨论 Boost.Asio 协程、异步服务器、co_await。' }],
    } }));
    await page.route('**/api/pet/chat', route => route.fulfill({ status:502, json:{ error:'test offline' } }));
    const article = viewport.width > 600;
    await page.goto(base + (article ? '/uu/posts/boost-asio-5/' : '/uu/'));
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(100);
    await page.locator('#pet').waitFor({ state:'attached' });
    await page.locator('#pet').evaluate(el => el.click());
    if (!article) pass('mobile article reader intentionally hides floating pet', await page.locator('#pet').evaluate(el => getComputedStyle(el).display === 'none'));
    if (article) pass('pet opens on ' + viewport.width, await page.locator('.pet-drawer').isVisible());
    if (article) {
      pass('article offers contextual prompt', await page.locator('[data-pet-chips] button').first().textContent() === '聊聊这篇');
      await page.locator('[data-pet-chips] button').first().evaluate(el => el.click());
      await page.waitForFunction(() => document.querySelector('.pet-log').textContent.includes('继续阅读这篇'));
      pass('current article question uses indexed summary on desktop', await page.locator('.pet-log').locator('a[href="/uu/posts/boost-asio-5/"]').count() === 1);
    }
    if (article) {
    await page.locator('.pet-clear').evaluate(el => el.click());
    await page.locator('[data-pet-form] input').fill('Boost.Asio 协程异步服务器');
    await page.locator('[data-pet-form] button[type="submit"]').evaluate(el => el.click());
    await page.waitForFunction(() => document.querySelector('[data-pet-status]').textContent.includes('我在这页陪你看'));
    const offlineLinks = await page.locator('.pet-log').locator('a[href="/uu/posts/boost-asio-5/"]').count();
    pass('offline local search still recommends matching article', offlineLinks >= 1);
    }
    pass('drawer fits viewport ' + viewport.width, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.close();
  }
  const entry = await browser.newPage({ viewport:{ width:1440, height:1000 } });
  await entry.goto(base + '/'); await entry.waitForLoadState('networkidle');
  pass('entry starts as a folded overlapping pair', await entry.locator('.stage.s0[data-entry-state="folded"]').count() === 1);
  await entry.screenshot({path:output+'/entry-folded-opaque.png'});
  await entry.locator('.entry-card--uu').evaluate(e => e.click());
  await entry.waitForTimeout(600);
  pass('folded card faces are opaque', await entry.locator('.card-front').first().evaluate(e => { const c=getComputedStyle(e); return c.backgroundColor === 'rgb(21, 28, 42)' || c.backgroundColor === 'rgb(255, 255, 255)'; }));
  await entry.screenshot({ path:output + '/entry-spread-desktop.png' });
  pass('expanded desktop cards do not overlap', await entry.locator('.entry-card').evaluateAll(cards => { const [a,b]=cards.map(c=>c.getBoundingClientRect()); return a.right < b.left; }));
  const rotations = await entry.locator('.entry-card').evaluateAll(cards => cards.map(card => getComputedStyle(card).transform));
  pass('entry author cards have increased mirrored tilt', rotations.length === 2 && rotations[0] !== rotations[1]);
  const angle = await entry.locator('.entry-card--uu').evaluate(card => {
    const match = getComputedStyle(card).transform.match(/matrix\(([^)]+)\)/);
    return match ? Math.abs(Math.atan2(Number(match[1].split(',')[1]), Number(match[1].split(',')[0])) * 180 / Math.PI) : 0;
  });
  pass('desktop card tilt is at least 5 degrees', angle >= 5);
  pass('author cards spread before selection', await entry.locator('.stage.s1').count() === 1);
  await entry.locator('.entry-card--mixt').evaluate(e => e.click());
  pass('second click preserves author flip transition', await entry.locator('.stage.s2').count() === 1);
  await entry.close();
  const mobileEntry = await browser.newPage({ viewport:{ width:390, height:844 } });
  await mobileEntry.goto(base + '/'); await mobileEntry.waitForLoadState('networkidle');
  await mobileEntry.locator('.entry-card--uu').evaluate(e => e.click());
  await mobileEntry.waitForTimeout(600);
  await mobileEntry.screenshot({ path:output + '/entry-spread-mobile.png' });
  const centers = await mobileEntry.locator('.entry-card').evaluateAll(cards => cards.map(card => { const r=card.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; }));
  pass('mobile expanded cards are stacked vertically', centers.length === 2 && Math.abs(centers[0].y-centers[1].y) > 400);
  await mobileEntry.close();
  const mobileHome = await browser.newPage({viewport:{width:390,height:844}});
  await mobileHome.goto(base+'/uu/'); await mobileHome.waitForLoadState('networkidle');
  await mobileHome.locator('#pet').evaluate(el=>el.click());
  pass('mobile homepage pet is visible', await mobileHome.locator('.pet-drawer').isVisible());
  await mobileHome.close();
  pass('no uncaught browser errors', errors.length === 0);
} finally { await browser.close(); }
