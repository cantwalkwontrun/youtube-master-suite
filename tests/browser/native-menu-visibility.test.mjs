// Language: en-GB. Visibility-only native overflow contracts; no real account or network.
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { installNativeMenuVisibility } from '../../sources/native-menu-visibility.mjs';
import { createMenuLayout } from '../../sources/menu-layout.mjs';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';
let browser; before(async()=>{browser=await launchFixtureBrowser();});after(async()=>{await browser?.close();});
async function open(t,{sheet=false,download=false,hype=true,layout=false,invalid=false,compiled=false}={}){
 const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',route=>route.request().isNavigationRequest()?route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en-GB"><style>ytd-app,ytd-popup-container,tp-yt-iron-dropdown,ytd-menu-popup-renderer,yt-sheet-view-model,yt-list-view-model,ytd-menu-service-item-renderer,ytd-menu-service-item-download-renderer,yt-list-item-view-model,yt-download-list-item-view-model{display:block}[hidden]{display:none!important}</style><body><ytd-app><ytd-popup-container><tp-yt-iron-dropdown></tp-yt-iron-dropdown></ytd-popup-container></ytd-app>'}):route.abort());
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));t.after(async()=>{try{assert.deepEqual(errors,[]);}finally{await context.close();}});await page.goto('https://www.youtube.com/watch?v=aaaaaaaaaaa');
 await page.evaluate(({sheet,download,hype,layout,invalid,installer,layouts})=>{
  window.f={calls:[],refits:0};const dropdown=document.querySelector('tp-yt-iron-dropdown');dropdown.refit=()=>f.refits++;
  const popup=document.createElement(sheet?'yt-sheet-view-model':'ytd-menu-popup-renderer');dropdown.append(popup);f.popup=popup;
  const defs=[['Save','BOOKMARK_BORDER'],['Hype','HYPE'],['Download','OFFLINE_DOWNLOAD'],['Report','FLAG'],['Other action','SOMETHING_NEW']];
  const items=defs.map(([title,icon])=>title==='Download' ? sheet?{downloadListItemViewModel:{}}:{menuServiceItemDownloadRenderer:{serviceEndpoint:{offlineVideoEndpoint:{}}}} : sheet?{listItemViewModel:{title:{content:title},leadingImage:{sources:[{clientResource:{imageName:icon}}]}}}:{menuServiceItemRenderer:{text:{simpleText:title},icon:{iconType:icon},serviceEndpoint:{}}});
  const data=sheet?{content:{listViewModel:{listItems:items}}}:{items};if(sheet)popup.componentProps={data:()=>data};else popup.data=data;
  const parent=sheet?document.createElement('yt-list-view-model'):popup;if(sheet)popup.append(parent);
  defs.forEach(([title],i)=>{
   const row=document.createElement(sheet?(title==='Download'?'yt-download-list-item-view-model':'yt-list-item-view-model'):(title==='Download'?'ytd-menu-service-item-download-renderer':'ytd-menu-service-item-renderer'));
   row.dataset.action=title;row.data=invalid?{}:(items[i].menuServiceItemRenderer||items[i].menuServiceItemDownloadRenderer);
   const button=document.createElement('button');button.textContent=title;button.addEventListener('click',()=>f.calls.push(title));row.append(button);parent.append(row);
  });
  const menuLayout=(0,eval)('('+layouts+')')();const preferences={menuShowDownload:download,menuShowHype:hype};
  if(layout){preferences.menuLayout=menuLayout.fromPreferences({menuShowDownload:true,menuShowHype:false});}
  f.dispose=(0,eval)('('+installer+')')({document,window,preferences,menuLayout});
 },{sheet,download,hype,layout,invalid,installer:installNativeMenuVisibility.toString(),layouts:createMenuLayout.toString()});
 if(compiled){
  await page.evaluate(({download,hype})=>{f.dispose();localStorage.setItem('yt-master-suite.settings.v1',JSON.stringify({version:1,values:{menuShowDownload:download,menuShowHype:hype,theatreMode:false,miniplayerEnabled:false}}));},{download,hype});
  await page.addScriptTag({content:readFileSync(new URL('../../youtube-master-suite.user.js',import.meta.url),'utf8')});
  const manifest=JSON.parse(readFileSync(new URL('../../release-manifest.json',import.meta.url),'utf8'));
  await waitForSuiteHealth(page,manifest.registeredModules,{requireReady:true,timeoutMs:10000});
 }
 await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});return page;
}
for(const sheet of [false,true])for(const download of [false,true])for(const hype of [false,true])test(`unbound native overflow obeys Download ${download} and Hype ${hype} (${sheet?'sheet':'legacy'})`,async t=>{
 const page=await open(t,{sheet,download,hype});
 assert.equal(await page.locator('[data-action="Download"]').isVisible(),download);assert.equal(await page.locator('[data-action="Hype"]').isVisible(),hype);
 assert.equal(await page.locator('[data-action="Other action"]').isVisible(),true);
 await page.getByRole('button',{name:'Other action',exact:true}).click();assert.deepEqual(await page.evaluate(()=>f.calls),['Other action']);
 if(hype){await page.getByRole('button',{name:'Hype',exact:true}).click();assert.equal(await page.evaluate(()=>f.calls.at(-1)),'Hype');}
});
test('a null sheet getter cannot hide an explicit recycled Report row', async t => {
  const page = await open(t,{sheet:true,hype:false});
  const row = page.locator('[data-action="Hype"]');
  assert.equal(await row.isVisible(), false);
  await row.evaluate(node => {
    node.componentProps = {data:()=>null};
    node.data = {title:{content:'Report'}};
    node.querySelector('button').textContent = 'Report';
  });
  await row.waitFor({state:'visible',timeout:2000});
});
test('custom Download visibility and the separate Player Hype flag remain independent',async t=>{
 const page=await open(t,{layout:true,hype:true});assert.equal(await page.locator('[data-action="Download"]').isVisible(),true);assert.equal(await page.locator('[data-action="Hype"]').isVisible(),true);
});
test('disposal and suspension remove only owned visibility markers',async t=>{
 const page=await open(t,{hype:false});await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));assert.equal(await page.locator('[data-ytms-native-menu-hidden]').count(),0);
 await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await page.waitForFunction(()=>document.querySelector('[data-action="Download"]').hasAttribute('data-ytms-native-menu-hidden'));
 await page.evaluate(()=>f.dispose());assert.equal(await page.locator('[data-action="Download"]').isVisible(),true);assert.deepEqual(await page.evaluate(()=>f.calls),[]);
});
test('unsupported native row bindings stay untouched',async t=>{const page=await open(t,{invalid:true,hype:false});assert.equal(await page.locator('[data-ytms-native-menu-hidden]').count(),0);});
for (const sheet of [false, true]) test(`native visibility follows a text-only row rebind (${sheet ? 'sheet' : 'legacy'})`, async t => {
 const page = await open(t, { sheet, hype: false });
 const row = page.locator('[data-action="Hype"]');
 assert.equal(await row.isVisible(), false);
 await page.evaluate(async sheet => {
  const items = sheet ? f.popup.componentProps.data().content.listViewModel.listItems : f.popup.data.items;
  const rows = f.popup.querySelectorAll('[data-action]');
  [items[1], items[3]] = [items[3], items[1]];
  for (const index of [1, 3]) {
   if (!sheet) rows[index].data = items[index].menuServiceItemRenderer;
   rows[index].querySelector('button').firstChild.data = index === 1 ? 'Report' : 'Hype';
  }
  await new Promise(requestAnimationFrame);
 }, sheet);
 assert.equal(await row.isVisible(), true, 'The recycled Report row should be visible');
 assert.equal(await page.locator('[data-action="Report"]').isVisible(), false, 'The new Hype row should be hidden');
});
test('a recycled row cannot retain another action visibility marker',async t=>{
 const page=await open(t,{hype:false});
 await page.evaluate(()=>{
  const other=document.querySelector('[data-action="Other action"]'),clone=document.querySelector('[data-action="Download"]').cloneNode(true);
  clone.dataset.action='Other action';clone.textContent='Other action';clone.data=other.data;other.replaceWith(clone);
 });
 await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
 assert.equal(await page.locator('[data-action="Other action"]').isVisible(),true);
});
for(const compiled of [false,true])for(const sheet of [false,true])for(const scope of ['popup','row'])test(`conflicting component and legacy ${scope} models cannot hide a recycled Report action (${sheet?'sheet':'legacy'}, ${compiled?'Suite':'source'})`,async t=>{
 const page=await open(t,{sheet,hype:false,compiled});
 await page.evaluate(({sheet,scope})=>{
  const retained=sheet?f.popup.componentProps.data():f.popup.data,current=structuredClone(retained);
  const oldItems=sheet?retained.content.listViewModel.listItems:retained.items;
  const newItems=sheet?current.content.listViewModel.listItems:current.items;
  newItems[1]=sheet?{listItemViewModel:{title:{content:'Report'},leadingImage:{sources:[{clientResource:{imageName:'FLAG'}}]}}}:{menuServiceItemRenderer:{text:{simpleText:'Report'},icon:{iconType:'FLAG'},serviceEndpoint:{}}};
  f.popup.componentProps={data:()=>retained};f.popup.data=scope==='popup'?current:retained;
  const row=document.querySelector('[data-action="Hype"]');
  row.componentProps={data:()=>sheet?oldItems[1].listItemViewModel:oldItems[1].menuServiceItemRenderer};
  row.data=sheet?newItems[1].listItemViewModel:newItems[1].menuServiceItemRenderer;
  row.querySelector('button').textContent='Report recycled';
 },{sheet,scope});
 await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
 assert.equal(await page.locator('[data-action="Hype"]').isVisible(),true,
  'An explicit disagreement between native model generations must release the old action marker');
});
for(const compiled of [false,true])for(const sheet of [false,true])test(`equivalent component and legacy models still apply visibility preferences (${sheet?'sheet':'legacy'}, ${compiled?'Suite':'source'})`,async t=>{
 const page=await open(t,{sheet,hype:false,compiled});
 await page.evaluate(sheet=>{
  const current=sheet?f.popup.componentProps.data():f.popup.data;
  f.popup.componentProps={data:()=>current};f.popup.data=structuredClone(current);
  const items=sheet?current.content.listViewModel.listItems:current.items;
  for(const [i,row]of [...f.popup.querySelectorAll(sheet?'yt-list-item-view-model,yt-download-list-item-view-model':'ytd-menu-service-item-renderer,ytd-menu-service-item-download-renderer')].entries()){
   const current=items[i].listItemViewModel||items[i].downloadListItemViewModel||items[i].menuServiceItemRenderer||items[i].menuServiceItemDownloadRenderer;
   row.componentProps={data:()=>current};row.data=structuredClone(current);
  }
  f.popup.dispatchEvent(new CustomEvent('yt-popup-opened',{bubbles:true}));
 },sheet);
 await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
 assert.equal(await page.locator('[data-action="Hype"]').isVisible(),false);
 assert.equal(await page.locator('[data-action="Download"]').isVisible(),false);
 assert.equal(await page.locator('[data-action="Report"]').isVisible(),true);
});
test('sixty-row copied popup models do not churn visibility markers or native refits',async t=>{
 const page=await open(t,{hype:false});
 await page.evaluate(()=>{
  const current=f.popup.data;
  while(current.items.length<60){
   const item=structuredClone(current.items[3]),row=document.querySelector('[data-action="Report"]').cloneNode(true);
   row.removeAttribute('data-action');row.data=item.menuServiceItemRenderer;current.items.push(item);f.popup.append(row);
  }
  f.popup.componentProps={data:()=>current};f.popup.data=structuredClone(current);
 });
 await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
 const result=await page.evaluate(async()=>{
  let markerChanges=0,serialisations=0,maxCharacters=0;
  const markers=new MutationObserver(records=>markerChanges+=records.length);
  markers.observe(f.popup,{subtree:true,attributes:true,attributeFilter:['data-ytms-native-menu-hidden']});
  const stringify=JSON.stringify,refits=f.refits,start=performance.now();
  JSON.stringify=function(...args){const value=stringify.apply(this,args);serialisations++;maxCharacters=Math.max(maxCharacters,value?.length||0);return value;};
  try{
   for(let i=0;i<100;i++){f.popup.className=i%2?'native-layout-a':'native-layout-b';await Promise.resolve();await Promise.resolve();}
   await new Promise(requestAnimationFrame);
  }finally{JSON.stringify=stringify;markers.disconnect();}
  return {elapsedMs:Math.round(performance.now()-start),serialisations,maxCharacters,markerChanges,refits:f.refits-refits};
 });
 assert.equal(result.markerChanges,0);assert.equal(result.refits,0);
 assert.ok(result.serialisations>0,'Separate native model copies exercise the bounded agreement path');
 assert.ok(result.maxCharacters<131072);
 assert.equal(await page.locator('[data-action="Download"]').isVisible(),false);
 assert.equal(await page.locator('[data-action="Hype"]').isVisible(),false);
 t.diagnostic(JSON.stringify(result));
});
test('other popup content causes no native-menu layout reads',async t=>{
 const page=await open(t);
 const reads=await page.evaluate(async()=>{
  const offer=document.createElement('div'),caption=document.createElement('div');offer.append(caption);document.querySelector('ytd-popup-container').append(offer);
  for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
  let reads=0;const rect=f.popup.getBoundingClientRect.bind(f.popup);f.popup.getBoundingClientRect=()=>{reads++;return rect();};
  for(let i=0;i<2000;i++){caption.textContent=String(i);caption.style.opacity=String(i%2);}
  for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);return reads;
 });assert.equal(reads,0);
});

