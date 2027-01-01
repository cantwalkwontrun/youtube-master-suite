// Language: en-GB. Full generated Suite, synthetic native surfaces and local mock storage only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { launchFixtureBrowser, waitForSuiteHealth, saveFixtureSettings } from './fixture-browser.mjs';
const source=readFileSync(new URL('../../youtube-master-suite.user.js',import.meta.url),'utf8');
const manifest=JSON.parse(readFileSync(new URL('../../release-manifest.json',import.meta.url),'utf8'));
const fixture=readFileSync(new URL('./watch-page.html',import.meta.url),'utf8');
let browser,browserLaunch;
before(async()=>{browser=await(browserLaunch=launchFixtureBrowser());});
after(async()=>{await(await browserLaunch)?.close();});
for (const tidy of ['default', true, false]) test('compact sidebar follows native links across layouts, tidy '+tidy, async t => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  t.after(() => context.close());
  const url = 'https://www.youtube.com/';
  await context.route('**/*', route => route.request().url() === url
    ? route.fulfill({ contentType: 'text/html', body: fixture }) : route.abort());
  await context.addInitScript(enabled => {
    if (location.origin === 'https://www.youtube.com' && enabled !== 'default')
      localStorage.setItem('yt-master-suite.settings.v1', JSON.stringify({version:1,values:{hideSidebarSections:enabled,restoreSubscriptionsLink:false}}));
  }, tidy);
  await context.addInitScript({content:source});
  const page = await context.newPage();
  await page.goto(url);
  await waitForSuiteHealth(page, manifest.registeredModules, {requireReady:true});
  const insertGuide = () => page.evaluate(() => {
    const guide = document.createElement('ytd-guide-renderer');
    const group = content => '<ytd-guide-section-renderer class="style-scope ytd-guide-renderer" style="display:block">'+content+'</ytd-guide-section-renderer>';
    const row = (id, href, label) => '<ytd-guide-entry-renderer class="style-scope ytd-guide-collapsible-section-entry-renderer"><a id="'+id+'" href="'+href+'">'+label+'</a></ytd-guide-entry-renderer>';
    guide.id = 'legacy-guide';
    const library = '<ytd-guide-collapsible-section-entry-renderer is-collapsible is-expanded>'+row('side-you','/feed/you','You')+
      '<button id="side-arrow">Toggle</button><div id="section-items-wrapper"><div id="section-items"><span id="connector">Line</span>'+
      row('side-history','/feed/history','History')+row('side-playlists','/feed/playlists','Playlists')+
      row('side-later','/playlist?list=WL','Watch Later')+
      '<ytd-guide-collapsible-entry-renderer class="style-scope ytd-guide-collapsible-section-entry-renderer"><button id="side-more">More</button></ytd-guide-collapsible-entry-renderer></div></div></ytd-guide-collapsible-section-entry-renderer>';
    guide.innerHTML = '<div id="sections">'+
      group('<ytd-guide-entry-renderer><a id="side-home" href="/">Home</a></ytd-guide-entry-renderer>'+library)+
      group(row('side-music','https://music.youtube.com/','Music'))+
      group('<ytd-guide-collapsible-section-entry-renderer>'+row('side-subs','/feed/subscriptions','Subscriptions')+
        '<button id="subs-arrow">Toggle</button><div>'+row('side-first','/@first','First')+
        row('side-channel','/@fixture','Channel')+'</div></ytd-guide-collapsible-section-entry-renderer>')+
      group(row('side-gaming','/gaming','Gaming'))+group(row('side-extra','/extra','Extra'))+'</div>';
    // Native paper items have their own inset, including group headers.
    for (const anchor of guide.querySelectorAll('a')) {
      const item = document.createElement('tp-yt-paper-item');
      const icon = document.createElement('span'), title = document.createElement('span');
      icon.className = 'guide-icon';
      title.className = 'title';
      title.textContent = anchor.textContent;
      item.append(icon,title);
      anchor.replaceChildren(item);
    }
    guide.querySelector('#side-subs').parentElement.setAttribute('is-header','');
    document.querySelector('ytd-app').prepend(guide);
    guide.querySelector('#side-history').onclick = event => {
      event.preventDefault();
      window.historyClicks = (window.historyClicks || 0) + 1;
    };
  });
  await page.addStyleTag({content: `
    #legacy-guide {display:block;width:240px;--paper-item-min-height:40px;font-size:14px}
    #legacy-guide ytd-guide-entry-renderer {display:block;width:calc(100% - 12px)}
    #legacy-guide a {display:flex;align-items:center;min-height:40px}
    #legacy-guide tp-yt-paper-item {display:flex;align-items:center;padding:0 12px}
    #legacy-guide .guide-icon {width:24px;margin-right:24px;height:24px;display:block}
    #legacy-guide [is-header] .guide-icon {display:none}
    #legacy-guide [is-header] .title {font-size:16px}
    #section-items::before {content:"";position:absolute;left:0;width:7px;border-left:1px solid gray;border-bottom-left-radius:6px 12px}
    #section-items ytd-guide-entry-renderer::before {content:"";background-color:gray}
    [is-collapsible]:not([is-expanded]) #section-items-wrapper {visibility:hidden}
    [is-collapsible]:not([is-expanded]) #section-items > ytd-guide-entry-renderer {opacity:0}
  `});
  await insertGuide();
  const visible = () => page.locator('#legacy-guide :is(a,button,#connector):visible').evaluateAll((nodes,flat) => {
    if (flat) nodes.sort((a,b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return nodes.map(n => n.id);
  },tidy !== false);
  if (tidy !== false) await page.waitForSelector('#legacy-guide [data-ytms-guide="root"]',{timeout:3000});
  const expected = tidy === false
    ? ['side-home','side-you','side-arrow','connector','side-history','side-playlists','side-later','side-more','side-music','side-subs','subs-arrow','side-first','side-channel','side-gaming','side-extra']
    : ['side-home','side-history','side-playlists','side-later','side-subs'];
  const decoration = await page.locator('#side-history').evaluate(link => [
    getComputedStyle(link.closest('#section-items'),'::before').content,
    getComputedStyle(link.parentElement,'::before').content,
  ]);
  assert.deepEqual(decoration,tidy === false ? ['""','""'] : ['none','""']);
  assert.deepEqual(await visible(), expected);
  await page.evaluate(() => document.getElementById('ytms-discovery-controls-style').remove());
  await page.waitForSelector('#ytms-discovery-controls-style', {state:'attached',timeout:2000});
  assert.deepEqual(await visible(), expected);
  if (tidy !== false) {
    const positions = await page.locator('#legacy-guide').evaluate((guide, ids) => {
      const origin = guide.querySelector('#sections').getBoundingClientRect();
      return ids.map(id => {
        const anchor = guide.querySelector('#'+id);
        const rect = anchor.getBoundingClientRect();
        return [rect.x-origin.x,rect.y-origin.y,rect.width,rect.height,
          anchor.querySelector('.guide-icon').getBoundingClientRect().x-origin.x,
          anchor.querySelector('.title').getBoundingClientRect().x-origin.x];
      });
    }, expected);
    assert.deepEqual(positions,expected.map((_,i) => [12,40*i,216,40,24,72]));
    await page.locator('#side-subs').click({trial:true,timeout:2000});
  }
  await page.locator('#side-history').click();
  await page.locator('#side-history').press('Enter');
  await page.waitForFunction(() => window.historyClicks === 2, null, {timeout:3000});
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', '/results?search_query=fixture');
    const sections = document.querySelector('#legacy-guide #sections');
    sections.replaceChildren(...Array.from(sections.children, section => section.cloneNode(true)));
    if (sections.hasAttribute('data-ytms-guide')) {
      sections.prepend(sections.lastElementChild);
      const library = sections.querySelector('#section-items');
      library.hidden = true;
      library.closest('[is-collapsible]').removeAttribute('is-expanded');
      library.prepend(library.querySelector('#side-later').parentElement);
      for (const node of sections.querySelectorAll('[data-ytms-guide]')) node.removeAttribute('data-ytms-guide');
    }
    window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  if (tidy !== false) await page.waitForSelector('#side-history',{timeout:3000});
  assert.deepEqual(await visible(), expected);
  if (tidy !== false) {
    assert.equal(await page.locator('#side-history').evaluate(a => getComputedStyle(a.parentElement).opacity), '1');
    await page.locator('#side-history').click({trial:true,timeout:2000});
  }
  if (tidy === true) {
    await page.locator('#side-subs').evaluate(a => {
      a.href = 'https://youtube.com/feed/subscriptions/?flow=1';
      const duplicate = a.parentElement.cloneNode(true);
      duplicate.setAttribute('inert','');
      duplicate.querySelector('a').id = 'duplicate-sub';
      a.parentElement.before(duplicate);
      const other = document.createElement('a');
      other.href = '/@unselected'; other.id = 'other-link'; other.textContent = 'Other';
      a.after(other);
    });
    await page.locator('#side-subs[data-ytms-guide="sidebarSubscriptions"]').waitFor({timeout:2500});
    assert.deepEqual(await visible(), expected);
    await page.locator('#duplicate-sub').evaluate(a => a.parentElement.removeAttribute('inert'));
    await page.locator('#duplicate-sub').waitFor({state:'visible',timeout:2500});
    await page.locator('#duplicate-sub').evaluate(a => a.hidden = true);
    await page.locator('#side-subs').waitFor({state:'visible',timeout:2500});
    assert.deepEqual(await visible(), expected);
    await page.locator('#legacy-guide').evaluate(guide => { window.detachedGuide = guide; guide.remove(); });
    await page.waitForFunction(() => !window.detachedGuide.querySelector('[data-ytms-guide]'),null,{timeout:3000});
  }
  if (tidy !== 'default') return;
  page.setDefaultTimeout(5000);
  await page.locator('#ytms-settings-button').click();
  await page.locator('#ytms-tab-interface').click();
  await page.locator('#ytms-section-interface summary').filter({hasText:/^Sidebar$/}).click();
  await page.locator('#ytms-sidebarPlaylists').uncheck();
  await page.locator('#ytms-sidebarSubscriptions').uncheck();
  await page.locator('#ytms-sidebarExtras').getByRole('switch',{name:'Channel',exact:true}).check();
  await page.locator('#ytms-review-changes').click();
  const review = page.locator('[data-preference="sidebarExtras"]');
  assert.match(await review.innerText(), /0 links → 1 link \(1 added, 0 removed\)/);
  await review.getByRole('button').click();
  await page.locator('#ytms-review-changes').click();
  const channel = page.locator('#ytms-sidebarExtras').getByRole('switch',{name:'Channel',exact:true});
  assert.equal(await channel.isChecked(),false);
  await channel.check();
  await saveFixtureSettings(page);
  await page.goto(url);
  await waitForSuiteHealth(page,manifest.registeredModules,{requireReady:true});
  await insertGuide();
  await page.waitForSelector('#legacy-guide [data-ytms-guide="root"]');
  assert.deepEqual(await visible(),['side-home','side-history','side-later','side-channel']);
  await page.locator('#side-channel').evaluate(a => a.href = '/@new');
  await page.locator('#side-channel').waitFor({state:'hidden'});
  assert.deepEqual(await visible(),['side-home','side-history','side-later']);
  await page.locator('#side-home').evaluate(a => a.parentElement.remove());
  await page.locator('#side-history').waitFor({state:'visible'});
  assert.deepEqual(await visible(),['side-history','side-later']);
  await page.locator('#legacy-guide').evaluate(guide => {
    const clone = guide.cloneNode(true);
    clone.querySelector('#section-items').remove();
    guide.replaceWith(clone);
  });
  await page.locator('#legacy-guide [data-ytms-guide]').first().waitFor({state:'detached'});
  assert.equal(await page.locator('#side-gaming').isVisible(),true);
});

test('the generated Suite counts and reveals filtered cards without exposing hidden AI or sidebar surfaces',async t=>{
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>route.request().url().startsWith('https://www.youtube.com/watch?')?route.fulfill({contentType:'text/html',body:fixture}):route.abort());
  await context.addInitScript(()=>{
    localStorage.setItem('yt-master-suite.settings.v1',JSON.stringify({version:1,values:{theatreMode:false,hideFeedShelves:false,hideShorts:false,
      hideSearchAI:true,hideSidebarSubscriptions:true,hideFeedLowViews:true,lowViewThreshold:'1000',filmVisibility:'all'}}));
  });
  await context.addInitScript({content:source});
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(7000);
  page.on('pageerror',error=>errors.push(error.message));
  t.after(async()=>{try{assert.deepEqual(errors,[]);assert.ok(!await page.getAttribute('html','data-yt-master-runtime-errors')||await page.getAttribute('html','data-yt-master-runtime-errors')==='[]');}finally{await context.close();}});
  await page.goto('https://www.youtube.com/watch?v=aaaaaaaaaaa');
  await waitForSuiteHealth(page,manifest.registeredModules,{requireReady:true,timeoutMs:10000,errors});
  const before=await page.evaluate(()=>({playing:fixture.playerId,paused:document.querySelector('video').paused,time:document.querySelector('video').currentTime}));
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('yt-navigate-start'));history.pushState({},'','/results?search_query=fixture');
    const search=document.createElement('ytd-search');search.innerHTML='<ytd-two-column-search-results-renderer><div id="contents"><yt-ai-search-result-section-renderer id="audit-ai" style="display:block;height:50px">AI summary</yt-ai-search-result-section-renderer></div></ytd-two-column-search-results-renderer>';
    document.querySelector('ytd-app').append(search);
    const sidebar=document.createElement('ytd-guide-renderer');sidebar.innerHTML='<ytd-guide-section-renderer id="audit-sidebar" style="display:block"><h3 id="guide-section-title">Subscriptions</h3>Channel list</ytd-guide-section-renderer>';
    document.querySelector('ytd-app').append(sidebar);window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await page.waitForFunction(()=>document.getElementById('audit-ai').getAttribute('data-ytms-discovery-ui-hidden')==='1'&&document.getElementById('audit-sidebar').getAttribute('data-ytms-discovery-ui-hidden')==='1');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.locator('#yt-master-filter-toggle').count(),0);
  await page.evaluate(()=>{
    const card=document.createElement('ytd-rich-item-renderer');card.id='audit-low-card';card.style.cssText='display:block;height:60px';
    card.innerHTML='<ytd-rich-grid-media><div id="metadata-line"><span>10 views</span></div></ytd-rich-grid-media>';
    document.querySelector('ytd-two-column-search-results-renderer #contents').append(card);
  });
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.locator('#audit-low-card').isVisible(),true);
  assert.equal(await page.locator('#yt-master-filter-toggle').count(),0);
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({},'','/');
    document.querySelector('ytd-search').hidden=true;
    const browse=document.createElement('ytd-browse');
    browse.innerHTML='<ytd-rich-grid-renderer><div id="contents"></div></ytd-rich-grid-renderer>';
    browse.querySelector('#contents').append(document.getElementById('audit-low-card'));
    document.querySelector('ytd-app').append(browse);
    window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await page.waitForFunction(()=>document.querySelector('#yt-master-filter-toggle')?.textContent.includes('Filtered: 1'));
  assert.equal(await page.locator('#audit-low-card').isVisible(),false);
  assert.doesNotMatch(await page.locator('#yt-master-filter-toggle').getAttribute('title'),/AI search|Subscribed channels/);
  await page.locator('#audit-low-card').evaluate(card=>card.closest('ytd-browse').hidden=true);
  await page.locator('#yt-master-filter-toggle').waitFor({state:'detached'});
  await page.locator('#audit-low-card').evaluate(card=>card.closest('ytd-browse').hidden=false);
  await page.locator('#yt-master-filter-toggle').click();
  assert.equal(await page.locator('#audit-low-card').isVisible(),true);
  assert.equal(await page.locator('#audit-ai').isVisible(),false);
  assert.equal(await page.locator('#audit-sidebar').isVisible(),false);
  const after=await page.evaluate(()=>({playing:fixture.playerId,paused:document.querySelector('video').paused,time:document.querySelector('video').currentTime}));
  assert.deepEqual(after,before,'A reveal action must not issue media commands');
  const reason = page.locator('#audit-low-card').getByRole('button',{name:/Low view count/});
  await reason.click();
  await page.locator('#ytms-hideFeedLowViews').waitFor({state:'visible'});
  assert.equal(await page.locator('#ytms-hideFeedLowViews').isChecked(),true);
});

