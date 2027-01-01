import { openSettingsFixture } from "./shared-watch-fixtures.mjs";
// Language: en-GB. Integration coverage for the expanded settings catalogue.
import { createFeatureCatalogue } from "../../sources/feature-catalogue.mjs";
import { createMenuLayout } from "../../sources/menu-layout.mjs";
import { createSuiteSettings } from "../../sources/suite-settings.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { launchFixtureBrowser, waitForSuiteHealth, saveFixtureSettings } from "./fixture-browser.mjs";

const SUITE = readFileSync(new URL("../../youtube-master-suite.user.js", import.meta.url), "utf8");
const MANIFEST = JSON.parse(readFileSync(new URL("../../release-manifest.json", import.meta.url), "utf8"));
const FIXTURE = readFileSync(new URL("./watch-page.html", import.meta.url), "utf8");
const WATCH_URL = "https://www.youtube.com/watch?v=aaaaaaaaaaa&list=fixture-queue";
const KEY = "yt-master-suite.settings.v1";
let browser;
before(async () => { browser = await launchFixtureBrowser(); }, { timeout: 30000 });
after(async () => { await browser?.close(); }, { timeout: process.env.YT_SUITE_TEST_BROWSER === 'zen' ? 60000 : 10000 });

const openFixture = (...args) => openSettingsFixture({ browser, FIXTURE, WATCH_URL, KEY, SUITE, healthy }, ...args);
async function healthy(page, errors = []) {
  await waitForSuiteHealth(page, MANIFEST.registeredModules, { timeoutMs: 7000, errors });
}
async function openPanel(page) { await page.locator("#ytms-settings-button").click(); }
async function colour(page, selector) { return page.locator(selector).evaluate(el => getComputedStyle(el).color); }

// The bit patterns and their inverses exercise all four input states of every
// pair of switches. Constant rows also cover pairs with identical bit values.
const switchKeys = Object.entries(createSuiteSettings(() => null, () => true).defaults)
  .filter(([, value]) => typeof value === 'boolean').map(([key]) => key);
const profiles = [['all off', () => false], ['all on', () => true]];
for (let bit = 0; bit < Math.ceil(Math.log2(switchKeys.length)); bit++) {
  profiles.push([`bit ${bit}`, index => Boolean(index & (1 << bit))],
    [`inverse bit ${bit}`, index => !(index & (1 << bit))]);
}
for (const [name, enabled] of profiles) test(`saved switch combinations survive a watch transition and settings Cancel: ${name}`, async t => {
  const seed = Object.fromEntries(switchKeys.map((key, index) => [key, enabled(index)]));
  const page = await openFixture(t, seed);
  await page.locator('#next-video').evaluate(button => button.click());
  await page.waitForURL(url => url.searchParams.get('v') === 'bbbbbbbbbbb');
  // Full-window theatre can hide the masthead while leaving player settings available.
  await page.locator('#ytms-settings-button:visible, #ytms-player-settings-button:visible').first().click();
  // These three pairs have explicit precedence when older or imported settings conflict.
  const expected = { ...seed };
  if (seed.relatedBelowPlayer) expected.hideRelated = false;
  if (seed.disableVideoPreviews) expected.keepHoverPreviews = false;
  if (seed.hideAllComments) expected.fullscreenComments = false;
  const scalar = Object.fromEntries(Object.entries(expected).filter(([key]) => !key.startsWith('menu') || key === 'menuShowHype'));
  const actual = await page.evaluate(keys => Object.fromEntries(keys.map(key => [key,
    document.getElementById('ytms-' + key)?.checked])), Object.keys(scalar));
  assert.deepEqual(actual, scalar);
  await page.locator('#ytms-cancel-panel').click();
  assert.deepEqual(await page.evaluate(key => JSON.parse(fixtureStorage.getItem(key)).values, KEY), seed);
  assert.equal(await page.locator('#movie_player video').count(), 1);
  await healthy(page);
});

for (const enabled of [false, true])
test(`compiled miniplayer-restorer preference ${enabled} controls fallback insertion`, async t => {
  const page = await openFixture(t, { theatreMode: false, restoreMiniplayerButton: enabled });
  await page.locator('.ytp-miniplayer-button').evaluate(button => { button.style.display = 'none'; });
  if (enabled) await page.locator('#tmk-miniplayer-button').waitFor();
  else await page.waitForTimeout(650);
  assert.equal(await page.locator('#tmk-miniplayer-button').count(), enabled ? 1 : 0);
  if (!enabled) {
    const css = await page.locator('#yt-master-suite-style').textContent();
    assert.ok(!css.includes('/* miniplayerButtonRestorer */'), 'Disabled restorer must not install its stylesheet');
  }
  await page.locator('.ytp-miniplayer-button').evaluate(button => { button.style.display = ''; });
  await page.locator('#tmk-miniplayer-button').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.ytp-miniplayer-button').isVisible(), true);
});


