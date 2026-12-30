// Language: en-GB. Full generated Suite settings exercised on synthetic native surfaces.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';
const source = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../release-manifest.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('./watch-page.html', import.meta.url), 'utf8').replace('lang="en"', 'lang="en-GB"');
let browser, launch;
before(async () => { browser = await (launch = launchFixtureBrowser()); });
after(async () => { await (await launch)?.close(); });

async function open(t, values) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith('https://www.youtube.com/watch?')
    ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
  await context.addInitScript(values => {
    // Installed Firefox also runs init scripts in the opaque initial document.
    // Seed only the intercepted fixture origin; keep runtime errors asserted.
    if (location.origin === 'https://www.youtube.com') localStorage.setItem('yt-master-suite.settings.v1', JSON.stringify({ version: 1,
      values: { theatreMode: false, miniplayerEnabled: false, ...values } }));
  }, values);
  await context.addInitScript({ content: source });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { try { assert.deepEqual(errors, []); } finally { await context.close(); } });
  await page.goto('https://www.youtube.com/watch?v=aaaaaaaaaaa');
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true, errors });
  return page;
}

for (const key of ['hideNextButton', 'hidePlayerWatermark']) for (const enabled of [false, true])
test(`generated ${key}=${enabled} changes its target and preserves unrelated player controls`, async t => {
  const page = await open(t, { [key]: enabled });
  await page.evaluate(key => {
    const target = document.createElement('button'); target.id = 'runtime-target';
    target.className = key === 'hideNextButton' ? 'ytp-next-button' : 'ytp-watermark';
    target.style.cssText = 'width:40px;height:30px'; target.textContent = 'Native target';
    document.getElementById('movie_player').append(target);
  }, key);
  assert.equal(await page.locator('#runtime-target').isVisible(), !enabled);
  assert.equal(await page.locator('.ytp-settings-button').isVisible(), true);
  assert.equal(await page.locator('video').isVisible(), true);
});

for (const [mode, expected] of [['default', 'rgb(34, 34, 34)'], ['black', 'rgb(0, 0, 0)'], ['transparent', 'rgba(0, 0, 0, 0)']])
test(`generated playerBackground=${mode} changes native paint without changing video geometry`, async t => {
  const page = await open(t, { playerBackground: mode });
  assert.equal(await page.locator('#movie_player').evaluate(node => getComputedStyle(node).backgroundColor), expected);
  assert.deepEqual(await page.locator('video').evaluate(node => ({ width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height })),
    { width: 640, height: 320 });
});

for (const enabled of [false, true]) test(`generated yellowCaptions=${enabled} changes glyph paint only in watch and hover captions`, async t => {
  const page = await open(t, { yellowCaptions: enabled });
  await page.evaluate(() => {
    const markup = '<span class="ytp-caption-segment" style="color:white;background:rgb(10,20,30);opacity:.7;font-size:19px">Synthetic caption</span>';
    document.querySelector('.ytp-caption-window-container').innerHTML = markup;
    const preview = document.createElement('ytd-video-preview'); preview.id = 'runtime-hover'; preview.innerHTML = markup;
    const outside = document.createElement('div'); outside.id = 'runtime-outside'; outside.innerHTML = markup;
    document.body.append(preview, outside);
  });
  for (const host of ['#movie_player', '#runtime-hover', '#runtime-outside']) {
    assert.deepEqual(await page.locator(host + ' .ytp-caption-segment').evaluate(node => {
      const css = getComputedStyle(node); return { colour: css.color, background: css.backgroundColor, opacity: css.opacity, fontSize: css.fontSize };
    }), { colour: enabled && host !== '#runtime-outside' ? 'rgb(255, 227, 110)' : 'rgb(255, 255, 255)',
      background: 'rgb(10, 20, 30)', opacity: '0.7', fontSize: '19px' });
  }
});

