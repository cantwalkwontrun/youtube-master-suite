// Language: en-GB. Isolated native-markup discovery and extension coexistence fixtures.
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { badgeVisible, classifyCatalogueFilm } from '../../sources/catalogue-film.mjs';
import { installDiscoveryControls } from '../../sources/discovery-controls.mjs';
import { launchFixtureBrowser } from './fixture-browser.mjs';
let browser, browserLaunch;
before(async () => { browser = await (browserLaunch = launchFixtureBrowser()); }, { timeout: 30000 });
after(async () => { await (await browserLaunch)?.close(); }, { timeout: process.env.YT_SUITE_TEST_BROWSER === 'zen' ? 60000 : 10000 });
const html = `<!doctype html><html lang="en-GB"><head><style>
ytd-app,ytd-masthead,ytd-browse,ytd-search,ytd-rich-grid-renderer,ytd-rich-item-renderer,ytd-rich-grid-media,ytd-playlist-panel-renderer,ytd-guide-renderer,ytd-guide-section-renderer,ytd-channel-video-player-renderer {display:block}
ytd-rich-item-renderer{min-height:40px} #movie_player{width:640px;height:360px}
</style></head><body><ytd-app><ytd-masthead><a id="logo" href="/">YouTube</a></ytd-masthead>
<ytd-guide-renderer><div id="sections"><ytd-guide-section-renderer><a id="subscriptions" href="/feed/subscriptions">Subscriptions</a></ytd-guide-section-renderer></div></ytd-guide-renderer>
<ytd-browse><ytd-rich-grid-renderer><div id="contents"></div></ytd-rich-grid-renderer></ytd-browse>
<div id="movie_player"><video></video><div id="sponsorBlockMarker" style="left:25%"></div></div>
</ytd-app></body></html>`;
async function open(t, prefs = {}, path = '/') {
  const context = await browser.newContext({ viewport: {width:1200,height:900}, serviceWorkers:'block' });
  const url = 'https://www.youtube.com'+path;
  await context.route('**/*',route => route.request().url() === url ? route.fulfill({contentType:'text/html',body:html}) : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(6000);
  const errors = []; page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{try{assert.deepEqual(errors,[]);}finally{await context.close();}});
  await page.goto(url);
  await page.evaluate(({source,prefs,classifier,badge})=>{
    window.badgeVisible = (0,eval)("("+badge+")");
    window.discoveryPrefs = prefs; window.observerCounts={constructed:0,observed:0,disconnected:0};
    class CountedObserver extends MutationObserver {
      constructor(callback){super(callback);observerCounts.constructed++;}
      observe(...args){observerCounts.observed++;return super.observe(...args);}
      disconnect(){observerCounts.disconnected++;return super.disconnect();}
    }
    window.filmClassifications=0;
    const classify=(0,eval)('('+classifier+')');
    window.disposeDiscovery = (0,eval)('('+source+')')({document,window,preferences:prefs,classifyFilm:card=>{filmClassifications++;return classify(card);},MutationObserver:CountedObserver,reportError:(id,phase,error)=>{throw error;}});
    window.addCard = (id,{metadata='10 views',badge='',href='/watch?v=aaaaaaaaaaa',collaboration=false,movie=false}={})=>{
      const card=document.createElement(movie?'ytd-movie-renderer':'ytd-rich-item-renderer');card.id=id;
      const content=document.createElement('ytd-rich-grid-media');
      const link=document.createElement('a');link.id='video-title';link.href=href;link.textContent='LIVE AI playlist collaboration auto-dubbed title';
      const meta=document.createElement('div');meta.id='metadata-line';const span=document.createElement('span');span.textContent=metadata;meta.append(span);
      const nativeBadge=document.createElement('span');nativeBadge.className='yt-badge-shape__text';nativeBadge.textContent=badge;
      const custom=document.createElement('img');custom.className='cbCustomThumbnail';custom.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
      const ryd=document.createElement('span');ryd.id='return-youtube-dislike';ryd.textContent='42';
      content.append(link,meta,nativeBadge,custom,ryd);if(collaboration)card.setAttribute('is-collaboration','');card.append(content);document.querySelector('#contents').append(card);return card;
    };
  },{source:installDiscoveryControls.toString(),prefs,badge:badgeVisible.toString(),classifier:classifyCatalogueFilm.toString()});
  return page;
}
async function settle(page) {
  await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }));
}
async function hidden(page,id,expected=true){await page.waitForFunction(({id,expected})=>['data-ytms-discovery-hidden','data-ytms-discovery-ui-hidden'].some(name=>document.getElementById(id)?.getAttribute(name)==='1')===expected,{id,expected});await settle(page);assert.equal(await page.locator('#'+id).isVisible(),!expected);}

for (const enabled of [false,true]) test(`AI disclosure filtering ${enabled} uses native badges and follows recycled cards`,async t=>{
  const page=await open(t,{hideFeedAiContent:enabled,filmVisibility:'all'});
  await page.evaluate(()=>{
    addCard('ai',{badge:'AI'}); addCard('ordinary',{badge:''});
    addCard('words',{badge:''}).querySelector('#video-title').textContent='Made with AI: a tutorial';
    addCard('extension',{badge:''}).insertAdjacentHTML('beforeend','<span class="extension-badge">AI</span>');
    addCard('queue',{badge:'AI'});const queue=document.createElement('ytd-playlist-panel-renderer');queue.append(document.getElementById('queue'));document.body.append(queue);
  });
  await hidden(page,'ai',enabled);
  for(const id of ['ordinary','words','extension','queue'])assert.equal(await page.locator('#'+id).isVisible(),true,id);
  await page.evaluate(()=>document.querySelector('#ai .yt-badge-shape__text').textContent='HD');
  await hidden(page,'ai',false);
  await page.evaluate(()=>document.querySelector('#ai .yt-badge-shape__text').textContent='Made with AI');
  await hidden(page,'ai',enabled);
  await page.evaluate(()=>disposeDiscovery());assert.equal(await page.locator('#ai').isVisible(),true);
});

for (const enabled of [false,true]) test(`comment GIF preference ${enabled} handles native attachments while preserving comment content`,async t=>{
  const page=await open(t,{hideCommentGifs:enabled},'/watch?v=aaaaaaaaaaa');
  await page.evaluate(()=>{
    const comments=document.createElement('ytd-comments');comments.style.display='block';
    comments.innerHTML=`<ytd-comment-view-model style="display:block">
      <a id="author-thumbnail"><img id="avatar" src="https://synthetic.invalid/avatar.gif" width="32" height="32"></a>
      <span id="content-text">A comment <img id="emoji" class="emoji" src="https://synthetic.invalid/emoji.gif" width="20" height="20"></span>
      <div id="native-gif" class="ytwCommentImageAttachmentViewModelHost" style="height:128px"><img src="https://synthetic.invalid/proxied.webp" width="228" height="128"></div>
      <yt-comment-image-view-model id="native-reply" style="display:block;height:128px"><img src="https://synthetic.invalid/opaque-image" width="228" height="128"></yt-comment-image-view-model>
      <img id="legacy-gif" src="https://synthetic.invalid/animation.GIF?size=small" width="100" height="80">
      <img id="ordinary-image" src="https://synthetic.invalid/ordinary.webp" width="100" height="80">
      <button id="replies">11 replies</button>
    </ytd-comment-view-model>`;
    document.querySelector('ytd-app').append(comments);
    window.commentFixture=comments;
  });
  await settle(page);
  for(const id of ['native-gif','native-reply','legacy-gif'])assert.equal(await page.locator('#'+id).isVisible(),!enabled,id);
  for(const id of ['avatar','content-text','emoji','ordinary-image','replies'])assert.equal(await page.locator('#'+id).isVisible(),true,id);
  if(enabled)assert.equal(await page.locator('#native-gif').evaluate(el=>el.getBoundingClientRect().height),0);
  await page.evaluate(()=>{
    const reply=document.createElement('ytd-comment-renderer');reply.innerHTML='<div id="late-gif" class="ytwCommentImageAttachmentViewModelImageContainer" style="height:128px">Lazy attachment</div>';commentFixture.append(reply);
  });
  assert.equal(await page.locator('#late-gif').isVisible(),!enabled);
  assert.equal(await page.evaluate(()=>observerCounts.observed),0,'CSS-only preference starts no DOM observation');
  await page.evaluate(()=>disposeDiscovery());
  for(const id of ['native-gif','native-reply','legacy-gif','late-gif'])assert.equal(await page.locator('#'+id).isVisible(),true,'dispose restores '+id);
});

test('default settings perform no observation or page changes',async t=>{
  const page=await open(t);assert.deepEqual(await page.evaluate(()=>observerCounts),{constructed:0,observed:0,disconnected:0});
  assert.equal(await page.locator('#ytms-discovery-controls-style').count(),0);assert.equal(await page.locator('a#logo').getAttribute('href'),'/');
});

