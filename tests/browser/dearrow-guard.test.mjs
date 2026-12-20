import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';

test('Home recycles a DeArrow frame without showing the previous video or editing either image', async t => {
  const browser = await launchFixtureBrowser();
  t.after(() => browser.close());
  const ctx = await browser.newContext({ serviceWorkers:'block' });
  const home = 'https://www.youtube.com/';
  const card = '<a class="ytLockupViewModelContentImage" href="/watch?v=aaaaaaaaaaa"><yt-thumbnail-view-model><div><img style="display:none"><img class="cbCustomThumbnailCanvas"></div></yt-thumbnail-view-model></a>';
  await ctx.route('**/*', r => r.request().url() === home ? r.fulfill({contentType:'text/html',
    body:'<ytd-app><ytd-browse page-subtype="home"><ytd-rich-grid-renderer><ytd-rich-item-renderer><yt-lockup-view-model>'+card+'</yt-lockup-view-model></ytd-rich-item-renderer></ytd-rich-grid-renderer></ytd-browse><ytd-miniplayer>'+card+'</ytd-miniplayer></ytd-app>'}) : r.abort());
  await ctx.addInitScript({content:readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url),'utf8')});
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(home);
  await waitForSuiteHealth(page,8,{requireReady:true});
  const link = page.locator('yt-lockup-view-model a');
  const original = link.locator('img').first(), custom = link.locator('img').last();
  const frame = colour => 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="'+colour+'"/></svg>');
  const show = async (image, colour) => image.evaluate((img, src) => new Promise((resolve,reject) => { img.onload=()=>resolve(); img.onerror=()=>reject(Error("Fixture image failed")); img.src=src; }), frame(colour));
  // Images that loaded while detached will not fire a second load event.
  for (const route of ['/', '/feed/recommended']) {
    await page.evaluate(async ({route,card,src})=>{
      window.dispatchEvent(new Event('yt-navigate-start'));
      history.replaceState({},'',route);
      window.dispatchEvent(new Event('yt-navigate-finish'));
      const wrapper=document.createElement('section');
      wrapper.innerHTML=card;
      const [native,custom]=wrapper.querySelectorAll('img');
      native.src=src[0];custom.src=src[1];
      await Promise.all([native.decode(),custom.decode()]);
      document.querySelector('yt-lockup-view-model').replaceChildren(wrapper);
    },{route,card,src:[frame('grey'),frame('red')]});
    await link.evaluate(a=>{a.href='/watch?v=bbbbbbbbbbb';});
    await original.waitFor({state:'visible'});
    assert.equal(await custom.isVisible(),false);
    assert.equal(await custom.getAttribute('src'),frame('red'));
    assert.equal(await original.getAttribute('src'),frame('grey'));
    await link.evaluate(a=>{a.href='/watch?v=aaaaaaaaaaa';});
    await custom.waitFor({state:'visible'});
  }
  await link.evaluate((a,card)=>{a.parentElement.innerHTML=card;},card);
  await show(original,'grey');
  await show(custom,'red');
  const change = id => link.evaluate((a,id)=>{a.href='/watch?v='+id;},id);
  await change('aaaaaaaaaaa&t=5');
  assert.ok(await custom.isVisible());
  for (const id of ['bbbbbbbbbbb','ccccccccccc']) {
    await change(id);
    await original.waitFor({state:'visible'});
    assert.equal(await custom.isVisible(),false);
    assert.equal(await custom.getAttribute('src'),frame('red'));
    assert.equal(await original.getAttribute('src'),frame('grey'));
  }
  await custom.evaluate(img=>new Promise(resolve=>{img.onerror=()=>resolve(); img.src='data:image/png,broken';}));
  await custom.evaluate(img=>img.decode().catch(()=>{}));
  assert.ok(await original.isVisible());
  await show(custom,'blue');
  await custom.waitFor({state:'visible'});
  assert.equal(await original.isVisible(),false);
  await link.evaluate(a=>{ const [native, replacement]=a.querySelectorAll('img'); native.style.display='block';replacement.style.display='none'; });
  assert.ok(await original.isVisible());
  assert.equal(await custom.isVisible(),false);
  await change('ddddddddddd');
  await page.evaluate(()=>{window.dispatchEvent(new Event('yt-navigate-start'));history.replaceState({},'', '/feed/history');window.dispatchEvent(new Event('yt-navigate-finish'));});
  assert.equal(await page.locator('[data-ytms-stale-frame],[data-ytms-original-frame]').count(),0);
  assert.ok(await original.isVisible());
  assert.equal(await custom.isVisible(),false);
  assert.equal(await page.locator('ytd-miniplayer img[data-ytms-stale-frame]').count(),0);
});