async function wheel(page, right = false) {
  await page.locator('video').hover();
  await page.evaluate(() => {
    window.runtimeWheelObserved = false;
    window.addEventListener('wheel', () => queueMicrotask(() => { window.runtimeWheelObserved = true; }), { capture: true, once: true });
  });
  if (right) await page.mouse.down({ button: 'right' });
  try { await page.mouse.wheel(0, -60); await page.waitForFunction(() => runtimeWheelObserved); }
  finally { if (right) await page.mouse.up({ button: 'right' }); }
}

for (const step of ['1', '2', '5', '10']) for (const requireRight of [false, true])
test(`generated wheelStep=${step}, right-button requirement=${requireRight} applies the configured volume increment`, async t => {
  const page = await open(t, { wheelVolume: true, wheelStep: step, requireRightMouseButtonForWheelVolume: requireRight });
  await page.locator('video').evaluate(video => { video.volume = .5; video.muted = false; });
  if (requireRight) {
    await wheel(page);
    assert.equal(await page.locator('video').evaluate(video => video.volume), .5, 'ordinary scrolling must not adjust volume');
  }
  await wheel(page, requireRight);
  assert.equal(await page.locator('video').evaluate(video => Math.round(video.volume * 100)), 50 + Number(step));
});

for (const right of [false, true]) test(`disabled generated wheel volume preserves native volume with right button=${right}`, async t => {
  const page = await open(t, { wheelVolume: false, requireRightMouseButtonForWheelVolume: false, wheelStep: '10' });
  await page.locator('video').evaluate(video => { video.volume = .37; video.muted = true; });
  await wheel(page, right);
  assert.deepEqual(await page.locator('video').evaluate(video => [video.volume, video.muted]), [.37, true]);
});

const mediaState = page => page.evaluate(() => {
  const video=document.querySelector('#movie_player video');
  return {time:video.currentTime,paused:video.paused,volume:video.volume,url:location.href};
});

for(const [key,label] of [['hideShareButton','Share'],['hideThanksButton','Thanks'],['hideInlineSaveButton','Save'],['hideClipButton','Clip']])
for(const enabled of [false,true]) test(`generated watch action ${key}=${enabled} changes only its native target`,async t=>{
  const page=await open(t,{[key]:enabled}),before=await mediaState(page);
  await page.evaluate(label=>{
    const actions=document.createElement('div');actions.id='actions';
    const menu=document.createElement('ytd-menu-renderer');
    const row=document.createElement('yt-button-view-model');row.id='runtime-watch-action';
    row.style.cssText='display:inline-block;width:130px;height:34px';
    const button=document.createElement('button');button.textContent=label;button.setAttribute('aria-label',label);row.append(button);
    const unrelated=document.createElement('yt-button-view-model');unrelated.id='runtime-bookmark';
    unrelated.innerHTML='<button>Bookmark</button>';window.runtimeBookmarkClicks=0;unrelated.querySelector('button').onclick=()=>runtimeBookmarkClicks++;
    const vote=document.createElement('div');vote.id='like-button';vote.innerHTML='<yt-button-view-model id="runtime-vote"><button>Share</button></yt-button-view-model>';
    menu.append(row,unrelated,vote);actions.append(menu);document.querySelector('ytd-watch-metadata').append(actions);
  },label);
  if(enabled)await page.locator('#runtime-watch-action').waitFor({state:'hidden'});
  else {await page.locator('#runtime-watch-action').waitFor({state:'visible'});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
  assert.equal(await page.locator('#runtime-watch-action').isVisible(),!enabled);
  assert.equal(await page.locator('#runtime-vote').isVisible(),true);
  await page.locator('#runtime-bookmark button').click();
  assert.equal(await page.evaluate(()=>runtimeBookmarkClicks),1);
  assert.deepEqual(await mediaState(page),before);
});

for(const enabled of [false,true]) test(`generated collapseEmptySidebar=${enabled} controls an empty native rail and preserves extension content`,async t=>{
  const page=await open(t,{collapseEmptySidebar:enabled,hideRelated:true}),before=await mediaState(page);
  await page.evaluate(()=>{
    const watch=document.querySelector('ytd-watch-flexy');watch.setAttribute('is-two-columns','');
    const secondary=watch.querySelector('#secondary');secondary.classList.add('ytd-watch-flexy');
    const related=document.createElement('div');related.id='related';related.style.display='none';secondary.append(related);
  });
  if(enabled)await page.waitForFunction(()=>document.querySelector('ytd-watch-flexy').getAttribute('data-ywlc-empty-secondary-rail')==='1');
  else await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.locator('ytd-watch-flexy').evaluate(node=>node.getAttribute('data-ywlc-empty-secondary-rail')==='1'),enabled);
  const width=await page.locator('#secondary').evaluate(node=>node.getBoundingClientRect().width);
  assert.equal(width,enabled?0:374);
  await page.evaluate(()=>{
    const extension=document.createElement('div');extension.id='sponsorBlockPopupContainer';extension.style.cssText='width:250px;height:70px';extension.textContent='Synthetic SponsorBlock surface';
    document.querySelector('#secondary').append(extension);
  });
  await page.waitForFunction(()=>!document.querySelector('ytd-watch-flexy').hasAttribute('data-ywlc-empty-secondary-rail'));
  assert.equal(await page.locator('#sponsorBlockPopupContainer').isVisible(),true);
  assert.ok(await page.locator('#secondary').evaluate(node=>node.getBoundingClientRect().width)>0);
  assert.deepEqual(await mediaState(page),before);
});