test('film switch recognises free catalogue badges and native models without title or duration guesses',async t=>{
  const page=await open(t,{filmVisibility:'none'});
  await page.evaluate(()=>{
    const badge=(card,value)=>{const el=document.createElement('span');el.className='yt-badge-shape__text';el.textContent=value;card.append(el);};
    badge(addCard('pg',{badge:'Free'}),'PG');
    badge(addCard('twelve',{badge:'Free'}),'12');
    addCard('movie',{movie:true});
    const model=addCard('model');model.querySelector('ytd-rich-grid-media').data={badges:[{metadataBadgeRenderer:{style:'BADGE_STYLE_TYPE_YPC_GREEN'}}]};
    const modern=addCard('modern');modern.componentProps={data:()=>({content:{videoRenderer:{badges:[{metadataBadgeRenderer:{style:'BADGE_STYLE_TYPE_YPC_TRANSPARENT'}}]}}})};
    addCard('freeOnly',{badge:'Free'});addCard('ratingOnly',{badge:'PG'});
    const ordinary=addCard('ordinary',{metadata:'Drama · 2004 · 1:47:56'});ordinary.querySelector('#video-title').textContent='Free film PG review';
    const thirdParty=addCard('extension',{badge:'Free'});const label=document.createElement('span');label.className='extension-badge';label.textContent='PG';thirdParty.append(label);
    const queue=document.createElement('ytd-playlist-panel-renderer');queue.append(addCard('queuedFilm',{movie:true}));document.body.append(queue);
  });
  for(const id of ['pg','twelve','movie','model','modern'])await hidden(page,id);
  for(const id of ['freeOnly','ratingOnly','ordinary','extension','queuedFilm'])await hidden(page,id,false);
  await page.evaluate(()=>document.querySelector('#pg > .yt-badge-shape__text').textContent='Verified');
  await hidden(page,'pg',false);
  await page.evaluate(()=>{discoveryPrefs.filmVisibility='all';window.dispatchEvent(new Event('yt-page-data-updated'));});
  for(const id of ['twelve','movie','model','modern'])await hidden(page,id,false);
});

test('Show films on creates no discovery observer by itself',async t=>{
  const page=await open(t,{filmVisibility:'all'});
  assert.equal(await page.evaluate(()=>observerCounts.constructed),0);
  await page.evaluate(()=>addCard('visibleFilm',{movie:true}));
  await hidden(page,'visibleFilm',false);
});

for (const mode of ['all','free','paid','none']) test(`film choice ${mode} respects price evidence and keeps uncertain cards visible`,async t=>{
  const page=await open(t,{filmVisibility:mode});
  await page.evaluate(()=>{
    const rated=(id,label)=>{const card=addCard(id,{badge:label});const rating=document.createElement('span');rating.className='ytBadgeShapeBadgeText';rating.textContent='PG';card.append(rating);return card;};
    rated('free','Free');rated('paid','Rent £3.49');
    addCard('unknown',{movie:true});
    const conflict=rated('conflict','Free');const paid=document.createElement('span');paid.className='ytBadgeShapeBadgeText';paid.textContent='Buy or rent';conflict.append(paid);
    addCard('ordinary',{badge:'Pay to watch'});
  });
  await hidden(page,'free',mode==='paid'||mode==='none');
  await hidden(page,'paid',mode==='free'||mode==='none');
  for (const id of ['unknown','conflict']) await hidden(page,id,mode==='none');
  await hidden(page,'ordinary',false);
  if(mode==='free') {
    await page.evaluate(()=>document.querySelector('#paid .yt-badge-shape__text').textContent='Free');
    await hidden(page,'paid',false);
  }
});

test('explicit native feed metadata filters independently and preserves recommended-extension content',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000',hideFeedVods:true,hideFeedPlaylists:true,hideFeedDubbed:true,hideFeedCollaborations:true,filmVisibility:'none'});
  await page.evaluate(()=>{
    addCard('low');addCard('normal',{metadata:'2,500 views'});addCard('malformed',{metadata:'1,2 views'});
    addCard('vod',{metadata:'Streamed 2 days ago'});addCard('playlist',{href:'/playlist?list=PLfixture'});
    addCard('dubbed',{metadata:'2K views',badge:'Auto-dubbed'});addCard('collab',{metadata:'3K views',collaboration:true});addCard('movie',{metadata:'3K views',movie:true});
    const queue=document.createElement('ytd-playlist-panel-renderer');queue.append(addCard('queued'));document.body.append(queue);
  });
  for(const id of ['low','vod','playlist','dubbed','collab','movie'])await hidden(page,id);
  for(const id of ['normal','malformed','queued'])await hidden(page,id,false);
  assert.equal(await page.locator('#low .cbCustomThumbnail').getAttribute('src'),'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==');
  assert.equal(await page.locator('#normal #return-youtube-dislike').textContent(),'42');
  assert.equal(await page.locator('#sponsorBlockMarker').getAttribute('style'),'left:25%');
});

test('nested view counts and stream dates use only visible native metadata once',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000',hideFeedVods:true,filmVisibility:'all'});
  await page.evaluate(()=>{
    for(const [id,markup] of [
      ['stale','<span hidden>80 views</span>'],
      ['mixed','<span>80 views</span><span hidden>12,000 views</span>'],
      ['nested','<span><span>80 views</span></span>'],
      ['vod','<span style="display:none">Streamed 3 months ago</span><span>3 hours ago</span>'],
      ['conflict','<span>80 views</span><span>12,000 views</span>'],
    ]) addCard(id).querySelector('#metadata-line').innerHTML=markup;
  });
  await settle(page);
  for(const id of ['mixed','nested'])await hidden(page,id);
  for(const id of ['stale','vod','conflict'])await hidden(page,id,false);
  await page.evaluate(()=>{
    document.querySelector('#vod #metadata-line span').style.display='';
    document.querySelector('#mixed [hidden]').hidden=false;
  });
  await hidden(page,'vod');await hidden(page,'mixed',false);
});

test('single-column search retains AI and playlist cards',async t=>{
  const page=await open(t,{hideFeedAiContent:true,hideFeedPlaylists:true},'/results?search_query=fixture');
  await page.evaluate(()=>{
    window.GM_addStyle=css=>{const style=document.createElement('style');style.textContent=css;document.head.append(style);};
    document.querySelector('ytd-app').insertAdjacentHTML('beforeend',
      '<ytd-search><ytd-section-list-renderer><div id="contents">'+
      '<ytd-video-renderer id="ai">Video<yt-badge-view-model>AI</yt-badge-view-model></ytd-video-renderer>'+
      '<ytd-playlist-renderer id="playlist">Playlist</ytd-playlist-renderer></div></ytd-section-list-renderer></ytd-search>');
  });
  await page.addScriptTag({content:readFileSync(new URL('../../sources/modules/youtube-feed-ui-cleaner.user.js',import.meta.url),'utf8')});
  await settle(page);
  assert.equal(await page.locator('#yt-master-filter-toggle').count(),0);
  for(const id of ['ai','playlist'])assert.equal(await page.locator('#'+id).isVisible(),true);
  await page.evaluate(()=>document.querySelector('ytd-section-list-renderer').remove());
  await page.locator('#yt-master-filter-toggle').waitFor({state:'detached'});
});

test('recycled metadata clears filters and the shared reveal control remains reversible',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000'});
  await page.evaluate(()=>addCard('row'));await hidden(page,'row');
  await page.evaluate(()=>document.documentElement.setAttribute('data-yt-master-show-filtered','1'));
  assert.equal(await page.locator('#row').isVisible(),true);
  await page.evaluate(()=>{document.documentElement.removeAttribute('data-yt-master-show-filtered');document.querySelector('#row #metadata-line span').textContent='5K views';});
  await hidden(page,'row',false);
  await page.evaluate(()=>{history.pushState({},'','/feed/history');window.dispatchEvent(new Event('yt-navigate-start'));window.dispatchEvent(new Event('yt-navigate-finish'));addCard('history');});
  await hidden(page,'history',false);assert.equal(await page.locator('#row').getAttribute('data-ytms-discovery-reason'),null);
});

test('temporary card reveal preserves sidebar and AI-panel hiding and disposal restores all owned surfaces',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000',hideSidebarSubscriptions:true,hideAIChapters:true});
  await page.evaluate(()=>{
    addCard('filtered-card');
    const sidebar=document.createElement('ytd-guide-section-renderer');sidebar.id='hidden-sidebar';sidebar.innerHTML='<h3 id="guide-section-title">Subscriptions</h3><span>Channel list</span>';
    document.querySelector('ytd-guide-renderer').append(sidebar);
    const ai=document.createElement('ytd-engagement-panel-section-list-renderer');ai.id='hidden-ai';ai.style.display='block';ai.setAttribute('target-id','engagement-panel-macro-markers-description-chapters');ai.innerHTML='<div id="header">AI-generated chapters</div>';
    document.body.append(ai);
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  for(const id of ['filtered-card','hidden-sidebar','hidden-ai'])await hidden(page,id);
  await page.evaluate(()=>document.documentElement.setAttribute('data-yt-master-show-filtered','1'));
  assert.equal(await page.locator('#filtered-card').isVisible(),true);
  assert.equal(await page.locator('#hidden-sidebar').isVisible(),false);
  assert.equal(await page.locator('#hidden-ai').isVisible(),false);
  await page.evaluate(()=>document.documentElement.removeAttribute('data-yt-master-show-filtered'));
  assert.equal(await page.locator('#filtered-card').isVisible(),false);
  await page.evaluate(()=>disposeDiscovery());
  for(const id of ['filtered-card','hidden-sidebar','hidden-ai']){
    assert.equal(await page.locator('#'+id).isVisible(),true,id);
    assert.equal(await page.locator('#'+id).getAttribute('data-ytms-discovery-hidden'),null,id);
    assert.equal(await page.locator('#'+id).getAttribute('data-ytms-discovery-ui-hidden'),null,id);
  }
});

test('hidden AI search surfaces do not create a card-reveal count or override its card-only action',async t=>{
  const page=await open(t,{hideSearchAI:true,hideFeedLowViews:true,lowViewThreshold:'1000'},'/results?search_query=fixture');
  await page.evaluate(()=>{
    const search=document.createElement('ytd-search');search.innerHTML='<ytd-two-column-search-results-renderer><div id="search-contents"><yt-ai-search-result-section-renderer id="search-ai" style="display:block">AI summary</yt-ai-search-result-section-renderer></div></ytd-two-column-search-results-renderer>';
    search.querySelector('#search-contents').id='contents';document.body.append(search);window.auditSearchContents=search.querySelector('#contents');
  });
  await hidden(page,'search-ai');
  const feed=readFileSync(new URL('../../sources/modules/youtube-feed-ui-cleaner.user.js',import.meta.url),'utf8');
  await page.evaluate(()=>{window.GM_addStyle=css=>{const style=document.createElement('style');style.textContent=css;document.head.append(style);};});
  await page.addScriptTag({content:feed});await settle(page);
  assert.equal(await page.locator('#yt-master-filter-toggle').count(),0,'An AI surface is not a hidden video card');
  await page.evaluate(()=>auditSearchContents.append(addCard('search-low-view-card')));
  await settle(page);
  assert.equal(await page.locator('#yt-master-filter-toggle').count(),0);
  assert.equal(await page.locator('#search-low-view-card').isVisible(),true);
  assert.equal(await page.locator('#search-ai').isVisible(),false);
});

for(const threshold of ['100','1000','10000'])for(const enabled of [false,true])test(`low-view filter ${enabled} respects the ${threshold}-view boundary`,async t=>{
  const page=await open(t,{hideFeedLowViews:enabled,lowViewThreshold:threshold});
  await page.evaluate(threshold=>{
    addCard('below',{metadata:(Number(threshold)-1)+' views'});
    addCard('boundary',{metadata:threshold+' views'});
    addCard('unknown',{metadata:'A newly published video'});
  },threshold);
  await hidden(page,'below',enabled);
  await hidden(page,'boundary',false);await hidden(page,'unknown',false);
});

for(const [language,count] of [['fr','1,2K vues'],['de','1.234 Aufrufe']])test(`view metadata uses ${language} separators conservatively`,async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'10000'});
  await page.evaluate(({language,count})=>{document.documentElement.lang=language;addCard('local',{metadata:count});}, {language,count});await hidden(page,'local');
});

