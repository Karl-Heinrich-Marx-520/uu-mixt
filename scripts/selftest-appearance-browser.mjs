import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
const base=process.env.UUM_PREVIEW_URL||'http://127.0.0.1:4321';
const api=process.env.UUM_TEST_API||'http://127.0.0.1:8789';
const output='D:/cppsoft/codex/ChatGPT/UU&Mixt!/验收/2026-11-29/头像背景上传';
await mkdir(output,{recursive:true});
const image=await sharp({create:{width:1800,height:1200,channels:4,background:'#3f8ac9'}}).png().toBuffer();
const browser=await chromium.launch({channel:process.platform==='win32'?'chrome':undefined});
const errors=[];
const pass=(message,value)=>{assert.ok(value,message);console.log('PASS',message);};
try{
for(const face of ['uu','mixt']){
  const context=await browser.newContext({viewport:{width:face==='uu'?1440:390,height:900}});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(face=>localStorage.setItem('uum-desk-session-v2',JSON.stringify({face,login:face,token:'test-'+face})),face);
  await page.route('**/api/**',async route=>{
    const url=new URL(route.request().url());
    await route.fulfill({response:await route.fetch({url:api+url.pathname+url.search})});
  });
  await page.goto(base+'/admin/desk/');await page.waitForLoadState('networkidle');
  await page.locator('[data-panel="settings"]').click();
  pass(face+' settings UI fits viewport',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator('#s-bio').fill('未保存的简介草稿');
  for(const kind of ['avatar','background']){
    const card=page.locator('[data-appearance="'+kind+'"]');
    const input=card.locator('input');const button=card.locator('button');
    await input.setInputFiles({name:'sample.png',mimeType:'image/png',buffer:image});
    await page.waitForFunction(kind=>!document.querySelector('[data-appearance-upload="'+kind+'"]').disabled,kind);
    pass(face+' '+kind+' prepared local JPEG preview',await card.locator('img').getAttribute('src').then(s=>s.startsWith('blob:')));
    const request=page.waitForRequest(r=>r.url().endsWith('/api/appearance')&&r.method()==='POST');
    await button.click();const upload=await request;
    pass('request has kind and no arbitrary target path',upload.postDataBuffer().toString('latin1').includes('name="kind"')&&!upload.postDataBuffer().toString('latin1').includes('name="path"'));
    await page.waitForFunction(kind=>document.querySelector('[data-appearance-message="'+kind+'"]').textContent.includes('已提交'),kind);
    pass(face+' '+kind+' upload committed',await button.isDisabled());
    pass('upload leaves bio draft intact',await page.locator('#s-bio').inputValue()==='未保存的简介草稿');
    if(kind==='avatar')pass('workbench avatar updates',await page.locator('[data-user-avatar]').getAttribute('src').then(s=>s.startsWith('blob:')));
  }
  await page.screenshot({path:output+'/'+face+'-uploaded.png',fullPage:false});
  await page.reload();await page.waitForLoadState('networkidle');await page.locator('[data-panel="settings"]').click();
  pass('saved previews survive page reload',await page.locator('[data-appearance="avatar"] img').getAttribute('src').then(s=>s.startsWith('data:image/jpeg;base64,'))&&await page.locator('[data-appearance="background"] img').getAttribute('src').then(s=>s.startsWith('data:image/jpeg;base64,')));
  const card=page.locator('[data-appearance="avatar"]');
  await card.locator('input').setInputFiles({name:'bad.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')});
  pass('invalid image type shown without upload',await card.locator('button').isDisabled());
  await page.waitForFunction(()=>document.querySelector('[data-appearance-message="avatar"]').textContent.includes('JPG'));
  await context.close();
}
pass('no uncaught browser errors',errors.length===0);
console.log('Appearance browser acceptance passed.');
}finally{await browser.close();}
