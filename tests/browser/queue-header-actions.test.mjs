// Language: en-GB. Isolated native-binding, combined-menu and layout contracts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { installQueueHeaderActions } from '../../sources/queue-header-actions.mjs';
import { installQueueCollapse } from '../../sources/queue-collapse.mjs';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';
const suite=readFileSync(new URL('../../youtube-master-suite.user.js',import.meta.url),'utf8');
const manifest=JSON.parse(readFileSync(new URL('../../release-manifest.json',import.meta.url),'utf8'));
let browser;before(async()=>{browser=await launchFixtureBrowser();});after(()=>browser?.close());
async function settle(page){await page.evaluate(async()=>{for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});}
async function open(t,{compiled=false,mode='',list='TLPQfixture',enabled=true,theme='dark',viewport={width:1000,height:700}}={}){
  const context=await browser.newContext({serviceWorkers:'block',viewport});t.after(()=>context.close());
  const html=`<!doctype html><html lang="en-GB" ${theme==='dark'?'dark':''}><meta charset="utf-8"><style>
  body{margin:8px;background:${theme==='dark'?'#0f0f0f':'#fff'};color:${theme==='dark'?'#f1f1f1':'#0f0f0f'};font:14px Arial;--yt-spec-menu-background:${theme==='dark'?'#282828':'#fff'};--yt-spec-text-primary:${theme==='dark'?'#f1f1f1':'#0f0f0f'}}
  ytd-app,ytd-miniplayer,ytd-watch-flexy,ytd-playlist-panel-renderer{display:block}.header{width:360px;max-width:100%;padding:8px;box-sizing:border-box}.heading{display:flex;justify-content:space-between;align-items:center}h3{font-size:18px;margin:0}button{min-width:24px;min-height:24px}#close-button{display:inline-flex;width:32px;height:32px}#close-button button{width:32px;height:32px}#close-button svg{width:20px;height:20px}.toolbar{display:flex;justify-content:space-between}#overflow-menu-top-row{display:none}
  yt-icon-button#button,yt-button-shape#button-shape{display:inline-flex;height:32px}tp-yt-paper-item{display:flex;flex-direction:column;min-height:48px;padding:0 16px;color:#000}yt-formatted-string{display:block;color:var(--yt-spec-text-primary)}ytd-playlist-panel-video-renderer{display:block}
  </style><ytd-app><ytd-miniplayer><ytd-playlist-panel-renderer><div id="container"><div class="header ytd-playlist-panel-renderer"><div class="heading"><h3>Queue</h3><yt-icon-button id="close-button"><button aria-label="Close queue"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor"/></svg></button></yt-icon-button></div><div>2 / 2</div><div class="toolbar">
  <div id="playlist-action-menu" class="ytd-playlist-panel-renderer"><ytd-menu-renderer id="save-source"><yt-icon-button id="button"><button>Native Save menu</button></yt-icon-button><yt-button-shape id="button-shape" style="display:none"><button>Retained Save menu</button></yt-button-shape></ytd-menu-renderer></div>
  <div id="overflow-menu" class="ytd-playlist-panel-renderer"><ytd-menu-renderer id="clear-source"><yt-icon-button id="button" style="display:none"><button>Retained Clear menu</button></yt-icon-button><yt-button-shape id="button-shape"><button>Native Clear menu</button></yt-button-shape></ytd-menu-renderer></div>
  <div id="overflow-menu-top-row" class="ytd-playlist-panel-renderer"></div></div></div><ytd-playlist-panel-video-renderer><button id="video-menu">Video menu</button></ytd-playlist-panel-video-renderer></div></ytd-playlist-panel-renderer></ytd-miniplayer><ytd-watch-flexy></ytd-watch-flexy><button id="outside">Outside</button></ytd-app></html>`;
  await context.route('**/*',route=>route.request().isNavigationRequest()?route.fulfill({contentType:'text/html; charset=utf-8',body:html}):route.abort());
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(6000);page.on('pageerror',error=>errors.push(error.message));t.after(()=>assert.deepEqual(errors,[]));
  await page.goto('https://www.youtube.com/');
  await page.evaluate(({mode,list})=>{
    window.f={calls:[],stamps:0,appRequests:[],headerClicks:0};
    if(mode==='missing-theme') {
      const style=document.createElement('style');
      style.textContent='body{--yt-spec-menu-background:initial!important;--yt-spec-text-primary:initial!important}tp-yt-paper-item{border:2px solid black;box-shadow:0 0 0 2px black;--yt-spec-text-primary:#eee}';
      document.head.append(style);
    }
    if(mode==='compact-header') {
      const header=document.querySelector('.header'),heading=document.querySelector('.heading');
      heading.insertBefore(document.querySelector('#overflow-menu'),document.querySelector('#close-button'));
      header.style.height='58px';header.style.paddingBottom='2px';
      document.querySelector('h3').style.color='rgb(241, 241, 241)';
      const style=document.createElement('style');style.textContent='.ytms-queue-more{color:#000!important}.ytms-queue-more svg path{fill:#000}';document.head.append(style);
    }
    if(mode==='watch-collapse') {
      const panel=document.querySelector('ytd-playlist-panel-renderer'),container=panel.querySelector('#container');
      const list=document.createElement('div');list.id='items';list.className='playlist-items';
      list.append(container.querySelector('ytd-playlist-panel-video-renderer'));container.append(list);
      const heading=panel.querySelector('.heading');
      heading.insertBefore(panel.querySelector('#overflow-menu'),panel.querySelector('#close-button'));
      document.querySelector('ytd-watch-flexy').append(panel);
      history.replaceState(null,'','/watch?v=aaaaaaaaaaa');
    }
    f.panel=document.querySelector('ytd-playlist-panel-renderer');f.panel.data={playlistId:list,contents:[{playlistPanelVideoRenderer:{videoId:'aaaaaaaaaaa'}},{playlistPanelVideoRenderer:{videoId:'bbbbbbbbbbb'}}]};
    document.querySelector('ytd-app').addEventListener('fixture-service',event=>f.appRequests.push(event.detail));
    document.querySelector('.header').addEventListener('click',()=>f.headerClicks++);
    for(const [id,label,icon]of [['save-source','Save','BOOKMARK_BORDER'],['clear-source','Clear',null]]){
      const item={text:{simpleText:label},serviceEndpoint:{fixtureCommand:{action:label.toLowerCase(),token:'original'}}};if(icon)item.icon={iconType:icon};
      document.getElementById(id).data=mode==='flexible'?{topLevelButtons:[],flexibleItems:[{menuFlexibleItemRenderer:{menuItem:{menuServiceItemRenderer:item},topLevelButton:{buttonRenderer:{}}}}]}:{items:[{menuServiceItemRenderer:item}]};
    }
    f.item=key=>{const data=document.getElementById(key+'-source').data;return data.items?.[0]?.menuServiceItemRenderer||data.items?.[0]?.menuNavigationItemRenderer||data.flexibleItems[0].menuFlexibleItemRenderer.menuItem.menuServiceItemRenderer;};
    if(mode==='navigation-clear'){const item=f.item('clear');item.navigationEndpoint=item.serviceEndpoint;delete item.serviceEndpoint;document.getElementById('clear-source').data={items:[{menuNavigationItemRenderer:item}]};}
    if(mode==='unknown')f.item('clear').text.simpleText='Other';
    if(mode==='mixed')document.getElementById('clear-source').data.flexibleItems=[{}];
    if(mode==='conflict')f.panel.componentProps={data:()=>({playlistId:'TLPQother',contents:[{}]})};
    if(mode==='no-service')delete f.item('clear').serviceEndpoint;
    if(mode==='responsive'||mode==='ambiguous'){
      const copy=document.getElementById('clear-source').cloneNode(true);copy.id='alternate-source';copy.data=structuredClone(document.getElementById('clear-source').data);
      if(mode==='ambiguous')copy.data.items[0].menuServiceItemRenderer.serviceEndpoint.fixtureCommand.token='different';
      document.getElementById('overflow-menu-top-row').append(copy);
    }
    if(mode==='fallback')Object.defineProperty(HTMLElement.prototype,'showPopover',{configurable:true,value:undefined});
    if(mode==='popover-failure')Object.defineProperty(HTMLElement.prototype,'showPopover',{configurable:true,value(){throw Error('Unsupported popover');}});
    window.defineNative=()=>{
      for(const tag of ['ytd-menu-service-item-renderer','ytd-menu-navigation-item-renderer'])customElements.define(tag,class extends HTMLElement{
        set data(value){f.stamps++;if(mode==='rejected')return;this._data=value;if(mode==='delayed')return;
          const paper=document.createElement('tp-yt-paper-item'),icon=document.createElement('yt-icon'),text=document.createElement('yt-formatted-string');
          text.textContent=value.text.simpleText;paper.setAttribute('role','menuitem');paper.append(icon,text);this.replaceChildren(paper);
          paper.addEventListener('click',()=>{const action=(this.data.serviceEndpoint||this.data.navigationEndpoint).fixtureCommand;f.calls.push({...action});this.dispatchEvent(new CustomEvent('fixture-service',{bubbles:true,detail:action.action}));if(mode==='save-dialog'&&action.action==='save'){const dialog=document.createElement('dialog'),input=document.createElement('input');input.setAttribute('aria-label','Native playlist name');dialog.append(input);document.body.append(dialog);dialog.showModal();input.focus();}});
        }get data(){return this._data;}
      });
    };if(mode!=='unregistered')defineNative();
    f.closeBefore=document.getElementById('close-button').getBoundingClientRect().toJSON();
    if(mode==='floating-header') {
      // The floating title and chevron are outside the playlist panel. The
      // panel header contains only the native queue-action slots in this layout.
      const mini=document.querySelector('ytd-miniplayer');
      mini.className='ytdMiniplayerComponentHost ytdMiniplayerComponentVisible';
      const content=document.createElement('div');content.className='ytdMiniplayerComponentContent';
      const draggable=document.createElement('yt-draggable');draggable.className='ytdMiniplayerComponentDraggable';
      const bar=document.createElement('ytd-miniplayer-info-bar');
      bar.className='ytdMiniplayerInfoBarHost ytdMiniplayerInfoBarHasPlaylistData';
      bar.innerHTML='<div class="ytdMiniplayerInfoBarContent"><h1 class="ytdMiniplayerInfoBarTitle">Fixture video</h1><div class="ytdMiniplayerInfoBarSubtitle"><h1>Queue</h1><div class="ytdMiniplayerInfoBarPlaylistIndex"><span>·</span><span>1 / 2</span></div></div></div><div class="ytdMiniplayerInfoBarExpand"><button aria-label="Toggle queue" aria-expanded="true">⌄</button></div>';
      draggable.append(bar);content.append(draggable,f.panel);mini.append(content);
      f.panel.setAttribute('within-miniplayer','');f.panel.className='ytdMiniplayerComponentPlaylistPanel';
      const header=f.panel.querySelector('.header'),slots=header.querySelector('.toolbar');
      function lane(parent,id){
        const node=document.createElement('div');node.id=id;node.className='ytd-playlist-panel-renderer';parent.append(node);return node;
      }
      const headerContent=lane(header,'header-contents');
      const topRow=lane(headerContent,'header-top-row');
      lane(topRow,'header-description').hidden=true;
      lane(topRow,'end-actions-in-header').append(slots.querySelector('#overflow-menu-top-row'));
      const actions=lane(headerContent,'playlist-actions');
      lane(actions,'start-actions').append(slots.querySelector('#playlist-action-menu'));
      lane(actions,'end-actions').append(slots.querySelector('#overflow-menu'));
      header.replaceChildren(headerContent);
      const style=document.createElement('style');
      style.textContent=`
        body{--yt-spec-text-primary:initial;--yt-spec-menu-background:initial;color:#0f0f0f}
        html[dark] body{color:#f1f1f1}
        .ytdMiniplayerComponentHost{width:400px;max-width:100%}
        .ytdMiniplayerComponentDraggable{display:block}
        .ytdMiniplayerInfoBarHost{display:flex;align-items:center;height:76px}
        .ytdMiniplayerInfoBarContent{flex:1;min-width:0;overflow:hidden}
        .ytdMiniplayerInfoBarContent h1{margin:0;font-size:14px}
        .ytdMiniplayerInfoBarSubtitle,.ytdMiniplayerInfoBarExpand{display:flex;align-items:center}
        .ytdMiniplayerInfoBarExpand{padding-right:16px}
        .ytdMiniplayerInfoBarExpand button{width:32px;height:32px}
        .ytdMiniplayerComponentPlaylistPanel .header{width:auto;min-height:32px;padding:0;color:black}
        #playlist-actions{display:flex;justify-content:space-between}
        .ytdMiniplayerComponentHost [hidden]{display:none!important}
      `;document.head.append(style);
      const toggle=bar.querySelector('button');
      f.toggles=0;f.dragPresses=0;
      const toggleQueue=()=>{f.toggles++;f.panel.hidden=!f.panel.hidden;toggle.setAttribute('aria-expanded',String(!f.panel.hidden));};
      bar.addEventListener('click',toggleQueue);
      toggle.addEventListener('click',event=>{event.stopPropagation();toggleQueue();});
      draggable.addEventListener('mousedown',()=>f.dragPresses++);
    }
  },{mode,list});
  if(compiled){await page.evaluate(enabled=>localStorage.setItem('yt-master-suite.settings.v1',JSON.stringify({version:1,values:{queueHeaderActions:enabled,hideMiniplayerQueueMenu:false,theatreMode:false,miniplayerEnabled:false}})),enabled);await page.addScriptTag({content:suite});await waitForSuiteHealth(page,manifest.registeredModules,{requireReady:true});}
  else await page.evaluate(({factory,collapse,enabled,mode})=>{window.disposeQueue=(0,eval)('('+factory+')')({document,window,preferences:{queueHeaderActions:enabled}});if(mode==='watch-collapse')window.disposeCollapse=(0,eval)('('+collapse+')')({document,window});},{factory:installQueueHeaderActions.toString(),collapse:installQueueCollapse.toString(),enabled,mode});
  await settle(page);return page;
}
const more=page=>page.getByRole('button',{name:'Queue actions',exact:true});
const action=(page,name)=>page.getByRole('menuitem',{name:name+' queue',exact:true});
for(const compiled of [false,true])test(`the Watch queue menu remains usable while collapsed (${compiled?'Suite':'source'})`,async t=>{
  const page=await open(t,{mode:'watch-collapse',compiled});
  await page.getByRole('button',{name:'Collapse queue',exact:true}).click();
  assert.equal(await page.locator('.playlist-items').isVisible(),false);
  await more(page).click();await action(page,'Save').click();
  assert.deepEqual(await page.evaluate(()=>f.calls.map(call=>call.action)),['save']);
  await page.getByRole('button',{name:'Expand queue',exact:true}).click();
  assert.equal(await page.locator('.playlist-items').isVisible(),true);
  await more(page).click();await action(page,'Clear').click();
  assert.deepEqual(await page.evaluate(()=>f.calls.map(call=>call.action)),['save','clear']);
});
for(const [theme,compiled] of [['dark',false],['light',false],['dark',true]])test(`floating queue actions share the native info bar and release its toolbar row (${theme}, ${compiled?'Suite':'source'})`,async t=>{
  const page=await open(t,{mode:'floating-header',theme,compiled});
  const readLayout=()=>more(page).evaluate(button=>{
    const bar=document.querySelector('ytd-miniplayer-info-bar'),toggle=bar.querySelector('.ytdMiniplayerInfoBarExpand button');
    const bounds=button.getBoundingClientRect(),chevron=toggle.getBoundingClientRect();
    const row=f.panel.querySelector('ytd-playlist-panel-video-renderer').getBoundingClientRect();
    return {
      aligned:Math.abs((bounds.top+bounds.bottom-chevron.top-chevron.bottom)/2)<2 && bounds.right<=chevron.left+1,
      touchesBar:Math.abs(row.top-bar.getBoundingClientRect().bottom)<2,
      fill:getComputedStyle(button.querySelector('path')).fill,
      nested:Boolean(button.parentElement.closest('button,[role="button"]')),
    };
  });
  assert.deepEqual(await readLayout(),{aligned:true,touchesBar:true,fill:theme==='dark'?'rgb(241, 241, 241)':'rgb(15, 15, 15)',nested:false});
  await page.evaluate(()=>document.documentElement.toggleAttribute('dark'));await settle(page);
  assert.equal((await readLayout()).fill,theme==='dark'?'rgb(15, 15, 15)':'rgb(241, 241, 241)');
  for(const name of ['Save','Clear']){
    await more(page).click();await action(page,name).click();await settle(page);
  }
  assert.deepEqual(await page.evaluate(()=>[f.calls.map(call=>call.action),f.toggles,f.dragPresses]),[['save','clear'],0,0]);
  await more(page).click();
  const toggle=page.getByRole('button',{name:'Toggle queue'});
  await toggle.click();await settle(page);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await more(page).isVisible(),false);
  assert.equal(await action(page,'Clear').isVisible(),false);
  await toggle.click();await settle(page);assert.equal(await more(page).isVisible(),true);
  // The native state can change independently of a pointer-down outside the open menu.
  await more(page).click();
  await toggle.evaluate(node=>node.setAttribute('aria-expanded','false'));await settle(page);
  assert.equal(await action(page,'Clear').isVisible(),false);
  await toggle.evaluate(node=>node.setAttribute('aria-expanded','true'));await settle(page);
  assert.equal(await more(page).getAttribute('aria-expanded'),'false');
  await page.evaluate(()=>{f.panel.removeAttribute('within-miniplayer');document.querySelector('ytd-watch-flexy').append(f.panel);});
  await settle(page);
  assert.equal(await more(page).count(),1);
  assert.equal(await more(page).evaluate(node=>f.panel.contains(node)),true);
  assert.equal(await page.locator('ytd-miniplayer [aria-label="Queue actions"]').count(),0);
  await more(page).click();await action(page,'Save').click();
  assert.deepEqual(await page.evaluate(()=>f.calls.map(call=>call.action)),['save','clear','save']);
});
test('a late independent header action remains reachable beside the floating queue',async t=>{
  const page=await open(t,{mode:'floating-header'});
  await page.evaluate(()=>{
    const button=document.createElement('button');button.textContent='Extra playlist option';
    button.onclick=()=>f.extraCalls=(f.extraCalls||0)+1;
    document.getElementById('end-actions').append(button);
  });
  await settle(page);
  const extra=page.getByRole('button',{name:'Extra playlist option'});
  await extra.click();assert.equal(await page.evaluate(()=>f.extraCalls),1);
  await extra.evaluate(node=>node.remove());await settle(page);
  assert.equal(await page.locator('.header').evaluate(node=>node.getBoundingClientRect().height),0);
  await page.evaluate(()=>disposeQueue());
  assert.equal(await page.locator('#clear-source').isVisible(),true);
  assert.equal(await page.locator('#save-source').isVisible(),true);
  assert.equal(await more(page).count(),0);
});
test('native queue controls return while a replacement row is restamping',async t=>{
  const page=await open(t);await more(page).click();await page.evaluate(()=>document.querySelector('[data-ytms-queue-menu-action="save"] yt-formatted-string').textContent='');await settle(page);
  assert.equal(await more(page).isVisible(),false);assert.equal(await page.locator('#save-source').isVisible(),true);assert.equal(await page.locator('#clear-source').isVisible(),true);
  assert.equal(await page.getByRole('menu',{name:'Queue actions'}).count(),0);
  await page.evaluate(()=>document.querySelector('[data-ytms-queue-menu-action="save"] yt-formatted-string').textContent='Save');await settle(page);
  assert.equal(await more(page).isVisible(),true);assert.equal(await page.locator('#save-source').isVisible(),false);
});
test('trigger updates colour when YouTube theme changes',async t=>{
  const page=await open(t);await page.evaluate(()=>{document.querySelector('h3').style.color='rgb(241, 241, 241)';dispatchEvent(new Event('yt-page-data-updated'));});await settle(page);
  await page.evaluate(()=>{document.querySelector('h3').style.color='rgb(15, 15, 15)';document.documentElement.removeAttribute('dark');});await settle(page);
  assert.equal(await more(page).evaluate(node=>getComputedStyle(node).color),'rgb(15, 15, 15)');
});
for(const compiled of [false,true])test(`compact native header keeps count breathing room and title-coloured dots without cumulative growth (${compiled?'Suite':'source'})`,async t=>{
  const page=await open(t,{mode:'compact-header',compiled});
  const read=()=>page.evaluate(()=>{
    const header=document.querySelector('.header'),count=header.querySelector(':scope > div:not([class])'),button=document.querySelector('.ytms-queue-more');
    const range=document.createRange();range.selectNodeContents(count);
    return {gap:header.getBoundingClientRect().bottom-range.getBoundingClientRect().bottom,height:header.getBoundingClientRect().height,colour:getComputedStyle(button).color,fill:getComputedStyle(button.querySelector('path')).fill};
  });
  const first=await read();assert.ok(first.gap>=15.5,JSON.stringify(first));assert.equal(first.colour,'rgb(241, 241, 241)');assert.equal(first.fill,first.colour);
  for(let i=0;i<4;i++){await page.evaluate(()=>{dispatchEvent(new Event('resize'));dispatchEvent(new Event('yt-page-data-updated'));});await settle(page);}
  assert.deepEqual(await read(),first);
  await page.evaluate(()=>{document.querySelector('.header > div:not([class])').textContent='4 / 4';});await settle(page);
  assert.ok((await read()).gap>=15.5);
  if(!compiled){await page.evaluate(()=>disposeQueue());
    assert.deepEqual(await page.locator('.header').evaluate(node=>({padding:node.style.paddingBottom,minHeight:node.style.minHeight,height:node.style.height})),{padding:'2px',minHeight:'',height:'58px'});}
});
for(const compiled of [false,true])for(const mode of ['','flexible','fallback','popover-failure','navigation-clear'])test(`one dropdown, original commands and equal icons (${compiled?'Suite':'source'}, ${mode||'direct'})`,async t=>{
  const page=await open(t,{compiled,mode});assert.equal(await more(page).count(),1);assert.equal(await page.locator('#save-source').isVisible(),false);assert.equal(await page.locator('#clear-source').isVisible(),false);assert.equal(await page.locator('#video-menu').isVisible(),true);
  assert.equal(await page.locator('[data-ytms-queue-action-content]').count(),0,'No Save pill');
  await more(page).click();assert.equal(await action(page,'Save').isVisible(),true);assert.equal(await action(page,'Clear').isVisible(),true);
  assert.equal(await page.locator('[data-ytms-queue-menu-content] svg').count(),2);
  for(const row of await page.locator('[data-ytms-queue-menu-action]').all())assert.equal(await row.evaluate(node=>getComputedStyle(node.querySelector('svg')).width),'24px');
  assert.equal(await action(page,'Clear').evaluate(node=>node.data===f.item('clear')),true);
  await action(page,'Save').click();await settle(page);assert.equal(await more(page).getAttribute('aria-expanded'),'false');
  await more(page).click();await action(page,'Clear').press('Enter');
  assert.deepEqual(await page.evaluate(()=>f.calls.map(call=>call.action)),['save','clear']);assert.deepEqual(await page.evaluate(()=>f.appRequests),['save','clear']);assert.equal(await page.evaluate(()=>f.headerClicks),0);
});
for(const mode of ['unknown','mixed','conflict','no-service','ambiguous','unregistered','rejected'])test(`unsupported/ambiguous sources keep native controls without retries: ${mode}`,async t=>{
  const page=await open(t,{mode});assert.equal(await more(page).count(),0);assert.equal(await page.locator('#save-source').isVisible(),true);assert.equal(await page.locator('#clear-source').isVisible(),true);
  const count=await page.evaluate(()=>f.stamps);await settle(page);assert.equal(await page.evaluate(()=>f.stamps),count);
});
for(const list of ['PLsaved','',null])test(`saved/unknown lists are unchanged: ${list}`,async t=>{const page=await open(t,{list});assert.equal(await more(page).count(),0);});
test('disabled preference preserves both native overflow menus',async t=>{const page=await open(t,{enabled:false});assert.equal(await more(page).count(),0);assert.equal(await page.locator('#save-source').isVisible(),true);});
for (const compiled of [false, true]) test(`holding the menu activation key does not choose its first action (${compiled ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { compiled });
  for (const key of ['Enter', 'Space']) {
    await more(page).focus();
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await page.keyboard.up(key);
    assert.deepEqual(await page.evaluate(() => f.calls), []);
    assert.equal(await action(page, 'Save').evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('Escape');
  }
});

for (const [mode,compiled] of [['',false],['',true],['fallback',false]]) test(`scrolling a watch queue away dismisses its open menu (${mode || 'popover'}, ${compiled ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { mode, compiled });
  await page.evaluate(() => {
    const watch = document.querySelector('ytd-watch-flexy');
    watch.append(f.panel);
    watch.style.cssText = 'display:block;height:320px;overflow:auto';
    f.panel.style.cssText = 'margin-top:40px;margin-bottom:900px';
  });
  await settle(page);
  await more(page).click();
  await page.evaluate(() => { document.querySelector('ytd-watch-flexy').scrollTop = 240; });
  await settle(page);
  assert.equal(await more(page).getAttribute('aria-expanded'), 'false');
  assert.equal(await action(page, 'Clear').count(), 0);
  assert.deepEqual(await page.evaluate(() => f.calls), []);
});