test('route-specific list and channel options never resize the playing video',async t=>{
  const page=await open(t,{homeList:true,subscriptionsList:false,feedColumns:'4',hideChannelBanner:true,fullWidthChannel:true,hideAllComments:true,hideCommentGifs:true});
  assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-list'),'1');
  assert.equal(await page.locator('ytd-rich-grid-renderer').evaluate(el=>getComputedStyle(el).getPropertyValue('--ytd-rich-grid-items-per-row').trim()),'4');
  assert.deepEqual(await page.locator('#movie_player').evaluate(el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height})),{w:640,h:360});
  await page.evaluate(()=>{history.pushState({},'','/feed/subscriptions');window.dispatchEvent(new Event('yt-navigate-finish'));});await settle(page);
  assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-list'),null);
  await page.evaluate(()=>{history.pushState({},'','/@fixture');window.dispatchEvent(new Event('yt-navigate-finish'));});await settle(page);
  assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-route'),'channel');
  assert.equal(await page.locator('#sponsorBlockMarker').getAttribute('style'),'left:25%');
});

test('native Home navigation is signed-in, bounded and logo clicks retain native SPA handling',async t=>{
  const page=await open(t,{homeRedirect:true,logoToSubscriptions:true});
  await page.evaluate(()=>{
    window.nativeNavigations=0;document.getElementById('subscriptions').addEventListener('click',event=>{event.preventDefault();nativeNavigations++;window.dispatchEvent(new Event('yt-navigate-start'));window.dispatchEvent(new Event('yt-navigate-finish'));});
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });await settle(page);assert.equal(await page.evaluate(()=>nativeNavigations),0);
  await page.evaluate(()=>{const avatar=document.createElement('button');avatar.id='avatar-btn';document.querySelector('ytd-masthead').append(avatar);});await settle(page);
  assert.equal(await page.evaluate(()=>nativeNavigations),1);
  await page.evaluate(()=>{for(let i=0;i<3;i++)window.dispatchEvent(new Event('yt-navigate-finish'));});await settle(page);
  assert.equal(await page.evaluate(()=>nativeNavigations),1);
  await page.locator('a#logo').click();await settle(page);assert.equal(await page.evaluate(()=>nativeNavigations),2);
  assert.equal(await page.locator('a#logo').getAttribute('href'),'/feed/subscriptions');
  await page.evaluate(()=>disposeDiscovery());assert.equal(await page.locator('a#logo').getAttribute('href'),'/');
});

test('Dark Reader keeps theme ownership and disposal removes only Suite-owned state',async t=>{
  const page=await open(t,{interfaceTheme:'light'});assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-theme'),'light');
  await page.evaluate(()=>{const sheet=document.createElement('style');sheet.className='darkreader';document.head.append(sheet);});await settle(page);
  assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-theme'),null);
  await page.evaluate(()=>{document.documentElement.setAttribute('data-unrelated-extension','preserve');disposeDiscovery();});
  assert.equal(await page.locator('#ytms-discovery-controls-style').count(),0);assert.equal(await page.locator('html').getAttribute('data-unrelated-extension'),'preserve');
});

for (const change of ['removed','reclassified']) test(`Suite theme resumes when the final Dark Reader stylesheet is ${change}`,async t=>{
  const page=await open(t,{interfaceTheme:'light'});
  await page.evaluate(()=>{const sheet=document.createElement('style');sheet.id='darkreader-fixture';sheet.className='darkreader';document.head.append(sheet);});
  await settle(page);
  assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-theme'),null);
  await page.evaluate(change=>{const sheet=document.getElementById('darkreader-fixture');if(change==='removed')sheet.remove();else sheet.className='unrelated-sheet';},change);
  await settle(page);
  assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-theme'),'light');
});

test('AI-only search results inserted after page setup are hidden without a page event',async t=>{
  const page=await open(t,{hideSearchAI:true},'/results?search_query=fixture');
  await page.evaluate(()=>{
    const search=document.createElement('ytd-search');document.body.append(search);
    window.searchFixture=search;
  });
  await settle(page);
  await page.evaluate(()=>{const ai=document.createElement('yt-ai-search-result-section-renderer');ai.id='late-ai';ai.textContent='AI result';searchFixture.append(ai);});
  await settle(page);
  assert.equal(await page.locator('#late-ai').isVisible(),false);
  await page.evaluate(()=>{const shelf=document.createElement('ytd-shelf-renderer');shelf.id='late-shelf';shelf.innerHTML='<h2 id="title">Related videos</h2>';searchFixture.append(shelf);});
  await settle(page);
  assert.equal(await page.locator('#late-shelf').isVisible(),true);
  await page.evaluate(()=>document.querySelector('#late-shelf #title').firstChild.data='AI overview');
  await settle(page);
  assert.equal(await page.locator('#late-shelf').isVisible(),false);
  await page.evaluate(()=>document.querySelector('#late-shelf #title').textContent='Related videos');
  await settle(page);
  assert.equal(await page.locator('#late-shelf').isVisible(),true);
});

test('AI search controls leave ordinary shelves and manually authored chapters intact',async t=>{
  const page=await open(t,{hideSearchAI:true,hideAIChapters:true},'/results?search_query=fixture');
  await page.evaluate(()=>{
    const search=document.createElement('ytd-search');search.innerHTML='<yt-ai-search-result-section-renderer id="ai">AI result</yt-ai-search-result-section-renderer><ytd-shelf-renderer id="ordinary"><h2 id="title">Related videos</h2></ytd-shelf-renderer>';document.body.append(search);
    for(const [id,label]of[['generated','AI-generated chapters'],['manual','Chapters']]){const panel=document.createElement('ytd-engagement-panel-section-list-renderer');panel.id=id;panel.setAttribute('target-id','engagement-panel-macro-markers-description-chapters');const header=document.createElement('h2');header.id='header';header.textContent=label;panel.append(header);document.body.append(panel);}
  });await settle(page);
  assert.equal(await page.locator('#ai').isVisible(),false);assert.equal(await page.locator('#ordinary').isVisible(),true);
  assert.equal(await page.locator('#generated').isVisible(),false);assert.equal(await page.locator('#manual').isVisible(),true);
  assert.equal(await page.locator('#sponsorBlockMarker').getAttribute('style'),'left:25%');
});

test('a paused channel trailer can be stopped once when autoplay starts, while manual playback is respected',async t=>{
  const page=await open(t,{pauseChannelTrailers:true},'/@fixture');
  await page.evaluate(()=>{
    const host=document.createElement('ytd-channel-video-player-renderer');
    window.trailer=document.createElement('video');host.append(trailer);document.body.append(host);
    window.trailerPauses=0;window.started=false;Object.defineProperty(trailer,'paused',{get:()=>!started});trailer.pause=()=>{trailerPauses++;started=false;};
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });await settle(page);assert.equal(await page.evaluate(()=>trailerPauses),0);
  await page.evaluate(()=>{started=true;trailer.dispatchEvent(new Event('play'));});assert.equal(await page.evaluate(()=>trailerPauses),1);
  await page.locator('ytd-channel-video-player-renderer video').click();
  await page.evaluate(()=>{started=true;trailer.dispatchEvent(new Event('play'));});
  assert.equal(await page.evaluate(()=>trailerPauses),1);
  assert.equal(await page.locator('#movie_player video').evaluate(video=>video.paused),true);
});