for(const enabled of [false,true]) test(`generated queueInfo=${enabled} controls only the floating player's queue status`,async t=>{
  const page=await open(t,{miniplayerEnabled:true,queueInfo:enabled}),before=await mediaState(page);
  await page.evaluate(()=>{
    const host=document.getElementById('player'),anchor=document.createElement('div');anchor.id='single-column-container';host.before(anchor);anchor.append(host);
    const panel=document.querySelector('ytd-playlist-panel-renderer');
    for(const id of ['aaaaaaaaaaa','bbbbbbbbbbb']) {
      const item=document.createElement('ytd-playlist-panel-video-renderer'),link=document.createElement('a'),title=document.createElement('span');
      link.href='/watch?v='+id;title.id='video-title';title.textContent=id==='aaaaaaaaaaa'?'Synthetic current queue title':'Synthetic following title';
      link.append(title);item.append(link);panel.append(item);
    }
    window.scrollTo(0,800);
  });
  await page.waitForFunction(()=>document.body.classList.contains('ytsmp-scroll-miniplayer-active'));
  if(enabled)await page.locator('#ytsmp-compact-queue-info').waitFor({state:'visible'});
  else await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.locator('#ytsmp-compact-queue-info').count(),enabled?1:0);
  if(enabled)assert.match(await page.locator('#ytsmp-compact-queue-info').textContent(),/Queue 1 \/ 2.*Synthetic current queue title/);
  assert.equal(await page.locator('#ytsmp-corner-button').isVisible(),true);
  assert.equal(await page.locator('.ytp-settings-button').isVisible(),true);
  assert.equal(await page.locator('#movie_player video').evaluate(video=>video.parentElement.id),'movie_player');
  assert.deepEqual(await mediaState(page),before);
});