for (const hiddenBy of ['hidden', 'display', 'opacity', 'visibility', 'aria-hidden', 'inert', 'scale'])
test(`player settings entry follows the current toolbar beside a retained ${hiddenBy} toolbar`, async t => {
  const page = await openFixture(t, { theatreMode: false, mirrorButton: false, playerSettingsIcon: 'monochrome' });
  await page.locator('#ytms-player-settings-button').waitFor();
  await page.evaluate(hiddenBy => {
    const old = document.querySelector('#movie_player .ytp-right-controls');
    const next = old.cloneNode(true);
    next.querySelectorAll('#ytms-player-settings-button, #tmk-miniplayer-button, #ytppl-video-mirror-button').forEach(node => node.remove());
    if (hiddenBy === 'hidden') old.hidden = true;
    if (hiddenBy === 'display') old.style.display = 'none';
    if (hiddenBy === 'opacity') old.style.opacity = '0';
    if (hiddenBy === 'visibility') old.style.visibility = 'hidden';
    if (hiddenBy === 'aria-hidden') old.setAttribute('aria-hidden', 'true');
    if (hiddenBy === 'inert') old.inert = true;
    if (hiddenBy === 'scale') old.style.transform = 'scale(0)';
    old.after(next); window.fixtureCurrentControls = next;
  }, hiddenBy);
  await page.waitForFunction(() => document.getElementById('ytms-player-settings-button')?.closest('.ytp-right-controls') === fixtureCurrentControls);
  assert.equal(await page.locator('#ytms-player-settings-button').count(), 1);
  await page.locator('#ytms-player-settings-button').click();
  assert.equal(await page.locator('#ytms-settings-dialog').evaluate(dialog => dialog.open), true);
});

for (const hiddenBy of ['opacity', 'inert', 'scale'])
test(`player settings entry belongs to the visible watch rather than a retained ${hiddenBy} watch`, async t => {
  const page = await openFixture(t, { theatreMode: false, mirrorButton: false, playerSettingsIcon: 'monochrome' });
  await page.locator('#ytms-player-settings-button').waitFor();
  await page.evaluate(hiddenBy => {
    const old = document.querySelector('ytd-watch-flexy');
    const next = old.cloneNode(true);
    next.querySelectorAll('#ytms-player-settings-button, #tmk-miniplayer-button, #ytppl-video-mirror-button').forEach(node => node.remove());
    next.querySelector('#movie_player').getVideoData = old.querySelector('#movie_player').getVideoData;
    if (hiddenBy === 'opacity') old.style.opacity = '0';
    if (hiddenBy === 'inert') old.inert = true;
    if (hiddenBy === 'scale') old.style.transform = 'scale(0)';
    old.after(next); window.fixtureCurrentWatch = next;
  }, hiddenBy);
  await page.waitForFunction(() => document.getElementById('ytms-player-settings-button')?.closest('ytd-watch-flexy') === fixtureCurrentWatch);
  assert.equal(await page.locator('#ytms-player-settings-button').count(), 1);
  await page.locator('#ytms-player-settings-button').click();
  assert.equal(await page.locator('#ytms-settings-dialog').evaluate(dialog => dialog.open), true);
});

for (const hiddenBy of ['opacity', 'scale']) test(`player settings stays accessible for a floating player with a zero-height watch owner (${hiddenBy}-hidden retained placeholder)`, async t => {
  const page = await openFixture(t, { theatreMode: false, mirrorButton: false, miniplayerEnabled: false, playerSettingsIcon: 'monochrome' });
  await page.locator('#ytms-player-settings-button').waitFor();
  await page.evaluate(hiddenBy => {
    const owner = document.querySelector('ytd-watch-flexy');
    const player = owner.querySelector('#movie_player');
    const retained = document.createElement('ytd-watch-flexy'); retained.style.cssText = 'display:block;width:500px;height:500px;' + (hiddenBy === 'opacity' ? 'opacity:0' : 'transform:scale(0)');
    const previous = document.createElement('div'); previous.id = 'ytsmp-player-placeholder'; retained.append(previous); owner.before(retained);
    const placeholder = document.createElement('div'); placeholder.id = 'ytsmp-player-placeholder'; owner.append(placeholder);
    owner.style.cssText = 'display:block;height:0';
    document.body.classList.add('ytsmp-scroll-miniplayer-active');
    player.style.cssText = 'position:fixed;top:40px;left:40px;width:640px;height:360px'; document.body.append(player);
    window.fixtureFloatingPlayer = player; window.fixtureFloatingOwner = owner;
    window.dispatchEvent(new Event('yt-page-data-updated'));
  }, hiddenBy);
  await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  assert.equal(await page.evaluate(() => fixtureFloatingOwner.getBoundingClientRect().height), 0);
  assert.equal(await page.locator('#ytms-player-settings-button').count(), 1);
  assert.equal(await page.locator('#ytms-player-settings-button').evaluate(button => button.closest('#movie_player') === fixtureFloatingPlayer), true);
  await page.locator('#ytms-player-settings-button').click();
  assert.equal(await page.locator('#ytms-settings-dialog').evaluate(dialog => dialog.open), true);
});

