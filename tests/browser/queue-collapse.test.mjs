// Language: en-GB. Synthetic queue, browser controls and media; no account data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { installQueueCollapse } from '../../sources/queue-collapse.mjs';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';

const suite = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../release-manifest.json', import.meta.url), 'utf8'));
const settingsKey = 'yt-master-suite.settings.v1';
let browser;
before(async () => { browser = await launchFixtureBrowser(); });
after(async () => { await browser?.close(); });

async function open(t, { compiled = false, theme = 'dark', list = 'TLPQfixture', path = '/watch?v=aaaaaaaaaaa', mini = false, duplicate = false, trailingOnly = false, hidden = false, nativeToggle = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 }, serviceWorkers: 'block' });
  const html = `<!doctype html><html lang="en-GB" ${theme === 'dark' ? 'dark' : ''}><head><style>
    body{margin:0;background:${theme === 'dark' ? '#0f0f0f' : '#fff'};color:${theme === 'dark' ? '#f1f1f1' : '#0f0f0f'};font:14px Arial}
    ytd-app,ytd-watch-flexy,ytd-miniplayer,ytd-playlist-panel-renderer,ytd-playlist-panel-video-renderer{display:block}
    #secondary{width:380px;margin:24px}.panel{height:260px}.panel #container{height:100%;border:1px solid #444;border-radius:12px;overflow:hidden}
    .header{height:76px;background:${theme === 'dark' ? '#202020' : '#eee'};padding:8px 12px;box-sizing:border-box}
    .heading{display:flex;align-items:center}.heading h2{font-size:18px;line-height:24px;margin:0;flex:1}
    .heading button{width:40px;height:40px;padding:8px;border:0;background:transparent;color:inherit}
    #close-button{display:inline-flex;width:40px;height:40px}.playlist-items{height:180px;overflow:auto}
    ytd-playlist-panel-video-renderer{height:52px;padding:8px;box-sizing:border-box}
    #movie_player,video{width:320px;height:180px} .outside{margin:12px}
  </style></head><body><ytd-app><ytd-watch-flexy><div id="movie_player"><video></video></div><div id="secondary">
  <ytd-playlist-panel-renderer class="panel"><div id="container"><div class="header ytd-playlist-panel-renderer"><div class="heading">
    <h2>Queue</h2><button id="queue-actions" aria-label="Queue actions">⋮</button><yt-icon-button id="close-button"><button aria-label="Close queue"><span id="trailing-icon"><span><div>×</div></span></span></button></yt-icon-button>
  </div><span>1 / 3</span></div><div id="items" class="playlist-items"><ytd-playlist-panel-video-renderer id="row-a">A</ytd-playlist-panel-video-renderer><ytd-playlist-panel-video-renderer id="row-b">B</ytd-playlist-panel-video-renderer><ytd-playlist-panel-video-renderer id="row-c">C</ytd-playlist-panel-video-renderer></div></div></ytd-playlist-panel-renderer>
  </div></ytd-watch-flexy><ytd-miniplayer></ytd-miniplayer><button class="outside">Outside</button></ytd-app></body></html>`;
  await context.route('**/*', route => route.request().isNavigationRequest()
    ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort());
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { try { assert.deepEqual(errors, []); } finally { await context.close(); } });
  await page.goto('https://www.youtube.com' + path);
  await page.evaluate(({ list, mini, duplicate, trailingOnly, hidden, nativeToggle, key }) => {
    const panel = document.querySelector('ytd-playlist-panel-renderer');
    panel.data = { playlistId: list, contents: [{ videoId:'aaaaaaaaaaa' }, { videoId:'bbbbbbbbbbb' }, { videoId:'ccccccccccc' }] };
    const player = document.getElementById('movie_player');
    player.getVideoData = () => ({ video_id: 'aaaaaaaaaaa' });
    player.getPlaylist = () => ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'];
    player.getPlaylistIndex = () => 0;
    window.fixture = { panel, video: player.querySelector('video'), closes: 0, menuClicks: 0, pageKeys: 0 };
    document.querySelector('#close-button button').addEventListener('click', () => fixture.closes++);
    document.querySelector('#queue-actions').addEventListener('click', () => fixture.menuClicks++);
    window.addEventListener('keydown', () => fixture.pageKeys++);
    fixture.before = document.querySelector('#close-button').getBoundingClientRect().toJSON();
    if (nativeToggle) {
      const old = document.querySelector('#close-button');
      const host = document.createElement('yt-icon-button'); host.id = 'trailing-button'; host.style.cssText = 'display:inline-flex;width:40px;height:40px';
      host.innerHTML = '<button id="button" aria-label="Collapse"><yt-icon id="trailing-icon" style="display:inline-flex;width:24px;height:24px"><span><div><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor"/></svg></div></span></yt-icon></button><yt-interaction id="interaction"></yt-interaction>';
      old.replaceWith(host);
      fixture.nativeButton = host.querySelector('button'); fixture.nativeToggles = 0;
      fixture.nativeButton.addEventListener('click', () => {
        fixture.nativeToggles++;
        const items = document.querySelector('.playlist-items'); items.hidden = !items.hidden;
        fixture.nativeButton.setAttribute('aria-label', items.hidden ? 'Expand' : 'Collapse');
      });
    }
    if (trailingOnly) document.querySelector('#close-button').id = 'native-close-wrapper';
    if (duplicate) {
      const another = document.querySelector('#close-button').cloneNode(true);
      another.id = 'close-button'; document.querySelector('.heading').append(another);
    }
    if (mini) document.querySelector('ytd-miniplayer').append(panel);
    if (hidden) {
      const secondary = document.querySelector('#secondary');
      secondary.style.display = 'none';
      fixture.hiddenModelReads = 0;
      Object.defineProperty(panel, 'polymerController', { get() {
        if (secondary.style.display !== 'none') return panel;
        fixture.hiddenModelReads++;
        throw new Error('Disposed hidden queue binding');
      } });
    }
    localStorage.setItem(key, JSON.stringify({ version: 1, values: { theatreMode:false, miniplayerEnabled:false, queueHeaderActions:false } }));
  }, { list, mini, duplicate, trailingOnly, hidden, nativeToggle, key: settingsKey });
  if (compiled) {
    await page.addScriptTag({ content: suite });
    await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true, timeoutMs: 10000 });
  } else await page.evaluate(factory => { window.disposeCollapse = (0, eval)(`(${factory})`)({ document, window }); }, installQueueCollapse.toString());
  await page.evaluate(async () => { await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); });
  return page;
}