const volumeKey = 'yt-master-suite.player-volume.v1';
async function nextWindow(page, level, muted = false) {
  await page.evaluate(() => fixtureGMStorage.flush());
  const other = await page.context().newPage();
  await other.route('https://www.youtube.com/watch?*', route => route.fulfill({ contentType: 'text/html',
    body: html.replace('player.getVolume =', `video.volume = ${level}; video.muted = ${muted}; player.getVolume =`) }));
  await other.goto('https://www.youtube.com/watch?v=aaaaaaaaaaa');
  await waitForSuiteHealth(other, manifest.registeredModules, { requireReady: true });
  return other;
}
async function slider(page, level) {
  await page.evaluate(level => {
    const player = document.querySelector('#movie_player');
    const control = document.createElement('button');
    control.className = 'ytp-volume-slider';
    control.style.cssText = 'position:absolute;top:40px;left:40px;z-index:500';
    control.textContent = 'Volume';
    control.onclick = () => player.setVolume(level);
    player.querySelector('.ytp-volume-slider')?.remove();
    player.append(control);
  }, level);
  await page.locator('.ytp-volume-slider').click();
}
async function expectVolume(page, level) {
  await page.waitForFunction(level => document.querySelector('#movie_player').getVolume() === level, level, { timeout: 3000 });
}
test('remembered volume follows slider changes across windows and videos without forcing 100 or unmuting', async t => {
  const page = await open(t, { wheelVolume: false });
  await page.evaluate(() => document.querySelector('#movie_player').setVolume(70));
  await slider(page, 100);
  await page.waitForFunction(key => GM_getValue(key) === '100', volumeKey, { timeout: 3000 });
  const other = await nextWindow(page, .7, true);
  await expectVolume(other, 100);
  assert.equal(await other.locator('video').evaluate(v => v.muted), true);
  await slider(page, 35);
  await page.waitForFunction(key => GM_getValue(key) === '35', volumeKey, { timeout: 3000 });
  await page.evaluate(() => fixtureGMStorage.flush());
  assert.equal(await other.locator('video').evaluate(v => v.volume), 1);
  await other.evaluate(() => {
    document.querySelector('#movie_player').setVolume(70);
    document.querySelector('#next-video').click();
  });
  await expectVolume(other, 35);
  await other.evaluate(() => {
    document.querySelector('#movie_player').setVolume(54);
    document.querySelector('video').dispatchEvent(new Event('playing'));
  });
  await other.waitForTimeout(600);
  assert.equal(await other.evaluate(() => document.querySelector('#movie_player').getVolume()), 54);
  assert.equal(await other.evaluate(key => GM_getValue(key), volumeKey), '35');
});
test('remembered volume ignores passive changes and learns keyboard and wheel choices', async t => {
  const page = await open(t, { wheelStep: '5' });
  await page.evaluate(() => {
    const player = document.querySelector('#movie_player');
    player.setVolume(70);
    player.onkeydown = e => { if (e.key === 'ArrowUp') { e.preventDefault(); player.setVolume(75); } };
  });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(key => GM_getValue(key, null), volumeKey), null);
  await page.locator('#movie_player').press('ArrowUp');
  await page.waitForFunction(key => GM_getValue(key) === '75', volumeKey, {timeout:3000});
  await wheel(page, true);
  await page.waitForFunction(key => GM_getValue(key) === '80', volumeKey, {timeout:3000});
  await expectVolume(await nextWindow(page, .7), 80);
});

test('remembered volume honours zero and restores a replacement player only once', async t => {
  const page = await open(t, {});
  await slider(page, 0);
  await page.waitForFunction(key => GM_getValue(key) === '0', volumeKey, {timeout:3000});
  const other = await nextWindow(page, .7);
  await expectVolume(other, 0);
  await other.evaluate(() => {
    const player = document.querySelector('#movie_player');
    const video = player.querySelector('video').cloneNode(true);
    video.volume = .7;
    player.querySelector('video').replaceWith(video);
    player.getVolume = () => video.volume * 100;
    player.setVolume = percent => { video.volume = percent / 100; };
    video.dispatchEvent(new Event('loadedmetadata'));
  });
  await expectVolume(other, 0);
  await other.evaluate(() => {
    document.querySelector('#movie_player').setVolume(60);
    document.querySelector('video').dispatchEvent(new Event('playing'));
  });
  await other.waitForTimeout(450);
  await expectVolume(other, 60);
});
test('remembered volume ignores bad records, ads and failed writes', async t => {
  const page = await open(t, {});
  await page.evaluate(key => GM_setValue(key, '150'), volumeKey);
  const other = await nextWindow(page, .7);
  await other.waitForTimeout(500);
  await expectVolume(other, 70);
  await other.locator('#movie_player').evaluate(player => player.classList.add('ad-showing'));
  await slider(other, 15);
  await other.waitForTimeout(100);
  assert.equal(await other.evaluate(key => GM_getValue(key), volumeKey), '150');
  await other.evaluate(key => {
    document.querySelector('#movie_player').classList.remove('ad-showing');
    fixtureGMStorage.failWrites(key);
  }, volumeKey);
  await slider(other, 40);
  await other.waitForTimeout(100);
  await expectVolume(other, 40);
  assert.equal(await other.evaluate(key => GM_getValue(key), volumeKey), '150');
});

