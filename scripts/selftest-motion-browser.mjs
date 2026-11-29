import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.UUM_PREVIEW_URL || 'http://127.0.0.1:4321';
const output = process.env.UUM_REVIEW_DIR || 'D:/cppsoft/codex/ChatGPT/UU&Mixt!/验收/2026-11-29/动效';
await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:process.env.UUM_BROWSER_CHANNEL || (process.platform === 'win32' ? 'chrome' : undefined)});
const errors=[];
const page=await browser.newPage({viewport:{width:1440,height:1000}});
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
  localStorage.setItem('uum-mode','dark');
  window.__motion=[];
  window.__circular=[];
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){
    if(options?.pseudoElement==='::view-transition-new(root)') window.__circular.push(frames);
    return animate.call(this,frames,options);
  };
  document.addEventListener('animationstart',e=>window.__motion.push(e.animationName),true);
  window.addEventListener('pageswap',event=>{
    sessionStorage.setItem('test-out-transition',String(!!event.viewTransition));
  });
  window.addEventListener('pagereveal',event=>{
    if(event.viewTransition) event.viewTransition.ready.then(()=>{
      window.__transitionNames=[...document.querySelectorAll('[data-transition-active]')].map(e=>e.style.viewTransitionName);
    }).catch(()=>{});
  });
});
function pass(message,value=true){assert.ok(value,message);console.log('PASS',message);}
async function loaded(path){await page.goto(base+path);await page.waitForLoadState('networkidle');}
async function fits(){return page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);}
try{
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:1000});
    for(const face of ['uu','mixt']){
      await loaded('/'+face+'/');
      const bar=page.locator('[data-category-filter]');
      await bar.scrollIntoViewIfNeeded();
      const chosen=bar.locator('button').nth(1);
      const category=await chosen.getAttribute('data-filter');
      const total=await page.locator('.post-card').count();
      await chosen.click();
      pass(face+' category filters correct posts at '+width,await page.locator('.post-card:visible').evaluateAll((es,c)=>es.every(e=>e.dataset.postCategory===c),category));
      pass('category indicator follows active button',await chosen.evaluate(e=>{
        const i=e.parentElement.querySelector('.filter-indicator');
        return Math.abs(parseFloat(i.style.width)-e.offsetWidth)<1&&i.style.transform.includes(e.offsetLeft+'px');
      }));
      await chosen.press('ArrowRight');
      pass('category keyboard navigation',await bar.locator('button').nth(2).getAttribute('aria-pressed')==='true');
      await bar.locator('button').first().click();
      pass('all restores original list',await page.locator('.post-card:visible').count()===total);
      pass('list stagger actually plays',(await page.evaluate(()=>window.__motion)).includes('list-arrive'));
      pass('home fits '+width,await fits());
      await page.waitForTimeout(1000);
      await page.screenshot({path:output+'/'+face+'-filter-'+width+'.png'});
      await loaded('/'+face+'/categories/');
      await page.locator('[data-category-filter] button').nth(1).click();
      pass('category page filters sections',await page.locator('.category-panel:visible').count()===1);
      const hash=await page.evaluate(()=>location.hash);
      await page.reload();await page.waitForLoadState('networkidle');
      pass('category deep link restores selected section',await page.locator('.category-panel:visible').count()===1 && await page.evaluate(()=>location.hash)===hash);
      await page.locator('[data-category-filter] button').first().click();
      pass('category all shows every section',await page.locator('.category-panel:visible').count()===await page.locator('.category-panel').count());
      pass('category page fits '+width,await fits());
    }
  }
  await page.setViewportSize({width:1440,height:1000});
  await loaded('/');
  await page.locator('.entry-card--uu').click();
  pass('entry expands the folded card pair', await page.locator('.stage.s1').count() === 1);
  await page.locator('.entry-card--mixt').click();
  pass('second entry click starts selected card flip', await page.locator('.stage.s2').count() === 1);
  await page.waitForURL('**/mixt/');
  await page.waitForLoadState('networkidle');
  pass('selected entry card arrives at Mixt', await page.locator('body').getAttribute('data-face') === 'mixt');
  await loaded('/uu/');
  const card=page.locator('.post-card').first();
  await card.scrollIntoViewIfNeeded();
  const href=await card.getAttribute('href');
  await card.click();await page.waitForURL('**'+href);await page.waitForLoadState('networkidle');
  pass('real article navigation',await page.locator('.article-header h1').count()===1);
  pass('card and heading use native cross-document transition',await page.evaluate(()=>sessionStorage.getItem('test-out-transition')==='true'&&window.__transitionNames?.includes('article-surface')&&window.__transitionNames?.includes('article-heading')));
  await page.goBack();await page.waitForLoadState('networkidle');
  pass('back restores list scroll',await page.locator('.post-card').first().evaluate(e=>e.getBoundingClientRect().top<innerHeight));
  await page.locator('[data-action="toggle-mode"]').click();
  await page.waitForFunction(()=>document.documentElement.classList.contains('theme-transition'));
  await page.waitForFunction(()=>window.__circular.length>0);
  pass('theme uses circular root animation',await page.evaluate(()=>window.__circular.at(-1).clipPath.every(k=>k.includes('circle('))));
  await page.screenshot({path:output+'/theme-circle.png'});
  await page.waitForFunction(()=>!document.documentElement.classList.contains('theme-transition'));
  pass('theme persisted',await page.evaluate(()=>document.documentElement.dataset.mode==='light'&&localStorage.getItem('uum-mode')==='light'));
  await page.locator('[data-action="flip"]').click();
  pass('author flip still plays',await page.locator('body').evaluate(e=>e.classList.contains('flip-out')));
  await page.waitForURL('**/mixt/');await page.waitForLoadState('networkidle');
  pass('author flip arrives at other face',await page.locator('body').getAttribute('data-face')==='mixt');
  await loaded('/mixt/posts/libc-stdio-buffer/');
  await page.evaluate(()=>{window.uumCopyText=async()=>true;});
  const copy=page.locator('.code-block [data-action="copy-code"]').first();
  await copy.click();
  pass('copy success has checkmark animation',await copy.evaluate(e=>e.classList.contains('copy-success')&&getComputedStyle(e,'::after').content.includes('✓')));
  await page.waitForTimeout(1600);
  pass('copy success resets',!(await copy.evaluate(e=>e.classList.contains('copy-success'))));
  await page.evaluate(()=>{window.uumCopyText=async()=>false;});
  await copy.click();
  pass('failed copy never shows success',!(await copy.evaluate(e=>e.classList.contains('copy-success'))));
  const image=page.locator('.prose img[data-lightbox]').first();
  await image.scrollIntoViewIfNeeded();await image.focus();await image.press('Enter');
  const dialog=page.locator('.image-lightbox');
  pass('image opens by keyboard',await dialog.isVisible());
  await page.waitForFunction(()=>{const e=document.querySelector('.lightbox-stage img');return e.complete&&e.naturalWidth>0;});
  await dialog.getByRole('button',{name:'放大图片',exact:true}).click();
  pass('image zoom works',await dialog.getByRole('button',{name:'恢复图片默认大小'}).textContent()==='130%');
  const stage=page.locator('.lightbox-stage');
  const box=await stage.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+70,box.y+box.height/2+30,{steps:3});await page.mouse.up();
  pass('zoomed image drags',await page.locator('.lightbox-stage img').evaluate(e=>e.style.transform.includes('70px')));
  await page.keyboard.press('ArrowRight');
  pass('image next and zoom reset',await page.locator('.lightbox-counter').textContent().then(t=>t.startsWith('2 /'))&&await dialog.getByRole('button',{name:'恢复图片默认大小'}).textContent()==='100%');
  await page.keyboard.press('Escape');
  pass('Escape closes and restores focus',await dialog.isHidden()&&await image.evaluate(e=>e===document.activeElement)&&await page.evaluate(()=>!document.documentElement.classList.contains('lightbox-open')));
  pass('no duplicate legacy lightbox remains',await page.locator('.lightbox').count()===0);
  await page.setViewportSize({width:390,height:844});
  await image.click();
  const cdp=await page.context().newCDPSession(page);
  const bounds=await stage.boundingBox();const cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx-30,y:cy,id:1},{x:cx+30,y:cy,id:2}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx-60,y:cy,id:1},{x:cx+60,y:cy,id:2}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  pass('mobile two-finger zoom',await dialog.getByRole('button',{name:'恢复图片默认大小'}).textContent().then(t=>parseInt(t)>100));
  pass('mobile lightbox fits',await fits());
  await page.screenshot({path:output+'/lightbox-mobile.png'});
  await dialog.getByRole('button',{name:'关闭图片查看器'}).click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('[data-action="toggle-mode"]').click();
  pass('reduced motion switches theme immediately',await page.evaluate(()=>!document.documentElement.classList.contains('theme-transition')));
  pass('no uncaught errors',errors.length===0);
  console.log('Motion browser acceptance passed.');
}finally{await browser.close();}