test('recycled channel trailers reset pause state and manual consent for a new route or media source',async t=>{
  const page=await open(t,{pauseChannelTrailers:true},'/@fixture');
  await page.evaluate(()=>{
    const host=document.createElement('ytd-channel-video-player-renderer');
    window.trailer=document.createElement('video');host.append(trailer);document.body.append(host);
    window.trailerPauses=0;window.started=false;Object.defineProperties(trailer,{paused:{get:()=>!started},ended:{get:()=>false}});
    trailer.pause=()=>{trailerPauses++;started=false;};
    trailer.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    started=true;trailer.dispatchEvent(new Event('play'));
  });
  assert.equal(await page.evaluate(()=>trailerPauses),1,'synthetic pointer input cannot grant manual consent');
  await page.locator('ytd-channel-video-player-renderer video').click();
  await page.evaluate(()=>{started=true;trailer.dispatchEvent(new Event('play'));});
  assert.equal(await page.evaluate(()=>trailerPauses),1);
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'));
    started=true;trailer.dispatchEvent(new Event('play'));
  });await settle(page);
  assert.equal(await page.evaluate(()=>trailerPauses),1,'cached-page restore preserves manual intent for the same trailer');
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('yt-navigate-start'));history.pushState({},'','/@another-fixture');
    window.dispatchEvent(new Event('yt-navigate-finish'));
    started=true;trailer.dispatchEvent(new Event('play'));
  });
  assert.equal(await page.evaluate(()=>trailerPauses),2,'another channel using the same video node must be paused');
  await page.locator('ytd-channel-video-player-renderer video').click();
  await page.evaluate(()=>{
    trailer.src='data:video/mp4;base64,AAAA';
    trailer.dispatchEvent(new Event('emptied'));trailer.dispatchEvent(new Event('loadedmetadata'));
    started=true;trailer.dispatchEvent(new Event('play'));
  });
  assert.equal(await page.evaluate(()=>trailerPauses),3,'a replacement source must not inherit manual consent');
});

for(const prefs of [{interfaceTheme:'dark'},{hideCommentGifs:true}]) test(`presentation-only discovery preferences skip feed-card traversal (${Object.keys(prefs)[0]})`,async t=>{
  const page=await open(t,prefs);await page.evaluate(()=>addCard('presentation-card'));await settle(page);
  await page.evaluate(()=>{
    window.cardScans=0;window.cardFilterChecks=0;
    const query=document.querySelectorAll;document.querySelectorAll=function(selector){if(selector.includes('ytd-rich-item-renderer'))cardScans++;return query.call(this,selector);};
    const closest=Element.prototype.closest;Element.prototype.closest=function(selector){if(this.matches('ytd-rich-item-renderer')&&selector.includes('ytd-miniplayer'))cardFilterChecks++;return closest.call(this,selector);};
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });await settle(page);
  await page.evaluate(()=>{document.querySelector('#presentation-card #metadata-line span').textContent='3K views';});await settle(page);
  assert.deepEqual(await page.evaluate(()=>({scans:cardScans,checks:cardFilterChecks})),{scans:0,checks:0});
  if(prefs.interfaceTheme) assert.equal(await page.locator('html').getAttribute('data-ytms-discovery-theme'),'dark');
});

test('native channel-tab default requests only the same channel Videos tab once',async t=>{
  const page=await open(t,{channelDefaultVideos:true},'/@fixture');
  await page.evaluate(()=>{
    const trailerHost=document.createElement('ytd-channel-video-player-renderer');const trailerPlayer=document.createElement('div');trailerPlayer.id='movie_player';const trailer=document.createElement('video');Object.defineProperty(trailer,'paused',{value:false});trailerPlayer.append(trailer);trailerHost.append(trailerPlayer);document.querySelector('ytd-browse').append(trailerHost);
    window.tabClicks=0;const tab=document.createElement('yt-tab-shape');const link=document.createElement('a');link.href='/@fixture/videos';link.textContent='Videos';
    link.addEventListener('click',event=>{event.preventDefault();tabClicks++;window.dispatchEvent(new Event('yt-navigate-finish'));});tab.append(link);document.querySelector('ytd-browse').prepend(tab);
  });await settle(page);assert.equal(await page.evaluate(()=>tabClicks),1);
  await page.evaluate(()=>window.dispatchEvent(new Event('yt-page-data-updated')));await settle(page);assert.equal(await page.evaluate(()=>tabClicks),1);
});

test('one recycled card is reconciled without rescanning the feed or touching native image/title data',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000'});
  await page.evaluate(()=>{for(let i=0;i<100;i++)addCard('card'+i,{metadata:'2K views'});});await settle(page);
  await page.evaluate(()=>{
    window.documentScans=0;const original=document.querySelectorAll;document.querySelectorAll=function(selector){if(selector.includes('ytd-rich-item-renderer'))documentScans++;return original.call(this,selector);};
    document.querySelector('#card50 #metadata-line span').textContent='5 views';
  });await hidden(page,'card50');
  assert.equal(await page.evaluate(()=>documentScans),0);
  assert.equal(await page.locator('#card50 #video-title').textContent(),'LIVE AI playlist collaboration auto-dubbed title');
  assert.equal(await page.locator('#card49 .cbCustomThumbnail').getAttribute('class'),'cbCustomThumbnail');
});

for(const otherFilters of [false,true])test(`film filtering ignores animation churn across a large feed with other filters ${otherFilters}`,async t=>{
  const page=await open(t,{filmVisibility:'free',hideFeedLowViews:otherFilters,lowViewThreshold:'1000'});
  await page.evaluate(()=>{for(let i=0;i<500;i++)addCard('card'+i,{metadata:'2K views'});});await settle(page);
  await page.evaluate(async()=>{
    filmClassifications=0;
    for(let round=0;round<6;round++) {
      for(let i=0;i<500;i++) {
        const image=document.querySelector('#card'+i+' img');image.className='cbCustomThumbnail frame-'+round;
        const likes=document.querySelector('#card'+i+' #return-youtube-dislike');likes.textContent=String(round);
      }
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    }
  });await settle(page);
  assert.equal(await page.evaluate(()=>filmClassifications),0);
  await page.evaluate(()=>{
    const card=document.getElementById('card20');
    for(const label of ['Rent £3.49','PG']){const badge=document.createElement('span');badge.className='ytBadgeShapeBadgeText';badge.textContent=label;card.append(badge);}
  });await hidden(page,'card20');
  assert.equal(await page.evaluate(()=>filmClassifications),1);
});

test('film cache invalidates removed badge classes, reinserted models and native data events',async t=>{
  const page=await open(t,{filmVisibility:'free'});
  await page.evaluate(()=>{
    const card=addCard('recycled',{badge:'Pay to watch'}),rating=document.createElement('span');rating.id='rating';rating.className='ytBadgeShapeBadgeText';rating.textContent='PG';card.append(rating);
  });await hidden(page,'recycled');
  await page.evaluate(()=>document.getElementById('rating').className='ordinary');await hidden(page,'recycled',false);
  await page.evaluate(()=>{
    const card=document.getElementById('recycled');card.remove();
    card.data={badges:[{metadataBadgeRenderer:{style:'BADGE_STYLE_TYPE_YPC',label:'Pay to watch'}}]};
    document.querySelector('#contents').append(card);
  });await hidden(page,'recycled');
  await page.evaluate(()=>{document.getElementById('recycled').data=null;window.dispatchEvent(new Event('yt-page-data-updated'));});await hidden(page,'recycled',false);
});

test('watch-page data events do not scan retained Home cards or classify the active queue',async t=>{
  const page=await open(t,{filmVisibility:'free'});
  await page.evaluate(()=>{for(let i=0;i<500;i++)addCard('home'+i);});await settle(page);
  await page.evaluate(()=>{
    history.pushState({},'','/watch?v=aaaaaaaaaaa');window.dispatchEvent(new Event('yt-navigate-start'));window.dispatchEvent(new Event('yt-navigate-finish'));
  });await settle(page);
  await page.evaluate(()=>{
    window.feedScans=0;filmClassifications=0;
    const original=document.querySelectorAll;document.querySelectorAll=function(selector){if(selector.includes('ytd-rich-item-renderer'))feedScans++;return original.call(this,selector);};
    for(let i=0;i<10;i++)window.dispatchEvent(new Event('yt-page-data-updated'));
  });await settle(page);
  assert.deepEqual(await page.evaluate(()=>({scans:feedScans,classifications:filmClassifications})),{scans:0,classifications:0});
});

test('thumbnail labels and views styling preserve durations, LIVE badges, creators and sidebar navigation',async t=>{
  const page=await open(t,{hideThumbnailBadges:true,hideViewsIcon:true,viewsSeparateLine:true,homeList:true,listChannelHeaders:true,hideSidebarSubscriptions:true,hideSubscriptionsChannels:true});
  await page.evaluate(()=>{
    const card=addCard('styled',{metadata:'1,234 views'});const meta=card.querySelector('#metadata-line span');meta.prepend(document.createElement('svg'));
    const creator=document.createElement('a');creator.href='/@Creator';creator.textContent='Creator';card.querySelector('ytd-rich-grid-media').append(creator);
    for(const label of ['4K','LIVE','12:34']){const badge=document.createElement('span');badge.className='ytThumbnailOverlayBadgeViewModelHost';badge.textContent=label;card.append(badge);}
    const section=document.createElement('ytd-guide-section-renderer');section.id='channels';const title=document.createElement('h3');title.id='guide-section-title';title.textContent='Subscriptions';section.append(title);document.querySelector('ytd-guide-renderer').append(section);
  });await settle(page);
  assert.equal(await page.locator('#styled .ytThumbnailOverlayBadgeViewModelHost').nth(0).isVisible(),false);
  assert.equal(await page.locator('#styled .ytThumbnailOverlayBadgeViewModelHost').nth(1).isVisible(),true);
  assert.equal(await page.locator('#styled .ytThumbnailOverlayBadgeViewModelHost').nth(2).isVisible(),true);
  assert.equal(await page.locator('#styled #metadata-line svg').isVisible(),false);
  assert.equal(await page.locator('#styled .ytms-discovery-channel-heading a').textContent(),'Creator');
  assert.equal(await page.locator('#channels').isVisible(),false);assert.equal(await page.locator('#subscriptions').isVisible(),true);
  await page.evaluate(()=>disposeDiscovery());assert.equal(await page.locator('.ytms-discovery-channel-heading').count(),0);assert.equal(await page.locator('#styled .ytThumbnailOverlayBadgeViewModelHost').nth(0).isVisible(),true);
});