for (const delay of [150, 600]) test(`volume startup waits for a matching player after early playing (${delay} ms)`, async t => {
  const page = await open(t, {});
  await page.evaluate(([key, delay]) => {
    GM_setValue(key, '100');
    const player = document.querySelector('#movie_player'), video = player.querySelector('video');
    video.volume = .63;
    video.muted = true;
    document.querySelector('#next-video').click();
    const data = player.getVideoData;
    player.getVideoData = () => ({video_id: 'aaaaaaaaaaa'});
    window.writes = [];
    player.setVolume = n => {
      window.writes.push([player.getVideoData().video_id, n]);
      video.volume = n / 100;
    };
    video.dispatchEvent(new Event('playing'));
    setTimeout(() => { player.getVideoData = data; }, delay);
  }, [volumeKey, delay]);
  await expectVolume(page, 100);
  assert.deepEqual(await page.evaluate(() => [window.writes, document.querySelector('video').muted]),
    [[['bbbbbbbbbbb', 100]], true]);
});

test('volume startup absorbs a late native level and retries a silently ignored setter', async t => {
  const page = await open(t, {});
  await page.evaluate(key => {
    GM_setValue(key, '35');
    const player = document.querySelector('#movie_player'), video = player.querySelector('video');
    video.volume = .35;
    window.calls = 0;
    player.setVolume = n => { if (++window.calls > 1) video.volume = n / 100; };
    document.querySelector('#next-video').click();
    video.dispatchEvent(new Event('playing'));
    setTimeout(() => { video.volume = .63; }, 100);
  }, volumeKey);
  await page.waitForFunction(() => window.calls >= 2, null, { timeout: 3000 });
  await expectVolume(page, 35);
  assert.equal(await page.evaluate(() => window.calls), 2);
});

test('volume wheel retains the manual choice through a pending navigation on a verified player', async t => {
  const page = await open(t, { wheelStep: '5' });
  await page.evaluate(key => {
    GM_setValue(key, '63');
    document.querySelector('#movie_player').setVolume(95);
    window.dispatchEvent(new Event('yt-navigate-start'));
  }, volumeKey);
  await wheel(page, true);
  await page.evaluate(() => document.querySelector('#next-video').click());
  await page.waitForTimeout(950);
  assert.deepEqual(await page.evaluate(key => [GM_getValue(key), document.querySelector('#movie_player').getVolume()], volumeKey), ['100', 100]);
  await expectVolume(await nextWindow(page, .63), 100);
});

test('volume wheel retries a temporary storage failure without replacing a newer preference', async t => {
  const page = await open(t, { wheelStep: '5' });
  await page.evaluate(key => {
    GM_setValue(key, '63');
    fixtureGMStorage.failWrites(key);
    document.querySelector('#movie_player').setVolume(95);
  }, volumeKey);
  await wheel(page, true);
  await page.evaluate(key => fixtureGMStorage.failWrites(key, false), volumeKey);
  await page.waitForFunction(key => GM_getValue(key) === '100', volumeKey, {timeout: 3000});
  await page.evaluate(key => {
    fixtureGMStorage.failWrites(key);
    document.querySelector('#movie_player').setVolume(40);
  }, volumeKey);
  await wheel(page, true);
  await page.evaluate(key => {
    fixtureGMStorage.failWrites(key, false);
    GM_setValue(key, '25');
  }, volumeKey);
  await page.waitForTimeout(1100);
  assert.equal(await page.evaluate(key => GM_getValue(key), volumeKey), '25');
});

test('volume wheel separates slider level from normalized media gain', async t => {
  const page = await open(t, { wheelStep: '5' });
  await page.evaluate(() => {
    const player = document.querySelector('#movie_player'), video = player.querySelector('video');
    player.insertAdjacentHTML('beforeend', '<div class="ytp-volume-panel" role="slider" aria-valuenow="95" aria-valuemax="100"></div>');
    video.volume = .58;
    delete player.getVolume;
    player.setVolume = n => {
      player.querySelector('.ytp-volume-panel').setAttribute('aria-valuenow', n);
      video.volume = n / 100 * .6;
    };
  });
  await wheel(page, true);
  assert.deepEqual(await page.evaluate(key => [GM_getValue(key), document.querySelector('video').volume], volumeKey), ['100', .6]);
});