test('scrolling behind a fixed floating queue leaves its actions at the trigger', async t => {
  const page = await open(t, { mode: 'floating-header' });
  await page.evaluate(() => {
    document.body.style.height = '300vh';
    document.querySelector('ytd-miniplayer').style.cssText =
      'position:fixed;bottom:16px;right:16px;width:400px';
  });
  await more(page).click();
  const before = await more(page).boundingBox();
  await page.evaluate(() => scrollTo(0, 240));
  await settle(page);
  assert.equal(await page.evaluate(() => scrollY), 240);
  assert.deepEqual(await more(page).boundingBox(), before);
  assert.equal(await more(page).getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await page.evaluate(() => f.calls), []);
});

test('Arrow navigation, Escape and outside dismissal never execute commands',async t=>{
  const page=await open(t);await more(page).focus();await more(page).press('ArrowDown');assert.equal(await action(page,'Save').evaluate(node=>node===document.activeElement),true);
  await action(page,'Save').press('ArrowDown');assert.equal(await action(page,'Clear').evaluate(node=>node===document.activeElement),true);
  await action(page,'Clear').press('Escape');assert.equal(await more(page).evaluate(node=>node===document.activeElement),true);assert.equal(await more(page).getAttribute('aria-expanded'),'false');
  await more(page).click();await page.locator('#outside').click();assert.equal(await more(page).getAttribute('aria-expanded'),'false');assert.deepEqual(await page.evaluate(()=>f.calls),[]);
  await more(page).click();await action(page,'Save').press('Tab');assert.equal(await more(page).getAttribute('aria-expanded'),'false');
});
test('menu keys are captured before player shortcuts while outside keys are preserved',async t=>{
  const page=await open(t);await page.evaluate(()=>{f.playerKeys=[];f.playerReleases=[];document.addEventListener('keydown',event=>{if([' ','ArrowDown'].includes(event.key))f.playerKeys.push(event.key);},true);document.addEventListener('keyup',event=>{if([' ','ArrowDown'].includes(event.key))f.playerReleases.push(event.key);},true);});
  await more(page).focus();await more(page).press('ArrowDown');await action(page,'Save').press(' ');
  assert.deepEqual(await page.evaluate(()=>f.playerKeys),[]);assert.deepEqual(await page.evaluate(()=>f.calls.map(call=>call.action)),['save']);
  assert.deepEqual(await page.evaluate(()=>f.playerReleases),[]);
  await page.locator('#outside').press(' ');assert.deepEqual(await page.evaluate(()=>f.playerKeys),[' ']);
});
test('a page-data update during click-time proof cancels a now-closed menu action',async t=>{
  const page=await open(t);await more(page).click();await page.evaluate(()=>{const menu=document.getElementById('clear-source'),data=menu.data;let fired=false;Object.defineProperty(menu,'data',{get(){if(!fired){fired=true;dispatchEvent(new Event('yt-page-data-updated'));}return data;}});document.querySelector('[data-ytms-queue-menu-action="clear"] tp-yt-paper-item').click();});
  assert.deepEqual(await page.evaluate(()=>f.calls),[]);assert.equal(await more(page).getAttribute('aria-expanded'),'false');
});
test('stale Clear binding cannot execute from an already open popup',async t=>{
  const page=await open(t);await more(page).click();await page.evaluate(()=>{f.item('clear').serviceEndpoint.fixtureCommand.token='rebound';document.querySelector('[data-ytms-queue-menu-action="clear"] tp-yt-paper-item').click();});
  assert.deepEqual(await page.evaluate(()=>f.calls),[]);await settle(page);await more(page).click();await action(page,'Clear').click();assert.deepEqual(await page.evaluate(()=>f.calls),[{action:'clear',token:'rebound'}]);
});
test('pagehide inside a native binding read cancels the pending command',async t=>{
  const page=await open(t);await more(page).click();await page.evaluate(()=>{const menu=document.getElementById('clear-source'),data=menu.data;Object.defineProperty(menu,'data',{get(){dispatchEvent(new Event('pagehide'));return data;}});document.querySelector('[data-ytms-queue-menu-action="clear"] tp-yt-paper-item').click();});
  assert.deepEqual(await page.evaluate(()=>f.calls),[]);assert.equal(await more(page).count(),0);
});
test('Watch/miniplayer moves, page suspension and disposal restore native controls',async t=>{
  const page=await open(t);await more(page).click();await page.evaluate(()=>document.querySelector('ytd-watch-flexy').append(f.panel));await settle(page);assert.equal(await more(page).count(),1);
  await page.evaluate(()=>{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('yt-page-data-updated'));dispatchEvent(new Event('yt-navigate-finish'));});await settle(page);assert.equal(await more(page).count(),0);
  await page.evaluate(()=>dispatchEvent(new Event('pageshow')));await settle(page);assert.equal(await more(page).count(),1);
  await page.evaluate(()=>disposeQueue());assert.equal(await more(page).count(),0);assert.equal(await page.locator('#clear-source').isVisible(),true);assert.equal(await page.locator('#save-source').isVisible(),true);
});
for (const compiled of [false, true]) test(`a late initial pageshow cannot reopen queue actions during navigation (${compiled ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { compiled });
  await more(page).click();
  await page.evaluate(() => {
    dispatchEvent(new Event('yt-navigate-start'));
    dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
  });
  await settle(page);
  assert.equal(await more(page).count(), 0);
  assert.deepEqual(await page.evaluate(() => f.calls), []);
  await page.evaluate(() => dispatchEvent(new Event('yt-navigate-finish')));
  await more(page).click();
  await action(page, 'Clear').click();
  assert.deepEqual(await page.evaluate(() => f.calls.map(item => item.action)), ['clear']);
});
test('late native registration and delayed rendering preserve the original controls',async t=>{
  const page=await open(t,{mode:'unregistered'});await page.evaluate(()=>defineNative());await settle(page);assert.equal(await more(page).count(),1);
});
test('a delayed native label never exposes a half-built replacement',async t=>{
  const page=await open(t,{mode:'delayed'});assert.equal(await more(page).isVisible(),false);assert.equal(await page.locator('#clear-source').isVisible(),true);
  await page.evaluate(()=>{for(const row of document.querySelectorAll('[data-ytms-queue-menu-action]'))row.textContent=row.data.text.simpleText;});await settle(page);assert.equal(await more(page).isVisible(),true);
});
test('responsive duplicate native renderers retain exactly one visible dropdown',async t=>{
  const page=await open(t,{mode:'responsive'});await settle(page);assert.equal(await more(page).count(),1);
  await page.evaluate(()=>{document.getElementById('overflow-menu').style.display='none';document.getElementById('overflow-menu-top-row').style.display='block';dispatchEvent(new Event('resize'));});await settle(page);
  assert.equal(await more(page).isVisible(),true);assert.equal(await more(page).evaluate(node=>node.closest('#overflow-menu-top-row')!==null),true);
});
test('native header restamping repairs its removed replacement',async t=>{
  const page=await open(t);await page.evaluate(()=>document.querySelector('[data-ytms-queue-menu-wrap]').remove());await settle(page);
  assert.equal(await more(page).count(),1);assert.equal(await more(page).isVisible(),true);
});
test('reparenting the original overflow moves the combined trigger into its new slot',async t=>{
  const page=await open(t);await page.evaluate(()=>{const slot=document.getElementById('overflow-menu-top-row');slot.style.display='block';slot.append(document.getElementById('clear-source'));});await settle(page);
  assert.equal(await more(page).count(),1);assert.equal(await more(page).evaluate(node=>node.closest('#overflow-menu-top-row')!==null),true);
});
test('an opacity-hidden retained queue cannot execute an open Clear action',async t=>{
  const page=await open(t);await more(page).click();await page.evaluate(()=>{f.panel.style.opacity='0';document.querySelector('[data-ytms-queue-menu-action="clear"] tp-yt-paper-item').click();});
  assert.deepEqual(await page.evaluate(()=>f.calls),[]);assert.equal(await more(page).getAttribute('aria-expanded'),'false');
});
test('queue content churn does not scan the header',async t=>{
  const page=await open(t);const scans=await page.evaluate(async()=>{const query=document.querySelectorAll;let n=0;document.querySelectorAll=function(...args){n++;return query.apply(this,args)};for(let i=0;i<10;i++){document.querySelector('ytd-playlist-panel-video-renderer').append(document.createTextNode('row'));await new Promise(requestAnimationFrame)}document.querySelectorAll=query;return n;});assert.equal(scans,0);
});
test('closing the combined popup does not steal focus from the native Save dialog',async t=>{
  const page=await open(t,{mode:'save-dialog',compiled:true});await more(page).click();await action(page,'Save').click();await settle(page);
  const input=page.getByRole('textbox',{name:'Native playlist name'});assert.equal(await input.isVisible(),true);assert.equal(await input.evaluate(node=>node===document.activeElement),true);
});
test('the shifted X keeps its native click handler and never invokes Clear',async t=>{
  const page=await open(t);await page.evaluate(()=>{f.closes=0;document.querySelector('#close-button button').addEventListener('click',()=>f.closes++);});
  await more(page).click();await page.getByRole('button',{name:'Close queue',exact:true}).click();assert.equal(await page.evaluate(()=>f.closes),1);assert.deepEqual(await page.evaluate(()=>f.calls),[]);
});
for(const theme of ['dark','light'])test(`theme, icon order, popup bounds and close hit target (${theme})`,async t=>{
  const page=await open(t,{theme,viewport:{width:400,height:350}});const close=await page.locator('#close-button').boundingBox(),before=await page.evaluate(()=>f.closeBefore);
  assert.equal(close.height,before.height);assert.equal(close.width,before.width);assert.equal(close.y,before.y-4);
  if(theme==='dark')await page.evaluate(()=>{f.panel.style.cssText='position:fixed;bottom:0;right:0;width:360px';});
  await more(page).click();const box=await page.getByRole('menu',{name:'Queue actions',exact:true}).boundingBox();assert.ok(box.x>=0&&box.x+box.width<=400&&box.y>=0&&box.y+box.height<=350);
  const paint=await action(page,'Clear').evaluate(node=>{const svg=node.querySelector('svg'),label=node.querySelector('[data-ytms-queue-menu-content] span');return{icon:svg.getBoundingClientRect().right,text:label.getBoundingClientRect().left,fill:getComputedStyle(svg).fill,font:getComputedStyle(label).fontFamily};});
  assert.ok(paint.icon<paint.text);assert.equal(paint.fill,theme==='dark'?'rgb(241, 241, 241)':'rgb(15, 15, 15)');assert.match(paint.font,/Arial/);
});
for(const compiled of [false,true])test(`two queue actions use a compact menu without shrinking targets (${compiled?'Suite':'source'})`,async t=>{
  const page=await open(t,{compiled,viewport:{width:400,height:350}});await more(page).click();
  const geometry=await page.getByRole('menu',{name:'Queue actions',exact:true}).evaluate(menu=>{
    const box=menu.getBoundingClientRect(),rows=[...menu.querySelectorAll('[data-ytms-queue-menu-action]')];
    const clear=rows.find(row=>row.getAttribute('data-ytms-queue-menu-action')==='clear');
    const icon=clear.querySelector('svg').getBoundingClientRect(),label=clear.querySelector('[data-ytms-queue-menu-content] span').getBoundingClientRect();
    return {width:box.width,rightWhitespace:box.right-label.right,rowHeights:rows.map(row=>row.getBoundingClientRect().height),iconWidths:rows.map(row=>row.querySelector('svg').getBoundingClientRect().width),gap:label.left-icon.right};
  });
  assert.ok(geometry.width>=152&&geometry.width<=176,JSON.stringify(geometry));
  assert.ok(geometry.rightWhitespace>=12&&geometry.rightWhitespace<=48,JSON.stringify(geometry));
  assert.deepEqual(geometry.rowHeights,[36,36]);assert.deepEqual(geometry.iconWidths,[24,24]);assert.equal(geometry.gap,12);
  await action(page,'Save').click();await more(page).click();await action(page,'Clear').click();
  assert.deepEqual(await page.evaluate(()=>f.calls.map(call=>call.action)),['save','clear']);
});
for(const compiled of [false,true])for(const theme of ['dark','light'])test(`menu remains readable without native theme variables (${compiled?'Suite':'source'}, ${theme})`,async t=>{
  const page=await open(t,{compiled,theme,mode:'missing-theme'});
  await page.emulateMedia({colorScheme:theme==='dark'?'light':'dark'});
  await more(page).click();
  const paint=()=>page.getByRole('menu',{name:'Queue actions',exact:true}).evaluate(node=>({
    background:getComputedStyle(node).backgroundColor,
    rows:[...node.querySelectorAll('[data-ytms-queue-menu-action]')].map(row=>{
      const holder=row.querySelector('tp-yt-paper-item'),label=row.querySelector('[data-ytms-queue-menu-content] span'),path=row.querySelector('svg path');
      return {text:getComputedStyle(label).color,icon:getComputedStyle(path).fill,border:getComputedStyle(holder).borderTopWidth,shadow:getComputedStyle(holder).boxShadow};
    })
  }));
  const check=(value,dark)=>{assert.equal(value.background,dark?'rgb(40, 40, 40)':'rgb(255, 255, 255)');for(const row of value.rows){assert.equal(row.text,dark?'rgb(241, 241, 241)':'rgb(15, 15, 15)');assert.equal(row.icon,row.text);assert.equal(row.border,'0px');assert.equal(row.shadow,'none');}};
  check(await paint(),theme==='dark');
  await action(page,'Clear').hover();check(await paint(),theme==='dark');
  await page.evaluate(()=>document.documentElement.toggleAttribute('dark'));
  check(await paint(),theme!=='dark');
  await action(page,'Save').click();assert.deepEqual(await page.evaluate(()=>f.calls.map(value=>value.action)),['save']);
});

test('a cloned header exposes native actions until a single working menu can bind', async t => {
  const page = await open(t, { compiled: true });
  await page.evaluate(() => {
    f.old = f.panel;
    f.panel = f.old.cloneNode(true);
    f.panel.data = f.old.data;
    f.old.replaceWith(f.panel);
    dispatchEvent(new Event('yt-playlist-data-updated'));
  });
  await settle(page);
  assert.equal(await more(page).count(), 0);
  for (const id of ['save-source', 'clear-source']) assert.equal(await page.locator('#' + id).isVisible(), true);
  await page.evaluate(() => {
    for (const id of ['save-source', 'clear-source']) document.getElementById(id).data = f.old.querySelector('#' + id).data;
    dispatchEvent(new Event('yt-playlist-data-updated'));
  });
  await more(page).click();
  for (const label of ['Save', 'Clear']) assert.equal(await action(page, label).isVisible(), true);
});