for (const damage of ['remove', 'empty', 'disabled']) test('Home style recovery, ' + damage, async t => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  t.after(() => context.close());
  const url = 'https://www.youtube.com/';
  await context.route('**/*', route => route.request().url() === url
    ? route.fulfill({ contentType: 'text/html', body: fixture }) : route.abort());
  if (damage === 'disabled') await context.addInitScript(() => {
    localStorage.setItem('yt-master-suite.settings.v1', JSON.stringify({version:1,values:{hideShorts:false,hideMixes:false,hideFeedShelves:false}}));
  });
  await context.addInitScript({content:source});
  const page = await context.newPage();
  await page.goto(url);
  await waitForSuiteHealth(page, manifest.registeredModules, {requireReady:true});
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', `
      <ytd-browse page-subtype="home">
        <ytd-feed-filter-chip-bar-renderer><div class="ytd-feed-filter-chip-bar-renderer" id="chips-content">Categories</div></ytd-feed-filter-chip-bar-renderer>
        <ytd-rich-grid-renderer>
          <ytd-rich-section-renderer><ytd-reel-shelf-renderer><a id="reel" href="/shorts/aaaaaaaaaaa">Shorts</a></ytd-reel-shelf-renderer></ytd-rich-section-renderer>
          <ytd-rich-item-renderer><ytd-rich-grid-media><span id="mix-result" class="ytThumbnailOverlayBadgeViewModelHost">Mix</span></ytd-rich-grid-media></ytd-rich-item-renderer>
          <ytd-rich-item-renderer><a id="ordinary-result" href="/watch?v=bbbbbbbbbbb">Video</a></ytd-rich-item-renderer>
        </ytd-rich-grid-renderer>
      </ytd-browse>`);
  });
  const hidden = damage === 'disabled' ? ['#chips-content'] : ['#chips-content', '#reel', '#mix-result'];
  const visible = damage === 'disabled' ? ['#reel', '#mix-result', '#ordinary-result'] : ['#ordinary-result'];
  for (const selector of hidden) await page.locator(selector).waitFor({state:'hidden',timeout:3000});
  const ids = ['yt-master-suite-style', 'ytms-discovery-controls-style'];
  for (const selector of visible) assert.ok(await page.locator(selector).isVisible(), selector);
  for (const id of ids) {
    const sheet = page.locator('#' + id);
    const css = await sheet.textContent({timeout:2000});
    assert.ok(css.length);
    await sheet.evaluate((node, damage) => {
      if (damage === 'remove') node.remove();
      else node.textContent = '';
    }, damage);
    await page.waitForFunction(id => document.getElementById(id)?.textContent.length > 0, id, {timeout:2000});
    assert.equal(await sheet.textContent(), css);
    for (const selector of hidden) assert.equal(await page.locator(selector).isVisible(), false, selector);
    for (const selector of visible) assert.ok(await page.locator(selector).isVisible(), selector);
  }
  await page.evaluate(() => {
    document.head.replaceWith(document.createElement('head'));
  });
  await page.waitForFunction(ids => ids.every(id => document.head.querySelector('#' + id)?.textContent), ids, {timeout:2000});
  for (const path of ['/watch?v=bbbbbbbbbbb', '/']) {
    await page.evaluate(path => {
      document.dispatchEvent(new Event('yt-navigate-start'));
      history.pushState({}, '', path);
      document.dispatchEvent(new Event('yt-navigate-finish'));
    }, path);
    await page.waitForTimeout(150);
  }
  for (const selector of hidden) await page.locator(selector).waitFor({state:'hidden',timeout:3000});
  for (const id of ids) assert.equal(await page.locator('#' + id).count(), 1);
  for (const selector of visible) assert.ok(await page.locator(selector).isVisible(), selector);
  const writes = await page.evaluate(async ids => {
    let count = 0;
    const observer = new MutationObserver(records => { count += records.length; });
    for (const id of ids) observer.observe(document.getElementById(id), { childList:true, subtree:true, characterData:true });
    try {
      const container = document.body.appendChild(document.createElement('div'));
      for (let i=0; i<1000; i++) container.append(document.createElement('span'));
      container.remove();
      document.head.appendChild(document.createElement('meta')).remove();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return count;
    } finally { observer.disconnect(); }
  }, ids);
  assert.equal(writes, 0);
});