test('volume saves the wheel choice after the first storage read fails', async t => {
  const page = await open(t, { wheelStep: '5' });
  await page.waitForTimeout(500);
  await page.evaluate(key => {
    GM_setValue(key, '63');
    document.querySelector('#movie_player').setVolume(95);
    fixtureGMStorage.failNextRead(key);
  }, volumeKey);
  await wheel(page, true);
  await page.waitForFunction(key => GM_getValue(key) === '100', volumeKey, { timeout: 3000 });
});

test('volume verification follows a replacement player and preserves mute when a setter throws', async t => {
  const page = await open(t, {});
  await page.evaluate(key => {
    GM_setValue(key, '35');
    const player = document.querySelector('#movie_player');
    window.silent = true;
    player.isMuted = () => window.silent;
    player.mute = () => { window.silent = true; };
    player.setVolume = () => {
      window.silent = false;
      const fresh = player.querySelector('video').cloneNode(false);
      fresh.volume = .63;
      player.querySelector('video').replaceWith(fresh);
      player.getVolume = () => fresh.volume * 100;
      player.setVolume = n => { fresh.volume = n / 100; };
      setTimeout(() => fresh.dispatchEvent(new Event('playing')), 20);
      throw Error('Transient player error');
    };
    document.querySelector('#next-video').click();
  }, volumeKey);
  await expectVolume(page, 35);
  assert.equal(await page.evaluate(() => window.silent), true);
});

test('volume slider at maximum supersedes a stale saved level even without a level change', async t => {
  const page = await open(t, {});
  await page.waitForTimeout(500);
  await page.evaluate(key => {
    GM_setValue(key, '63');
    document.querySelector('#movie_player').setVolume(100);
  }, volumeKey);
  await slider(page, 100);
  await page.waitForFunction(key => GM_getValue(key) === '100', volumeKey, { timeout: 3000 });
});

test('volume ignores unrelated players during navigation and cancels stale verification on manual input', async t => {
  const page = await open(t, { wheelStep: '5' });
  await page.evaluate(key => {
    GM_setValue(key, '35');
    const player = document.querySelector('#movie_player');
    player.setVolume(85);
    window.dispatchEvent(new Event('yt-navigate-start'));
    window.originalData = player.getVideoData;
    player.getVideoData = () => ({video_id: 'ccccccccccc'});
  }, volumeKey);
  await wheel(page, true);
  assert.equal(await page.evaluate(key => GM_getValue(key), volumeKey), '35');
  await page.evaluate(() => {
    const player = document.querySelector('#movie_player');
    player.getVideoData = window.originalData;
    const original = player.setVolume;
    window.ignored = 0;
    player.setVolume = n => {
      if (n === 35) window.ignored++;
      else original(n);
    };
    document.querySelector('#next-video').click();
  });
  await page.waitForFunction(() => window.ignored > 0);
  await wheel(page, true);
  await page.waitForTimeout(950);
  assert.deepEqual(await page.evaluate(key => [GM_getValue(key), document.querySelector('#movie_player').getVolume()], volumeKey), ['95', 95]);
});

test('playing on an already settled volume does not queue another restore', async t => {
  const page = await open(t, { wheelVolume: false });
  await slider(page, 80);
  await expectVolume(page, 80);
  await page.waitForTimeout(750);
  const count = await page.evaluate(() => {
    const original = window.setTimeout;
    let calls = 0;
    window.setTimeout = function(fn, ...args) {
      if (fn.name === 'restoreVolume') calls++;
      return original.call(window, fn, ...args);
    };
    try {
      document.querySelector('#movie_player video').dispatchEvent(new Event('playing'));
      return calls;
    } finally { window.setTimeout = original; }
  });
  assert.equal(count, 0);
});