for (const [theme, compiled] of [['dark', false], ['light', false], ['dark', true], ['light', true]]) {
  test(`queue chevron preserves native placement and toggles without closing (${theme}, ${compiled ? 'suite' : 'source'})`, async t => {
    const page = await open(t, { theme, compiled });
    const button = page.getByRole('button', { name: 'Collapse queue', exact: true });
    await button.waitFor();
    const initial = await button.evaluate(node => {
      const box = node.getBoundingClientRect(), icon = node.querySelector('svg');
      return { width:box.width, height:box.height, left:box.left, top:box.top, color:getComputedStyle(icon).fill,
        iconWidth:icon.getBoundingClientRect().width, iconHeight:icon.getBoundingClientRect().height, before:fixture.before };
    });
    assert.deepEqual([initial.width, initial.height, initial.left, initial.top],
      [initial.before.width, initial.before.height, initial.before.left, initial.before.top]);
    assert.deepEqual([initial.iconWidth, initial.iconHeight], [24, 24]);
    assert.equal(initial.color, theme === 'dark' ? 'rgb(241, 241, 241)' : 'rgb(15, 15, 15)');
    assert.equal(await button.getAttribute('title'), 'Collapse queue');
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    assert.equal(await button.getAttribute('aria-controls'), 'items');
    const model = await page.evaluate(() => fixture.panel.data);
    await button.click();
    const expand = page.getByRole('button', { name:'Expand queue', exact:true });
    assert.equal(await expand.getAttribute('title'), 'Expand queue');
    assert.equal(await expand.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('.playlist-items').isVisible(), false);
    assert.equal(await page.locator('.header').isVisible(), true);
    await page.locator('#queue-actions').click();
    assert.deepEqual(await page.evaluate(() => [fixture.closes,fixture.menuClicks,fixture.video === document.querySelector('#movie_player video')]), [0,1,true]);
    assert.deepEqual(await page.evaluate(() => fixture.panel.data), model);
    await expand.click();
    assert.equal(await page.locator('.playlist-items').isVisible(), true);
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
  });
}

