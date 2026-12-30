
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';

const script = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../release-manifest.json', import.meta.url)));
let browser;
before(async () => { browser = await launchFixtureBrowser(); });
after(async () => { await browser?.close(); });

async function open(t, path) {
  const context = await browser.newContext({serviceWorkers:'block'});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  const url = 'https://www.youtube.com' + path;
  await context.route('**/*', r => r.request().url() === url ? r.fulfill({contentType:'text/html',body:`
    <!doctype html><html lang="en-GB" dark><style>
      ytd-browse,ytd-rich-grid-renderer,ytd-rich-item-renderer,ytd-rich-section-renderer{display:block;min-height:30px}
    </style><body><ytd-app><ytd-browse><ytd-rich-grid-renderer>
    <ytd-rich-section-renderer id="shelf">Popular videos</ytd-rich-section-renderer>
    <ytd-rich-item-renderer id="watched"><a href="/watch?v=aaaaaaaaaaa">Video</a>
      <ytd-thumbnail-overlay-resume-playback-renderer><div id="progress" style="width:98%"></div></ytd-thumbnail-overlay-resume-playback-renderer></ytd-rich-item-renderer>
    <ytd-rich-item-renderer id="mix"><span class="ytThumbnailOverlayBadgeViewModelHost">Mix</span></ytd-rich-item-renderer>
    <ytd-rich-item-renderer id="short"><a href="/shorts/bbbbbbbbbbb">Short</a></ytd-rich-item-renderer>
    <ytd-rich-item-renderer id="ai"><span class="yt-badge-shape__text">AI</span></ytd-rich-item-renderer>
    <ytd-ad-slot-renderer id="ad">Advertisement</ytd-ad-slot-renderer>
    </ytd-rich-grid-renderer></ytd-browse></ytd-app></body></html>`}) : r.abort());
  await context.addInitScript({content:`localStorage.setItem('yt-master-suite.settings.v1', JSON.stringify({version:1,values:{hideFeedAiContent:true}}));\n` + script});
  await page.goto(url);
  await waitForSuiteHealth(page, manifest.registeredModules, {timeoutMs:10000,requireReady:true});
  return page;
}
async function check(page, channel) {
  await page.evaluate(() => new Promise(resolve => {
    let remaining = 6;
    const tick = () => --remaining ? requestAnimationFrame(tick) : resolve();
    requestAnimationFrame(tick);
  }));
  const shown = await page.evaluate(() => ['shelf','watched','mix','short','ai','ad','yt-master-filter-toggle'].filter(id =>
    document.getElementById(id)?.getClientRects().length));
  assert.deepEqual(shown, channel ? ['shelf','watched','mix','ai'] : ['yt-master-filter-toggle']);
}
test('channel landing keeps native shelves without exposing ad slots', async t => {
  await check(await open(t,'/@fixture'), true);
});
test('channel tabs release active feed filters and restore them back on Home', async t => {
  const page = await open(t,'/');
  await check(page,false);
  for (const path of ['/@fixture/videos','/channel/UCaaaaaaaaaaaaaaaaaaaaaa/streams','/user/example/playlists','/c/example/search?query=test','/feed/subscriptions','/results?search_query=test','/feed/history','/playlist?list=WL','/']) {
    await page.evaluate(path => {
      window.dispatchEvent(new Event('yt-navigate-start'));
      history.pushState({},'',path);
      window.dispatchEvent(new Event('yt-navigate-finish'));
    }, path);
    await check(page,path !== '/');
  }
});

