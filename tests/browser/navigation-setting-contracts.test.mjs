// Language: en-GB. Synthetic native surfaces; no real YouTube requests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';
const suite = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
const manifest = JSON.parse(readFileSync(new URL('../../release-manifest.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('./watch-page.html', import.meta.url), 'utf8').replace('lang="en"', 'lang="en-GB"');
const shortsHtml = html.replace('</ytd-app>', `
  <ytd-shorts><div>Native Shorts player</div></ytd-shorts>
  <ytd-reel-shelf-renderer><div>Shorts shelf</div></ytd-reel-shelf-renderer>
</ytd-app>`);
let browser, launching;
before(async () => { browser = await (launching = launchFixtureBrowser()); });
after(async () => { await (await launching)?.close(); });
async function open(t, preferences, path = '/watch?v=aaaaaaaaaaa', navigation) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const request = route.request();
    if (!request.url().startsWith('https://www.youtube.com/')) return route.abort();
    const url = new URL(request.url());
    const routeHtml = url.pathname.startsWith('/shorts/') ? shortsHtml : html;
    if (request.isNavigationRequest() && navigation) {
      navigation.visits.push(url.pathname + url.search);
      if (navigation.visits.length > 6) return route.abort();
      const destination = navigation.redirects.get(url.pathname + url.search);
      if (destination) return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><script>location.replace(${JSON.stringify(destination)})</script>`,
      });
      const watchId = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.split('/')[2];
      const body = !navigation.holdPlayerId && /^\/watch(?:\/|$)/.test(url.pathname) && /^[\w-]{11}$/.test(watchId ?? '')
        ? routeHtml.replace("playerId: 'aaaaaaaaaaa'", `playerId: '${watchId}'`)
        : routeHtml;
      return route.fulfill({ contentType: 'text/html', headers: { 'referrer-policy': 'no-referrer' }, body });
    }
    return route.fulfill({ contentType: 'text/html', body: routeHtml });
  });
  await context.addInitScript(preferences => {
    if (location.origin === 'https://www.youtube.com') localStorage.setItem('yt-master-suite.settings.v1', JSON.stringify({ version: 1, values: { theatreMode: false, ...preferences } }));
  }, preferences);
  await context.addInitScript({ content: suite });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { try { assert.deepEqual(errors, []); } finally { await context.close(); } });
  await page.goto('https://www.youtube.com' + path, { waitUntil: 'domcontentloaded' });
  return page;
}
for (const enabled of [false, true]) test(`useStandardMastheadLogo ${enabled} changes only the native doodle model`, async t => {
  const page = await open(t, { useStandardMastheadLogo: enabled });
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.evaluate(() => {
    const logo = document.createElement('ytd-topbar-logo-renderer'); logo.id = 'native-doodle';
    logo.logoEntity = { syntheticDoodle: true }; logo.set = (name, value) => { logo[name] = value; };
    const ordinary = document.createElement('div'); ordinary.id = 'other-logo'; ordinary.logoEntity = { untouched: true };
    document.querySelector('ytd-masthead').append(logo, ordinary);
  });
  if (enabled) await page.waitForFunction(() => document.getElementById('native-doodle').logoEntity === null);
  else await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.deepEqual(await page.locator('#native-doodle').evaluate(node => node.logoEntity), enabled ? null : { syntheticDoodle: true });
  assert.deepEqual(await page.locator('#other-logo').evaluate(node => node.logoEntity), { untouched: true });
});
for (const enabled of [false, true]) test(`redirectShorts ${enabled} rewrites recycled links while preserving queued links`, async t => {
  const page = await open(t, { redirectShorts: enabled });
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.evaluate(() => {
    const link = document.createElement('a'); link.id = 'short-link'; link.href = '/shorts/bbbbbbbbbbb'; link.textContent = 'Short';
    const queue = document.createElement('ytd-playlist-panel-renderer');
    const queued = link.cloneNode(true); queued.id = 'queued-short-link'; queue.append(queued);
    document.querySelector('ytd-masthead').append(link, queue);
  });
  const expected = id => enabled ? `/watch?v=${id}` : `/shorts/${id}`;
  await page.waitForFunction(expected => document.getElementById('short-link').getAttribute('href')?.endsWith(expected), expected('bbbbbbbbbbb'));
  assert.equal(await page.locator('#queued-short-link').getAttribute('href'), '/shorts/bbbbbbbbbbb');
  await page.locator('#short-link').evaluate(link => { link.href = '/shorts/ccccccccccc'; });
  await page.waitForFunction(expected => document.getElementById('short-link').getAttribute('href')?.endsWith(expected), expected('ccccccccccc'));
  assert.equal(await page.locator('#short-link').getAttribute('data-ytppl-shorts-converted'), enabled ? 'ccccccccccc' : null);
});
for (const enabled of [false, true]) test(`redirectShorts ${enabled} controls direct Shorts navigation`, async t => {
  const page = await open(t, { redirectShorts: enabled }, '/shorts/bbbbbbbbbbb');
  await page.waitForURL(enabled ? '**/watch?v=bbbbbbbbbbb' : '**/shorts/bbbbbbbbbbb');
  if (!enabled) await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  assert.equal(new URL(page.url()).pathname, enabled ? '/watch' : '/shorts/bbbbbbbbbbb');
});

test('Hide Shorts removes shelves without hiding directly opened playback', async t => {
  const page = await open(t, { redirectShorts: false, hideShorts: true }, '/shorts/bbbbbbbbbbb');
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  assert.equal(await page.locator('ytd-reel-shelf-renderer').isVisible(), false);
  assert.equal(await page.locator('ytd-shorts').isVisible(), true);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', '/');
    window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await page.locator('ytd-reel-shelf-renderer').waitFor({ state: 'hidden', timeout: 3000 });
  assert.equal(await page.locator('ytd-reel-shelf-renderer').count(), 1);
  assert.equal(await page.locator('ytd-reel-shelf-renderer').isVisible(), false);
});

test('reopening the same shared Short in one tab tries the regular player each time', async t => {
  const short = '/shorts/bbbbbbbbbbb?si=synthetic-share';
  const regular = '/watch?v=bbbbbbbbbbb';
  const navigation = { visits: [], redirects: new Map() };
  const page = await open(t, { redirectShorts: true }, short, navigation);
  for (let visit = 0; visit < 3; visit++) {
    if (visit) await page.goto('https://www.youtube.com' + short, { waitUntil: 'commit' });
    await page.waitForURL('https://www.youtube.com' + regular, { timeout: 3000 });
    await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  }
  assert.deepEqual(navigation.visits, [short, regular, short, regular, short, regular]);
});

test('reopening the same Short from an external referrer starts a fresh conversion', async t => {
  const short = '/shorts/bbbbbbbbbbb?si=synthetic-share';
  const regular = '/watch?v=bbbbbbbbbbb';
  const navigation = { visits: [], redirects: new Map() };
  const page = await open(t, { redirectShorts: true }, short, navigation);
  await page.waitForURL('https://www.youtube.com' + regular, { timeout: 5000 });
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.waitForFunction(() => Boolean(JSON.parse(sessionStorage.getItem('ytppl-shorts-navigation'))?.watchEntry));
  for (let visit = 0; visit < 2; visit++) {
    await page.goto('https://www.youtube.com' + short, { waitUntil: 'commit', referer: 'https://example.com/' });
    await page.waitForURL('https://www.youtube.com' + regular, { timeout: 5000 });
    await page.waitForFunction(() => Boolean(JSON.parse(sessionStorage.getItem('ytppl-shorts-navigation'))?.watchEntry));
  }
  assert.deepEqual(navigation.visits, [short, regular, short, regular, short, regular]);
});

test('late player metadata confirms the watch page for a later Short visit', { timeout: 20000 }, async t => {
  const short = '/shorts/bbbbbbbbbbb?si=synthetic-share';
  const regular = '/watch?v=bbbbbbbbbbb';
  const navigation = { visits: [], redirects: new Map(), holdPlayerId: true };
  const page = await open(t, { redirectShorts: true }, short, navigation);
  await page.waitForURL('https://www.youtube.com' + regular, { timeout: 5000 });
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.waitForTimeout(3500);
  assert.equal(await page.evaluate(() => Boolean(JSON.parse(sessionStorage.getItem('ytppl-shorts-navigation'))?.watchEntry)), false);
  await page.evaluate(() => {
    fixture.playerId = 'bbbbbbbbbbb';
    document.querySelector('video').dispatchEvent(new Event('loadedmetadata', { bubbles: true }));
  });
  await page.waitForFunction(() => Boolean(JSON.parse(sessionStorage.getItem('ytppl-shorts-navigation'))?.watchEntry));
  navigation.holdPlayerId = false;
  await page.goto('https://www.youtube.com' + short, { waitUntil: 'commit' });
  await page.waitForURL('https://www.youtube.com' + regular, { timeout: 5000 });
  assert.deepEqual(navigation.visits, [short, regular, short, regular]);
});

test('a scripted return after loading the watch player keeps the redirect bound', async t => {
  const short = '/shorts/bbbbbbbbbbb';
  const regular = '/watch?v=bbbbbbbbbbb';
  const alternate = '/watch/bbbbbbbbbbb';
  const navigation = { visits: [], redirects: new Map([[alternate, short]]) };
  const page = await open(t, { redirectShorts: true }, short, navigation);
  await page.waitForURL('https://www.youtube.com' + regular);
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.evaluate(short => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Simulate scripted navigation';
    trigger.addEventListener('click', () => location.assign(short));
    document.body.prepend(trigger);
  }, short);
  await page.getByRole('button', { name: 'Simulate scripted navigation' }).click();
  await page.waitForURL(url => navigation.visits.includes(alternate) && url.pathname === short);
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  assert.deepEqual(navigation.visits, [short, regular, short, alternate, short]);
});

test('a redirect to a different Short in the same entry does not start a new loop', async t => {
  const short = '/shorts/bbbbbbbbbbb';
  const otherShort = '/shorts/ccccccccccc';
  const regular = '/watch?v=bbbbbbbbbbb';
  const otherWatch = '/watch?v=ccccccccccc';
  const navigation = { visits: [], redirects: new Map([[regular, otherShort], [otherWatch, short]]) };
  const page = await open(t, { redirectShorts: true }, short, navigation);
  await page.waitForURL('https://www.youtube.com' + otherShort);
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  assert.deepEqual(navigation.visits, [short, regular, otherShort]);
  navigation.redirects.clear();
  await page.goto('https://www.youtube.com' + otherShort + '?si=new-visit', { waitUntil: 'commit' });
  await page.waitForURL('https://www.youtube.com' + otherWatch);
  assert.deepEqual(navigation.visits, [short, regular, otherShort, otherShort + '?si=new-visit', otherWatch]);
});

for (const rejectAlternate of [false, true]) test(`pasted Shorts conversion stops retrying when YouTube redirects it back (alternate rejected: ${rejectAlternate})`, async t => {
  const short = '/shorts/bbbbbbbbbbb';
  const regular = '/watch?v=bbbbbbbbbbb';
  const alternate = '/watch/bbbbbbbbbbb';
  const navigation = { visits: [], redirects: new Map([[regular, short]]) };
  if (rejectAlternate) navigation.redirects.set(alternate, short);
  const page = await open(t, { redirectShorts: true }, short, navigation);
  await page.waitForURL(url => navigation.visits.includes(alternate) &&
    url.pathname === (rejectAlternate ? short : alternate), { timeout: 4000, waitUntil: 'commit' });
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-navigate-finish'));
    window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  assert.equal(new URL(page.url()).pathname, rejectAlternate ? short : alternate);
  assert.deepEqual(navigation.visits, rejectAlternate
    ? [short, regular, short, alternate, short] : [short, regular, short, alternate]);
  if (rejectAlternate) assert.equal(await page.locator('ytd-shorts').isVisible(), true);
});

for (const enabled of [true, false]) test(`Hide Shorts ${enabled} in Search and recommendations filters both guides and preserves ordinary results`, async t => {
  const page = await open(t, { hideShorts: enabled, redirectShorts: false }, '/results?search_query=test');
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  await page.evaluate(() => {
    document.querySelector('ytd-app').insertAdjacentHTML('beforeend', `
      <grid-shelf-view-model data-short>Shorts<ytm-shorts-lockup-view-model-v2>Clip</ytm-shorts-lockup-view-model-v2></grid-shelf-view-model>
      <grid-shelf-view-model>
        <ytm-shorts-lockup-view-model data-short>Clip</ytm-shorts-lockup-view-model>
        <a data-keep href="/watch?v=bbbbbbbbbbb">Ordinary video</a>
      </grid-shelf-view-model>
      <ytd-rich-section-renderer data-short><a href="/shorts/aaaaaaaaaaa">Clip</a></ytd-rich-section-renderer>
      <ytd-reel-shelf-renderer data-short>Shorts shelf</ytd-reel-shelf-renderer>
      <ytd-video-renderer data-short><a href="/shorts/aaaaaaaaaaa">Short</a></ytd-video-renderer>
      <ytd-video-renderer data-keep><a href="/watch?v=bbbbbbbbbbb">Review</a><div id="description-text"><a href="/shorts/aaaaaaaaaaa">Reference</a></div></ytd-video-renderer>
      <ytd-guide-entry-renderer data-keep><a href="/feed/history">History</a></ytd-guide-entry-renderer>
      <ytd-mini-guide-entry-renderer data-keep><a href="/">Home</a></ytd-mini-guide-entry-renderer>
      <ytd-guide-entry-renderer data-guide-short><a title="Shorts" href="/shorts/">Shorts</a></ytd-guide-entry-renderer>
      <ytd-mini-guide-entry-renderer data-guide-short><a href="/shorts">Clips</a></ytd-mini-guide-entry-renderer>
      <ytd-mini-guide-entry-renderer data-guide-short><a aria-label="Shorts">Icon</a></ytd-mini-guide-entry-renderer>
      <ytd-guide-entry-renderer data-guide-short><a href="https://www.youtube.com/shorts/aaaaaaaaaaa">Clip</a></ytd-guide-entry-renderer>
    `);
  });
  assert.equal(await page.locator('[data-short]:visible').count(), enabled ? 0 : 5);
  const checkGuide = async () => {
    assert.equal(await page.locator('[data-guide-short]:visible').count(), enabled ? 0 : 4);
    assert.equal(await page.locator('[data-keep]:visible').count(), 4);
  };
  await checkGuide();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', '/watch?v=bbbbbbbbbbb');
    window.dispatchEvent(new Event('yt-navigate-finish'));
    document.querySelector('ytd-app').insertAdjacentHTML('beforeend', `
      <ytd-compact-video-renderer id="suggested"><a href="https://www.youtube.com/shorts/aaaaaaaaaaa">Clip</a></ytd-compact-video-renderer>
      <yt-lockup-view-model id="converted"><a data-ytppl-shorts-converted="aaaaaaaaaaa" href="/watch?v=aaaaaaaaaaa">Clip</a></yt-lockup-view-model>
    `);
  });
  await checkGuide();
  for (const selector of ['#suggested', '#converted']) assert.equal(await page.locator(selector).isVisible(), !enabled);
  await page.locator('#suggested a').evaluate(a => a.href = '/watch?v=ccccccccccc');
  assert.equal(await page.locator('#suggested').isVisible(), true);
  const mini = page.locator('ytd-mini-guide-entry-renderer[data-guide-short]').first();
  await mini.locator('a').evaluate(a => a.href = '/feed/subscriptions');
  assert.equal(await mini.isVisible(), true);
});

for (const hideShorts of [true, false]) test('linkless Shorts shelf during Home to Watch transition, hideShorts=' + hideShorts, async t => {
  const page = await open(t, { hideShorts, redirectShorts: false, hideFeedShelves: false }, '/');
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  const frames = await page.evaluate(async () => {
    const home = document.createElement('ytd-browse');
    home.setAttribute('page-subtype', 'home');
    home.innerHTML = '<ytd-rich-grid-renderer><ytd-rich-section-renderer><h2>Shorts</h2>' +
      '<grid-shelf-view-model><ytm-shorts-lockup-view-model-v2></ytm-shorts-lockup-view-model-v2></grid-shelf-view-model>' +
      '</ytd-rich-section-renderer></ytd-rich-grid-renderer>';
    const shelf = home.querySelector('ytd-rich-section-renderer');
    const mixed = shelf.cloneNode(true);
    mixed.insertAdjacentHTML('beforeend', '<a href="/watch?v=bbbbbbbbbbb">Regular video</a>');
    const playlist = shelf.cloneNode(true);
    playlist.insertAdjacentHTML('beforeend', '<a href="/playlist?list=PLfixture">Playlist</a>');
    shelf.after(mixed, playlist);
    document.querySelector('ytd-app').append(home);
    const samples = [];
    for (const name of ['', 'yt-navigate-start', 'yt-page-data-updated', 'yt-navigate-finish']) {
      if (name === 'yt-navigate-start') history.pushState({}, '', '/watch?v=aaaaaaaaaaa');
      if (name) window.dispatchEvent(new Event(name));
      await new Promise(resolve => requestAnimationFrame(resolve));
      samples.push([shelf.querySelector('h2'), mixed.querySelector('a'), playlist.querySelector('a')]
        .map(node => !!node.getClientRects().length));
    }
    return samples;
  });
  assert.deepEqual(frames, Array(4).fill([!hideShorts, true, true]));
});

test('Watch keeps outgoing Home shelves hidden until the browse is recycled', async t => {
  const page = await open(t, { hideFeedShelves: true, hideShorts: false }, '/');
  await waitForSuiteHealth(page, manifest.registeredModules, { requireReady: true });
  assert.deepEqual(await page.evaluate(() => {
    const browse = document.createElement('ytd-browse');
    browse.setAttribute('page-subtype', 'home');
    browse.innerHTML = '<ytd-rich-grid-renderer><ytd-rich-section-renderer>Heading</ytd-rich-section-renderer></ytd-rich-grid-renderer>';
    document.querySelector('ytd-app').append(browse);
    const visible = () => !!browse.querySelector('ytd-rich-section-renderer').getClientRects().length;
    const frames = [visible()];
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', '/watch?v=aaaaaaaaaaa');
    window.dispatchEvent(new Event('yt-page-data-updated'));
    frames.push(visible());
    window.dispatchEvent(new Event('yt-navigate-finish'));
    frames.push(visible());
    browse.setAttribute('page-subtype','channels');
    frames.push(visible());
    return frames;
  }), [false, false, false, true]);
});

test('expanding a Home miniplayer to fullscreen keeps watched cards and Shorts hidden through Back', async t => {
  const page = await open(t, {hideShorts:true, hideFeedShelves:false, hideWatchedVideos:true}, '/');
  await waitForSuiteHealth(page, manifest.registeredModules, {requireReady:true});
  await page.evaluate(() => {
    const browse = document.createElement('ytd-browse');
    browse.setAttribute('page-subtype','home');
    browse.innerHTML = '<ytd-rich-grid-renderer>' +
      '<ytd-rich-item-renderer id="watched"><yt-lockup-view-model><a href="/watch?v=ccccccccccc">' +
      '<yt-thumbnail-overlay-progress-bar-view-model><div class="ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment" style="width:100%"></div>' +
      '</yt-thumbnail-overlay-progress-bar-view-model></a><h3>Video</h3></yt-lockup-view-model></ytd-rich-item-renderer>' +
      '<ytd-rich-section-renderer id="shorts-heading">Shorts<grid-shelf-view-model><ytm-shorts-lockup-view-model-v2></ytm-shorts-lockup-view-model-v2></grid-shelf-view-model></ytd-rich-section-renderer>' +
      '</ytd-rich-grid-renderer>';
    const mini = document.createElement('ytd-miniplayer');
    const player = document.querySelector('#movie_player');
    const original = player.parentElement;
    const expand = document.createElement('button');
    expand.id = 'expand-fixture';
    expand.textContent = 'Expand';
    mini.append(player, expand);
    document.querySelector('ytd-app').prepend(mini, browse);
    expand.onclick = () => {
      window.dispatchEvent(new Event('yt-navigate-start'));
      history.pushState({}, '', '/watch?v=aaaaaaaaaaa');
      original.append(player);
      window.dispatchEvent(new Event('yt-page-data-updated'));
      requestAnimationFrame(() => window.dispatchEvent(new Event('yt-navigate-finish')));
      player.requestFullscreen();
    };
    window.addEventListener('popstate', () => {
      window.dispatchEvent(new Event('yt-navigate-start'));
      mini.append(player);
      window.dispatchEvent(new Event('yt-navigate-finish'));
    });
  });
  await page.waitForFunction(() => document.querySelector('#watched').getAttribute('data-ytppl-watched-hidden') === '1', null, {timeout:5000});
  await page.evaluate(() => {
    window.flashes = [];
    requestAnimationFrame(function sample() {
      for (const id of ['watched','shorts-heading']) {
        if (document.getElementById(id).getClientRects().length) window.flashes.push(id);
      }
      window.sampleFrame = requestAnimationFrame(sample);
    });
  });
  await page.locator('#expand-fixture').click({timeout:5000});
  await page.waitForFunction(() => document.fullscreenElement?.id === 'movie_player', null, {timeout:5000});
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await document.exitFullscreen();
    history.back();
  });
  await page.waitForFunction(() => location.pathname === '/' && document.querySelector('ytd-miniplayer #movie_player'));
  assert.deepEqual(await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    cancelAnimationFrame(window.sampleFrame);
    return [...new Set(window.flashes)];
  }), []);
});