for(const interruption of ['yt-navigate-start','pagehide','dispose'])test(`native refit ${interruption} stops the in-flight visibility scan`,async t=>{
 const page=await open(t,{hype:false});
 await page.evaluate(({installer,interruption})=>{
  f.dispose();
  const second=f.popup.cloneNode(true);second.dataset.secondOverflow='';second.data=f.popup.data;
  const originalRows=[...f.popup.children];
  [...second.children].forEach((row,i)=>row.data=originalRows[i].data);
  f.popup.after(second);f.refits=0;
  document.querySelector('tp-yt-iron-dropdown').refit=()=>{
   if(++f.refits===1){if(interruption==='dispose')f.dispose();else dispatchEvent(new Event(interruption));}
  };
  f.dispose=(0,eval)('('+installer+')')({document,window,preferences:{menuShowDownload:false,menuShowHype:false}});
 },{installer:installNativeMenuVisibility.toString(),interruption});
 await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
 assert.equal(await page.locator('[data-ytms-native-menu-hidden]').count(),0,'lifecycle cleanup must not be followed by stale marker writes');
 assert.equal(await page.evaluate(()=>f.refits),1,'the invalidated scan must not refit another popup');
});

for(const interruption of ['yt-navigate-start','pagehide'])test(`compiled visibility scan stops when native refit emits ${interruption}`,async t=>{
 const page=await open(t,{hype:false});
 await page.evaluate(interruption=>{
  f.dispose();
  const second=f.popup.cloneNode(true);second.data=f.popup.data;
  [...second.children].forEach((row,i)=>row.data=f.popup.children[i].data);
  f.popup.after(second);f.refits=0;
  document.querySelector('tp-yt-iron-dropdown').refit=()=>{if(++f.refits===1)dispatchEvent(new Event(interruption));};
  localStorage.setItem('yt-master-suite.settings.v1',JSON.stringify({version:1,values:{menuShowHype:false,menuShowDownload:false,theatreMode:false}}));
 },interruption);
 await page.addScriptTag({content:readFileSync(new URL('../../youtube-master-suite.user.js',import.meta.url),'utf8')});
 const manifest=JSON.parse(readFileSync(new URL('../../release-manifest.json',import.meta.url),'utf8'));
 await waitForSuiteHealth(page,manifest.registeredModules,{requireReady:true,timeoutMs:10000});
 assert.equal(await page.locator('[data-ytms-native-menu-hidden]').count(),0);
 assert.equal(await page.evaluate(()=>f.refits),1);
});