for(const enabled of [true,false])test(`existing feed cleanup groups can all be ${enabled?'retained':'restored'} independently of filtering`,async t=>{
  const page=await open(t,{},'/feed/history');
  await page.evaluate(()=>{
    window.GM_addStyle=css=>{const style=document.createElement('style');style.textContent=css;document.head.append(style);};
    document.querySelector('ytd-masthead').insertAdjacentHTML('beforeend','<button id="voice-search-button">Voice</button><button id="notification-button">Notifications</button><button id="create-button">Create</button>');
    document.querySelector('ytd-browse').insertAdjacentHTML('beforeend','<ytd-feed-filter-chip-bar-renderer style="display:block"><div id="chips-content" class="ytd-feed-filter-chip-bar-renderer">Chips</div></ytd-feed-filter-chip-bar-renderer>');
    document.querySelector('ytd-guide-renderer').insertAdjacentHTML('beforeend','<div id="footer">Guide footer</div>');
    document.querySelector('ytd-browse ytd-rich-grid-renderer').insertAdjacentHTML('beforeend','<ytd-rich-section-renderer id="feed-shelf" style="display:block">Shelf</ytd-rich-section-renderer><ytd-rich-item-renderer id="feed-nudge" style="display:block"><ytd-feed-nudge-renderer>Nudge</ytd-feed-nudge-renderer></ytd-rich-item-renderer>');
    document.body.insertAdjacentHTML('beforeend','<ytd-two-column-browse-results-renderer><div id="secondary"><ytd-browse-feed-actions-renderer><div id="contents"><button id="feedback">Send feedback</button><button id="clear-history">Clear all watch history</button></div></ytd-browse-feed-actions-renderer></div></ytd-two-column-browse-results-renderer>');
  });
  const source=readFileSync(new URL('../../sources/modules/youtube-feed-ui-cleaner.user.js',import.meta.url),'utf8');
  const keys=['hideHomeCategories','hideNotifications','hideVoiceSearch','hideCreateButton','hideSidebarSections','hideGuideFooter','hideFeedShelves','hideFeedNudges','hideHistoryAuxActions'];
  const config=Object.fromEntries(keys.map(key=>[key,enabled]));
  await page.addScriptTag({content:source.replace('  // Standalone module installs',`  Object.assign(CONFIG,${JSON.stringify(config)});\n  // Standalone module installs`)});
  await settle(page);
  for(const selector of ['#voice-search-button','#notification-button','#create-button','#feedback','#footer'])assert.equal(await page.locator(selector).isVisible(),!enabled,selector);
  const homeOnly=['#chips-content','#feed-shelf','#feed-nudge'];
  for(const selector of homeOnly)assert.equal(await page.locator(selector).isVisible(),true,selector);
  await page.evaluate(()=>{history.pushState({},'','/');window.dispatchEvent(new Event('yt-navigate-finish'));});
  await settle(page);
  for(const selector of homeOnly)assert.equal(await page.locator(selector).isVisible(),!enabled,selector);
  assert.equal(await page.locator('#clear-history').isVisible(),true);
});

for(const restoreSubscriptionsLink of [false,true])test('shared Subscriptions sections preserve only navigation with restore '+restoreSubscriptionsLink,async t=>{
  const page=await open(t,{hideSidebarSubscriptions:true,restoreSubscriptionsLink,hideExplore:true});
  await page.evaluate(()=>{
    document.querySelector('#sections').innerHTML=
      '<ytd-guide-section-renderer><h3 id="guide-section-title">Subscriptions</h3><div id="items">'+
      '<ytd-guide-entry-renderer><a id="nav" href="/feed/subscriptions">Subscriptions</a></ytd-guide-entry-renderer>'+
      '<ytd-guide-entry-renderer id="row">Creator</ytd-guide-entry-renderer></div></ytd-guide-section-renderer>'+
      '<ytd-guide-section-renderer><ytd-guide-entry-renderer id="gaming"><a href="/gaming">Gaming</a></ytd-guide-entry-renderer>'+
      '<ytd-guide-entry-renderer id="trending"><a href="/feed/trending">Trending</a></ytd-guide-entry-renderer>'+
      '<ytd-guide-entry-renderer id="explore"><a href="/feed/explore">Explore</a></ytd-guide-entry-renderer></ytd-guide-section-renderer>';
  });
  await settle(page);
  for(const id of ['nav','gaming','trending'])assert.equal(await page.locator('#'+id).isVisible(),true,id);
  for(const id of ['row','explore'])assert.equal(await page.locator('#'+id).isVisible(),false,id);
  await page.evaluate(()=>disposeDiscovery());
  for(const id of ['row','explore'])assert.equal(await page.locator('#'+id).isVisible(),true,id);
});

test('Subscriptions header hiding preserves chip bars and card headers on copied list cards',async t=>{
  const page=await open(t,{subscriptionsList:true,listChannelHeaders:true,hideSubscriptionsHeaders:true,hideHomeCategories:false},'/feed/subscriptions');
  await page.evaluate(()=>{
    document.querySelector('ytd-rich-grid-renderer').insertAdjacentHTML('afterbegin','<div id="header">Latest</div><ytd-feed-filter-chip-bar-renderer>Chips</ytd-feed-filter-chip-bar-renderer>');
    document.querySelector('ytd-rich-grid-renderer > #contents').insertAdjacentHTML('afterbegin','<div id="header">Latest</div>');
    addCard('source').querySelector('ytd-rich-grid-media').insertAdjacentHTML('beforeend','<div id="header">Card header</div><a href="/@Former">Former</a>');
  });
  await settle(page);
  assert.equal(await page.locator('.ytms-discovery-channel-heading').innerText(),'Former');
  await page.evaluate(()=>{
    const old=document.getElementById('source'),copy=old.cloneNode(true);
    const link=copy.querySelector('ytd-rich-grid-media a[href^="/@"]');
    link.href='/@Current';link.textContent='Current';old.replaceWith(copy);
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  await settle(page);
  assert.deepEqual(await page.locator('.ytms-discovery-channel-heading a').evaluateAll(links=>links.map(a=>[a.textContent,a.pathname])),[['Current','/@Current']]);
  assert.equal(await page.locator('ytd-rich-grid-renderer > #header').isVisible(),false);
  assert.equal(await page.locator('ytd-rich-grid-renderer > #contents > #header').isVisible(),false);
  for(const selector of ['ytd-feed-filter-chip-bar-renderer','#source #header'])assert.equal(await page.locator(selector).isVisible(),true);
});

test('restoring Subscriptions reveals only an existing native entry and never invents missing navigation',async t=>{
  const page=await open(t,{restoreSubscriptionsLink:true});
  await page.evaluate(()=>{
    window.originalSubscriptionLinks=document.querySelectorAll('a[href="/feed/subscriptions"]').length;
    const entry=document.createElement('ytd-guide-entry-renderer');entry.id='hidden-native-entry';entry.style.display='none';
    const link=document.createElement('a');link.href='/feed/subscriptions';link.textContent='Native subscriptions';entry.append(link);document.querySelector('ytd-guide-renderer #sections ytd-guide-section-renderer').append(entry);
  });await settle(page);assert.equal(await page.locator('#hidden-native-entry').isVisible(),true);
  assert.equal(await page.locator('a[href="/feed/subscriptions"]').count(),2);
  await page.evaluate(()=>{document.querySelectorAll('a[href="/feed/subscriptions"]').forEach(anchor=>anchor.remove());});await settle(page);
  assert.equal(await page.locator('a[href="/feed/subscriptions"]').count(),0);
  await page.evaluate(()=>disposeDiscovery());assert.equal(await page.locator('#hidden-native-entry').getAttribute('style'),'display: none;');
  assert.equal(await page.locator('[data-ytms-subscriptions-restore]').count(),0);
});

test('Shorts metadata hides only while both pointer and keyboard focus are outside its native host',async t=>{
  const page=await open(t,{shortsHideMetadata:true},'/shorts/aaaaaaaaaaa');
  await page.evaluate(()=>{
    const host=document.createElement('ytd-reel-video-renderer');host.id='short';host.style.cssText='display:block;width:400px;height:120px';
    const meta=document.createElement('yt-reel-metapanel-view-model');meta.id='short-meta';meta.style.display='block';
    const link=document.createElement('a');link.href='/@Creator';link.textContent='Creator';meta.append(link);host.append(meta);document.body.append(host);
  });await page.mouse.move(0,0);await settle(page);
  assert.equal(await page.locator('#short-meta').evaluate(el=>getComputedStyle(el).opacity),'0');
  await page.locator('#short').hover();assert.equal(await page.locator('#short-meta').evaluate(el=>getComputedStyle(el).opacity),'1');
  await page.mouse.move(0,0);await page.locator('#short-meta a').focus();assert.equal(await page.locator('#short-meta').evaluate(el=>getComputedStyle(el).opacity),'1');
  await page.locator('#short-meta a').evaluate(el=>el.blur());assert.equal(await page.locator('#short-meta').evaluate(el=>getComputedStyle(el).opacity),'0');
});

test('removing a standalone AI search result releases its owned marker without a page event', async t => {
  const page = await open(t, { hideSearchAI: true }, '/results?search_query=fixture');
  await page.evaluate(() => {
    const search = document.createElement('ytd-search');
    const ai = document.createElement('yt-ai-search-result-section-renderer');
    ai.id = 'removed-ai'; search.append(ai); document.querySelector('ytd-app').append(search);
  });
  await hidden(page, 'removed-ai');
  await page.evaluate(() => { window.detachedAi = document.getElementById('removed-ai'); detachedAi.remove(); });
  await settle(page);
  assert.equal(await page.evaluate(() => detachedAi.getAttribute('data-ytms-discovery-ui-hidden')), null);
});

test('a pure native card removal releases detached ownership without an event or full feed scan',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000',hideThumbnailBadges:true,homeList:true,listChannelHeaders:true});
  await page.evaluate(()=>{
    const card=addCard('removed');const badge=document.createElement('span');badge.className='ytThumbnailOverlayBadgeViewModelHost';badge.textContent='4K';card.append(badge);
    const creator=document.createElement('a');creator.href='/@Creator';creator.textContent='Creator';card.append(creator);
  });await hidden(page,'removed');
  assert.equal(await page.locator('#removed .ytms-discovery-channel-heading').count(),1);
  await page.evaluate(()=>{
    window.removedCard=document.getElementById('removed');window.fullFeedScans=0;
    const original=document.querySelectorAll;document.querySelectorAll=function(selector){if(selector.includes('ytd-rich-item-renderer'))fullFeedScans++;return original.call(this,selector);};
    removedCard.remove();
  });await settle(page);
  assert.deepEqual(await page.evaluate(()=>({
    marker:removedCard.getAttribute('data-ytms-discovery-hidden'),
    badge:removedCard.querySelector('[data-ytms-discovery-badge-hidden]'),
    heading:removedCard.querySelector('.ytms-discovery-channel-heading'),
    scans:fullFeedScans,
  })),{marker:null,badge:null,heading:null,scans:0});
});

for(const channel of [false,true])test(`automatic ${channel?'channel-tab':'Home'} navigation preserves a playing native queue`,async t=>{
  const page=await open(t,channel?{channelDefaultVideos:true}:{homeRedirect:true},channel?'/@fixture':'/');
  await page.evaluate(channel=>{
    window.navigationClicks=0;window.mainPlaying=true;
    const video=document.querySelector('#movie_player video');Object.defineProperty(video,'paused',{get:()=>!mainPlaying});Object.defineProperty(video,'readyState',{value:4});
    const native=document.createElement('ytd-miniplayer');native.style.cssText='display:block;opacity:0';native.append(document.getElementById('movie_player'));document.body.append(native);
    let anchor;
    if(channel){const tab=document.createElement('yt-tab-shape');anchor=document.createElement('a');anchor.href='/@fixture/videos';anchor.textContent='Videos';tab.append(anchor);document.querySelector('ytd-browse').prepend(tab);}
    else{anchor=document.getElementById('subscriptions');const avatar=document.createElement('button');avatar.id='avatar-btn';document.querySelector('ytd-masthead').append(avatar);}
    anchor.addEventListener('click',event=>{event.preventDefault();navigationClicks++;});
    window.dispatchEvent(new Event('yt-page-data-updated'));
  },channel);await settle(page);
  assert.equal(await page.evaluate(()=>navigationClicks),0);
  assert.equal(await page.locator('#movie_player video').evaluate(video=>video.paused),false);
  await page.evaluate(()=>{mainPlaying=false;window.dispatchEvent(new Event('yt-page-data-updated'));});await settle(page);
  assert.equal(await page.evaluate(()=>navigationClicks),1);
});

test('nested modern feed cards release the outer filter marker when recycled metadata becomes eligible',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000'});
  await page.evaluate(()=>{
    const outer=addCard('nested',{metadata:'10 views'}),old=outer.firstElementChild,inner=document.createElement('yt-lockup-view-model');
    inner.id='nested-inner';inner.append(...old.childNodes);old.replaceWith(inner);
  });await hidden(page,'nested');
  await page.evaluate(()=>{document.querySelector('#nested-inner #metadata-line span').textContent='5K views';});
  await hidden(page,'nested',false);
});