test('player settings entry recovers after an attribute-only toolbar reveal', async t => {
  const page = await openFixture(t, { theatreMode: false, mirrorButton: false, playerSettingsIcon: 'monochrome' });
  await page.locator('#ytms-player-settings-button').waitFor();
  await page.evaluate(() => {
    window.fixtureCurrentControls = document.querySelector('#movie_player .ytp-right-controls');
    fixtureCurrentControls.hidden = true;
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  await page.evaluate(() => { fixtureCurrentControls.hidden = false; });
  await page.locator('#ytms-player-settings-button').waitFor({ state: 'visible' });
  await page.locator('#ytms-player-settings-button').click();
  assert.equal(await page.locator('#ytms-settings-dialog').evaluate(dialog => dialog.open), true);
});

for (const enabled of [false, true])
test(`compiled membership-offer preference ${enabled} controls native dismissal and remains searchable`, async t => {
  const page = await openFixture(t, { theatreMode: false, dismissMembershipOffers: enabled });
  const saved = await page.evaluate(key => fixtureStorage.getItem(key), KEY);
  await page.evaluate(() => {
    const container = document.createElement('ytd-popup-container');
    const dialog = document.createElement('tp-yt-paper-dialog');
    const offer = document.createElement('ytd-sponsorships-offer-renderer');
    offer.style.cssText = 'display:block;height:100px'; offer.textContent = 'Synthetic membership offer';
    dialog.style.cssText = 'display:block;width:400px'; dialog.append(offer); container.append(dialog);
    document.querySelector('ytd-app').append(container);
    window.fixtureMembershipCloses = 0; dialog.opened = true;
    const backdrop = document.createElement('div'); backdrop.id = 'fixture-membership-backdrop'; document.body.append(backdrop);
    document.body.style.overflow = 'hidden';
    dialog.close = () => {
      fixtureMembershipCloses++; dialog.hidden = true; dialog.opened = false; backdrop.remove(); document.body.style.overflow = '';
      dialog.dispatchEvent(new CustomEvent('iron-overlay-closed', { bubbles: true }));
    };
    dialog.dispatchEvent(new CustomEvent('iron-overlay-opened', { bubbles: true }));
  });
  if (enabled) await page.waitForFunction(() => fixtureMembershipCloses === 1);
  else await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  assert.equal(await page.evaluate(() => fixtureMembershipCloses), enabled ? 1 : 0);
  assert.equal(await page.locator('#fixture-membership-backdrop').count(), enabled ? 0 : 1);
  if (!enabled) await page.evaluate(() => document.querySelector('tp-yt-paper-dialog').close());
  assert.equal(await page.evaluate(key => fixtureStorage.getItem(key), KEY), saved);
  await openPanel(page);
  await page.locator('#ytms-settings-search').fill('membership offers');
  await page.locator('#ytms-settings-search-results [data-target="dismissMembershipOffers"]').click();
  assert.equal(await page.locator('#ytms-dismissMembershipOffers').isChecked(), enabled);
  assert.equal(await page.locator('#ytms-tab-interface').getAttribute('aria-selected'), 'true');
});

const features = createFeatureCatalogue().definitions;
test('Hype visibility saves in Player without resetting old submenus and filters unbound overflow after reload',async t=>{
 const old=createMenuLayout().fromPreferences({});old.nodes=old.nodes.filter(node=>node.id!=='hype');
 old.nodes.push({id:'submenu-custom',name:'My menu',parent:'root'});old.nodes.find(node=>node.id==='share').parent='submenu-custom';
 const page=await openFixture(t,{theatreMode:false,menuLayout:old,viewerColour:'#ABCDEF'});
 const initial=await page.evaluate(key=>fixtureStorage.getItem(key),KEY);await openPanel(page);
 await page.locator('#ytms-settings-search').fill('Hype');await page.locator('.settings-search-result[data-target="menuShowHype"]').click();
 assert.equal(await page.locator('#ytms-menuShowHype').isChecked(),true);
 assert.equal(await page.evaluate(key=>fixtureStorage.getItem(key),KEY),initial);
 await page.locator('#ytms-menuShowHype').uncheck();await saveFixtureSettings(page);
 const values=await page.evaluate(key=>JSON.parse(fixtureStorage.getItem(key)).values,KEY);
 assert.equal(values.viewerColour,'#ABCDEF');assert.deepEqual(values.menuLayout.nodes.filter(node=>node.id!=='hype'),old.nodes);
 assert.equal(values.menuShowHype,false);assert.equal(values.menuLayout.nodes.some(node=>node.id==='hype'),false);
 await page.reload();await healthy(page);
 await page.evaluate(()=>{
  const container=document.createElement('ytd-popup-container'),popup=document.createElement('ytd-menu-popup-renderer');popup.id='unbound-overflow';popup.style.cssText='display:block;width:300px';container.append(popup);document.body.append(container);
  const items=[['Save','BOOKMARK_BORDER'],['Hype','HYPE'],['Download','OFFLINE_DOWNLOAD'],['Report','FLAG']].map(([label,icon])=>({menuServiceItemRenderer:{text:{simpleText:label},icon:{iconType:icon},serviceEndpoint:{}}}));
  popup.data={items};for(const item of items){const row=document.createElement('ytd-menu-service-item-renderer');row.style.cssText='display:block;height:40px';row.textContent=item.menuServiceItemRenderer.text.simpleText;row.dataset.label=row.textContent;row.data=item.menuServiceItemRenderer;popup.append(row);}
  popup.dispatchEvent(new CustomEvent('yt-popup-opened',{bubbles:true}));
 });
 await page.waitForFunction(()=>document.querySelector('#unbound-overflow [data-label="Download"]').hasAttribute('data-ytms-native-menu-hidden'));
 assert.equal(await page.locator('#unbound-overflow [data-label="Download"]').isVisible(),false);
 assert.equal(await page.locator('#unbound-overflow [data-label="Hype"]').isVisible(),false);
 assert.equal(await page.locator('#unbound-overflow [data-label="Save"]').isVisible(),true);
});
for (const enabled of [false, true]) test('brand video shelves respect Home scope, enabled '+enabled, async t => {
  const page = await openFixture(t, { theatreMode:false, hideBrandVideoShelf:enabled });
  await page.evaluate(() => {
    const shelf = document.createElement('ytd-brand-video-shelf-renderer');
    shelf.id = 'brand-fixture';
    shelf.style.cssText = 'display:block;width:200px;height:50px';
    document.querySelector('ytd-app').append(shelf);
  });
  const shelf = page.locator('#brand-fixture');
  assert.equal(await shelf.isVisible(), true);
  assert.equal(await page.locator('#movie_player').isVisible(), true);
  for (const path of ['/', '/feed/subscriptions', '/feed/recommended', '/results?search_query=fixture']) {
    await page.evaluate(path => {
      window.dispatchEvent(new Event('yt-navigate-start'));
      history.pushState({}, '', path);
      window.dispatchEvent(new Event('yt-navigate-finish'));
    }, path);
    const home = path === '/' || path === '/feed/recommended';
    await page.waitForFunction(home => document.documentElement.hasAttribute('data-ytms-outside-home') !== home, home);
    assert.equal(await shelf.isVisible(), !home || !enabled, path);
  }
});

for (const [key, markup] of [
  ['hideJoinButton','<ytd-video-owner-renderer><div id="sponsor-button" data-contract-target>Join</div></ytd-video-owner-renderer>'],
  ['hideStatementBanners','<ytd-statement-banner-renderer data-contract-target>Statement</ytd-statement-banner-renderer>'],
  ['hideStructuredDescription','<ytd-structured-description-content-renderer id="structured-description" data-contract-target>Structured description</ytd-structured-description-content-renderer>'],
]) test(`compiled setting contract: ${key} hides its native surface only when enabled`, async t => {
  for(const enabled of [false,true]) {
    const page=await openFixture(t,{theatreMode:false,[key]:enabled});
    await page.evaluate(markup=>{
      const fixture=document.createElement('div');fixture.innerHTML=markup;
      const target=fixture.querySelector('[data-contract-target]');target.style.cssText='display:block;width:200px;height:50px';
      document.querySelector('ytd-watch-flexy').append(fixture);
    },markup);
    assert.equal(await page.locator('[data-contract-target]').isVisible(),!enabled);
    assert.equal(await page.locator('#movie_player').isVisible(),true);
  }
});

test('compiled setting contract: showAutoplayUpNextCard is independent of the hidden recommendation grid', async t=>{
  for(const enabled of [false,true]) {
    const page=await openFixture(t,{theatreMode:false,hideEndScreens:true,showAutoplayUpNextCard:enabled});
    await page.evaluate(()=>{
      const card=document.createElement('div');card.id='contract-up-next';card.className='ytp-autonav-endscreen-upnext-container';
      card.style.cssText='display:block;width:200px;height:50px';card.textContent='Play now / Cancel';document.getElementById('movie_player').append(card);
    });
    assert.equal(await page.locator('#contract-up-next').isVisible(),enabled);
  }
});

async function featureControl(page, key) {
  const feature = features.find(item => item.key === key);
  await page.locator('#ytms-tab-' + feature.tab).click();
  const input = page.locator('#ytms-' + key);
  const details = input.locator('xpath=ancestor::details[1]');
  if (!(await details.getAttribute('open') !== null)) await details.locator('summary').click();
  return input;
}

test('retired loading settings disappear and the migrated Show films draft can be cancelled or saved', async t => {
  const page = await openFixture(t, { theatreMode: false, hideFeedMovies: true, autoLoadFilteredHome: true,
    showHomeLoadMore: true, homeLoadBatchLimit: '5', homeLoadDelay: '3', miniplayerWidth: 997 });
  const before = await page.evaluate(key => fixtureStorage.getItem(key), KEY);
  await openPanel(page);
  for (const key of ['autoLoadFilteredHome','showHomeLoadMore','homeLoadBatchLimit','homeLoadDelay','hideFeedMovies'])
    assert.equal(await page.locator('#ytms-' + key).count(), 0);
  assert.equal(await page.locator('#ytms-home-load-more').count(), 0);
  const films = await featureControl(page, 'filmVisibility');
  assert.equal(await films.inputValue(), 'none');
  await films.selectOption('paid');
  await page.locator('#ytms-cancel-panel').click();
  assert.equal(await page.evaluate(key => fixtureStorage.getItem(key), KEY), before);
  await openPanel(page);
  assert.equal(await (await featureControl(page, 'filmVisibility')).inputValue(), 'none');
  await (await featureControl(page, 'filmVisibility')).selectOption('paid');
  await saveFixtureSettings(page);
  const values = await page.evaluate(key => JSON.parse(fixtureStorage.getItem(key)).values, KEY);
  assert.equal(values.filmVisibility, 'paid');
  assert.equal(values.miniplayerWidth, 997);
  assert.equal(Object.hasOwn(values, 'autoLoadFilteredHome'), false);
  assert.equal(Object.hasOwn(values, 'hideFeedMovies'), false);
});

for (const mode of ['all','free','paid','none']) test(`compiled film mode ${mode} owns catalogue filtering while other paid videos remain filtered`, async t => {
  const page=await openFixture(t,{theatreMode:false,filmVisibility:mode,hidePayToWatchCards:true,hideWatchedVideos:false});
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('yt-navigate-start'));history.pushState({},'','/');
    const browse=document.createElement('ytd-browse'),grid=document.createElement('ytd-rich-grid-renderer');browse.append(grid);document.querySelector('ytd-app').append(browse);
    for(const [id,label,rated] of [['filmFree','Free',true],['filmPaid','Pay to watch',true],['otherPaid','Pay to watch',false]]) {
      const card=document.createElement('ytd-rich-item-renderer');card.id=id;card.style.display='block';
      const media=document.createElement('ytd-rich-grid-media'),badge=document.createElement('span');badge.className='yt-badge-shape__text';badge.textContent=label;media.append(badge);
      if(rated){const rating=document.createElement('span');rating.className='ytBadgeShapeBadgeText';rating.textContent='PG';media.append(rating);}
      const lockup=document.createElement('yt-lockup-view-model');
      lockup.append(document.createElement('yt-lockup-metadata-view-model'));
      media.append(lockup);
      card.append(media);grid.append(card);
    }
    window.dispatchEvent(new Event('yt-navigate-finish'));window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  await page.waitForFunction(()=>document.querySelector('#otherPaid').getAttribute('data-ytppl-pay-to-watch-hidden')==='1');
  for(const [id,hidden] of [['filmFree',mode==='paid'||mode==='none'],['filmPaid',mode==='free'||mode==='none']]) {
    await page.waitForFunction(({id,hidden})=>(document.getElementById(id).getAttribute('data-ytms-discovery-hidden')==='1')===hidden,{id,hidden});
    assert.equal(await page.locator('#'+id).getAttribute('data-ytppl-pay-to-watch-hidden'),null);
    assert.equal(await page.locator('#'+id).isVisible(),!hidden);
  }
});

for (const [seed,expected] of [[{showFilms:true,hidePayToWatchCards:true},'free'],[{showFilms:true,hidePayToWatchCards:false},'all'],[{hidePayToWatchCards:false},'all']])
  test(`older visible-film record ${JSON.stringify(seed)} retains ${expected} in the menu`,async t=>{
    const page=await openFixture(t,{theatreMode:false,...seed});
    const before=await page.evaluate(key=>fixtureStorage.getItem(key),KEY);
    await openPanel(page);
    assert.equal(await (await featureControl(page,'filmVisibility')).inputValue(),expected);
    await page.locator('#ytms-cancel-panel').click();
    assert.equal(await page.evaluate(key=>fixtureStorage.getItem(key),KEY),before);
  });

test('every optional feature has one labelled searchable control without writing saved settings on open', async t => {
  const page = await openFixture(t, { theatreMode: false, viewerColour: '#ABCDEF' });
  const before = await page.evaluate(key => fixtureStorage.getItem(key), KEY);
  await openPanel(page);
  for (const feature of features) {
    const input = page.locator('#ytms-' + feature.key);
    assert.equal(await input.count(), 1, feature.key);
    assert.ok(await page.locator('label[for="ytms-' + feature.key + '"]').count(), feature.key);
    if (feature.options) assert.equal(await input.locator('option').count(), feature.options.length, feature.key);
  }
  await page.locator('#ytms-settings-search').fill('low-view videos');
  await page.locator('.settings-search-result[data-target="hideFeedLowViews"]').click();
  assert.equal(await page.locator('#ytms-hideFeedLowViews').evaluate(el => el.closest('details').open), true);
  assert.equal(await page.locator('#ytms-hideFeedLowViews').evaluate(el => document.activeElement === el), true);
  assert.equal(await page.evaluate(key => fixtureStorage.getItem(key), KEY), before);
});

test('opposing menu options update together, persist and preserve prior preferences', async t => {
  const page = await openFixture(t, { theatreMode: false, keepHoverPreviews: true, hideRelated: true, fullscreenComments: true, viewerColour: '#ABCDEF' });
  await openPanel(page);
  await (await featureControl(page, 'relatedBelowPlayer')).check();
  assert.equal(await page.locator('#ytms-hideRelated').isChecked(), false);
  await (await featureControl(page, 'disableVideoPreviews')).check();
  assert.equal(await page.locator('#ytms-keepHoverPreviews').isChecked(), false);
  await (await featureControl(page, 'hideAllComments')).check();
  await saveFixtureSettings(page);
  const values = await page.evaluate(key => JSON.parse(fixtureStorage.getItem(key)).values, KEY);
  assert.equal(values.relatedBelowPlayer, true); assert.equal(values.hideRelated, false);
  assert.equal(values.disableVideoPreviews, true); assert.equal(values.keepHoverPreviews, false);
  assert.equal(values.hideAllComments, true); assert.equal(values.fullscreenComments, false);
  assert.equal(values.viewerColour, '#ABCDEF');
});

test('dependent options and section defaults behave as an editable draft and Cancel preserves storage', async t => {
  const page = await openFixture(t, { theatreMode: false }); await openPanel(page);
  const before = await page.evaluate(key => fixtureStorage.getItem(key), KEY);
  assert.equal(await (await featureControl(page, 'snapshotQuality')).isDisabled(), true);
  await (await featureControl(page, 'snapshotButton')).check();
  await page.locator('#ytms-snapshotFormat').selectOption('jpeg');
  assert.equal(await page.locator('#ytms-snapshotQuality').isDisabled(), false);
  await page.locator('#ytms-snapshotQuality').selectOption('80');
  await (await featureControl(page, 'hideAllComments')).check();
  await page.locator('#ytms-restore-section-defaults').click();
  assert.equal(await page.locator('#ytms-hideAllComments').isChecked(), false);
  await page.locator('#ytms-cancel-panel').click();
  assert.equal(await page.evaluate(key => fixtureStorage.getItem(key), KEY), before);
});

test('enabled optional factories coexist with retained native player and recommended extension markers', async t => {
  const page = await openFixture(t, { theatreMode: false, snapshotButton: true, transcriptDownload: true,
    originalAudio: true, disableAutoplay: true, disableStableVolume: true, fullWindowTheatre: true, hideNextButton: true });
  await page.locator('#ytms-snapshot-button').waitFor(); await page.locator('#ytms-transcript-button').waitFor();
  const result = await page.evaluate(() => {
    const player = document.getElementById('movie_player'), video = player.querySelector('video');
    const before = { time: video.currentTime, parent: player.parentElement };
    const sponsor = document.createElement('div'); sponsor.id = 'sponsorBlockNotice'; sponsor.className = 'sponsorBlockCategoryTooltip';
    const dearrow = document.createElement('img'); dearrow.className = 'cbCustomThumbnail'; dearrow.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
    const ryd = document.createElement('span'); ryd.id = 'return-youtube-dislike-number'; ryd.textContent = '42';
    const blocker = document.createElement('style'); blocker.id = 'fixture-blocker'; blocker.textContent = '.synthetic-ad {display:none}';
    player.append(sponsor, dearrow, ryd, blocker);
    window.dispatchEvent(new Event('yt-page-data-updated'));
    return { sameVideo: player.querySelector('video') === video, sameParent: player.parentElement === before.parent,
      sameTime: video.currentTime === before.time, sponsor: sponsor.isConnected, dearrow: dearrow.className, ryd: ryd.textContent, blocker: blocker.textContent };
  });
  assert.deepEqual(result, { sameVideo: true, sameParent: true, sameTime: true, sponsor: true, dearrow: 'cbCustomThumbnail', ryd: '42', blocker: '.synthetic-ad {display:none}' });
});

// Restoring one section must resolve conflicts with an option in another section.
test('section defaults resolve cross-section conflicts before displaying or saving the draft', async t => {
 const page=await openFixture(t,{theatreMode:false,hideAllComments:true,fullscreenComments:false});await openPanel(page);
 await page.locator('#ytms-tab-layout').click();await page.locator('#ytms-restore-section-defaults').click();
 assert.equal(await page.locator('#ytms-fullscreenComments').isChecked(),true);
 assert.equal(await page.locator('#ytms-hideAllComments').isChecked(),false);
 await saveFixtureSettings(page);
 const saved=await page.evaluate(key=>JSON.parse(fixtureStorage.getItem(key)).values,KEY);
 assert.equal(saved.fullscreenComments,true);assert.equal(saved.hideAllComments,false);
});

test('searching a disabled dependent option focuses its controller without changing preferences',async t=>{
 const page=await openFixture(t,{theatreMode:false});await openPanel(page);const before=await page.evaluate(key=>fixtureStorage.getItem(key),KEY);
 await page.locator('#ytms-settings-search').fill('JPEG snapshot quality');await page.locator('.settings-search-result[data-target="snapshotQuality"]').click();
 assert.equal(await page.locator('#ytms-snapshotButton').evaluate(el=>document.activeElement===el),true);
 assert.equal(await page.locator('#ytms-snapshotButton').isChecked(),false);assert.equal(await page.evaluate(key=>fixtureStorage.getItem(key),KEY),before);
});

test('donation setting collapses the late watch wrapper and standalone renderer and can be switched off', async t => {
  const page = await openFixture(t, {hideMerchandise:false});
  async function check(hidden) {
    await page.evaluate(() => {
      const watch = document.querySelector('ytd-watch-flexy');
      watch.insertAdjacentHTML('beforeend', '<div id="persistent-panel-container">Keep me</div><div id="donation-shelf" style="height:744px"><ytd-donation-shelf-renderer>Donate now</ytd-donation-shelf-renderer></div><ytd-donation-shelf-renderer id="standalone">Fundraiser</ytd-donation-shelf-renderer>');
      document.body.insertAdjacentHTML('beforeend','<ytd-donation-shelf-renderer id="elsewhere">Outside watch</ytd-donation-shelf-renderer>');
    });
    assert.equal(await page.locator('#donation-shelf').evaluate(el => el.offsetHeight), hidden ? 0 : 744);
    assert.equal(await page.locator('#standalone').isVisible(), !hidden);
    for (const selector of ['#persistent-panel-container','#elsewhere']) assert.equal(await page.locator(selector).isVisible(),true);
  }
  await check(true);
  await openPanel(page);
  await page.locator('#ytms-settings-search').fill('donation');
  await page.locator('.settings-search-result[data-target="hideDonationShelf"]').click();
  const checkbox = page.locator('#ytms-hideDonationShelf');
  assert.equal(await checkbox.isChecked(), true);
  await checkbox.uncheck();
  await saveFixtureSettings(page);
  await page.reload();
  await healthy(page);
  await check(false);
});

for (const enabled of [true, false]) test('late comment controls follow hideCommentControls '+enabled+' independently of feed scope', async t => {
  const page = await openFixture(t, { hideCommentControls: enabled, hideAllComments: false });
  await page.evaluate(() => {
    document.querySelector('ytd-comments').insertAdjacentHTML('beforeend', `
      <ytd-comment-simplebox-renderer id="simple-box"><button id="late-compose">Add a comment</button></ytd-comment-simplebox-renderer>
      <ytd-comment-view-model><div id="late-text">Comment</div>
        <ytd-comment-engagement-bar id="action-buttons" class="style-scope ytd-comment-view-model">
          <div id="toolbar" style="display:flex">
            <ytd-toggle-button-renderer id="like-button"><button id="late-like">Like</button></ytd-toggle-button-renderer>
            <span id="vote-count-middle">6</span>
            <ytd-toggle-button-renderer id="dislike-button"><button id="late-dislike" aria-label="Dislike this comment"></button></ytd-toggle-button-renderer>
            <ytd-button-renderer id="reply-button-end"><button id="late-reply">Reply</button></ytd-button-renderer>
          </div>
        </ytd-comment-engagement-bar>
        <ytd-comment-replies-renderer><button id="late-expand">View replies</button></ytd-comment-replies-renderer>
      </ytd-comment-view-model>`);
  });
  await page.evaluate(async () => {
    window.dispatchEvent(new Event('yt-page-data-updated'));
    for (let i = 0; i < 5; ++i) await new Promise(requestAnimationFrame);
    document.getElementById('late-dislike').insertAdjacentHTML('beforeend', '<svg width="24" height="24"><path d="M0 0h12v12Z"/></svg>');
  });
  assert.equal(await page.locator('#late-dislike svg').count(), 1);
  assert.equal(await page.locator('#late-dislike .ytppl-ryd-dislike-icon').count(), 0);
  for (const id of ['late-text', 'late-expand', 'movie_player']) assert.equal(await page.locator('#'+id).isVisible(), true, id);
  for (const id of ['late-like', 'late-dislike', 'late-reply', 'late-compose']) assert.equal(await page.locator('#'+id).isVisible(), !enabled, id);
});

test('paid TV episodes in Search default to hidden and can be restored independently', async t => {
  const page = await openFixture(t, { theatreMode:false, filmVisibility:'all', hidePayToWatchCards:false });
  const navigate = path => page.evaluate(path => {
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', path);
    window.dispatchEvent(new Event('yt-navigate-finish'));
  }, path);
  const insert = () => page.evaluate(() => {
    const search = document.createElement('ytd-search');
    search.innerHTML = '<ytd-two-column-search-results-renderer>' +
      '<div id="primary"><ytd-video-renderer id="review">Buy Season 1 Episode 3 review</ytd-video-renderer></div>' +
      '<ytd-secondary-search-container-renderer id="secondary" style="display:block;width:425px;min-height:500px"><div id="contents"><ytd-universal-watch-card-renderer id="series">' +
      '<div id="header"><ytd-watch-card-rich-header-renderer><a href="/show/SCfixture">Series</a>' +
      '<span id="watch-card-subtitle"><yt-formatted-string><span>29 seasons</span><span> · </span><span>332 episodes</span></yt-formatted-string></span>' +
      '</ytd-watch-card-rich-header-renderer></div>' +
      '<button>Season 1</button><button id="offer">Watch with membership</button>' +
      '<ytd-watch-card-compact-video-renderer>Episode 1</ytd-watch-card-compact-video-renderer>' +
      '</ytd-universal-watch-card-renderer>' +
      '<ytd-universal-watch-card-renderer id="film">Movie trailer<button>Buy</button></ytd-universal-watch-card-renderer>' +
      '<ytd-universal-watch-card-renderer id="free">2 seasons · 12 episodes<button>Watch free</button></ytd-universal-watch-card-renderer>' +
      '</div></ytd-secondary-search-container-renderer></ytd-two-column-search-results-renderer>';
    document.querySelector('ytd-app').append(search);
  });
  const searchPath = '/results?search_query=series';
  await navigate(searchPath);
  await insert();
  const series = page.locator('#series');
  await series.waitFor({state:'hidden', timeout:3000});
  for (const id of ['review','film','free']) assert.equal(await page.locator('#'+id).isVisible(),true,id);
  const rail = page.locator('ytd-secondary-search-container-renderer#secondary');
  await rail.locator('#film,#free').evaluateAll(nodes => nodes.forEach(node => node.remove()));
  assert.equal(await rail.isVisible(),false);
  await page.locator('#offer').evaluate(node => node.textContent = 'Watch free');
  await series.waitFor({state:'visible'});
  await page.locator('#offer').evaluate(node => node.textContent = 'Buy');
  await series.waitFor({state:'hidden'});
  await navigate('/watch?v=aaaaaaaaaaa&list=fixture-queue');
  await series.waitFor({state:'visible'});
  await openPanel(page);
  const field = await featureControl(page,'hidePaidSearchEpisodes');
  assert.equal(await field.isChecked(),true);
  assert.equal(await field.evaluate(node => node.closest('details').querySelector('summary').textContent.trim()), 'Search');
  await field.uncheck();
  await saveFixtureSettings(page);
  const saved = await page.evaluate(key => JSON.parse(fixtureStorage.getItem(key)).values, KEY);
  assert.equal(saved.hidePaidSearchEpisodes,false);
  assert.equal(saved.filmVisibility,'all');
  await page.reload();
  await healthy(page);
  await navigate(searchPath);
  await insert();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await series.isVisible(),true);
});