test('a channel opened without a navigation start keeps late copies of filtered cards visible', async t => {
  const page = await open(t, '/');
  await check(page, false);
  await page.evaluate(() => {
    const grid = document.querySelector('ytd-rich-grid-renderer');
    window.cachedGrid = grid.cloneNode(true);
    history.pushState({}, '', '/@fixture/shorts');
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  await check(page, true);
  await page.evaluate(() => {
    document.querySelector('ytd-rich-grid-renderer').replaceWith(window.cachedGrid);
    delete window.cachedGrid;
  });
  await check(page, true);
  await page.evaluate(() => {
    history.pushState({}, '', '/feed/subscriptions');
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  await check(page, true);
});

test('late horizontal channel shelves hide Shorts and retain watched and fresh uploads', async t => {
  const page = await open(t, '/@fixture/featured');
  await page.evaluate(() => {
    const shelf = document.createElement('ytd-horizontal-list-renderer');
    shelf.style.display = 'flex';
    shelf.innerHTML = [
      '<a href="/watch?v=ccccccccccc">Fresh</a>',
      document.getElementById('watched').innerHTML,
      document.getElementById('short').innerHTML,
    ].map(content => '<ytd-grid-video-renderer>' + content + '</ytd-grid-video-renderer>').join('');
    document.querySelector('ytd-browse').append(shelf);
  });
  await check(page, true);
  const cards = page.locator('ytd-horizontal-list-renderer ytd-grid-video-renderer:visible');
  assert.deepEqual(await cards.evaluateAll(nodes => nodes.map(node => node.textContent.trim())), ['Fresh', 'Video']);
});

test('Home counts visible thumbnail progress inside aria-hidden links and releases recycled cards', async t => {
  const page = await open(t, '/');
  await page.evaluate(() => {
    const grid = document.querySelector('ytd-rich-grid-renderer');
    for (const [id, percent, style] of [
      ['complete', 100, ''], ['boundary', 90, ''], ['partial', 89, ''],
      ['stale', 100, 'display:none'], ['transparent', 100, 'opacity:0'],
    ]) {
      const card = document.createElement('ytd-rich-item-renderer');
      card.id = id;
      card.innerHTML = `<yt-lockup-view-model>
        <a aria-hidden="true" tabindex="-1" href="/watch?v=aaaaaaaaaaa">
          <yt-thumbnail-view-model style="${style}">
            <yt-thumbnail-overlay-progress-bar-view-model>
              <div class="ytThumbnailOverlayProgressBarViewModelTrack">
                <div class="ytThumbnailOverlayProgressBarViewModelProgress" style="height:4px;width:${percent}%"></div>
              </div>
            </yt-thumbnail-overlay-progress-bar-view-model>
          </yt-thumbnail-view-model>
        </a><h3>Video</h3></yt-lockup-view-model>`;
      grid.append(card);
    }
  });
  await page.locator('#complete').waitFor({ state: 'hidden', timeout: 3000 });
  for (const id of ['complete', 'boundary', 'partial', 'stale', 'transparent']) {
    assert.equal(await page.locator('#'+id).isVisible(), !['complete','boundary'].includes(id), id);
  }
  const fill = page.locator('#complete .ytThumbnailOverlayProgressBarViewModelProgress');
  await fill.evaluate(el => el.style.width = '20%');
  await page.locator('#complete').waitFor({ state: 'visible', timeout: 3000 });
  await fill.evaluate(el => el.style.width = '95%');
  await page.locator('#complete').waitFor({ state: 'hidden', timeout: 3000 });
});

test('Home reads late watched segments independently of tracks and hover playback', async t => {
  const page = await open(t, '/');
  await page.evaluate(() => {
    const grid = document.querySelector('ytd-rich-grid-renderer');
    for (const [id, width] of [['full', 100], ['limit', 90], ['below', 89], ['track', null]]) {
      const card = document.createElement('ytd-rich-item-renderer');
      card.id = id;
      card.innerHTML = `<yt-lockup-view-model><a aria-hidden="true" href="/watch?v=ccccccccccc">
        <yt-thumbnail-view-model><yt-thumbnail-bottom-overlay-view-model>
        <yt-thumbnail-overlay-progress-bar-view-model class="ytThumbnailOverlayProgressBarHost ytThumbnailOverlayProgressBarHostMedium">
          <div class="ytThumbnailOverlayProgressBarHostWatchedProgressBar ytThumbnailOverlayProgressBarHostUseLegacyBar" style="width:100%"></div>
        </yt-thumbnail-overlay-progress-bar-view-model>
        </yt-thumbnail-bottom-overlay-view-model></yt-thumbnail-view-model></a><h3>Video</h3></yt-lockup-view-model>`;
      if (width !== null) {
        const fill = document.createElement('div');
        fill.className = 'ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment';
        fill.style.width = width + '%';
        card.querySelector('.ytThumbnailOverlayProgressBarHostWatchedProgressBar').append(fill);
      }
      grid.append(card);
    }
    document.querySelector('#below').insertAdjacentHTML('beforeend',
      '<ytd-video-preview><div id="inline-preview-player" class="html5-video-player"><div id="progress" style="width:100%"></div></div></ytd-video-preview>');
  });
  await page.locator('#full').waitFor({ state: 'hidden', timeout: 3000 });
  for (const id of ['full', 'limit', 'below', 'track']) {
    assert.equal(await page.locator('#'+id).isVisible(), ['below', 'track'].includes(id), id);
  }
  const fill = page.locator('#full .ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment');
  await fill.evaluate(el => el.style.width = '10%');
  await page.locator('#full').waitFor({state:'visible', timeout:3000});
  await fill.evaluate(el => el.style.width = '99%');
  await page.locator('#full').waitFor({state:'hidden', timeout:3000});
});