test('nested modern list cards receive one creator heading rather than one per renderer wrapper',async t=>{
  const page=await open(t,{homeList:true,listChannelHeaders:true});
  await page.evaluate(()=>{
    const outer=addCard('nested',{metadata:'5K views'}),old=outer.firstElementChild,inner=document.createElement('yt-lockup-view-model');
    const creator=document.createElement('a');creator.href='/@Creator';creator.textContent='Creator';old.append(creator);
    inner.append(...old.childNodes);old.replaceWith(inner);
  });await settle(page);
  assert.equal(await page.locator('#nested .ytms-discovery-channel-heading').count(),1);
});

test('independently owned cards inside an unknown wrapper remain independent',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000'});
  await page.evaluate(()=>{
    const wrapper=document.createElement('div');document.querySelector('#contents').append(wrapper);
    for(const[id,metadata]of[['low','5 views'],['keep','5K views']]){const old=addCard(id,{metadata});const card=document.createElement('yt-lockup-view-model');card.id=id;card.style.display='block';card.append(...old.firstElementChild.childNodes);old.remove();wrapper.append(card);}
  });await hidden(page,'low');await hidden(page,'keep',false);
});

test('moving a native badge between independently queued cards preserves its new owner',async t=>{
  const page=await open(t,{hideThumbnailBadges:true});
  await page.evaluate(()=>{
    const a=addCard('card-a',{metadata:'5K views'});addCard('card-b',{metadata:'5K views'});
    const badge=document.createElement('span');badge.id='moved-badge';badge.className='ytThumbnailOverlayBadgeViewModelHost';badge.textContent='4K';a.append(badge);
  });await settle(page);assert.equal(await page.locator('#moved-badge').isVisible(),false);
  await page.evaluate(()=>{
    document.querySelector('#card-b #metadata-line span').textContent='6K views';
    document.getElementById('card-b').append(document.getElementById('moved-badge'));
  });await settle(page);assert.equal(await page.locator('#moved-badge').isVisible(),false);
});

test('page suspension survives late native navigation and data events until pageshow',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000'});await page.evaluate(()=>addCard('suspended'));await hidden(page,'suspended');
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));assert.equal(await page.locator('#suspended').getAttribute('data-ytms-discovery-hidden'),null);
  await page.evaluate(()=>{window.dispatchEvent(new Event('yt-navigate-finish'));window.dispatchEvent(new Event('yt-page-data-updated'));});await settle(page);
  assert.equal(await page.locator('#suspended').getAttribute('data-ytms-discovery-hidden'),null);
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await hidden(page,'suspended');
});

test('an initial pageshow cannot complete an unfinished native SPA transition',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000'});await page.evaluate(()=>addCard('transition'));await hidden(page,'transition');
  await page.evaluate(()=>{window.dispatchEvent(new Event('yt-navigate-start'));window.dispatchEvent(new Event('pageshow'));window.dispatchEvent(new Event('yt-page-data-updated'));});await settle(page);
  await page.evaluate(()=>addCard('during'));
  await settle(page);
  await hidden(page,'transition');
  assert.equal(await page.locator('#during').getAttribute('data-ytms-discovery-hidden'),null);
  await page.evaluate(()=>window.dispatchEvent(new Event('yt-navigate-finish')));await hidden(page,'transition');
});