for (const sheet of [false,true]) test('native overflow reapplies visibility after a fade ('+(sheet?'sheet':'legacy')+')',async t=>{
  const page=await open(t,{sheet,download:false,hype:false});
  await page.evaluate(()=>{
    const style=document.createElement('style');
    style.textContent='@keyframes reveal { from {opacity:0} to {opacity:1} }';
    document.head.append(style);
    f.popup.style.animation='reveal 120ms 200ms both';
    f.popup.dispatchEvent(new CustomEvent('yt-popup-opened',{bubbles:true}));
  });
  const marked=page.locator('[data-ytms-native-menu-hidden]');
  assert.equal(await marked.count(),0);
  await page.waitForFunction(()=>document.querySelectorAll('[data-ytms-native-menu-hidden]').length===2);
  for(const action of ['Download','Hype'])assert.equal(await page.locator('[data-action="'+action+'"]').isVisible(),false);
});

for (const delayed of [false, true]) test('external menu wrapper replaces a dropdown without events, delayed=' + delayed, async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const wrapper = document.createElement('div');
    wrapper.id = 'portal';
    wrapper.append(f.popup.closest('tp-yt-iron-dropdown'));
    const otherPortal = document.createElement('div');
    otherPortal.append(document.createElement('ytd-menu-popup-renderer'));
    document.body.append(wrapper, otherPortal);
    window.dispatchEvent(new Event('yt-popup-opened'));
  });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.evaluate(async delayed => {
    const portal = document.querySelector('#portal');
    const dropdown = portal.firstElementChild.cloneNode(true);
    dropdown.querySelector('ytd-menu-popup-renderer').data = f.popup.data;
    for (const row of dropdown.querySelectorAll('[data-action]')) {
      row.data = f.popup.querySelector('[data-action="' + row.dataset.action + '"]').data;
    }
    const row = dropdown.querySelector('[data-action="Download"]');
    for (const attr of row.getAttributeNames()) if (attr.startsWith('data-ytms-')) row.removeAttribute(attr);
    if (delayed) { portal.replaceChildren(); await new Promise(requestAnimationFrame); }
    portal.replaceChildren(dropdown);
  }, delayed);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.equal(await page.locator('#portal [data-action="Download"]').isVisible(), false);
  assert.equal(await page.locator('#portal [data-action="Other action"]').isVisible(), true);
});