test('keyboard toggle avoids native close and page shortcuts', async t => {
  const page = await open(t);
  await page.getByRole('button', { name:'Collapse queue' }).focus();
  await page.keyboard.press('Space');
  assert.equal(await page.getByRole('button', { name:'Expand queue' }).getAttribute('aria-expanded'), 'false');
  await page.keyboard.press('Enter');
  assert.equal(await page.getByRole('button', { name:'Collapse queue' }).getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await page.evaluate(() => [fixture.closes,fixture.pageKeys]), [0,0]);
});

test('the chevron follows the native icon colour when YouTube changes theme', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--yt-spec-text-primary', '#000');
    document.querySelector('#close-button button').style.color = '#f1f1f1';
    dispatchEvent(new Event('yt-page-data-updated'));
  });
  const icon = page.locator('[data-ytms-queue-collapse-button] svg');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-ytms-queue-collapse-button] svg')).fill === 'rgb(241, 241, 241)');
  await page.evaluate(() => {
    document.querySelector('#close-button button').style.color = '#0f0f0f';
    document.documentElement.removeAttribute('dark');
  });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-ytms-queue-collapse-button] svg')).fill === 'rgb(15, 15, 15)');
  assert.equal(await icon.isVisible(), true);
});

test('a labelled native trailing-icon close control is replaced in its own slot', async t => {
  const page = await open(t, { trailingOnly:true });
  await page.getByRole('button', { name:'Collapse queue' }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  assert.equal(await page.evaluate(() => fixture.closes), 0);
  await page.getByRole('button', { name:'Expand queue' }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
});

for (const compiled of [false,true]) test(`native Collapse/Expand controls receive chevrons without replacing their handler (${compiled ? 'suite' : 'source'})`, async t => {
  const page = await open(t, { nativeToggle:true, compiled });
  const button = page.getByRole('button', { name:'Collapse', exact:true });
  await page.waitForFunction(() => document.querySelector('#trailing-icon [data-ytms-native-queue-chevron-svg]'));
  assert.equal(await button.evaluate(node => node === fixture.nativeButton), true);
  assert.equal(await button.getAttribute('title'), 'Collapse queue');
  const before = await page.locator('#trailing-icon [data-ytms-native-queue-chevron-svg] path').getAttribute('d');
  await button.click();
  const expand = page.getByRole('button', { name:'Expand', exact:true });
  await page.waitForFunction(() => document.querySelector('#trailing-button button')?.getAttribute('title') === 'Expand queue');
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  assert.notEqual(await page.locator('#trailing-icon [data-ytms-native-queue-chevron-svg] path').getAttribute('d'), before);
  await expand.click();
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  assert.deepEqual(await page.evaluate(() => [fixture.nativeToggles,fixture.closes,fixture.video === document.querySelector('#movie_player video')]), [2,0,true]);
});

for (const theme of ['dark','light']) test(`native chevron keeps its colour, keyboard behaviour and original control (${theme})`, async t => {
  const page = await open(t, { nativeToggle:true, theme });
  const button = page.getByRole('button', { name:'Collapse', exact:true });
  const svg = page.locator('#trailing-icon [data-ytms-native-queue-chevron-svg]');
  await svg.waitFor();
  const colours = await svg.evaluate(node => {
    const original = node.parentElement.querySelector('span path');
    const button = node.closest('button');
    return { fill:getComputedStyle(node).fill, svgColour:getComputedStyle(node).color,
      nativeStroke:getComputedStyle(original).stroke, nativeColour:getComputedStyle(original).color,
      buttonColour:getComputedStyle(button).color };
  });
  assert.equal(colours.fill, theme === 'dark' ? 'rgb(241, 241, 241)' : 'rgb(15, 15, 15)', JSON.stringify(colours));
  assert.deepEqual(await svg.evaluate(node => [node.getBoundingClientRect().width,node.getBoundingClientRect().height]), [24,24]);
  await button.focus();
  await button.press('Space');
  await page.getByRole('button', { name:'Expand', exact:true }).waitFor();
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  await page.getByRole('button', { name:'Expand', exact:true }).press('Enter');
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  assert.equal(await page.evaluate(() => fixture.nativeToggles), 2);
  const changedColour = theme === 'dark' ? 'rgb(15, 15, 15)' : 'rgb(241, 241, 241)';
  await page.evaluate(({ theme, changedColour }) => {
    document.body.style.color = changedColour;
    document.documentElement.toggleAttribute('dark', theme !== 'dark');
  }, { theme, changedColour });
  await page.waitForFunction(colour => getComputedStyle(document.querySelector('[data-ytms-native-queue-chevron-svg]')).fill === colour, changedColour);
  await page.evaluate(() => disposeCollapse());
  assert.equal(await svg.count(), 0);
  assert.equal(await button.getAttribute('title'), null);
  assert.equal(await button.evaluate(node => node === fixture.nativeButton), true);
  assert.equal(await page.locator('#trailing-icon > span').evaluate(node => getComputedStyle(node).visibility), 'visible');
});

test('restamping a native queue control replaces stale chevrons without changing the action', async t => {
  const page = await open(t, { nativeToggle:true });
  await page.locator('#trailing-icon [data-ytms-native-queue-chevron-svg]').waitFor();
  await page.evaluate(() => {
    const old = document.querySelector('#trailing-button'), replacement = old.cloneNode(true);
    replacement.querySelector('[data-ytms-native-queue-chevron-svg]').setAttribute('data-cloned', '');
    old.replaceWith(replacement); fixture.nativeButton = replacement.querySelector('button');
    fixture.nativeButton.addEventListener('click', () => {
      fixture.nativeToggles++;
      const items = document.querySelector('.playlist-items'); items.hidden = !items.hidden;
      fixture.nativeButton.setAttribute('aria-label', items.hidden ? 'Expand' : 'Collapse');
    });
  });
  await page.waitForFunction(() => document.querySelectorAll('#trailing-icon [data-ytms-native-queue-chevron-svg]').length === 1 &&
    !document.querySelector('#trailing-icon [data-ytms-native-queue-chevron-svg]')?.hasAttribute('data-cloned') &&
    document.querySelector('#trailing-button button')?.getAttribute('title') === 'Collapse queue');
  await page.getByRole('button', { name:'Collapse', exact:true }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  assert.equal(await page.evaluate(() => fixture.nativeToggles), 1);
});

test('a queue revealed after initial layout receives its chevron without a page event', async t => {
  const page = await open(t, { hidden:true });
  assert.equal(await page.locator('[data-ytms-queue-collapse-button]').count(), 0);
  assert.equal(await page.evaluate(() => fixture.hiddenModelReads), 0);
  await page.evaluate(() => { document.querySelector('#secondary').style.display = ''; });
  await page.getByRole('button', { name:'Collapse queue' }).waitFor();
  await page.getByRole('button', { name:'Collapse queue' }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
});

test('a restamped list and a watch navigation preserve the queue toggle', async t => {
  const page = await open(t);
  await page.getByRole('button', { name:'Collapse queue' }).click();
  await page.evaluate(() => {
    const old = document.querySelector('.playlist-items');
    old.replaceWith(old.cloneNode(true));
  });
  await page.waitForFunction(() => document.querySelector('.playlist-items')?.hasAttribute('data-ytms-queue-collapse-list'));
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  await page.evaluate(() => dispatchEvent(new Event('yt-navigate-start')));
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  await page.evaluate(() => dispatchEvent(new Event('yt-navigate-finish')));
  await page.getByRole('button', { name:'Expand queue' }).waitFor();
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
});

test('a cloned queue panel replaces stale cloned controls and retains the collapsed state', async t => {
  const page = await open(t);
  await page.getByRole('button', { name:'Collapse queue' }).click();
  await page.evaluate(() => {
    const old = fixture.panel, replacement = old.cloneNode(true);
    replacement.data = old.data; old.replaceWith(replacement); fixture.panel = replacement;
  });
  const expand = page.getByRole('button', { name:'Expand queue', exact:true });
  await expand.waitFor();
  assert.equal(await expand.count(), 1);
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  await expand.click();
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
});

test('unrelated playback and queue-row churn does not rescan queue headers', async t => {
  const page = await open(t);
  await page.getByRole('button', { name:'Collapse queue' }).waitFor();
  const scans = await page.evaluate(async () => {
    const original = Document.prototype.querySelectorAll;
    let count = 0;
    Document.prototype.querySelectorAll = function(selector) {
      if (selector === 'ytd-playlist-panel-renderer') count++;
      return original.call(this, selector);
    };
    try {
      for (let n = 0; n < 30; n++) {
        document.querySelector('#row-a').textContent = String(n);
        document.querySelector('.header.ytd-playlist-panel-renderer').append(String(n));
        document.body.append(document.createElement('aside'));
        fixture.video.setAttribute('data-fixture-frame', String(n));
        await new Promise(requestAnimationFrame);
      }
      return count;
    } finally { Document.prototype.querySelectorAll = original; }
  });
  assert.equal(scans, 0);
});

for (const [name, options] of [['saved playlist', {list:'PLfixture'}], ['other route', {path:'/'}], ['native miniplayer', {mini:true}], ['ambiguous close controls', {duplicate:true}]]) {
  test(`${name} retains its native control`, async t => {
    const page = await open(t, options);
    assert.equal(await page.locator('[data-ytms-queue-collapse-button]').count(), 0);
    assert.ok(await page.locator('#close-button').first().isVisible());
  });
}

test('a changed queue, miniplayer transfer and disposal restore the native control', async t => {
  const page = await open(t);
  await page.getByRole('button', { name:'Collapse queue' }).click();
  await page.evaluate(() => { fixture.panel.data = { playlistId:'PLother', contents:[{}] }; dispatchEvent(new Event('yt-playlist-data-updated')); });
  await page.getByRole('button', { name:'Close queue' }).waitFor();
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  await page.evaluate(() => { fixture.panel.data = { playlistId:'TLPQfixture', contents:[{}] }; dispatchEvent(new Event('yt-playlist-data-updated')); });
  await page.getByRole('button', { name:'Expand queue' }).waitFor();
  await page.evaluate(() => document.querySelector('ytd-miniplayer').append(fixture.panel));
  await page.getByRole('button', { name:'Close queue' }).waitFor();
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  await page.evaluate(() => document.querySelector('#secondary').append(fixture.panel));
  await page.getByRole('button', { name:'Expand queue' }).waitFor();
  await page.evaluate(() => disposeCollapse());
  assert.equal(await page.locator('[data-ytms-queue-collapse-button]').count(), 0);
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  assert.equal(await page.getByRole('button', { name:'Close queue' }).count(), 1);
});

test('collapsing and expanding preserves a genuinely advancing playback clock', { timeout:20000 }, async t => {
  const page = await open(t, { compiled:true });
  const sampleRate = 8000, samples = sampleRate * 12;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write('RIFF',0,'ascii'); wav.writeUInt32LE(36+samples,4); wav.write('WAVEfmt ',8,'ascii');
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(sampleRate,24); wav.writeUInt32LE(sampleRate,28); wav.writeUInt16LE(1,32); wav.writeUInt16LE(8,34);
  wav.write('data',36,'ascii'); wav.writeUInt32LE(samples,40);
  await page.evaluate(async source => {
    fixture.video.muted = true; fixture.video.src = source; await fixture.video.play();
    fixture.mediaEvents = [];
    for (const name of ['pause','seeking','emptied','loadstart']) fixture.video.addEventListener(name, () => fixture.mediaEvents.push(name));
  }, `data:audio/wav;base64,${wav.toString('base64')}`);
  await page.waitForFunction(() => fixture.video.currentTime > .15);
  const before = await page.evaluate(key => ({ time:fixture.video.currentTime, settings:localStorage.getItem(key) }), settingsKey);
  await page.getByRole('button', { name:'Collapse queue' }).click();
  await page.getByRole('button', { name:'Expand queue' }).click();
  await page.waitForFunction(time => fixture.video.currentTime > time + .15, before.time);
  assert.deepEqual(await page.evaluate(key => [fixture.video.paused,fixture.mediaEvents,localStorage.getItem(key)], settingsKey), [false,[],before.settings]);
});

for (const compiled of [false, true]) test('a cloned collapsed Watch queue enters the miniplayer with native controls ' + compiled, async t => {
  const page = await open(t, { compiled });
  await page.getByRole('button', { name: 'Collapse queue' }).click();
  await page.evaluate(() => {
    const old = fixture.panel, copy = old.cloneNode(true);
    copy.data = old.data;
    old.remove();
    document.querySelector('ytd-miniplayer').append(copy);
    dispatchEvent(new Event('yt-playlist-data-updated'));
  });
  await page.waitForFunction(() => !document.querySelector('[data-ytms-queue-collapse-button]'));
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  assert.equal(await page.getByRole('button', { name: 'Close queue' }).isVisible(), true);
});

for (const nativeToggle of [false,true]) test('watch queue colour reaches rounded bottom with '+(nativeToggle?'native':'Suite')+' toggle', async t=>{
  const page=await open(t,{compiled:true,nativeToggle,theme:nativeToggle?'dark':'light'});
  await page.addStyleTag({content:`
    .panel,.panel #container,.panel .playlist-items { height:auto }
    .panel .playlist-items { padding-bottom:4px; max-height:104px; }
    .panel #items > :last-child { background:rgb(55,40,36) }
  `});
  for(const count of [1,3]){
    const result=await page.evaluate(count=>{
      const container=document.querySelector('.panel > #container');
      const list=container.querySelector('.playlist-items');
      const row=list.firstElementChild;
      list.replaceChildren(...Array.from({length:count},()=>row.cloneNode(true)));
      list.scrollTop=list.scrollHeight;
      const box=container.getBoundingClientRect(),last=list.lastElementChild;
      const x=box.left+box.width/2,y=box.bottom-2;
      return [box.bottom-last.getBoundingClientRect().bottom,document.elementFromPoint(x,y)===last,
        document.elementFromPoint(box.left+2,y)===last, list.scrollHeight>list.clientHeight];
    },count);
    assert.deepEqual(result,[1,true,false,count>1]);
  }
});

for(const options of [{list:'PLordinary'},{mini:true}]) test('preserve bottom spacing outside watch queues '+JSON.stringify(options),async t=>{
  const page=await open(t,options);
  await page.addStyleTag({content:'.panel .playlist-items { padding-bottom:4px }'});
  assert.equal(await page.locator('.panel .playlist-items').evaluate(list=>getComputedStyle(list).paddingBottom),'4px');
});

test('nested list replacement preserves collapse until the native button takes over', async t => {
  const page = await open(t, { compiled: false });
  const control = page.locator('[data-ytms-queue-collapse-button]');
  await page.evaluate(() => {
    const list = document.querySelector('.playlist-items'), wrapper = document.createElement('div');
    list.before(wrapper); wrapper.append(list);
  });
  await control.click();
  await page.evaluate(() => {
    const list = document.querySelector('.playlist-items'), replacement = list.cloneNode(true);
    replacement.removeAttribute('data-ytms-queue-collapse-list');
    list.replaceWith(replacement);
  });
  await page.locator('.playlist-items').waitFor({ state: 'hidden' });
  assert.equal(await control.getAttribute('aria-expanded'), 'false');
  await control.click();
  await page.locator('.playlist-items').waitFor({ state: 'visible' });
  await control.click();
  await page.evaluate(() => {
    const button = document.querySelector('#close-button button');
    button.setAttribute('aria-label', 'Expand');
    document.querySelector('.playlist-items').hidden = true;
    button.addEventListener('click', () => {
      document.querySelector('.playlist-items').hidden = false;
      button.setAttribute('aria-label','Collapse');
    });
  });
  await page.locator('#close-button button').click();
  await page.locator('.playlist-items').waitFor({ state: 'visible' });
  assert.equal(await control.count(), 0);
});

test('ambiguous collapse labels never expose two queue controls', async t => {
  const page = await open(t, { compiled:false });
  const native = page.locator('#close-button button');
  const custom = page.locator('[data-ytms-queue-collapse-button]');
  await custom.waitFor();
  await native.evaluate(node => node.setAttribute('aria-label', 'Collapse playlist panel'));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await native.isVisible(), false);
  assert.equal(await custom.isVisible(), true);
  await native.evaluate(node => node.setAttribute('aria-label', 'Collapse playlist'));
  await native.waitFor();
  assert.equal(await custom.count(), 0);
});
for (const nativeToggle of [false,true]) test('queue stays aligned with the video title across collapse, expansion and resize '+nativeToggle,async t=>{
  const page=await open(t,{compiled:true,nativeToggle});
  await page.evaluate(()=>{
    const secondary=document.querySelector('#secondary');
    secondary.before(Object.assign(document.createElement('div'),{id:'primary',innerHTML:'<ytd-watch-metadata><div id="title">Video title</div></ytd-watch-metadata>'}));
    const header=fixture.panel.querySelector('.header'), row=header.querySelector('.heading');
    row.id='header-top-row';
    row.querySelector('h2').replaceWith(Object.assign(document.createElement('div'),{id:'lines',innerHTML:'<div>End of playlist</div><div>Queue - 7 / 7</div>'}));
    row.nextElementSibling.remove();
    const contents=document.createElement('div');contents.id='header-contents';header.append(contents);contents.append(row);
  });
  await page.addStyleTag({content:`
    ytd-watch-flexy{display:flex}#movie_player{position:absolute}#primary{width:400px;padding-top:12px}
    #secondary{margin:24px 0;width:374px}.panel{height:auto}.panel #container{height:auto}
    .header{height:56px;padding-block:13px 3px}#lines{flex:1;line-height:20px}
    #trailing-button button{display:flex;align-items:center}
  `});
  const toggle=page.locator(nativeToggle?'#trailing-button button':'[data-ytms-queue-collapse-button]');
  const geometry=()=>page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const box=rect('.panel #container');
    return [box.top-rect('#title').top,box.height,...['#lines','#queue-actions','#trailing-button button, [data-ytms-queue-collapse-button]'].map(s=>{
      const r=rect(s);return (r.top+r.bottom-box.top-box.bottom)/2;
    })];
  });
  const initial=await geometry();
  await toggle.click();
  await page.waitForFunction(()=>document.querySelector('.playlist-items').getBoundingClientRect().height===0);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.deepEqual(await geometry(),[6,58,0,0,0]);
  await page.locator('#primary').evaluate(n=>n.style.paddingTop='18px');

  await page.waitForFunction(()=>document.querySelector('#title').getBoundingClientRect().top+6===document.querySelector('.panel #container').getBoundingClientRect().top);
  assert.deepEqual(await geometry(),[6,58,0,0,0]);
  await toggle.click();
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await settle();
  const expanded=[6,...initial.slice(1)];
  assert.deepEqual(await geometry(),expanded);
  await page.locator('#primary').evaluate(n=>n.style.paddingTop='12px');
  await page.setViewportSize({width:900,height:700});
  await page.waitForFunction(()=>document.querySelector('.panel #container').getBoundingClientRect().top===18);
  for(let cycle=0;cycle<2;cycle++){
    await toggle.click();
    await settle();
    assert.deepEqual(await geometry(),[6,58,0,0,0]);
    await toggle.click();
    await settle();
    assert.deepEqual(await geometry(),expanded);
  }
  await page.locator('ytd-watch-flexy').evaluate(n=>n.style.flexDirection='column');
  await page.setViewportSize({width:600,height:700});
  await page.waitForFunction(()=>!fixture.panel.style.getPropertyValue('--ytms-queue-top'));
  assert.ok((await geometry())[0]>24);
});

for (const nativeToggle of [false, true]) test('queue respects neighbouring cards and a late title ' + nativeToggle, async t => {
  const page = await open(t, { nativeToggle });
  await page.addStyleTag({ content: `
    ytd-watch-flexy{display:flex}#movie_player{position:absolute}
    #primary{width:400px;padding-top:40px}#secondary{margin:0;display:flex;flex-direction:column;gap:8px}
    .card{height:12px}
  ` });
  await page.evaluate(() => {
    document.querySelector('#secondary').insertAdjacentHTML('beforebegin','<div id="primary"><ytd-watch-metadata></ytd-watch-metadata></div>');
    fixture.panel.insertAdjacentHTML('beforebegin','<div class="card" id="before"></div>');
    fixture.panel.insertAdjacentHTML('afterend','<div class="card" id="after"></div>');
  });
  await page.waitForFunction(() => fixture.panel.getBoundingClientRect().top === 20);
  await page.evaluate(() => {
    document.querySelector('ytd-watch-metadata').innerHTML = '<div id="title">Video</div>';
  });
  await page.waitForFunction(() => fixture.panel.getBoundingClientRect().top > 20);
  assert.ok(await page.evaluate(() => fixture.panel.getBoundingClientRect().bottom <= document.querySelector('#after').getBoundingClientRect().top));
  await page.locator('#primary').evaluate(node => node.style.paddingTop = '16px');
  await page.waitForFunction(() => fixture.panel.getBoundingClientRect().top === 22);
  await page.locator('#primary').evaluate(node => node.style.paddingTop = '0px');
  await page.waitForFunction(() => fixture.panel.getBoundingClientRect().top < 16);
  assert.ok(await page.evaluate(() => fixture.panel.getBoundingClientRect().top >= document.querySelector('#before').getBoundingClientRect().bottom));
  if (nativeToggle) {
    await page.evaluate(() => fixture.nativeButton.setAttribute('aria-label', ' Expand queue '));
    await page.waitForFunction(() => fixture.nativeButton.title === 'Expand queue' && fixture.panel.hasAttribute('data-ytms-compact-queue'));
  }
});