test('a restored cached page recovers from its interrupted old SPA transition',async t=>{
  const page=await open(t,{hideFeedLowViews:true,lowViewThreshold:'1000'});await page.evaluate(()=>addCard('restored'));await hidden(page,'restored');
  await page.evaluate(()=>{window.dispatchEvent(new Event('yt-navigate-start'));window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'));});
  await hidden(page,'restored');
});


test('unchanged decorations avoid writes, theme queries and repeated locale formatter construction', async t => {
  const page=await open(t,{hideViewsIcon:true,viewsSeparateLine:true});
  await page.evaluate(()=>{
    const Native=Intl.NumberFormat;window.formatCalls=0;
    Intl.NumberFormat=function(...args){formatCalls++;return new Native(...args);};
    const query=document.querySelector.bind(document);window.themeQueries=0;
    document.querySelector=function(selector){if(selector==='style.darkreader,link.darkreader')themeQueries++;return query(selector);};
    addCard('stable',{metadata:'1,234 views'}).querySelector('#metadata-line span').insertAdjacentHTML('afterbegin','<yt-icon></yt-icon>');
  });
  await settle(page);
  await page.evaluate(()=>{
    window.decorationWrites=0;
    for(const method of ['setAttribute','removeAttribute']){
      const native=Element.prototype[method];Element.prototype[method]=function(name,...args){
        if(['data-ytms-discovery-badge-hidden','data-ytms-discovery-view-line'].includes(name))decorationWrites++;
        return native.call(this,name,...args);
      };
    }
  });
  for(let i=0;i<5;i++){await page.locator('#stable').evaluate((node,i)=>node.className='native-'+i,i);await settle(page);}
  assert.deepEqual(await page.evaluate(()=>({writes:decorationWrites,formats:formatCalls,queries:themeQueries})),{writes:0,formats:1,queries:0});
  await page.evaluate(()=>{document.documentElement.lang='de-DE';document.querySelector('#stable #metadata-line span').lastChild.textContent='1.234 views';});
  await settle(page);assert.equal(await page.evaluate(()=>formatCalls),2);
  await page.evaluate(()=>{document.documentElement.lang='invalid_locale';document.querySelector('#stable').className='invalid';});
  await settle(page);assert.equal(await page.locator('#stable [data-ytms-discovery-view-line]').count(),0);
  await page.locator('#stable').evaluate(node=>node.className='invalid-again');await settle(page);
  assert.equal(await page.evaluate(()=>formatCalls),3,'An invalid locale is cached without repeatedly constructing a formatter');
  await page.evaluate(()=>{document.documentElement.lang='en-GB';document.querySelector('#stable #metadata-line span').lastChild.textContent='1,234 views';});
  await settle(page);assert.equal(await page.evaluate(()=>formatCalls),4);
  assert.equal(await page.locator('#stable [data-ytms-discovery-view-line]').count(),1);
});

test('decoration ownership tracks each attribute independently on the same recycled node',async t=>{
  const page=await open(t,{hideViewsIcon:true,viewsSeparateLine:true});
  await page.evaluate(()=>{addCard('dual-card').querySelector('#metadata-line').innerHTML='<span><yt-icon id="dual" class="yt-content-metadata-view-model__metadata-text">123 views</yt-icon></span>';});
  await settle(page);
  const state=()=>page.locator('#dual').evaluate(node=>[node.getAttribute('data-ytms-discovery-badge-hidden'),node.getAttribute('data-ytms-discovery-view-line')]);
  assert.deepEqual(await state(),['1','1']);
  await page.locator('#dual').evaluate(node=>node.className='native-icon');await settle(page);
  assert.deepEqual(await state(),['1',null]);
  await page.locator('#dual').evaluate(node=>{node.className='yt-content-metadata-view-model__metadata-text';node.parentElement.prepend('Detail ');});await settle(page);
  assert.deepEqual(await state(),[null,'1']);
  await page.evaluate(()=>disposeDiscovery());assert.deepEqual(await state(),[null,null]);
});

test('moved decorations retain their new card owner and release on leaving the feed',async t=>{
  const page=await open(t,{hideViewsIcon:true,viewsSeparateLine:true});
  await page.evaluate(()=>{
    addCard('old-card').querySelector('#metadata-line span').insertAdjacentHTML('afterbegin','<yt-icon id="moved-icon"></yt-icon>');
    addCard('new-card');
  });await settle(page);
  await page.evaluate(()=>{
    const target=document.querySelector('#new-card');target.className='new-owner-first';
    target.querySelector('#metadata-line').replaceChildren(document.querySelector('#old-card #metadata-line span'));
  });await settle(page);
  assert.equal(await page.locator('#new-card #moved-icon').getAttribute('data-ytms-discovery-badge-hidden'),'1');
  assert.equal(await page.locator('#new-card #metadata-line span').getAttribute('data-ytms-discovery-view-line'),'1');
  await page.evaluate(()=>{history.pushState({},'','/watch?v=aaaaaaaaaaa');window.dispatchEvent(new Event('yt-navigate-finish'));});await settle(page);
  assert.equal(await page.locator('[data-ytms-discovery-badge-hidden],[data-ytms-discovery-view-line]').count(),0);
});

for (const nested of [false, true]) test(`hidden badge wrappers invalidate filter evidence and film cache (nested ${nested})`, async t => {
  const page = await open(t, { hideFeedAiContent: true, hideFeedDubbed: true, filmVisibility: 'none' });
  await page.evaluate(nested => {
    for (const [id, badge] of [['ai', 'AI'], ['dub', 'Auto-dubbed'], ['film', 'Buy or rent']]) {
      const card = addCard(id, { badge });
      const label = card.querySelector('.yt-badge-shape__text');
      const wrapper = document.createElement('span');
      wrapper.className = 'evidence'; wrapper.hidden = true;
      label.replaceWith(wrapper); wrapper.append(label);
      if (nested) {
        const outer = document.createElement('ytd-badge-supported-renderer');
        wrapper.replaceWith(outer); outer.append(wrapper);
      }
    }
  }, nested);
  for (const visible of [false, true, false]) {
    await page.evaluate(show => document.querySelectorAll('.evidence').forEach(node => { node.hidden = !show; }), visible);
    await settle(page);
    for (const id of ['ai', 'dub', 'film']) await hidden(page, id, visible);
  }
});

for (const inert of [false, true]) test(`a late compact navigation guide redirects once (inert full guide ${inert})`, async t => {
  const page = await open(t, { homeRedirect: true, restoreSubscriptionsLink: true });
  await page.evaluate(inert => {
    const full = document.querySelector('ytd-guide-renderer');
    if (inert) full.inert = true; else full.remove();
    const avatar = document.createElement('button'); avatar.id = 'avatar-btn';
    document.querySelector('ytd-masthead').append(avatar);
    window.redirects = 0;
  }, inert);
  await settle(page);
  await page.evaluate(() => {
    const mini = document.createElement('ytd-mini-guide-renderer');
    const row = document.createElement('ytd-mini-guide-entry-renderer');
    const anchor = document.createElement('a'); anchor.href = '/feed/subscriptions';
    anchor.onclick = event => { event.preventDefault(); window.redirects++; };
    row.append(anchor); mini.append(row); document.querySelector('ytd-app').append(mini);
  });
  await settle(page);
  assert.equal(await page.evaluate(() => window.redirects), 1);
  assert.equal(await page.locator('ytd-mini-guide-entry-renderer').getAttribute('data-ytms-subscriptions-restore'), '1');
});

test('hidden grid reveal reapplies badge filters and respects CSS-hidden text', async t => {
  const page = await open(t, { hideFeedAiContent: true, hideFeedDubbed: true, filmVisibility: 'none' });
  await page.evaluate(() => {
    document.querySelector('#contents').hidden = true;
    for (const [id, badge] of [['ai','AI'],['dub','Auto-dubbed'],['film','Buy or rent']]) {
      addCard(id, { badge });
      const card = addCard(id + 'css', { badge }), label = card.querySelector('.yt-badge-shape__text');
      const child = document.createElement('span');
      child.style.display = 'none'; child.textContent = badge;
      label.replaceChildren(child);
    }
  });
  await settle(page);
  await page.evaluate(() => { document.querySelector('#contents').hidden = false; });
  await settle(page);
  for (const id of ['ai','dub','film']) {
    await hidden(page, id, true);
    await hidden(page, id + 'css', false);
  }
  await page.evaluate(() => document.querySelectorAll('.yt-badge-shape__text span').forEach(el => { el.style.display = ''; }));
  await settle(page);
  for (const id of ['ai','dub','film']) await hidden(page, id + 'css', true);
});

test('activating an inert navigation guide triggers one redirect', async t => {
  const page = await open(t, { homeRedirect:true, restoreSubscriptionsLink:true });
  await page.evaluate(() => {
    document.querySelector('ytd-guide-renderer').inert = true;
    const avatar = document.createElement('button'); avatar.id = 'avatar-btn';
    document.querySelector('ytd-masthead').append(avatar);
    window.redirects = 0;
    document.querySelector('#subscriptions').onclick = e => { e.preventDefault(); window.redirects++; };
  });
  await settle(page);
  assert.equal(await page.evaluate(() => window.redirects), 0);
  await page.evaluate(() => { document.querySelector('ytd-guide-renderer').inert = false; });
  await settle(page);
  assert.equal(await page.evaluate(() => window.redirects), 1);
});

for (const viaClass of [true,false]) test('plain badge wrapper can reveal AI, dubbed and film offers, class '+viaClass, async t => {
  const page = await open(t, {hideFeedAiContent:true, hideFeedDubbed:true, filmVisibility:'none'});
  await page.addStyleTag({content:'.fixture-hidden{display:none}'});
  await page.evaluate(viaClass => {
    for (const [id,badge] of [['ai','AI'],['dub','Auto-dubbed'],['film','Buy or rent']]) {
      const card=addCard(id,{badge}), label=card.querySelector('.yt-badge-shape__text');
      const outer=document.createElement('div');
      outer.className='badge-host';
      if(viaClass) outer.classList.add('fixture-hidden');
      else outer.style.display='none';
      label.replaceWith(outer);
      outer.append(label);
    }
  },viaClass);
  await settle(page);
  for (const id of ['ai','dub','film']) await hidden(page,id,false);
  await page.evaluate(()=>document.querySelectorAll('.badge-host').forEach(el=>{el.style.display='';el.classList.remove('fixture-hidden');}));
  await settle(page);
  for (const id of ['ai','dub','film']) await hidden(page,id,true);
});

for(const mode of ['class','style','contents']) test('inherited grid visibility releases badge filters via '+mode,async t=>{
  const page=await open(t,{hideFeedAiContent:true,hideFeedDubbed:true,filmVisibility:'none'});
  await page.addStyleTag({content:'.masked-feed { visibility:hidden }'});
  await page.evaluate(mode=>{
    const grid=document.querySelector('ytd-rich-grid-renderer');
    if(mode==='contents') grid.querySelector('#contents').style.visibility='hidden';
    else if(mode==='style') grid.style.visibility='hidden';
    else grid.classList.add('masked-feed');
    for(const [id,badge] of [['ai','AI'],['dub','Auto-dubbed'],['film','Buy or rent']]) addCard(id,{badge});
  },mode);
  await settle(page);
  await page.evaluate(mode=>{
    const grid=document.querySelector('ytd-rich-grid-renderer');
    if(mode==='contents') grid.querySelector('#contents').style.removeProperty('visibility');
    else if(mode==='style') grid.style.removeProperty('visibility');
    else grid.classList.remove('masked-feed');
  },mode);
  await settle(page);
  for(const id of ['ai','dub','film']) await hidden(page,id,true);
});

test('a copied hidden New badge is reclassified before filtering', async t => {
  const page=await open(t,{hideThumbnailBadges:true,hideFeedAiContent:true,hideFeedDubbed:true,filmVisibility:'none'});
  await page.evaluate(()=>{addCard('template',{badge:'New'});});
  await settle(page);
  await page.evaluate(()=>{
    const original=document.querySelector('#template');
    if (!original.querySelector('[data-ytms-discovery-badge-hidden]')) throw Error('missing hidden badge');
    for(const [id,label] of [['live','LIVE'],['ai','AI'],['dub','Auto-dubbed'],['film','Buy or rent']]){
      const copy=original.cloneNode(true);
      copy.id=id;
      copy.querySelector('.yt-badge-shape__text').textContent=label;
      original.after(copy);
    }
  });
  await settle(page);
  for(const id of ['ai','dub','film']) await hidden(page,id,true);
  await hidden(page,'live',false);
  assert.equal(await page.locator('#live .yt-badge-shape__text').isVisible(),true);
  assert.equal(await page.locator('#template .yt-badge-shape__text').isVisible(),false);
});

test('AI chapter filtering follows a wrapped panel and releases a reused target', async t => {
  const page = await open(t, {hideAIChapters:true}, '/watch?v=aaaaaaaaaaa');
  await settle(page);
  await page.evaluate(() => {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = '<ytd-engagement-panel-section-list-renderer id="chapters" target-id="engagement-panel-macro-markers-description-chapters"><h2 id="header">AI-generated chapters</h2></ytd-engagement-panel-section-list-renderer>';
    document.body.append(wrapper);
  });
  await settle(page);
  const panel = page.locator('#chapters');
  assert.equal(await panel.isVisible(), false);
  await panel.evaluate(el => el.setAttribute('target-id','unrelated'));
  await settle(page);
  assert.equal(await panel.isVisible(), true);
});

test('zero view labels filter while malformed grouping stays visible', async t => {
  const page = await open(t,{hideFeedLowViews:true, lowViewThreshold:'10000'});
  await page.evaluate(() => {
    addCard('zero',{metadata:'No views'});
    addCard('space',{metadata:'1 2 views'});
    addCard('decimal',{metadata:'1.2,3K views'});
  });
  await hidden(page,'zero');
  await hidden(page,'space',false);
  await hidden(page,'decimal',false);
});

test('a metadata edit skips connectivity checks on unrelated filtered cards', async t => {
  const page = await open(t,{hideFeedLowViews:true, lowViewThreshold:'1000'});
  await page.evaluate(() => { for (let i=0; i<100; i++) addCard('tracked'+i); });
  await hidden(page,'tracked99');
  await page.evaluate(() => {
    window.unrelatedReads = 0;
    const getter = Object.getOwnPropertyDescriptor(Node.prototype,'isConnected').get;
    for (let i=1; i<100; i++) Object.defineProperty(document.getElementById('tracked'+i),'isConnected',{
      get() { unrelatedReads++; return getter.call(this); },
    });
    document.querySelector('#tracked0 #metadata-line span').textContent = '2K views';
  });
  await hidden(page,'tracked0',false);
  assert.equal(await page.evaluate(() => unrelatedReads),0);
});

test('one revealed card retains every applicable discovery reason',async t=>{
  const page=await open(t,{hideFeedAiContent:true,hideFeedLowViews:true,lowViewThreshold:'1000',hideFeedCollaborations:true});
  await page.evaluate(()=>{addCard('combined',{badge:'AI',collaboration:true});});
  await hidden(page,'combined');
  assert.equal(await page.locator('#combined').getAttribute('data-ytms-discovery-reason'),'AI-labelled video, Collaboration, Low view count');
});

for (const viewsSeparateLine of [false, true]) test('hidden view counts and creator labels are excluded with separate lines ' + viewsSeparateLine, async t => {
  const page = await open(t, { hideFeedVods:true, hideFeedLowViews:true, lowViewThreshold:1000, viewsSeparateLine });
  await page.evaluate(() => {
    addCard('creator').querySelector('#metadata-line').innerHTML =
      '<span><a href="/@creator">10 views</a></span><span><a href="/@creator">Streamed 2 years ago</a></span>';
    addCard('low').querySelector('#metadata-line').innerHTML =
      '<span style="display:none">20K views</span><span>3 views</span>';
  });
  await hidden(page,'low');
  await hidden(page,'creator',false);
  assert.equal(await page.locator('#low #metadata-line span').first().evaluate(node => getComputedStyle(node).display),'none');
});

test('modern badges follow visibility and queue moves without invalidating film evidence on grid changes', async t => {
  const page = await open(t, { hideFeedFeatured:true, hideFeedDubbed:true, filmVisibility:'free' });
  await page.evaluate(() => {
    for (const [id,badge] of [['featured','YouTube featured'],['dubbed','Auto-dubbed']]) {
      addCard(id,{badge}).querySelector('.yt-badge-shape__text').className='ytBadgeShapeText';
    }
  });
  await hidden(page,'featured');
  await hidden(page,'dubbed');
  await page.evaluate(() => {
    filmClassifications=0;
    document.querySelector('ytd-rich-grid-renderer').style.setProperty('--ytd-rich-grid-items-per-row','4');
    document.querySelector('#featured img').classList.add('frame-1');
  });
  await settle(page);
  assert.equal(await page.evaluate(()=>filmClassifications),0);
  await page.evaluate(() => {
    document.querySelector('#featured .ytBadgeShapeText').style.display='none';
    const queue=document.createElement('yt-playlist-panel-video-renderer');
    document.querySelector('#contents').append(queue);
    queue.append(document.getElementById('dubbed'));
  });
  await hidden(page,'featured',false);
  await hidden(page,'dubbed',false);
});

test('view counts wrap in native flex rows without exposing CSS-hidden fields', async t => {
  const page = await open(t,{viewsSeparateLine:true});
  await page.evaluate(() => {
    const row = addCard('views').querySelector('#metadata-line');
    row.style.display='flex';
    row.innerHTML='<span>3K views</span><span>Yesterday</span><span style="display:none">45 views</span>';
  });
  await settle(page);
  const [first, second, hiddenHeight] = await page.locator('#views #metadata-line').evaluate(row => {
    const [views, date, stale] = row.children;
    return [views.offsetTop, date.offsetTop, stale.offsetHeight];
  });
  assert.ok(second > first);
  assert.equal(hiddenHeight,0);
});

test('outgoing Home keeps films hidden until History takes over', async t=>{
  const page=await open(t,{filmVisibility:'none'});
  await page.evaluate(()=>{addCard('movie',{movie:true});addCard('ordinary');});
  await hidden(page,'movie');
  const position=await page.locator('#ordinary').boundingBox();
  await page.evaluate(()=>{
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({},'','/feed/history');
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  await settle(page);
  assert.equal(await page.locator('#movie').isVisible(),false);
  assert.deepEqual(await page.locator('#ordinary').boundingBox(),position);
  await page.evaluate(()=>window.dispatchEvent(new Event('yt-navigate-finish')));
  await hidden(page,'movie',false);
});

test('list heading follows inline creator visibility changes', async t => {
  const page = await open(t, { homeList: true, listChannelHeaders: true });
  await page.evaluate(() => addCard('example').querySelector('ytd-rich-grid-media').insertAdjacentHTML('beforeend',
    '<a id="creator-source" href="/@Fixture">Fixture</a>'));
  const heading = page.locator('#example .ytms-discovery-channel-heading');
  await heading.waitFor();
  for (const display of ['none', 'block']) {
    await page.locator('#creator-source').evaluate((link, value) => { link.style.display = value; }, display);
    await settle(page);
    assert.equal(await heading.count(), display === 'none' ? 0 : 1);
  }
});

test('a departing Home badge stays hidden until navigation finishes or the page suspends', async t => {
  const page = await open(t, {hideThumbnailBadges:true});
  await page.evaluate(() => {
    const card = addCard('outgoing');
    const badge = document.createElement('span');
    badge.className = 'ytThumbnailOverlayBadgeViewModelHost';
    badge.textContent = '4K';
    card.append(badge);
  });
  await settle(page);
  const badge = page.locator('#outgoing .ytThumbnailOverlayBadgeViewModelHost');
  assert.equal(await badge.isVisible(), false);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', '/watch?v=aaaaaaaaaaa');
    window.dispatchEvent(new Event('yt-page-data-updated'));
  });
  await settle(page);
  assert.equal(await badge.isVisible(), false);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(await badge.getAttribute('data-ytms-discovery-badge-hidden'), null);
});

test('Search episode panels follow late offers, free alternatives, recycling and disposal', async t => {
  const page = await open(t, {hidePaidSearchEpisodes:true}, '/results?search_query=fixture');
  await page.evaluate(() => {
    const search = document.createElement('ytd-search');
    search.innerHTML = '<ytd-universal-watch-card-renderer id="tv"><ytd-watch-card-rich-header-renderer><span id="watch-card-subtitle">4 seasons · 28 episodes</span></ytd-watch-card-rich-header-renderer>' +
      '<yt-button-view-model><a href="/offer" aria-label="Rent"></a></yt-button-view-model>' +
      '<button hidden>Watch free</button></ytd-universal-watch-card-renderer>';
    document.querySelector('ytd-app').append(search);
  });
  const panel = page.locator('#tv');
  await settle(page);
  assert.equal(await panel.isVisible(), false);
  await panel.locator('button').evaluate(el => el.hidden = false);
  await settle(page);
  assert.equal(await panel.isVisible(), true);
  await panel.locator('button').evaluate(el => el.remove());
  await settle(page);
  assert.equal(await panel.isVisible(), false);
  await panel.locator('a').evaluate(el => el.setAttribute('aria-label','Play'));
  await settle(page);
  assert.equal(await panel.isVisible(), true);
  await panel.locator('a').evaluate(el => el.setAttribute('aria-label','Buy'));
  await settle(page);
  assert.equal(await panel.isVisible(), false);
  await page.evaluate(() => window.disposeDiscovery());
  assert.equal(await panel.isVisible(), true);
  assert.equal(await panel.getAttribute('data-ytms-discovery-reason'), null);
});
