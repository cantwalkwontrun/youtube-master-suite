import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { launchFixtureBrowser, waitForSuiteHealth } from "./fixture-browser.mjs";

const SOURCE = readFileSync(new URL("../../sources/modules/youtube-watch-layout-cleaner.user.js", import.meta.url), "utf8");
const SUITE = readFileSync(new URL("../../youtube-master-suite.user.js", import.meta.url), "utf8");
const MANIFEST = JSON.parse(readFileSync(new URL("../../release-manifest.json", import.meta.url), "utf8"));
const FIXTURE = readFileSync(new URL("./watch-page.html", import.meta.url), "utf8");
const START = SOURCE.indexOf("  function installQueuePlayNext(");
const END = SOURCE.indexOf("\n  function installQueueDragAssistance(", START);
assert.ok(START >= 0 && END > START);
const INSTALLER = SOURCE.slice(START, END);
const SELECTION_INSTALLER = SOURCE.slice(SOURCE.indexOf('  function installQueuePlayingMarkerReconciliation('), START);
const A = "aaaaaaaaaaa", B = "bbbbbbbbbbb", C = "ccccccccccc", D = "ddddddddddd";
let browser;
before(async () => { browser = await launchFixtureBrowser(); }, { timeout: 30000 });
after(async () => { await browser?.close(); });

async function open(t, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await context.route("**/*", route => route.request().url().startsWith("https://www.youtube.com/watch")
    ? route.fulfill({ contentType: "text/html", body: FIXTURE }) : route.abort());
  if (options.suite) await context.addInitScript({ content: SUITE });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    try { assert.deepEqual(errors, []); }
    finally { await context.close(); }
  });
  await page.goto(`https://www.youtube.com/watch?v=${A}`);
  if (options.suite) await waitForSuiteHealth(page, MANIFEST.registeredModules, { timeoutMs: 10000, requireReady: true });
  await page.evaluate(({ ids, current, delay, unsupported, nativeNext, listId, sheet, homeMiniplayer, homePath, collapsed, stampDelay, iconSlots, iconLoaded }) => {
    const f = window.queueFixture = { adds: [], moves: [], current, delay, ids: ids || [], seed: ids !== null, nativeItems: null,
      displayWrites: 0, rowWrites: 0, staleSelected: new Set(), staleRows: new Set() };
    fixture.playerId = current;
    // A native standalone video has no queue ID until its first accepted add.
    // Existing watch queues expose their independently readable native order.
    document.getElementById('movie_player').getPlaylistId = () => f.seed ? listId : null;
    document.getElementById('movie_player').getPlaylist = () => [...f.ids];
    document.querySelectorAll("ytd-playlist-panel-renderer").forEach(panel => panel.remove());
    const panel = document.createElement("ytd-playlist-panel-renderer");
    panel.style.display = "block";
    const items = document.createElement("div"); items.id = "items";
    panel.append(items); document.querySelector("#secondary").append(panel);
    const owner = panel.polymerController = { canReorder: true, data: null };
    const dataFor = id => ({ videoId: id, playlistSetVideoId: `set-${id}`, selected: id === f.current || f.staleSelected.has(id) });
    const recycledRows = new Map();
    f.bind = data => {
      owner.data = data;
      const rows = [];
      for (const item of data?.contents || []) {
        const value = item.playlistPanelVideoRenderer;
        let row = recycledRows.get(value.playlistSetVideoId);
        if (!row) {
          row = document.createElement('ytd-playlist-panel-video-renderer');
          row.style.display = 'block'; row.textContent = value.videoId;
          row.set = (path, next) => {
            if (path !== 'data') throw new Error('Unexpected native row binding');
            f.rowWrites++;
            row.data = next; row.selected = Boolean(next.selected);
            row.toggleAttribute('selected', row.selected);
          };
          recycledRows.set(value.playlistSetVideoId, row);
        }
        const stale = f.staleRows.has(value.videoId), selected = row.selected;
        row.set('data', value);
        if (stale) { row.selected = selected; row.toggleAttribute('selected', Boolean(selected)); }
        rows.push(row);
      }
      items.replaceChildren(...rows);
      panel.dispatchEvent(new CustomEvent('yt-rendererstamper-finished', { bubbles: true }));
    };
    owner.set = (path, data) => {
      if (path !== 'data') throw new Error('Unexpected native panel binding');
      f.displayWrites++;
      f.bind(data);
    };
    f.render = () => {
      f.bind(f.seed ? { playlistId: listId, totalVideos: f.ids.length, currentIndex: f.ids.indexOf(f.current),
        contents: f.ids.map(id => ({ playlistPanelVideoRenderer: dataFor(id) })) } : null);
      window.dispatchEvent(new CustomEvent("yt-playlist-data-updated"));
    };
    if (!unsupported) owner.handleDrop = ({ currDragItem }) => {
      f.moves.push(currDragItem.data.videoId);
      f.ids = [...items.children].map(row => row.data.videoId);
      f.render();
    };
    f.render();
    const dropdown = document.createElement("tp-yt-iron-dropdown");
    const popup = document.createElement("ytd-menu-popup-renderer");
    Object.assign(popup.style, { display: "none", position: "fixed", top: "64px", right: "20px", zIndex: "2500", background: "#272727", padding: "8px 0" });
    popup.setAttribute("role", "menu"); dropdown.append(popup); document.querySelector("ytd-app").append(dropdown);
    dropdown.close = () => { popup.style.display = "none"; };
    dropdown.refit = () => { f.refits = (f.refits || 0) + 1; };
    const endpoint = id => ({ signalServiceEndpoint: { signal: "CLIENT_SIGNAL", actions: [{ addToPlaylistCommand: {
      videoId: id, videoIds: [id], listType: "PLAYLIST_EDIT_LIST_TYPE_QUEUE", openMiniplayer: true,
      onCreateListCommand: { createPlaylistServiceEndpoint: { params: "CAQ%3D", videoIds: [id] } },
    } }] } });
    const nativeIcon = row => {
      if (!iconSlots) return;
      const leading = document.createElement('div'); leading.className = 'ytListItemViewModelLeading';
      const icon = document.createElement('yt-icon'); const slot = document.createElement('span'); slot.className = 'yt-icon-shape';
      if (iconLoaded) { const svg = document.createElementNS('http://www.w3.org/2000/svg','svg'); svg.setAttribute('data-native-icon','1'); slot.append(svg); }
      icon.append(slot); leading.append(icon); row.prepend(leading);
    };
    const popupOwner = popup.polymerController = {
      data: null,
      set(path, value) {
        if (path !== "data") throw new Error("Unexpected native binding path");
        f.menuWrites = (f.menuWrites || 0) + 1;
        this.data = value; popup.replaceChildren();
        for (const item of value.items) {
          const row = document.createElement("ytd-menu-service-item-renderer");
          row.polymerController = { data: item.menuServiceItemRenderer };
          row.textContent = row.polymerController.data.text.simpleText;
          nativeIcon(row);
          row.setAttribute("role", "menuitem"); row.tabIndex = 0;
          Object.assign(row.style, { display: "block", padding: "10px 16px", cursor: "pointer" });
          row.onclick = () => {
            const command = row.polymerController.data.serviceEndpoint;
            if (command?.signalServiceEndpoint?.actions.length) popupOwner.resolveCommand(command);
            dropdown.close();
          };
          popup.append(row);
        }
      },
      resolveCommand(command) {
        const action = command.signalServiceEndpoint.actions[0].addToPlaylistCommand;
        f.adds.push(structuredClone(action));
        setTimeout(() => {
          if (!f.seed) { f.seed = true; f.ids = [f.current]; }
          f.ids.push(action.videoId); f.beforeRender?.(); f.render();
        }, f.delay);
        return true;
      },
    };
    f.open = id => {
      const nativeItems = [{ menuServiceItemRenderer: { text: { simpleText: "Add to queue" }, icon: { iconType: "ADD_TO_QUEUE_TAIL" }, serviceEndpoint: endpoint(id) } }];
      if (nativeNext) nativeItems.unshift({ menuServiceItemRenderer: { text: { simpleText: "Native play next" }, icon: { iconType: "QUEUE_PLAY_NEXT" } } });
      f.nativeItems = nativeItems;
      popupOwner.set("data", { items: nativeItems }); popup.style.display = "block";
      popup.dispatchEvent(new CustomEvent("yt-popup-opened", { bubbles: true }));
    };
    f.popup = popup; f.owner = owner;
    f.resolveNative = popupOwner.resolveCommand.bind(popupOwner);
    if (sheet) {
      // Model the current native wrapper contract: .data is write-only and
      // returns a Symbol; child rows expose neither data nor a resolver.
      popup.remove();
      const view = document.createElement('yt-sheet-view-model');
      view.setAttribute('role', 'menu'); view.style.cssText = popup.style.cssText;
      dropdown.append(view);
      dropdown.close = () => { view.style.display = 'none'; };
      let model;
      const opaque = Symbol('native-write-only-prop');
      f.setSheetData = value => {
        f.menuWrites = (f.menuWrites || 0) + 1;
        model = value; view.replaceChildren();
        const list = document.createElement('yt-list-view-model'); view.append(list);
        for (const item of value.content.listViewModel.listItems) {
          const data = item.listItemViewModel;
          const row = document.createElement('yt-list-item-view-model');
          Object.defineProperty(row, 'data', { get: () => opaque });
          if (data.targetId) row.setAttribute('data-target-id', data.targetId);
          const button = document.createElement('button');
          button.type = 'button'; button.setAttribute('role', 'menuitem');
          button.textContent = data.title.content;
          button.style.cssText = 'display:block;height:40px;width:236px;text-align:left;padding:0 16px';
          button.onclick = () => {
            const command = data.rendererContext?.commandContext?.onTap?.innertubeCommand;
            if (command?.signalServiceEndpoint?.actions.length) popupOwner.resolveCommand(command);
            dropdown.close();
          };
          row.append(button); list.append(row);
          nativeIcon(row);
        }
      };
      Object.defineProperty(view, 'data', { get: () => opaque, set: f.setSheetData });
      view.componentProps = { data: () => model };
      view.setters = { data: f.setSheetData };
      document.querySelector('ytd-app').resolveCommand = popupOwner.resolveCommand.bind(popupOwner);
      const item = (title, icon, command) => ({ listItemViewModel: {
        title: { content: title }, leadingImage: { sources: [{ clientResource: { imageName: icon } }] },
        rendererContext: { commandContext: { onTap: { innertubeCommand: command } } },
      } });
      f.open = id => {
        f.nativeItems = [item('Add to queue', 'ADD_TO_QUEUE_TAIL', endpoint(id))];
        if (nativeNext) f.nativeItems.unshift(item('Native play next', 'QUEUE_PLAY_NEXT', {}));
        f.nativeSheetData = { header: { preserved: true }, content: { listViewModel: { listItems: f.nativeItems } } };
        f.setSheetData(f.nativeSheetData); view.style.display = 'block';
        view.dispatchEvent(new CustomEvent('yt-popup-opened', { bubbles: true }));
      };
      f.popup = view;
    }
    if (homeMiniplayer) {
      const mini = document.createElement('ytd-miniplayer');
      const player = document.getElementById('movie_player');
      mini.append(player); document.querySelector('ytd-app').append(mini);
      player.getPlaylistId = () => null;
      player.getPlaylist = () => [...f.ids];
      history.replaceState(null, '', homePath);
      const bar = document.createElement('ytd-miniplayer-info-bar');
      const toggle = document.createElement('button'); toggle.textContent = 'Queue';
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.onclick = () => {
        const expand = toggle.getAttribute('aria-expanded') === 'false';
        toggle.setAttribute('aria-expanded', String(expand));
        if (!expand) { panel.remove(); return; }
        f.addsAtExpansion = f.adds.length;
        setTimeout(() => { mini.append(panel); f.render(); }, stampDelay);
      };
      bar.append(toggle); mini.append(bar);
      if (collapsed) panel.remove(); else mini.append(panel);
      f.mini = mini; f.queueToggle = toggle;
      window.dispatchEvent(new Event('yt-navigate-finish'));
    }
  }, { ids: options.ids === undefined ? [A, B, C] : options.ids, current: options.current || A,
    delay: options.delay || 0, unsupported: Boolean(options.unsupported), nativeNext: Boolean(options.nativeNext),
    listId: options.listId || "TLPQfixture", sheet: Boolean(options.sheet), homeMiniplayer: Boolean(options.homeMiniplayer),
    homePath: options.homePath || '/', collapsed: Boolean(options.collapsed), stampDelay: options.stampDelay || 0,
    iconSlots: Boolean(options.iconSlots), iconLoaded: Boolean(options.iconLoaded) });
  if (!options.suite) await page.addScriptTag({ content: `(() => { ${SELECTION_INSTALLER}\n ${INSTALLER}\n installQueuePlayingMarkerReconciliation(); window.fixtureQueueMenuService = {}; window.disposeQueueNext = installQueuePlayNext({ suite: window.fixtureQueueMenuService }); })();` });
  return page;
}

async function choose(page, id, { keyboard = false } = {}) {
  await page.evaluate(id => queueFixture.open(id), id);
  const action = page.getByRole("menuitem", { name: "Play next in queue", exact: true });
  await action.waitFor({ state: "visible" });
  if (keyboard) { await action.focus(); await action.press("Enter"); }
  else await action.click();
}
const snapshot = page => page.evaluate(() => ({ ids: queueFixture.ids, adds: queueFixture.adds, moves: queueFixture.moves,
  playing: fixture.playerId, title: document.querySelector("h1").textContent,
  url: location.href, comments: document.querySelector("ytd-comments").textContent }));

test('Play next remains usable while the Watch queue is collapsed', async t => {
  const page = await open(t, { sheet:true, suite:true });
  await page.evaluate(() => {
    const panel = document.querySelector('ytd-watch-flexy ytd-playlist-panel-renderer');
    const items = panel.querySelector('#items'); items.className = 'playlist-items';
    const container = document.createElement('div'); container.id = 'container';
    const header = document.createElement('div'); header.className = 'header ytd-playlist-panel-renderer';
    header.innerHTML = '<span>Queue</span><yt-icon-button id="close-button"><button aria-label="Close queue">×</button></yt-icon-button>';
    header.style.cssText = 'display:flex;align-items:center;height:40px';
    header.querySelector('#close-button').style.cssText = 'display:block;width:32px;height:32px';
    queueFixture.closes = 0; header.querySelector('button').addEventListener('click', () => queueFixture.closes++);
    container.append(header,items); panel.append(container);
    window.dispatchEvent(new Event('yt-playlist-data-updated'));
  });
  await page.getByRole('button', { name:'Collapse queue' }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A,D,B,C]);
  assert.equal((await snapshot(page)).playing, A);
  assert.equal(await page.evaluate(() => queueFixture.closes), 0);
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  await page.getByRole('button', { name:'Expand queue' }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
});

test('Play next preserves a natively collapsed Watch queue', async t => {
  const page = await open(t, { sheet:true, suite:true });
  await page.evaluate(() => {
    const panel = document.querySelector('ytd-watch-flexy ytd-playlist-panel-renderer');
    const items = panel.querySelector('#items'); items.className = 'playlist-items';
    const container = document.createElement('div'); container.id = 'container';
    const header = document.createElement('div'); header.className = 'header ytd-playlist-panel-renderer';
    header.innerHTML = '<span>Queue</span><yt-icon-button id="trailing-button"><button aria-label="Collapse"><yt-icon id="trailing-icon" style="display:block;width:24px;height:24px"><span>×</span></yt-icon></button></yt-icon-button>';
    header.style.cssText = 'display:flex;align-items:center;height:40px';
    header.querySelector('#trailing-button').style.cssText = 'display:block;width:32px;height:32px';
    const button = header.querySelector('button'); queueFixture.nativeToggles = 0;
    button.addEventListener('click', () => {
      queueFixture.nativeToggles++;
      items.hidden = !items.hidden;
      button.setAttribute('aria-label', items.hidden ? 'Expand' : 'Collapse');
    });
    container.append(header,items); panel.append(container);
    window.dispatchEvent(new Event('yt-playlist-data-updated'));
  });
  await page.locator('#trailing-icon [data-ytms-native-queue-chevron-svg]').waitFor();
  await page.getByRole('button', { name:'Collapse', exact:true }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A,D,B,C]);
  assert.equal((await snapshot(page)).playing, A);
  assert.equal(await page.locator('.playlist-items').isVisible(), false);
  await page.getByRole('button', { name:'Expand', exact:true }).click();
  assert.equal(await page.locator('.playlist-items').isVisible(), true);
  assert.equal(await page.evaluate(() => queueFixture.nativeToggles), 2);
});

for (const fault of ['none', 'scroll player', 'two spacers', 'wrong spacer', 'hidden spacer', 'wrong index', 'wrong order', 'foreign watch', 'different URL playlist', 'missing panel']) {
  test('watch queue with missing player playlist ID requires matching ownership and order: ' + fault, async t => {
    const page = await open(t, { sheet: true });
    await page.evaluate(fault => {
      const player = document.getElementById('movie_player');
      const panel = document.querySelector('ytd-playlist-panel-renderer');
      player.getPlaylistId = () => null;
      player.getPlaylistIndex = () => fault === 'wrong index' ? 1 : queueFixture.ids.indexOf(queueFixture.current);
      if (fault === 'scroll player' || fault.includes('spacer')) {
        const spacer = document.createElement('div');
        spacer.id = 'ytsmp-player-placeholder'; spacer.setAttribute('aria-hidden', 'true');
        spacer.style.cssText = 'width:320px;height:180px;visibility:hidden';
        player.before(spacer);
        document.body.append(player);
        document.body.classList.add('ytsmp-scroll-miniplayer-active');
        if (fault === 'two spacers') spacer.after(spacer.cloneNode());
        if (fault === 'wrong spacer') document.body.append(spacer);
        if (fault === 'hidden spacer') spacer.parentElement.hidden = true;
      }
      if (fault === 'wrong order') player.getPlaylist = () => [...queueFixture.ids].reverse();
      if (fault === 'foreign watch') {
        const foreign = document.createElement('ytd-watch-flexy');
        document.querySelector('ytd-app').append(foreign);
        foreign.append(panel);
      }
      if (fault === 'different URL playlist') history.replaceState(null, '', location.href + '&list=PLdifferent');
      if (fault === 'missing panel') panel.remove();
    }, fault);
    await choose(page, D);
    if (fault === 'none' || fault === 'scroll player') {
      await page.waitForFunction(() => queueFixture.ids[1] === 'ddddddddddd', null, { timeout: 3000 });
      const state = await snapshot(page);
      assert.deepEqual(state.ids, [A, D, B, C]);
      assert.deepEqual(state.adds.map(command => command.videoId), [D]);
      assert.deepEqual(state.moves, [D]);
      assert.equal(state.playing, A);
    } else {
      assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
      assert.equal((await snapshot(page)).adds.length, 0);
    }
  });
}

test('native tail keyboard companion is cancelled when navigation completes between keydown and click', async t => {
  const page = await open(t, { sheet: true, suite: true });
  await page.evaluate(id => queueFixture.open(id), D);
  const button = page.getByRole('menuitem', { name: 'Add to queue', exact: true });
  await button.evaluate(node => node.addEventListener('keydown', () => {
    dispatchEvent(new Event('yt-navigate-start'));
    dispatchEvent(new Event('yt-navigate-finish'));
  }, { once: true }));
  await button.press('Enter');
  assert.deepEqual((await snapshot(page)).adds, []);
});

for (const change of ['minimise', 'restore', 'replace spacer']) {
  test('pending id-less Watch append checks scrolling-player transition: ' + change, async t => {
    const page = await open(t, { sheet: true, delay: 350 });
    await page.evaluate(change => {
      const player = document.getElementById('movie_player');
      player.getPlaylistId = () => null;
      player.getPlaylistIndex = () => queueFixture.ids.indexOf(queueFixture.current);
      const spacer = document.createElement('div');
      spacer.id = 'ytsmp-player-placeholder'; spacer.setAttribute('aria-hidden', 'true');
      spacer.style.cssText = 'width:320px;height:180px;visibility:hidden';
      queueFixture.float = () => {
        player.before(spacer); document.body.append(player); document.body.classList.add('ytsmp-scroll-miniplayer-active');
      };
      queueFixture.restore = () => {
        spacer.replaceWith(player); document.body.classList.remove('ytsmp-scroll-miniplayer-active');
      };
      if (change !== 'minimise') queueFixture.float();
    }, change);
    await choose(page, D);
    await page.evaluate(change => {
      if (change === 'minimise') queueFixture.float();
      else if (change === 'restore') queueFixture.restore();
      else {
        const spacer = document.querySelector('#ytsmp-player-placeholder');
        spacer.replaceWith(spacer.cloneNode());
      }
    }, change);
    const message = change === 'replace spacer' ? 'The queue changed; no item was moved.' : 'Playing next in queue';
    await page.waitForFunction(text => document.querySelector('[data-yt-master-queue-status]')?.textContent === text, message);
    await page.waitForFunction(() => queueFixture.ids.length === 4);
    const state = await snapshot(page);
    assert.deepEqual(state.adds.map(command => command.videoId), [D]);
    assert.deepEqual(state.moves, change === 'replace spacer' ? [] : [D]);
    assert.equal(state.playing, A);
  });
}

for (const sheet of [false, true]) test(`eventless fallback cannot repeat an uncommitted native Play next write (${sheet ? 'sheet' : 'legacy'})`, async t => {
  const page = await open(t, { sheet });
  const result = await page.evaluate(sheet => {
    const f = queueFixture, popup = f.popup;
    let deferred;
    if (sheet) {
      const read = popup.componentProps.data;
      popup.componentProps.data = () => deferred ? f.nativeSheetData : read();
      deferred = true;
    } else {
      const owner = popup.polymerController, set = owner.set.bind(owner);
      owner.set = (path, data) => {
        if (data.items.some(item => item.menuServiceItemRenderer.ytMasterPlayNext)) {
          deferred = () => set(path, data);
          f.deferredWrites = (f.deferredWrites || 0) + 1;
        } else set(path, data);
      };
    }
    f.open('ddddddddddd');
    const writes = () => sheet ? f.menuWrites : f.deferredWrites;
    const initial = writes();
    const waitForStamp = fixtureQueueMenuService.prepareVideoQueueMenu(popup, 'ddddddddddd');
    popup.dispatchEvent(new CustomEvent('yt-popup-opened', { bubbles: true }));
    const repeats = writes() - initial;
    if (sheet) deferred = false; else deferred();
    return { repeats, waitForStamp, rows: popup.querySelectorAll(sheet ? 'yt-list-item-view-model' : 'ytd-menu-service-item-renderer').length };
  }, sheet);
  assert.deepEqual(result, { repeats: 0, waitForStamp: true, rows: 2 });
  await page.getByRole('menuitem', { name: 'Play next in queue', exact: true }).click();
  await page.waitForFunction(() => queueFixture.ids[1] === 'ddddddddddd');
});

test('a replacement popup model can prepare Play next while the previous native write is unpublished', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const f = queueFixture, owner = f.popup.polymerController, set = owner.set.bind(owner);
    const writes = [];
    owner.set = (path, data) => {
      if (data.items.some(item => item.menuServiceItemRenderer.ytMasterPlayNext)) writes.push(data);
      else set(path, data);
    };
    f.open('ddddddddddd');
    f.open('eeeeeeeeeee');
    if (writes.length !== 2) throw new Error('Each distinct native menu must get its own Play next write');
    set('data', writes[1]);
  });
  await page.getByRole('menuitem', { name: 'Play next in queue', exact: true }).click();
  await page.waitForFunction(() => queueFixture.ids[1] === 'eeeeeeeeeee');
  assert.equal((await snapshot(page)).adds.length, 1);
});

test('native open during a synchronous Play next setter does not re-enter that setter', async t => {
  const page = await open(t);
  const writes = await page.evaluate(() => {
    const popup = queueFixture.popup, owner = popup.polymerController, set = owner.set.bind(owner);
    let calls = 0;
    owner.set = (path, data) => {
      if (data.items.some(item => item.menuServiceItemRenderer.ytMasterPlayNext) && ++calls <= 3) {
        popup.dispatchEvent(new CustomEvent('yt-popup-opened', { bubbles: true }));
      }
      set(path, data);
    };
    queueFixture.open('ddddddddddd');
    return calls;
  });
  assert.equal(writes, 1);
});

for (const sheet of [false, true]) for (const late of [false, true]) {
  test(`conflicting Add to queue targets ${late ? 'invalidate an open' : 'prevent a new'} Play next action (${sheet ? 'sheet' : 'legacy'})`, async t => {
    const page = await open(t, { sheet });
    const before = await snapshot(page);
    await page.evaluate(({ sheet, late }) => {
      const f = queueFixture;
      f.open('ddddddddddd');
      const current = sheet ? f.popup.componentProps.data() : f.popup.polymerController.data;
      const items = sheet ? current.content.listViewModel.listItems : current.items;
      const extra = structuredClone(f.nativeItems[0]);
      const endpoint = sheet ? extra.listItemViewModel.rendererContext.commandContext.onTap.innertubeCommand : extra.menuServiceItemRenderer.serviceEndpoint;
      const command = endpoint.signalServiceEndpoint.actions[0].addToPlaylistCommand;
      command.videoId = command.videoIds[0] = command.onCreateListCommand.createPlaylistServiceEndpoint.videoIds[0] = 'eeeeeeeeeee';
      if (late) { items.push(extra); return; }
      const native = [f.nativeItems[0], extra];
      if (sheet) f.setSheetData({ content: { listViewModel: { listItems: native } } });
      else f.popup.polymerController.set('data', { items: native });
      f.popup.dispatchEvent(new CustomEvent('yt-popup-opened', { bubbles: true }));
    }, { sheet, late });
    const action = page.getByRole('menuitem', { name: 'Play next in queue', exact: true });
    if (late) { await action.click(); assert.deepEqual(await snapshot(page), before); }
    else assert.equal(await action.count(), 0);
  });
}

for(const suite of [false,true])test(`opening another menu cancels collapsed queue preparation (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{suite,sheet:true,homeMiniplayer:true,collapsed:true,stampDelay:700});
  await choose(page,D);await page.locator('h1').click();
  await page.evaluate(id=>queueFixture.open(id),C);
  await page.waitForTimeout(1000);
  const result=await snapshot(page);assert.equal(result.adds.length,0);assert.deepEqual(result.moves,[]);
});
for(const suite of [false,true])test(`later selection replaces collapsed queue preparation (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{suite,sheet:true,homeMiniplayer:true,collapsed:true,stampDelay:700});
  await choose(page,D);await page.locator('h1').click();await choose(page,C);
  await page.waitForFunction(()=>queueFixture.ids.join(',')==='aaaaaaaaaaa,ccccccccccc,bbbbbbbbbbb');
  await page.waitForTimeout(800);const result=await snapshot(page);assert.equal(result.adds.length,0);assert.deepEqual(result.moves,[C]);
});

for(const suite of [false,true])for(const mini of [false,true])test(`transient queue readiness resumes the original click once (${suite?'Suite':'source'}, mini ${mini})`,async t=>{
  const page=await open(t,{suite,homeMiniplayer:mini,sheet:true});
  await page.evaluate(()=>{queueFixture.owner.canReorder=false;});
  await choose(page,D);assert.equal((await snapshot(page)).adds.length,0);
  await page.evaluate(()=>{queueFixture.owner.canReorder=true;queueFixture.render();});
  await page.waitForFunction(()=>queueFixture.ids.join(',')==='aaaaaaaaaaa,ddddddddddd,bbbbbbbbbbb,ccccccccccc');
  const result=await snapshot(page);assert.equal(result.adds.length,1);assert.deepEqual(result.moves,[D]);assert.equal(result.playing,A);
});
for(const fault of ['timeout','playback','list','order','navigation','menu'])test(`queue readiness wait makes no changes after ${fault}`,async t=>{
  const page=await open(t,{homeMiniplayer:true,sheet:true});
  await page.evaluate(()=>{queueFixture.owner.canReorder=false;});await choose(page,D);
  if(fault==='menu')await page.locator('h1').click();
  if(fault!=='timeout')await page.evaluate(fault=>{
    const f=queueFixture,player=document.getElementById('movie_player');
    if(fault==='playback'){fixture.playerId='bbbbbbbbbbb';f.current='bbbbbbbbbbb';}
    if(fault==='list')player.getPlaylistId=()=> 'TLPQdifferent';
    if(fault==='order')f.ids=['aaaaaaaaaaa','ccccccccccc','bbbbbbbbbbb'];
    if(fault==='navigation')dispatchEvent(new Event('yt-navigate-start'));
    if(fault==='menu')f.open('bbbbbbbbbbb');
    f.owner.canReorder=true;f.render();
  },fault);
  await page.waitForTimeout(2200);const result=await snapshot(page);assert.equal(result.adds.length,0);assert.equal(result.moves.length,0);
});
test('a later explicit selection supersedes the unexecuted queue readiness wait',async t=>{
  const page=await open(t,{homeMiniplayer:true,sheet:true});
  await page.evaluate(()=>{queueFixture.owner.canReorder=false;});await choose(page,D);
  await page.locator('h1').click();await page.evaluate(()=>{queueFixture.owner.canReorder=true;});await choose(page,C);
  await page.waitForFunction(()=>queueFixture.ids.join(',')==='aaaaaaaaaaa,ccccccccccc,bbbbbbbbbbb');
  await page.waitForTimeout(2100);const result=await snapshot(page);assert.equal(result.adds.length,0);assert.deepEqual(result.moves,[C]);
});
for(const suite of [false,true])test(`queue readiness timer observes silent native settlement (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{suite,homeMiniplayer:true,sheet:true});
  await page.evaluate(()=>{queueFixture.owner.canReorder=false;});await choose(page,D);
  // No DOM mutation or native event: the final bounded check must retry once.
  await page.evaluate(()=>{queueFixture.owner.canReorder=true;});
  await page.waitForFunction(()=>queueFixture.ids.join(',')==='aaaaaaaaaaa,ddddddddddd,bbbbbbbbbbb,ccccccccccc');
  const result=await snapshot(page);assert.equal(result.adds.length,1);assert.deepEqual(result.moves,[D]);
});

for (const suite of [false, true]) for (const mini of [false, true]) for (const target of [B, D])
test(`known queue ID refuses unproved conflicting panel order (${suite ? 'Suite' : 'source'}, mini ${mini}, target ${target})`, async t => {
  const page = await open(t, { suite, homeMiniplayer: mini });
  await page.evaluate(() => {
    const player = document.getElementById('movie_player');
    player.getPlaylistId = () => 'TLPQfixture';
    player.getPlaylist = () => ['aaaaaaaaaaa', 'ccccccccccc', 'bbbbbbbbbbb'];
  });
  const before = await snapshot(page);
  await choose(page, target);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.deepEqual(await snapshot(page), before, 'conflicting evidence must neither claim success nor append or reorder');
});

for (const suite of [false, true]) test(`known watch queue retains exact lagging proof through moves and advance (${suite ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { suite, sheet: true });
  await page.evaluate(() => { document.getElementById('movie_player').getPlaylist = () => ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']; });
  for (const target of [C, D]) {
    await choose(page, target);
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  }
  assert.deepEqual((await snapshot(page)).ids, [A, D, C, B]);
  await page.evaluate(id => { queueFixture.current = id; fixture.playerId = id; queueFixture.render(); }, D);
  await choose(page, B);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.deepEqual((await snapshot(page)).adds.map(command => command.videoId), [D]);
});

for (const suite of [false, true]) for (const change of ['intact', 'navigation', 'navigation-owner', 'navigation-panel', 'navigation-player', 'navigation-order', 'navigation-jump', 'navigation-entry', 'navigation-list', 'pagehide', 'advance', 'append-advance', 'owner', 'panel', 'entry', 'list', 'jump'])
test(`confirmed watch proof checks native miniplayer adoption (${suite ? 'Suite' : 'source'}, ${change})`, async t => {
  const page = await open(t, { sheet: true, suite });
  await page.evaluate(() => { document.getElementById('movie_player').getPlaylist = () => ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']; });
  await choose(page, C);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  if (change === 'append-advance') {
    await choose(page, D);
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  }
  await page.evaluate(change => {
    if (change.startsWith('navigation')) window.dispatchEvent(new Event('yt-navigate-start'));
    if (change === 'pagehide') window.dispatchEvent(new Event('pagehide'));
    const mini = document.createElement('ytd-miniplayer'); mini.style.display = 'block';
    mini.append(document.getElementById('movie_player'), document.querySelector('ytd-playlist-panel-renderer'));
    document.querySelector('ytd-app').append(mini);
    const panel = mini.querySelector('ytd-playlist-panel-renderer');
    if (change === 'advance' || change === 'append-advance' || change === 'jump' || change === 'navigation-jump') {
      queueFixture.current = fixture.playerId = change === 'advance' ? 'ccccccccccc' : change === 'append-advance' ? 'ddddddddddd' : 'bbbbbbbbbbb';
      queueFixture.render();
    }
    if (change === 'owner' || change === 'navigation-owner') panel.polymerController = { ...panel.polymerController };
    if (change === 'panel' || change === 'navigation-panel') {
      const replacement = panel.cloneNode(true); replacement.polymerController = panel.polymerController;
      [...replacement.querySelector('#items').children].forEach((row, i) => { row.data = panel.querySelector('#items').children[i].data; });
      panel.replaceWith(replacement);
    }
    if (change === 'navigation-player') {
      const player = document.getElementById('movie_player'), replacement = player.cloneNode(true);
      for (const method of ['getVideoData', 'getPlaylist', 'getPlaylistId']) replacement[method] = player[method];
      player.replaceWith(replacement);
    }
    if (change === 'navigation-order') { queueFixture.ids = ['ccccccccccc', 'aaaaaaaaaaa', 'bbbbbbbbbbb']; queueFixture.render(); }
    if (change === 'entry' || change === 'navigation-entry') {
      panel.polymerController.data.contents[1].playlistPanelVideoRenderer.playlistSetVideoId += '-changed';
    }
    if (change === 'list' || change === 'navigation-list') document.getElementById('movie_player').getPlaylistId = () => 'TLPQother';
    if (change.startsWith('navigation')) { history.replaceState({}, '', '/'); window.dispatchEvent(new Event('yt-navigate-finish')); }
    // Restore the page before issuing a new trusted action. The completed
    // queue proof must still stay discarded across this suspension/resume.
    if (change === 'pagehide') window.dispatchEvent(new Event('pageshow'));
  }, change);
  const before = await snapshot(page);
  await choose(page, change === 'append-advance' ? B : D);
  if (change === 'intact' || change === 'navigation' || change === 'advance' || change === 'append-advance') {
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
    const after = await snapshot(page);
    assert.deepEqual(after.adds.map(command => command.videoId), [D]);
    assert.equal(after.playing, before.playing);
    assert.deepEqual(after.ids, change === 'advance' ? [A, C, D, B] : change === 'append-advance' ? [A, D, B, C] : [A, D, C, B]);
  } else {
    assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
    assert.deepEqual(await snapshot(page), before, 'changed native bindings must not inherit the completed proof');
  }
});

for (const suite of [false, true]) for (const change of ['intact', 'missing-id', 'wrong-id-from-missing', 'owner', 'entry', 'list'])
test(`confirmed miniplayer proof checks native watch adoption (${suite ? 'Suite' : 'source'}, ${change})`, async t => {
  const page = await open(t, { suite, sheet: true, homeMiniplayer: true });
  await page.evaluate(change => {
    const player = document.getElementById('movie_player');
    player.getPlaylistId = () => change === 'missing-id' || change === 'wrong-id-from-missing' ? null : 'TLPQfixture';
    player.getPlaylist = () => ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'];
  }, change);
  await choose(page, C);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  await page.evaluate(change => {
    const player = document.getElementById('movie_player');
    const panel = document.querySelector('ytd-miniplayer ytd-playlist-panel-renderer');
    document.querySelector('#primary').append(player);
    document.querySelector('#secondary').append(panel);
    if (change === 'owner') panel.polymerController = { ...panel.polymerController };
    if (change === 'entry') panel.polymerController.data.contents[1].playlistPanelVideoRenderer.playlistSetVideoId += '-changed';
    if (change === 'missing-id') player.getPlaylistId = () => 'TLPQfixture';
    if (change === 'list' || change === 'wrong-id-from-missing') player.getPlaylistId = () => 'TLPQother';
  }, change);
  const before = await snapshot(page);
  await choose(page, D);
  if (change === 'intact' || change === 'missing-id') {
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
    const after = await snapshot(page);
    assert.deepEqual(after.ids, [A, D, C, B]);
    assert.deepEqual(after.adds.map(command => command.videoId), [D]);
    assert.equal(after.playing, before.playing);
  } else {
    assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
    assert.deepEqual(await snapshot(page), before, 'changed native bindings must not inherit the completed proof');
  }
});

for (const suite of [false, true]) for (const change of ['intact', 'owner', 'entry', 'wrong-id'])
test(`confirmed queue survives miniplayer watch miniplayer round trip (${suite ? 'Suite' : 'source'}, ${change})`, async t => {
  const page = await open(t, { suite, sheet: true, homeMiniplayer: true });
  await page.evaluate(() => {
    const player = document.getElementById('movie_player');
    player.getPlaylistId = () => null;
    player.getPlaylist = () => ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'];
  });
  await choose(page, C);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  await page.evaluate(() => {
    const player = document.getElementById('movie_player');
    const panel = document.querySelector('ytd-miniplayer ytd-playlist-panel-renderer');
    document.querySelector('#primary').append(player); document.querySelector('#secondary').append(panel);
    player.getPlaylistId = () => 'TLPQfixture';
  });
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  await page.evaluate(change => {
    const player = document.getElementById('movie_player'), panel = document.querySelector('ytd-playlist-panel-renderer');
    document.querySelector('ytd-miniplayer').append(player, panel);
    player.getPlaylistId = () => change === 'wrong-id' ? 'TLPQother' : null;
    if (change === 'owner') panel.polymerController = { ...panel.polymerController };
    if (change === 'entry') panel.polymerController.data.contents[1].playlistPanelVideoRenderer.playlistSetVideoId += '-changed';
  }, change);
  const before = await snapshot(page);
  await choose(page, B);
  if (change === 'intact') {
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
    const after = await snapshot(page);
    assert.deepEqual(after.ids, [A, B, D, C]);
    assert.deepEqual(after.adds, before.adds, 'an existing video is moved without appending again');
    assert.equal(after.playing, before.playing);
  } else {
    assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
    assert.deepEqual(await snapshot(page), before, 'changed queue bindings cannot inherit round-trip proof');
  }
});

// Duplicate video IDs remain distinct native playlist entries. The standard
// fixture's set IDs are video-derived, so use this helper when testing them.
async function distinctQueue(page, entries) {
  await page.evaluate(entries => {
    const f = queueFixture;
    f.entries = entries.map(([videoId, playlistSetVideoId]) => ({ videoId, playlistSetVideoId }));
    f.render = () => {
      f.ids = f.entries.map(entry => entry.videoId);
      const previous = f.owner.data;
      f.bind({ ...previous, totalVideos: f.entries.length, currentIndex: f.ids.indexOf(f.current),
        contents: f.entries.map(entry => ({ playlistPanelVideoRenderer: { ...entry, selected: entry.videoId === f.current } })) });
      window.dispatchEvent(new CustomEvent('yt-playlist-data-updated'));
    };
    f.owner.handleDrop = ({ currDragItem }) => {
      f.moves.push(currDragItem.data.videoId);
      f.entries = [...currDragItem.parentNode.children].map(row => ({
        videoId: row.data.videoId, playlistSetVideoId: row.data.playlistSetVideoId,
      }));
      f.render();
    };
    f.render();
  }, entries);
}

test("the native menu stamps Play next directly above Add to queue without changing the source menu", async t => {
  const page = await open(t);
  await page.evaluate(id => queueFixture.open(id), D);
  assert.deepEqual(await page.getByRole("menuitem").allTextContents(), ["Play next in queue", "Add to queue"]);
  assert.equal(await page.evaluate(() => queueFixture.nativeItems.length), 1);
  await page.evaluate(id => queueFixture.open(id), B);
  assert.equal(await page.getByRole("menuitem", { name: "Play next in queue" }).count(), 1);
});

test('the current sheet keeps native sizing, opaque props and the untouched source menu', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(id => queueFixture.open(id), D);
  await page.waitForFunction(() => queueFixture.refits === 1);
  assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['Play next in queue', 'Add to queue']);
  assert.deepEqual(await page.evaluate(() => ({
    opaque: typeof queueFixture.popup.data === 'symbol',
    originalItems: queueFixture.nativeItems.length,
    headerPreserved: queueFixture.popup.componentProps.data().header === queueFixture.nativeSheetData.header,
    originalCommand: queueFixture.popup.componentProps.data().content.listViewModel.listItems[1] === queueFixture.nativeItems[0],
  })), { opaque: true, originalItems: 1, headerPreserved: true, originalCommand: true });
  const boxes = await page.getByRole('menuitem').evaluateAll(rows => rows.map(row => ({ height: row.getBoundingClientRect().height, width: row.getBoundingClientRect().width })));
  assert.deepEqual(boxes[0], boxes[1]);
  await page.evaluate(() => queueFixture.popup.dispatchEvent(new CustomEvent('yt-popup-opened', { bubbles: true })));
  assert.equal(await page.getByRole('menuitem', { name: 'Play next in queue' }).count(), 1);
});

for (const key of ['Enter', ' ']) test(`current sheet ${key === ' ' ? 'Space' : key} activation uses the native app resolver once`, async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(id => queueFixture.open(id), D);
  const action = page.getByRole('menuitem', { name: 'Play next in queue', exact: true });
  await action.focus(); await action.press(key);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.equal((await snapshot(page)).adds.length, 1);
});

for (const sheet of [false, true]) test(`${sheet ? 'current sheet' : 'legacy menu'} uses the native command router when no resolver is exposed`, async t => {
  const page = await open(t, { sheet });
  await page.evaluate(() => {
    const app = document.querySelector('ytd-app');
    delete app.resolveCommand;
    if (queueFixture.popup.polymerController) delete queueFixture.popup.polymerController.resolveCommand;
    queueFixture.nativeRoutes = [];
    app.addEventListener('yt-action', event => {
      const action = event.detail;
      if (action.actionName !== 'yt-command-executor-command') return;
      queueFixture.nativeRoutes.push({ bubbles: event.bubbles, composed: event.composed,
        optional: action.optionalAction, sameSource: action.args[1] === queueFixture.popup });
      queueFixture.resolveNative(action.args[0]);
      action.returnValue.push(undefined); // Native acknowledgement is not a truthy result.
    });
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual(await page.evaluate(() => queueFixture.nativeRoutes), [
    { bubbles: true, composed: true, optional: false, sameSource: true },
  ]);
});

test('the generated Suite uses native dispatch without an exposed app resolver', { timeout: 20000 }, async t => {
  const page = await open(t, { sheet: true, suite: true });
  await page.evaluate(() => {
    const app = document.querySelector('ytd-app'); delete app.resolveCommand;
    app.addEventListener('yt-action', event => {
      if (event.detail.actionName !== 'yt-command-executor-command') return;
      queueFixture.resolveNative(event.detail.args[0]); event.detail.returnValue.push(undefined);
    });
  });
  const before = await snapshot(page);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  const after = await snapshot(page);
  assert.deepEqual(after.ids, [A, D, B, C]); assert.equal(after.adds.length, 1);
  assert.equal(after.playing, before.playing); assert.equal(after.url, before.url);
  assert.equal(after.title, before.title); assert.equal(after.comments, before.comments);
});

for (const onHost of [true, false]) test(`a ${onHost ? 'host' : 'controller'} resolver retains its receiver when the other object lacks one`, async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(onHost => {
    const app = document.querySelector('ytd-app');
    app.polymerController = {}; delete app.resolveCommand;
    const receiver = onHost ? app : app.polymerController;
    receiver.resolveCommand = function(endpoint) {
      queueFixture.correctReceiver = this === receiver;
      return queueFixture.resolveNative(endpoint);
    };
  }, onHost);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal(await page.evaluate(() => queueFixture.correctReceiver), true);
  assert.equal((await snapshot(page)).adds.length, 1);
});

test('an existing queued video needs neither an exposed resolver nor a command router', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(() => { delete document.querySelector('ytd-app').resolveCommand; });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('an unacknowledged native dispatch is attempted once without automatic retries', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(() => {
    const app = document.querySelector('ytd-app'); delete app.resolveCommand;
    queueFixture.dispatchAttempts = 0;
    app.addEventListener('yt-action', event => {
      if (event.detail.actionName === 'yt-command-executor-command') queueFixture.dispatchAttempts++;
    });
  });
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /could not accept/);
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => queueFixture.dispatchAttempts), 1);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test('a rejected direct dispatch never falls through to a second native route', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(() => {
    const app = document.querySelector('ytd-app'); queueFixture.fallbackAttempts = 0;
    app.resolveCommand = command => { queueFixture.resolveNative(command); return false; };
    app.addEventListener('yt-action', event => {
      if (event.detail.actionName === 'yt-command-executor-command') queueFixture.fallbackAttempts++;
    });
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.ids.length === 4);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.equal(await page.evaluate(() => queueFixture.fallbackAttempts), 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test('a preflight failure does not consume an otherwise reusable menu selection', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(id => { queueFixture.owner.canReorder = false; queueFixture.open(id); }, D);
  const action = page.getByRole('menuitem', { name: 'Play next in queue', exact: true });
  await action.click();
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.equal(await action.isVisible(), false);
  await page.evaluate(id => { queueFixture.owner.canReorder = true; queueFixture.open(id); }, D);
  await action.click();
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
});

for (const suite of [false, true]) for (const homePath of ['/', '/results?search_query=fixture']) test(`${homePath === '/' ? 'Home' : 'search'} miniplayer uses its verified native queue when the player reports no playlist ID (${suite ? 'complete Suite' : 'source'})`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, homePath, suite });
  const before = await snapshot(page);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  const after = await snapshot(page);
  assert.deepEqual(after.ids, [A, D, B, C]);
  assert.equal(after.adds.length, 1);
  assert.equal(after.playing, before.playing);
  assert.equal(after.url, before.url);
  assert.equal(after.title, before.title);
  assert.equal(after.comments, before.comments);
});

for (const homePath of ['/', '/results?search_query=fixture']) for (const staleSelection of ['duplicate', 'wrong-only', 'missing']) test(`${homePath === '/' ? 'Home' : 'search'} Play next uses the verified current index despite ${staleSelection} display selection`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, homePath });
  await page.evaluate(staleSelection => {
    const videos = queueFixture.owner.data.contents.map(item => item.playlistPanelVideoRenderer);
    for (const video of videos) video.selected = staleSelection === 'duplicate'
      ? ['aaaaaaaaaaa', 'ccccccccccc'].includes(video.videoId)
      : staleSelection === 'wrong-only' && video.videoId === 'ccccccccccc';
  }, staleSelection);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.equal((await snapshot(page)).playing, A);
});

test('a stale first-row marker cannot override the verified middle playing index for an existing queued video', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, current: B });
  await page.evaluate(() => {
    for (const item of queueFixture.owner.data.contents) {
      item.playlistPanelVideoRenderer.selected = item.playlistPanelVideoRenderer.videoId === 'aaaaaaaaaaa';
    }
  });
  await choose(page, A);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [B, A, C]);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.equal((await snapshot(page)).playing, B);
});

for (const fault of ['wrong-index', 'negative-index', 'out-of-range-index', 'invalid-index', 'null-index', 'undefined-index', 'ambiguous-current', 'incomplete']) test(`Play next refuses ${fault} even when display selection identifies the player`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(fault => {
    const data = queueFixture.owner.data;
    if (fault === 'wrong-index') data.currentIndex = 1;
    if (fault === 'negative-index') data.currentIndex = -1;
    if (fault === 'out-of-range-index') data.currentIndex = 99;
    if (fault === 'invalid-index') data.currentIndex = '0';
    if (fault === 'null-index') data.currentIndex = null;
    if (fault === 'undefined-index') data.currentIndex = undefined;
    if (fault === 'ambiguous-current') data.contents[2].playlistPanelVideoRenderer.videoId = 'aaaaaaaaaaa';
    if (fault === 'incomplete') data.totalVideos++;
  }, fault);
  const before = await snapshot(page);
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.deepEqual(await snapshot(page), before);
});

for (const replaced of [false, true]) for (const suite of [false, true]) test(`Play next ${replaced ? 'rejects a changed queue ID during' : 'loads'} a recognised miniplayer continuation (${suite ? 'compiled suite' : 'source'})`, { timeout: 20000 }, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, suite });
  await page.evaluate(() => {
    const panel = queueFixture.mini.querySelector('ytd-playlist-panel-renderer');
    panel.style.cssText = 'display:block;height:70px;overflow-y:auto';
    for (const row of panel.querySelectorAll('ytd-playlist-panel-video-renderer')) row.style.height = '50px';
    const continuation = document.createElement('ytd-continuation-item-renderer');
    continuation.style.cssText = 'display:block;height:20px';
    panel.append(continuation);
    queueFixture.owner.data.totalVideos = 4;
    panel.addEventListener('scroll', () => {
      if (!panel.scrollTop || queueFixture.continuationRequested) return;
      queueFixture.continuationRequested = true;
      setTimeout(() => {
        queueFixture.ids.push('eeeeeeeeeee');
        queueFixture.render();
        continuation.remove();
      }, 80);
    });
  });
  if (replaced) await page.evaluate(() => {
    const render = queueFixture.render;
    queueFixture.render = () => { render(); queueFixture.owner.data.playlistId = 'TLPQdifferent'; };
  });
  await choose(page, D);
  if (replaced) {
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('queue changed'));
    const result = await snapshot(page);
    assert.deepEqual(result.adds, []);
    assert.deepEqual(result.moves, []);
    assert.equal(result.playing, A);
    return;
  }
  await page.waitForFunction(() => queueFixture.moves.length === 1, { timeout: 10000 });
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C, 'eeeeeeeeeee']);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.equal((await snapshot(page)).playing, A);
  assert.equal(await page.evaluate(() => queueFixture.mini.querySelector('ytd-playlist-panel-renderer').scrollTop), 0);
});

test('Play next loads multiple continuation pages without changing playback', { timeout: 20000 }, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(() => {
    const panel = queueFixture.mini.querySelector('ytd-playlist-panel-renderer');
    panel.style.cssText = 'display:block;height:70px;overflow-y:auto';
    for (const row of panel.querySelectorAll('ytd-playlist-panel-video-renderer')) row.style.height = '50px';
    const continuation = document.createElement('ytd-continuation-item-renderer');
    continuation.style.cssText = 'display:block;height:20px'; panel.append(continuation);
    queueFixture.owner.data.totalVideos = 5;
    let busy = false, step = 0;
    panel.addEventListener('scroll', () => {
      if (!panel.scrollTop || busy || step >= 2) return;
      busy = true;
      setTimeout(() => {
        queueFixture.ids.push(step++ ? 'fffffffffff' : 'eeeeeeeeeee');
        queueFixture.render();
        if (step < 2) queueFixture.owner.data.totalVideos = 5;
        else continuation.remove();
        busy = false;
      }, 80);
    });
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1, { timeout: 10000 });
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C, 'eeeeeeeeeee', 'fffffffffff']);
  assert.equal((await snapshot(page)).playing, A);
});

test('a queue order change while its continuation loads cancels Play next', { timeout: 20000 }, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(() => {
    const panel = queueFixture.mini.querySelector('ytd-playlist-panel-renderer');
    panel.style.cssText = 'display:block;height:70px;overflow-y:auto';
    for (const row of panel.querySelectorAll('ytd-playlist-panel-video-renderer')) row.style.height = '50px';
    const continuation = document.createElement('ytd-continuation-item-renderer');
    continuation.style.cssText = 'display:block;height:20px';
    panel.append(continuation);
    queueFixture.owner.data.totalVideos = 4;
    panel.addEventListener('scroll', () => {
      if (!panel.scrollTop || queueFixture.continuationRequested) return;
      queueFixture.continuationRequested = true;
      setTimeout(() => {
        queueFixture.ids = ['aaaaaaaaaaa', 'ccccccccccc', 'bbbbbbbbbbb', 'eeeeeeeeeee'];
        queueFixture.render();
        continuation.remove();
      }, 80);
    });
  });
  await choose(page, D);
  await page.waitForFunction(() =>
    document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('queue changed'));
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.equal((await snapshot(page)).moves.length, 0);
  assert.equal((await snapshot(page)).playing, A);
});

test('an incomplete queue without a native continuation explains why Play next cannot proceed', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(() => { queueFixture.owner.data.totalVideos++; });
  await choose(page, D);
  await page.waitForFunction(() =>
    document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('not loaded the complete queue'));
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('a foreign visible queue prevents continuing a partially loaded miniplayer queue', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(() => {
    const panel = queueFixture.mini.querySelector('ytd-playlist-panel-renderer');
    panel.style.cssText = 'display:block;height:70px;overflow-y:auto';
    for (const row of panel.querySelectorAll('ytd-playlist-panel-video-renderer')) row.style.height = '50px';
    const continuation = document.createElement('ytd-continuation-item-renderer');
    continuation.style.cssText = 'display:block;height:20px'; panel.append(continuation);
    queueFixture.owner.data.totalVideos = 4;
    const foreign = panel.cloneNode(true);
    foreign.polymerController = queueFixture.owner;
    document.querySelector('ytd-app').append(foreign);
  });
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.equal(await page.evaluate(() => queueFixture.mini.querySelector('ytd-playlist-panel-renderer').scrollTop), 0);
  assert.equal((await snapshot(page)).adds.length, 0);
});

for (const sheet of [false, true]) for (const state of ['accepted', 'rejected', 'already-playing', 'preparing']) test(`${sheet ? 'current sheet' : 'legacy menu'} dismisses Play next for an ${state} selection`, async t => {
  const page = await open(t, { sheet, homeMiniplayer: true, collapsed: state === 'preparing', stampDelay: 120 });
  if (state === 'rejected') await page.evaluate(() => { queueFixture.owner.canReorder = false; });
  await choose(page, state === 'already-playing' ? A : D);
  assert.equal(await page.evaluate(() => queueFixture.popup.getClientRects().length), 0);
  if (state === 'accepted' || state === 'preparing') {
    await page.waitForFunction(() => queueFixture.moves.length === 1);
    assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
    assert.equal((await snapshot(page)).adds.length, 1);
  } else {
    assert.equal((await snapshot(page)).adds.length, 0);
    assert.deepEqual((await snapshot(page)).moves, []);
  }
});

test('Play next uses the dropdown controller close with its original receiver when the host method is absent', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(() => {
    const dropdown = queueFixture.popup.closest('tp-yt-iron-dropdown');
    delete dropdown.close;
    const owner = dropdown.polymerController = {
      close() { queueFixture.correctCloseReceiver = this === owner; queueFixture.popup.style.display = 'none'; },
    };
  });
  await choose(page, D);
  assert.equal(await page.evaluate(() => queueFixture.correctCloseReceiver), true);
  assert.equal(await page.evaluate(() => queueFixture.popup.getClientRects().length), 0);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
});

for (const sheet of [false, true]) test(`${sheet ? 'current sheet' : 'legacy menu'} uses the scoped native close action when no dropdown close is exposed`, async t => {
  const page = await open(t, { sheet });
  await page.evaluate(() => {
    const dropdown = queueFixture.popup.closest('tp-yt-iron-dropdown');
    delete dropdown.close;
    queueFixture.closeActions = [];
    document.querySelector('ytd-app').addEventListener('yt-action', event => {
      if (event.detail.actionName !== 'yt-close-popup-action') return;
      queueFixture.closeActions.push({ args: event.detail.args, optional: event.detail.optionalAction,
        target: event.target.localName, bubbles: event.bubbles, composed: event.composed });
      queueFixture.popup.style.display = 'none';
    });
  });
  await choose(page, D);
  assert.deepEqual(await page.evaluate(() => queueFixture.closeActions), [{
    args: [sheet ? 'yt-sheet-view-model' : 'ytd-menu-popup-renderer'], optional: false,
    target: sheet ? 'yt-sheet-view-model' : 'ytd-menu-popup-renderer', bubbles: true, composed: true,
  }]);
  assert.equal(await page.evaluate(() => queueFixture.popup.getClientRects().length), 0);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
});

test('native popup teardown happens after direct dispatch and cannot discard the command', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(() => {
    const dropdown = queueFixture.popup.closest('tp-yt-iron-dropdown');
    dropdown.close = () => {
      queueFixture.addsAtClose = queueFixture.adds.length;
      delete document.querySelector('ytd-app').resolveCommand;
      queueFixture.popup.remove();
    };
  });
  await choose(page, D);
  assert.equal(await page.evaluate(() => queueFixture.addsAtClose), 1);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal((await snapshot(page)).adds.length, 1);
});

test('Home preparation can dispatch once after the selected native popup has been dismissed and disposed', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true, stampDelay: 120 });
  await page.evaluate(() => {
    const dropdown = queueFixture.popup.closest('tp-yt-iron-dropdown');
    dropdown.close = () => {
      queueFixture.popup.remove();
      queueFixture.popup.componentProps.data = () => { throw new Error('disposed sheet'); };
    };
  });
  await choose(page, D);
  assert.equal(await page.evaluate(() => queueFixture.popup.isConnected), false);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.equal((await snapshot(page)).adds.length, 1);
});

for (const ambiguous of [false, true]) test(`a legacy model without currentIndex ${ambiguous ? 'rejects ambiguous' : 'retains single-current'} selection`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(ambiguous => {
    delete queueFixture.owner.data.currentIndex;
    if (ambiguous) queueFixture.owner.data.contents[2].playlistPanelVideoRenderer.selected = true;
  }, ambiguous);
  await choose(page, D);
  if (ambiguous) {
    assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
    assert.equal((await snapshot(page)).adds.length, 0);
    assert.deepEqual((await snapshot(page)).moves, []);
  } else {
    await page.waitForFunction(() => queueFixture.moves.length === 1);
    assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
    assert.equal((await snapshot(page)).adds.length, 1);
  }
});

test('collapsed Home queue is expanded and verified before adding, then moves the video exactly once', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true, stampDelay: 160 });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal(await page.evaluate(() => queueFixture.addsAtExpansion), 0);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.equal((await snapshot(page)).adds.length, 1);
});

async function panelLessNativeQueue(page, fault = '') {
  await page.evaluate(fault => {
    const f = queueFixture, player = document.getElementById('movie_player');
    const panel = f.mini.querySelector('ytd-playlist-panel-renderer');
    panel.remove(); f.queueToggle.closest('ytd-miniplayer-info-bar').remove();
    player.getPlaylistId = () => 'TLPQfixture';
    player.getPlayerState = () => 2;
    player.querySelector('video').dispatchEvent(new Event('ended', { bubbles: true }));
    f.restoreCommands = 0;
    const dispatch = endpoint => {
      const command = endpoint.signalServiceEndpoint.actions[0].addToPlaylistCommand;
      f.restoreCommands++;
      if (command.openMiniplayer !== true) return false;
      if (fault === 'rejected') return false;
      if (fault === 'early-panel') { f.mini.append(panel); f.render(); }
      f.resolveNative(endpoint);
      if (fault === 'missing-panel') return true;
      setTimeout(() => {
        if (fault === 'wrong-order') f.ids.reverse();
        if (fault === 'wrong-player') { f.current = 'bbbbbbbbbbb'; fixture.playerId = f.current; }
        f.render();
        if (fault === 'wrong-list') f.owner.data.playlistId = 'TLPQother';
        if (fault === 'duplicate-entry') {
          const videos = f.owner.data.contents.map(item => item.playlistPanelVideoRenderer);
          videos[1].playlistSetVideoId = videos[0].playlistSetVideoId;
        }
        f.mini.append(panel);
        window.dispatchEvent(new Event('yt-playlist-data-updated'));
      }, 80);
      return true;
    };
    document.querySelector('ytd-app').resolveCommand = dispatch;
    if (f.popup.polymerController?.resolveCommand) f.popup.polymerController.resolveCommand = dispatch;
  }, fault);
}

for (const suite of [false, true]) for (const sheet of [false, true]) test(`panel-less native queue is restored before Play next (${suite ? 'complete Suite' : 'source'}, ${sheet ? 'sheet' : 'legacy'})`,async t=>{
  const page=await open(t,{suite,sheet,homeMiniplayer:true});
  await panelLessNativeQueue(page);
  const before=await snapshot(page);
  await choose(page,D);
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  const after=await snapshot(page);
  assert.deepEqual(after.ids,[A,D,B,C]);assert.equal(after.adds.length,1);
  assert.equal(after.adds[0].openMiniplayer,true);
  assert.equal(await page.evaluate(()=>queueFixture.restoreCommands),1);
  assert.equal(after.playing,before.playing);assert.equal(after.url,before.url);
  assert.equal(after.title,before.title);assert.equal(after.comments,before.comments);
});

for (const suite of [false, true]) for (const sheet of [false, true]) test(`panel-less restoration waits when the native panel returns before the append (${suite ? 'complete Suite' : 'source'}, ${sheet ? 'sheet' : 'legacy'})`, async t => {
  const page = await open(t, { suite, sheet, homeMiniplayer: true, delay: 180 });
  await panelLessNativeQueue(page, 'early-panel');
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  const after = await snapshot(page);
  assert.deepEqual(after.ids, [A, D, B, C]);
  assert.equal(after.adds.length, 1);
  assert.equal(await page.evaluate(() => queueFixture.restoreCommands), 1);
});

for(const fault of ['wrong-order','wrong-player','wrong-list','duplicate-entry']) test(`panel-less native queue refuses a changed ${fault} after one native append`,async t=>{
  const page=await open(t,{sheet:true,homeMiniplayer:true});await panelLessNativeQueue(page,fault);
  await choose(page,D);await page.waitForFunction(()=>queueFixture.ids.length===4);
  await page.waitForTimeout(250);
  assert.equal((await snapshot(page)).adds.length,1);assert.deepEqual((await snapshot(page)).moves,[]);
  assert.equal(await page.evaluate(()=>queueFixture.restoreCommands),1);
});

test('panel-less native queue never appends an already queued target',async t=>{
  const page=await open(t,{sheet:true,homeMiniplayer:true});await panelLessNativeQueue(page);
  await choose(page,C);await page.waitForTimeout(100);
  assert.equal((await snapshot(page)).adds.length,0);assert.deepEqual((await snapshot(page)).moves,[]);
  assert.equal(await page.evaluate(()=>queueFixture.restoreCommands),0);
});

for (const fault of ['duplicate-ids', 'unknown-list', 'ad-showing']) test(`panel-less native queue refuses restoration for ${fault}`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await panelLessNativeQueue(page);
  await page.evaluate(fault => {
    const player = document.getElementById('movie_player');
    if (fault === 'duplicate-ids') player.getPlaylist = () => ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'bbbbbbbbbbb'];
    if (fault === 'unknown-list') player.getPlaylistId = () => '';
    if (fault === 'ad-showing') player.classList.add('ad-showing');
  }, fault);
  await choose(page, D);
  await page.waitForTimeout(100);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.equal(await page.evaluate(() => queueFixture.restoreCommands), 0);
});

test('panel-less native queue does not retry a rejected restoration command', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await panelLessNativeQueue(page, 'rejected');
  await choose(page, D);
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => queueFixture.restoreCommands), 1);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test('panel-less native queue times out without retrying when its panel never returns', { timeout: 15000 }, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await panelLessNativeQueue(page, 'missing-panel');
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('could not move'), null, { timeout: 11000 });
  assert.equal(await page.evaluate(() => queueFixture.restoreCommands), 1);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).moves, []);
});

for (const fault of ['wrong-native-list', 'wrong-order', 'wrong-owner', 'missing-playlist-api', 'duplicate-current']) test(`Home miniplayer fails closed for ${fault} without appending`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(fault => {
    const player = document.getElementById('movie_player');
    if (fault === 'wrong-native-list') player.getPlaylistId = () => 'TLPQother';
    if (fault === 'wrong-order') player.getPlaylist = () => [...queueFixture.ids].reverse();
    if (fault === 'wrong-owner') document.querySelector('#secondary').append(document.querySelector('ytd-miniplayer ytd-playlist-panel-renderer'));
    if (fault === 'missing-playlist-api') delete player.getPlaylist;
    if (fault === 'duplicate-current') player.getPlaylist = () => [queueFixture.current, ...queueFixture.ids];
  }, fault);
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

for (const fault of ['missing', 'invalid', 'empty']) test(`a known miniplayer queue without a panel fails closed when its playlist API is ${fault}`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true });
  await page.evaluate(fault => {
    const player = document.getElementById('movie_player');
    player.getPlaylistId = () => 'TLPQfixture';
    if (fault === 'missing') delete player.getPlaylist;
    if (fault === 'invalid') player.getPlaylist = () => ['not-a-video-id'];
    if (fault === 'empty') player.getPlaylist = () => [];
  }, fault);
  const before = await snapshot(page);
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  await page.waitForTimeout(100);
  assert.deepEqual(await snapshot(page), before);
  assert.equal(await page.evaluate(() => queueFixture.queueToggle.getAttribute('aria-expanded')), 'false');
});

for (const fault of ['missing', 'invalid', 'empty']) test(`a known miniplayer queue retains its verified panel fallback when its playlist API is ${fault}`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(fault => {
    const player = document.getElementById('movie_player');
    player.getPlaylistId = () => 'TLPQfixture';
    if (fault === 'missing') delete player.getPlaylist;
    if (fault === 'invalid') player.getPlaylist = () => ['not-a-video-id'];
    if (fault === 'empty') player.getPlaylist = () => [];
  }, fault);
  const before = await snapshot(page);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  const after = await snapshot(page);
  assert.deepEqual(after.ids, [A, D, B, C]);
  assert.equal(after.adds.length, 1);
  assert.equal(after.playing, before.playing);
  assert.equal(after.url, before.url);
  assert.equal(after.title, before.title);
  assert.equal(after.comments, before.comments);
});

test('a Home warning followed by a collapsed-queue retry adds and moves only once', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, stampDelay: 120 });
  await page.evaluate(() => { queueFixture.owner.canReorder = false; });
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.equal((await snapshot(page)).adds.length, 0);
  await page.evaluate(() => { queueFixture.owner.canReorder = true; });
  // A real collapse gesture starts a new activation. A synthetic click leaves
  // the retry in the first activation, which is guarded against duplicates.
  await page.locator('ytd-miniplayer-info-bar button').click();
  assert.equal(await page.evaluate(() => queueFixture.queueToggle.getAttribute('aria-expanded')), 'false');
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.equal(await page.evaluate(() => queueFixture.addsAtExpansion), 0);
});

for (const hidden of [false, true]) test(`Home miniplayer with a ${hidden ? 'hidden' : 'visible'} native panel refuses an unexpectedly empty player playlist`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(hidden => {
    document.getElementById('movie_player').getPlaylist = () => [];
    if (hidden) document.querySelector('ytd-miniplayer ytd-playlist-panel-renderer').style.display = 'none';
  }, hidden);
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test('a Home miniplayer can move an already queued video without adding it again', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true, stampDelay: 80 });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('a standalone Home miniplayer can still create a queue', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, ids: null });
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids, [A, D]);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).moves, []);
});

for (const suite of [false, true]) for (const missingId of [null, '']) test(`a miniplayer with a null playlist and ${missingId === null ? 'null' : 'empty'} list ID creates a queue (${suite ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { suite, sheet: true, homeMiniplayer: true, ids: null });
  await page.evaluate(missingId => {
    const player = document.getElementById('movie_player');
    player.getPlaylistId = () => missingId;
    player.getPlaylist = () => queueFixture.seed ? [...queueFixture.ids] : null;
    player.getPlaylistIndex = () => queueFixture.seed ? queueFixture.ids.indexOf(queueFixture.current) : -1;
    queueFixture.queueToggle.remove();
    const panel = queueFixture.mini.querySelector('ytd-playlist-panel-renderer');
    panel.remove();
    const app = document.querySelector('ytd-app');
    const resolve = app.resolveCommand;
    app.resolveCommand = function(command) {
      const result = resolve.call(this, command);
      queueFixture.mini.append(panel);
      return result;
    };
  }, missingId);
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids, [A, D]);
  assert.equal((await snapshot(page)).adds.length, 1);
});

for (const indicator of ['toggle', 'panel', 'index', 'list-id']) test(`a null miniplayer playlist with a ${indicator} queue indicator cannot create a queue`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, ids: null });
  await page.evaluate(indicator => {
    const player = document.getElementById('movie_player');
    player.getPlaylist = () => null;
    player.getPlaylistIndex = () => indicator === 'index' ? 0 : -1;
    player.getPlaylistId = () => indicator === 'list-id' ? 'TLPQfixture' : null;
    if (indicator !== 'toggle') queueFixture.queueToggle.remove();
    if (indicator !== 'panel') queueFixture.mini.querySelector('ytd-playlist-panel-renderer')?.remove();
  }, indicator);
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
  assert.equal((await snapshot(page)).adds.length, 0);
});

for (const suite of [false, true]) for (const sameVideo of [false, true]) test(
  `reused miniplayer distinguishes a new standalone video from a temporarily missing queue (${suite ? 'Suite' : 'source'}, same video ${sameVideo})`, async t => {
    const page = await open(t, { suite, sheet: true, homeMiniplayer: true });
    await choose(page, D);
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
    assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
    const anchor = sameVideo ? A : 'eeeeeeeeeee';
    await page.evaluate(anchor => {
      dispatchEvent(new Event('yt-navigate-start'));
      const f = queueFixture;
      const player = f.mini.querySelector('#movie_player');
      const panel = f.mini.querySelector('ytd-playlist-panel-renderer');
      f.queueToggle.remove(); panel.remove();
      f.seed = false; f.ids = []; f.current = fixture.playerId = anchor;
      player.getPlaylist = () => f.seed ? [...f.ids] : null;
      player.getPlaylistIndex = () => f.seed ? f.ids.indexOf(anchor) : -1;
      const app = document.querySelector('ytd-app'), resolve = app.resolveCommand;
      app.resolveCommand = function (command) {
        const result = resolve.call(this, command);
        f.mini.append(panel);
        return result;
      };
      dispatchEvent(new Event('yt-navigate-finish'));
      dispatchEvent(new Event('yt-playlist-data-updated'));
    }, anchor);
    await choose(page, C);
    if (sameVideo) {
      assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /still updating/);
      assert.deepEqual((await snapshot(page)).adds.map(command => command.videoId), [D]);
    } else {
      await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
      const after = await snapshot(page);
      assert.deepEqual(after.adds.map(command => command.videoId), [D, C]);
      assert.deepEqual(after.ids, [anchor, C]);
      assert.equal(after.playing, anchor);
    }
  });

test('Home queue identification ignores a retained hidden watch-page panel', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true });
  await page.evaluate(() => {
    const stale = document.createElement('ytd-playlist-panel-renderer');
    stale.style.display = 'none';
    stale.polymerController = { canReorder: false, data: { playlistId: 'TLPQold', contents: [] } };
    document.querySelector('#secondary').prepend(stale);
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
});

for (const cancellation of ['navigation', 'playback', 'playlist']) test(`Home queue preparation is cancelled by ${cancellation} without appending`, async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true, stampDelay: 350 });
  await choose(page, D);
  await page.evaluate(cancellation => {
    if (cancellation === 'navigation') window.dispatchEvent(new Event('yt-navigate-start'));
    if (cancellation === 'playback') { queueFixture.current = 'bbbbbbbbbbb'; fixture.playerId = queueFixture.current; }
    if (cancellation === 'playlist') queueFixture.ids.reverse();
    window.dispatchEvent(new Event('yt-playlist-data-updated'));
  }, cancellation);
  await page.waitForTimeout(500);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test('Home queue preparation times out without adding and allows a later clean retry', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true, stampDelay: 2300 });
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('Nothing was added'), null, { timeout: 3000 });
  assert.equal((await snapshot(page)).adds.length, 0);
  await page.waitForFunction(() => queueFixture.mini.querySelector('ytd-playlist-panel-renderer'));
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
});

test('Home preparation does not use unrelated player expand controls or append without a native queue header', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true });
  await page.evaluate(() => {
    queueFixture.queueToggle.remove();
    const unrelated = document.createElement('button'); unrelated.setAttribute('aria-expanded', 'false');
    unrelated.onclick = () => { queueFixture.unrelatedClicked = true; };
    document.getElementById('movie_player').append(unrelated);
  });
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /Expand the video player once/);
  assert.equal(await page.evaluate(() => Boolean(queueFixture.unrelatedClicked)), false);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('repeated requests during Home queue preparation cannot send another append', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, collapsed: true, stampDelay: 250 });
  await choose(page, D);
  await choose(page, C);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /Please wait/);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
});

test('a changed native Home queue ID cancels the move even if the player still reports no ID', async t => {
  const page = await open(t, { sheet: true, homeMiniplayer: true, delay: 150 });
  await choose(page, D);
  await page.evaluate(() => {
    const render = queueFixture.render;
    queueFixture.render = () => { render(); queueFixture.owner.data.playlistId = 'TLPQreplacement'; };
    queueFixture.render();
  });
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('The queue changed'));
  await page.waitForTimeout(200);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C, D]);
});

for (const fault of ['unmatched-binding', 'text-node', 'native-drag']) test(`Play next preflights ${fault} before appending`, async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(fault => {
    const items = document.querySelector('ytd-playlist-panel-renderer #items');
    if (fault === 'unmatched-binding') items.firstElementChild.data = { videoId: 'aaaaaaaaaaa', playlistSetVideoId: 'wrong' };
    if (fault === 'text-node') items.prepend(document.createTextNode(' '));
    if (fault === 'native-drag') queueFixture.owner.ytReorderableController = { native_dragListGroup: { isDragging: () => true } };
  }, fault);
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /Nothing was added/);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test('current sheet Add to queue and an existing native Play next remain unchanged', async t => {
  const page = await open(t, { sheet: true, nativeNext: true });
  await page.evaluate(id => queueFixture.open(id), D);
  assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['Native play next', 'Add to queue']);
  await page.getByRole('menuitem', { name: 'Add to queue', exact: true }).click();
  await page.waitForFunction(() => queueFixture.ids.length === 4);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C, D]);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test('an unsupported current sheet data getter keeps only its original native action', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(id => {
    queueFixture.popup.componentProps.data = () => { throw new Error('disposed native sheet'); };
    queueFixture.open(id);
  }, D);
  assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['Add to queue']);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('a recycled current sheet cannot reuse an entry from an obsolete model', async t => {
  const page = await open(t, { sheet: true });
  await page.evaluate(id => {
    queueFixture.open(id);
    const data = queueFixture.popup.componentProps.data();
    queueFixture.setSheetData({ ...data }); // Native replacement without another popup-open event.
  }, D);
  await page.getByRole('menuitem', { name: 'Play next in queue', exact: true }).click();
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

for (const sheet of [false, true]) for (const [name, ids, target, expected, moves] of [
  ["new video", [A, B, C], D, [A, D, B, C], [D]],
  ["already queued", [A, B, C], C, [A, C, B], [C]],
  ["already next", [A, B, C], B, [A, B, C], []],
  ["currently playing", [A, B, C], A, [A, B, C], []],
]) test(`${sheet ? 'current sheet' : 'legacy menu'} Play next handles ${name} without restarting the playing video`, async t => {
  const page = await open(t, { ids, sheet });
  const before = await snapshot(page);
  await choose(page, target);
  await page.waitForFunction(ids => JSON.stringify(queueFixture.ids) === JSON.stringify(ids), expected);
  const after = await snapshot(page);
  assert.deepEqual(after.ids, expected); assert.deepEqual(after.moves, moves);
  assert.equal(after.adds.length, name === "new video" ? 1 : 0);
  assert.deepEqual({ ...after, ids: before.ids, adds: before.adds, moves: before.moves }, before);
  if (after.adds.length) {
    assert.equal(after.adds[0].openMiniplayer, false);
    assert.equal(after.adds[0].onCreateListCommand.createPlaylistServiceEndpoint.params, "CAQ%3D");
  }
});

test("an earlier queued item moves after the current item via native keyboard activation", async t => {
  const page = await open(t, { ids: [B, A, C], current: A });
  await choose(page, B, { keyboard: true });
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

for (const homeMiniplayer of [false, true]) for (const sheet of [false, true]) {
  test(`${homeMiniplayer ? 'Home miniplayer' : 'watch queue'} ${sheet ? 'sheet' : 'legacy menu'} leaves duplicates alone when the video is already next`, async t => {
    const page = await open(t, { ids: [B, A, C], current: A, homeMiniplayer, sheet });
    const entries = [[B, 'before'], [A, 'current'], [B, 'next']];
    await distinctQueue(page, entries);
    await choose(page, B);
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
    assert.deepEqual(await page.evaluate(() => queueFixture.entries.map(({ videoId, playlistSetVideoId }) => [videoId, playlistSetVideoId])), entries);
    assert.deepEqual((await snapshot(page)).moves, []);
    assert.equal((await snapshot(page)).adds.length, 0);
    assert.equal((await snapshot(page)).playing, A);
  });

  test(`${homeMiniplayer ? 'Home miniplayer' : 'watch queue'} ${sheet ? 'sheet' : 'legacy menu'} refuses ambiguous duplicates away from next`, async t => {
    const page = await open(t, { ids: [B, A, C], current: A, homeMiniplayer, sheet });
    const entries = [[B, 'before'], [A, 'current'], [C, 'next'], [B, 'after']];
    await distinctQueue(page, entries);
    await choose(page, B);
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('more than once'));
    assert.deepEqual(await page.evaluate(() => queueFixture.entries.map(({ videoId, playlistSetVideoId }) => [videoId, playlistSetVideoId])), entries);
    assert.deepEqual((await snapshot(page)).moves, []);
    assert.equal((await snapshot(page)).adds.length, 0);
    assert.equal((await snapshot(page)).playing, A);
  });
}

test('a duplicate current video remains an unsafe queue anchor', async t => {
  const page = await open(t, { ids: [A, B, C] });
  const entries = [[A, 'current'], [B, 'next'], [A, 'later']];
  await distinctQueue(page, entries);
  await choose(page, B);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('still updating'));
  assert.deepEqual(await page.evaluate(() => queueFixture.entries.map(({ videoId, playlistSetVideoId }) => [videoId, playlistSetVideoId])), entries);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('duplicate entries introduced while a native append is pending are not reordered', async t => {
  const page = await open(t, { ids: [A, B, C] });
  await distinctQueue(page, [[A, 'current'], [B, 'next'], [C, 'later']]);
  await page.evaluate(() => {
    queueFixture.popup.polymerController.resolveCommand = endpoint => {
      const command = endpoint.signalServiceEndpoint.actions[0].addToPlaylistCommand;
      queueFixture.adds.push(structuredClone(command));
      setTimeout(() => {
        queueFixture.entries.push({ videoId: command.videoId, playlistSetVideoId: 'external' },
          { videoId: command.videoId, playlistSetVideoId: 'appended' });
        queueFixture.render();
      }, 100);
      return true;
    };
  });
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('more than once'));
  assert.deepEqual((await snapshot(page)).ids, [A, B, C, D, D]);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.equal((await snapshot(page)).adds.length, 1);
});

test('a different duplicate cannot falsely confirm a committed native move', async t => {
  const page = await open(t, { ids: [A, C, B] });
  await distinctQueue(page, [[A, 'current'], [C, 'next'], [B, 'requested']]);
  await page.evaluate(() => {
    queueFixture.owner.handleDrop = ({ currDragItem }) => {
      queueFixture.moves.push(currDragItem.data.videoId);
      queueFixture.entries = [
        { videoId: 'aaaaaaaaaaa', playlistSetVideoId: 'current' },
        { videoId: 'bbbbbbbbbbb', playlistSetVideoId: 'different' },
        { videoId: 'ccccccccccc', playlistSetVideoId: 'next' },
        { videoId: 'bbbbbbbbbbb', playlistSetVideoId: 'requested' },
      ];
      queueFixture.render();
    };
  });
  await choose(page, B);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-yt-master-queue-status]').count(), 0);
  assert.deepEqual((await snapshot(page)).moves, [B]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test("an absent queue is created natively with the current video preserved", async t => {
  const page = await open(t, { ids: null, delay: 100 });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.ids.length === 2);
  assert.deepEqual((await snapshot(page)).ids, [A, D]);
  assert.equal((await snapshot(page)).playing, A);
});

for (const sheet of [false, true]) for (const type of ["yt-navigate-start", "pagehide"]) test(`${sheet ? 'current sheet' : 'legacy menu'} ${type} cancels deferred reordering`, async t => {
  const page = await open(t, { delay: 150, sheet });
  await choose(page, D);
  await page.evaluate(type => window.dispatchEvent(new Event(type)), type);
  await page.waitForTimeout(220);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.equal((await snapshot(page)).adds.length, 1);
});

test("queue auto-advance cancels the move instead of targeting another current video", async t => {
  const page = await open(t, { delay: 150 });
  await choose(page, D);
  await page.evaluate(id => { fixture.playerId = id; queueFixture.current = id; queueFixture.render(); }, B);
  await page.waitForTimeout(220);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.match(await page.locator('[role="status"]').last().textContent(), /Playback changed/);
});

test("YouTube's own Play next entry is not duplicated", async t => {
  const page = await open(t, { nativeNext: true });
  await page.evaluate(id => queueFixture.open(id), D);
  assert.deepEqual(await page.getByRole("menuitem").allTextContents(), ["Native play next", "Add to queue"]);
});

test("the ordinary Add to queue entry still appends normally", async t => {
  const page = await open(t);
  await page.evaluate(id => queueFixture.open(id), D);
  await page.getByRole("menuitem", { name: "Add to queue", exact: true }).click();
  await page.waitForFunction(() => queueFixture.ids.length === 4);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C, D]);
  assert.deepEqual((await snapshot(page)).moves, []);
});

for (const sheet of [false, true]) test(`the generated Suite provides the ${sheet ? 'current sheet' : 'legacy menu'} action and preserves title/comments`, { timeout: 20000 }, async t => {
  const page = await open(t, { suite: true, sheet });
  const before = await snapshot(page);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  const after = await snapshot(page);
  assert.deepEqual(after.ids, [A, D, B, C]);
  assert.equal(after.comments, before.comments); assert.equal(after.title, before.title);
  assert.equal(after.playing, before.playing); assert.equal(after.url, before.url);
});

for (const suite of [false, true]) {
  for (const state of ['shared', 'co-located', 'different ID', 'different order', 'hidden host', 'two candidates']) {
    test(`a collapsed native miniplayer queue requires a matching player and order (${suite ? 'Suite' : 'source'}, ${state})`, async t => {
      const page = await open(t, { suite, homeMiniplayer: state === 'co-located' });
      await page.evaluate(state => {
        const panel = document.querySelector('ytd-playlist-panel-renderer');
        const mini = panel.closest('ytd-miniplayer') || document.createElement('ytd-miniplayer');
        if (!mini.isConnected) { document.querySelector('ytd-app').append(mini); mini.append(panel); }
        panel.style.display = 'none';
        const player = document.getElementById('movie_player');
        player.getPlaylistId = () => state === 'different ID' ? 'TLPQother' : 'TLPQfixture';
        if (state === 'different order') player.getPlaylist = () => [...queueFixture.ids].reverse();
        if (state === 'hidden host') mini.style.opacity = '0';
        if (state === 'two candidates') {
          const twin = panel.cloneNode(true);
          twin.polymerController = queueFixture.owner;
          mini.append(twin);
        }
      }, state);
      await choose(page, C);
      if (state === 'shared' || state === 'co-located') {
        await page.waitForFunction(() => queueFixture.moves.length === 1);
        assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
      } else {
        await page.waitForFunction(() =>
          document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('Nothing was added'));
        assert.deepEqual((await snapshot(page)).ids, [A, B, C]);
        assert.deepEqual((await snapshot(page)).moves, []);
      }
      assert.equal((await snapshot(page)).adds.length, 0);
    });
  }
}

test("ambiguous visible players do not enqueue or change playback", async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const duplicate = document.createElement('div'); duplicate.id = 'movie_player';
    Object.assign(duplicate.style, { width: '100px', height: '100px' });
    duplicate.getVideoData = () => ({ video_id: 'zzzzzzzzzzz' }); document.body.append(duplicate);
  });
  await choose(page, D);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /identify the playing video/);
});

for (const sheet of [false, true]) {
  const menu = sheet ? 'current sheet' : 'legacy menu';
  for (const existing of [false, true]) test(`${menu} rejects a stale visible queue for ${existing ? 'existing' : 'new'} Play next entries`, async t => {
    const page = await open(t, { sheet });
    await page.evaluate(() => {
      document.getElementById('movie_player').getPlaylistId = () => 'TLPQother';
    });
    const before = await snapshot(page);
    await choose(page, existing ? C : D);
    assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /queue is still updating/);
    assert.deepEqual(await snapshot(page), before);
  });

  test(`${menu} rejects duplicate visible players even when their video IDs agree`, async t => {
    const page = await open(t, { sheet });
    await page.evaluate(id => {
      const duplicate = document.createElement('div'); duplicate.id = 'movie_player';
      Object.assign(duplicate.style, { width: '100px', height: '100px' });
      duplicate.getVideoData = () => ({ video_id: id }); document.body.append(duplicate);
    }, A);
    const before = await snapshot(page);
    await choose(page, D);
    assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /identify the playing video/);
    assert.deepEqual(await snapshot(page), before);
  });

  test(`${menu} cancels a deferred move when the active queue ID changes`, async t => {
    const page = await open(t, { sheet, delay: 150 });
    const before = await snapshot(page);
    await choose(page, D);
    await page.evaluate(() => {
      document.getElementById('movie_player').getPlaylistId = () => 'TLPQother';
    });
    await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('The queue changed'));
    await page.waitForTimeout(200);
    const after = await snapshot(page);
    assert.deepEqual(after.ids, [A, B, C, D]);
    assert.equal(after.adds.length, 1);
    assert.deepEqual(after.moves, []);
    assert.deepEqual({ ...after, ids: before.ids, adds: before.adds }, before);
  });
}

for (const suite of [false, true]) for (const previewTag of ['ytd-video-preview', 'ytd-reel-video-renderer'])
test(`a visible ${previewTag} player cannot block the actual queue player (${suite ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { suite });
  const before = await snapshot(page);
  await page.evaluate(previewTag => {
    const preview = document.createElement(previewTag);
    const player = document.createElement('div'); player.id = 'movie_player';
    player.style.cssText = 'width:320px;height:180px';
    player.getVideoData = () => ({ video_id: 'zzzzzzzzzzz' });
    preview.append(player); document.body.prepend(preview);
  }, previewTag);
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  const after = await snapshot(page);
  assert.equal(after.playing, before.playing);
  assert.deepEqual(after.adds, []);
});

for (const suite of [false, true]) test(`a fading hover preview cannot block native queue creation (${suite ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { suite, ids: null });
  await page.evaluate(() => {
    document.querySelector('#movie_player').style.display = 'none';
    const preview = document.createElement('ytd-video-preview');
    const player = document.createElement('div'); player.id = 'movie_player';
    player.style.cssText = 'width:320px;height:180px;opacity:0';
    player.getVideoData = () => ({ video_id: 'zzzzzzzzzzz' });
    preview.append(player); document.body.prepend(preview);
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.adds.length === 1);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test("a hidden stale player does not override the visible current video", async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const duplicate = document.createElement('div'); duplicate.id = 'movie_player'; duplicate.hidden = true;
    duplicate.getVideoData = () => ({ video_id: 'zzzzzzzzzzz' }); document.body.prepend(duplicate);
  });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
});

for (const hiddenBy of ['player opacity', 'ancestor opacity', 'visibility', 'aria-hidden'])
test(`a retained player hidden by ${hiddenBy} cannot block Play next`, async t => {
  const page = await open(t);
  await page.evaluate(hiddenBy => {
    const retained = document.createElement('div');
    const duplicate = document.createElement('div'); duplicate.id = 'movie_player';
    duplicate.style.cssText = 'width:320px;height:180px';
    duplicate.getVideoData = () => ({ video_id: 'zzzzzzzzzzz' });
    retained.append(duplicate); document.body.prepend(retained);
    if (hiddenBy === 'player opacity') duplicate.style.opacity = '0';
    if (hiddenBy === 'ancestor opacity') retained.style.opacity = '0';
    if (hiddenBy === 'visibility') retained.style.visibility = 'hidden';
    if (hiddenBy === 'aria-hidden') retained.setAttribute('aria-hidden', 'true');
  }, hiddenBy);
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
});

for (const suite of [false, true]) for (const hiddenBy of ['player transform', 'ancestor transform'])
test(`a zero-area retained player cannot block Play next (${suite ? 'Suite' : 'source'}, ${hiddenBy})`, async t => {
  const page = await open(t, { suite, homeMiniplayer: true });
  await page.evaluate(hiddenBy => {
    const retained = document.createElement('div');
    const duplicate = document.createElement('div'); duplicate.id = 'movie_player';
    duplicate.style.cssText = 'width:320px;height:180px';
    duplicate.getVideoData = () => ({ video_id: 'zzzzzzzzzzz' });
    retained.append(duplicate); document.body.prepend(retained);
    (hiddenBy === 'player transform' ? duplicate : retained).style.transform = 'scale(0)';
  }, hiddenBy);
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
});

for (const hiddenBy of ['player opacity', 'ancestor opacity', 'player transform', 'ancestor transform'])
test(`a current player in ${hiddenBy} state cannot send transition queue commands`, async t => {
  const page = await open(t);
  await page.evaluate(hiddenBy => {
    const player = document.querySelector('#movie_player');
    if (hiddenBy === 'player opacity') player.style.opacity = '0';
    if (hiddenBy === 'ancestor opacity') player.parentElement.style.opacity = '0';
    if (hiddenBy === 'player transform') player.style.transform = 'scale(0)';
    if (hiddenBy === 'ancestor transform') player.parentElement.style.transform = 'scale(0)';
  }, hiddenBy);
  await choose(page, D);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

for (const suite of [false, true]) for (const sheet of [false, true])
test(`a non-rendered retained player still permits native queue creation (${suite ? 'complete Suite' : 'source'}, ${sheet ? 'sheet' : 'legacy'})`, async t => {
  const page = await open(t, { suite, sheet, ids: null });
  await page.evaluate(() => { document.querySelector('#movie_player').style.display = 'none'; });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.adds.length === 1);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test("batch and mismatched queue commands retain only their original action", async t => {
  const page = await open(t);
  for (const ids of [[A, B], [A]]) {
    await page.evaluate(({ target, ids }) => {
      queueFixture.open(target);
      const data = queueFixture.nativeItems;
      data[0].menuServiceItemRenderer.serviceEndpoint.signalServiceEndpoint.actions[0].addToPlaylistCommand.videoIds = ids;
      const popup = queueFixture.popup;
      popup.polymerController.set('data', { items: data });
      popup.dispatchEvent(new CustomEvent('yt-popup-opened', { bubbles: true }));
    }, { target: D, ids });
    assert.deepEqual(await page.getByRole('menuitem').allTextContents(), ['Add to queue']);
  }
});

for (const sheet of [false, true]) for (const keyboard of [false, true]) test(`${sheet ? 'current sheet' : 'legacy menu'} cached Play next can be selected again after a trusted eventless ${keyboard ? 'keyboard' : 'pointer'} reopen`, async t => {
  const page = await open(t, { sheet });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.ids[1] === 'ccccccccccc');
  await page.evaluate(() => {
    const f = queueFixture;
    f.ids = ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']; f.render();
    const trigger = document.createElement('button'); trigger.id = 'cached-next-trigger';
    trigger.textContent = 'Open cached video menu'; trigger.style.cssText = 'position:fixed;top:8px;left:8px;z-index:3000';
    trigger.onclick = () => { f.popup.style.display = 'block'; };
    document.body.append(trigger);
  });
  const trigger = page.locator('#cached-next-trigger');
  if (keyboard) { await trigger.focus(); await trigger.press('Enter'); }
  else await trigger.click();
  const action = page.getByRole('menuitem', { name: 'Play next in queue', exact: true });
  if (keyboard) { await action.focus(); await action.press('Space'); }
  else await action.click();
  await page.waitForFunction(() => queueFixture.moves.length === 2);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

for (const sheet of [false, true]) for (const lifecycle of ['navigation', 'pagehide']) test(`${sheet ? 'current sheet' : 'legacy menu'} cached Play next survives an eventless reopen after ${lifecycle}`, async t => {
  const page = await open(t, { sheet });
  await page.evaluate(({ id, lifecycle }) => {
    const f = queueFixture;
    f.open(id); f.popup.style.display = 'none';
    if (lifecycle === 'navigation') {
      window.dispatchEvent(new Event('yt-navigate-start'));
      window.dispatchEvent(new Event('yt-navigate-finish'));
    } else {
      window.dispatchEvent(new Event('pagehide'));
      window.dispatchEvent(new Event('pageshow'));
    }
    const trigger = document.createElement('button'); trigger.id = 'cached-next-lifecycle-trigger';
    trigger.textContent = 'Reopen cached menu'; trigger.style.cssText = 'position:fixed;top:8px;left:8px;z-index:3000';
    trigger.onclick = () => { f.popup.style.display = 'block'; };
    document.body.append(trigger);
  }, { id: C, lifecycle });
  await page.locator('#cached-next-lifecycle-trigger').click();
  await page.getByRole('menuitem', { name: 'Play next in queue', exact: true }).click();
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('one cached opening still consumes a trusted click and its native tap wrapper only once', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    // Without an active player there is no pending move to suppress a duplicate.
    document.getElementById('movie_player').remove();
    window.addEventListener('click', event => {
      if (event.target.closest('ytd-menu-service-item-renderer')?.textContent !== 'Play next in queue') return;
      event.target.dispatchEvent(new CustomEvent('tap', { bubbles: true, detail: { sourceEvent: event } }));
    }, true);
  });
  await choose(page, D);
  await page.waitForTimeout(80);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).moves, []);
});

test("a native move exception is not retried or followed by another add", async t => {
  const page = await open(t);
  await page.evaluate(() => { queueFixture.owner.handleDrop = () => { queueFixture.moves.push('attempt'); throw new Error('changed native implementation'); }; });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  await page.waitForTimeout(80);
  assert.deepEqual((await snapshot(page)).moves, ['attempt']);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /Could not confirm/);
});

for (const suite of [false, true]) test(`${suite ? 'generated Suite' : 'source'} rejected native move restores only its own row order and permits later selections`, async t => {
  const page = await open(t, { suite });
  const before = await snapshot(page);
  await page.evaluate(() => {
    const f = queueFixture;
    f.nativeDrop = f.owner.handleDrop;
    f.originalRows = [...document.querySelector('ytd-playlist-panel-renderer #items').childNodes];
    f.owner.handleDrop = () => { f.moves.push('rejected'); throw new Error('Synthetic native rejection'); };
  });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual(await page.evaluate(() => [...document.querySelector('ytd-playlist-panel-renderer #items').children].map(row => row.data.videoId)), [A, B, C]);
  assert.equal(await page.evaluate(() => queueFixture.originalRows.every((row, index) => document.querySelector('ytd-playlist-panel-renderer #items').childNodes[index] === row)), true);
  assert.deepEqual((await snapshot(page)).ids, before.ids);
  assert.equal((await snapshot(page)).adds.length, 0);
  await page.evaluate(() => { queueFixture.owner.handleDrop = queueFixture.nativeDrop; });
  for (const [target, expected] of [[C, [A, C, B]], [B, [A, B, C]], [C, [A, C, B]]]) {
    await choose(page, target);
    await page.waitForFunction(target => queueFixture.ids[1] === target, target);
    assert.deepEqual((await snapshot(page)).ids, expected);
    assert.equal((await snapshot(page)).adds.length, 0);
  }
  const after = await snapshot(page);
  assert.deepEqual(after.moves, ['rejected', C, B, C]);
  assert.deepEqual({ ...after, ids: before.ids, moves: before.moves }, before);
});

test('reentrant navigation during move validation prevents its DOM and native commits', async t => {
  const page = await open(t);
  const before = await snapshot(page);
  await page.evaluate(() => {
    const f = queueFixture;
    f.originalRows = [...document.querySelector('ytd-playlist-panel-renderer #items').childNodes];
    f.playlistReads = 0;
    document.getElementById('movie_player').getPlaylist = () => {
      f.playlistReads++;
      if (f.popup.style.display === 'none' && !f.validationNavigated) {
        f.validationNavigated = true;
        window.dispatchEvent(new Event('yt-navigate-start'));
      }
      return [...f.ids];
    };
  });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.validationNavigated === true);
  assert.equal(await page.evaluate(() => {
    const f = queueFixture, nodes = [...document.querySelector('ytd-playlist-panel-renderer #items').childNodes];
    return nodes.length === f.originalRows.length && nodes.every((node, index) => node === f.originalRows[index]);
  }), true);
  assert.deepEqual(await snapshot(page), before);
  assert.equal(await page.evaluate(() => queueFixture.validationNavigated), true);
});

test('reentrant navigation during recovery leaves the post-failure DOM untouched', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const f = queueFixture;
    f.playlistReads = 0;
    document.getElementById('movie_player').getPlaylist = () => {
      f.playlistReads++;
      // Trigger the race at recovery itself, independent of additional native
      // validation reads before the attempted move.
      if (f.nodesAfterNativeFailure && !f.recoveryNavigated) {
        f.recoveryNavigated = true;
        window.dispatchEvent(new Event('yt-navigate-start'));
      }
      return [...f.ids];
    };
    f.owner.handleDrop = () => {
      f.moves.push('rejected');
      f.nodesAfterNativeFailure = [...document.querySelector('ytd-playlist-panel-renderer #items').childNodes];
      throw new Error('Synthetic native rejection before reentrant navigation');
    };
  });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.recoveryNavigated === true);
  assert.equal(await page.evaluate(() => {
    const f = queueFixture, nodes = [...document.querySelector('ytd-playlist-panel-renderer #items').childNodes];
    return nodes.length === f.nodesAfterNativeFailure.length && nodes.every((node, index) => node === f.nodesAfterNativeFailure[index]);
  }), true);
  assert.deepEqual(await page.evaluate(() => [...document.querySelector('ytd-playlist-panel-renderer #items').children].map(row => row.data.videoId)), [A, C, B]);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C]);
  assert.deepEqual((await snapshot(page)).moves, ['rejected']);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.equal(await page.evaluate(() => queueFixture.recoveryNavigated), true);
});

for (const change of ['model-order', 'playback', 'playlist-id', 'player-order', 'native-drag', 'row-replacement', 'row-controller-replacement', 'items-replacement', 'owner-replacement', 'external-order', 'extra-node']) {
  test(`native move recovery preserves an intervening ${change} change`, async t => {
    const page = await open(t);
    await page.evaluate(change => {
      const f = queueFixture, panel = document.querySelector('ytd-playlist-panel-renderer');
      const player = document.getElementById('movie_player');
      f.playerPlaylist = [...f.ids];
      player.getPlaylist = () => [...f.playerPlaylist];
      f.owner.handleDrop = () => {
        f.moves.push('rejected');
        const items = panel.querySelector('#items');
        if (change === 'model-order') {
          const contents = f.owner.data.contents;
          f.owner.data = { ...f.owner.data, contents: [contents[0], contents[2], contents[1]] };
        }
        if (change === 'playback') fixture.playerId = 'bbbbbbbbbbb';
        if (change === 'playlist-id') player.getPlaylistId = () => 'TLPQchanged';
        if (change === 'player-order') f.playerPlaylist = ['aaaaaaaaaaa', 'ccccccccccc', 'bbbbbbbbbbb'];
        if (change === 'native-drag') f.owner.ytReorderableController = { native_dragListGroup: { isDragging: () => true } };
        if (change === 'row-replacement') {
          const row = items.lastElementChild, replacement = row.cloneNode(true);
          replacement.data = row.data; row.replaceWith(replacement);
        }
        if (change === 'row-controller-replacement') {
          const row = items.lastElementChild;
          row.polymerController = { data: row.data };
        }
        if (change === 'items-replacement') {
          const replacement = document.createElement('div'); replacement.id = 'items';
          replacement.append(...items.childNodes); items.replaceWith(replacement);
        }
        if (change === 'owner-replacement') panel.polymerController = { ...f.owner };
        if (change === 'external-order') items.append(items.firstElementChild);
        if (change === 'extra-node') items.append(document.createTextNode('Synthetic intervening node'));
        f.nodesAfterNativeFailure = [...panel.querySelector('#items').childNodes];
        f.modelAfterNativeFailure = panel.polymerController.data;
        throw new Error('Synthetic native rejection after an intervening change');
      };
    }, change);
    await choose(page, C);
    await page.waitForFunction(() => queueFixture.moves.length === 1);
    assert.equal(await page.evaluate(() => {
      const f = queueFixture, panel = document.querySelector('ytd-playlist-panel-renderer');
      const nodes = [...panel.querySelector('#items').childNodes];
      return nodes.length === f.nodesAfterNativeFailure.length && nodes.every((node, index) => node === f.nodesAfterNativeFailure[index]) &&
        panel.polymerController.data === f.modelAfterNativeFailure;
    }), true);
    assert.deepEqual((await snapshot(page)).moves, ['rejected']);
    assert.equal((await snapshot(page)).adds.length, 0);
  });
}

test("success waits for native queue data rather than the optimistic DOM move", async t => {
  const page = await open(t);
  await page.evaluate(() => {
    queueFixture.owner.handleDrop = ({ currDragItem }) => {
      queueFixture.moves.push(currDragItem.data.videoId);
      const next = [...currDragItem.parentNode.children].map(row => row.data.videoId);
      queueFixture.confirmMove = () => { queueFixture.ids = next; queueFixture.render(); };
    };
  });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal(await page.locator('[data-yt-master-queue-status]').count(), 0);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C]);
  await page.evaluate(() => queueFixture.confirmMove());
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual((await snapshot(page)).moves, [C]);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
});

for (const sheet of [false, true]) test(`${sheet ? 'current sheet' : 'legacy menu'} moves a delayed native frame append before its pre-paint checkpoint`, async t => {
  const page = await open(t, { sheet });
  await page.evaluate(() => {
    const f = queueFixture;
    f.paintCheckpoints = [];
    const resolve = endpoint => {
      const command = endpoint.signalServiceEndpoint.actions[0].addToPlaylistCommand;
      f.adds.push(structuredClone(command));
      // The first scheduled attempt has already run by the time a delayed
      // native stamp lands in a later animation frame.
      setTimeout(() => requestAnimationFrame(() => {
        f.ids.push(command.videoId);
        f.render();
        queueMicrotask(() => f.paintCheckpoints.push({
          model: [...f.ids],
          rows: [...document.querySelector('ytd-playlist-panel-renderer #items').children].map(row => row.data.videoId),
          commits: f.moves.length,
        }));
      }), 70);
      return true;
    };
    document.querySelector('ytd-app').resolveCommand = resolve;
    if (f.popup.polymerController) f.popup.polymerController.resolveCommand = resolve;
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.paintCheckpoints.length === 1);
  assert.deepEqual(await page.evaluate(() => queueFixture.paintCheckpoints), [{
    model: [A, D, B, C], rows: [A, D, B, C], commits: 1,
  }]);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).moves, [D]);
});

test('a cancelled operation cannot run its queued microtask or frame against a newer Play next selection', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    queueFixture.nativeQueueMicrotask = window.queueMicrotask;
    queueFixture.nativeRequestAnimationFrame = window.requestAnimationFrame;
    queueFixture.nativeCancelAnimationFrame = window.cancelAnimationFrame;
    queueFixture.queuedMoves = [];
    queueFixture.queuedFrames = new Map();
    queueFixture.frameId = 100000000;
    window.queueMicrotask = callback => queueFixture.queuedMoves.push(callback);
    window.requestAnimationFrame = callback => {
      const id = ++queueFixture.frameId;
      queueFixture.queuedFrames.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = id => queueFixture.queuedFrames.delete(id);
  });
  await choose(page, C);
  await page.evaluate(() => {
    queueFixture.staleMoves = queueFixture.queuedMoves.splice(0);
    queueFixture.staleFrames = [...queueFixture.queuedFrames.values()];
  });
  assert.ok(await page.evaluate(() => queueFixture.staleMoves.length > 0));
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-navigate-start'));
    window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await choose(page, C);
  assert.ok(await page.evaluate(() => queueFixture.queuedMoves.length > 0));
  await page.evaluate(() => {
    // Exercise every stale callback, including passive menu/icon work. The
    // operation guard must not depend on unrelated scheduling counts or order.
    queueFixture.staleMoves.forEach(callback => callback());
    queueFixture.staleFrames.forEach(callback => callback(0));
  });
  assert.deepEqual((await snapshot(page)).moves, []);
  await page.evaluate(() => {
    window.queueMicrotask = queueFixture.nativeQueueMicrotask;
    window.requestAnimationFrame = queueFixture.nativeRequestAnimationFrame;
    window.cancelAnimationFrame = queueFixture.nativeCancelAnimationFrame;
    queueFixture.queuedMoves.splice(0).forEach(callback => callback());
    queueFixture.queuedFrames.clear();
  });
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('synchronous native append and commit notifications never re-enter the dispatcher or commit twice', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const f = queueFixture;
    f.commitDepth = 0; f.maxCommitDepth = 0; f.committedDuringDispatch = false;
    f.popup.polymerController.resolveCommand = endpoint => {
      f.inDispatch = true;
      const command = endpoint.signalServiceEndpoint.actions[0].addToPlaylistCommand;
      f.adds.push(structuredClone(command)); f.ids.push(command.videoId); f.render();
      window.dispatchEvent(new Event('yt-page-data-updated'));
      f.inDispatch = false;
      return true;
    };
    const drop = f.owner.handleDrop;
    f.owner.handleDrop = event => {
      f.committedDuringDispatch ||= Boolean(f.inDispatch);
      f.commitDepth++;
      f.maxCommitDepth = Math.max(f.maxCommitDepth, f.commitDepth);
      window.dispatchEvent(new Event('yt-playlist-data-updated'));
      drop(event);
      window.dispatchEvent(new Event('yt-page-data-updated'));
      f.commitDepth--;
    };
  });
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual(await page.evaluate(() => ({
    maxDepth: queueFixture.maxCommitDepth, duringDispatch: queueFixture.committedDuringDispatch,
  })), { maxDepth: 1, duringDispatch: false });
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.deepEqual((await snapshot(page)).moves, [D]);
  assert.equal((await snapshot(page)).adds.length, 1);
});

test('a partially stamped append waits for matching native rows without spinning or moving early', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const f = queueFixture, bind = f.bind;
    f.bind = data => {
      f.owner.data = data;
      f.completeStamp = () => { f.bind = bind; bind(data); };
    };
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.ids.length === 4 && typeof queueFixture.completeStamp === 'function');
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.equal(await page.locator('[data-yt-master-queue-status]').count(), 0);
  assert.equal(await page.locator('ytd-playlist-panel-renderer #items > *').count(), 3);
  await page.evaluate(() => queueFixture.completeStamp());
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.equal((await snapshot(page)).adds.length, 1);
});

test('the bounded frame backstop observes native row bindings that settle after the fast microtask without another signal', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const f = queueFixture, bind = f.bind;
    f.bind = data => {
      bind(data);
      const rows = [...document.querySelector('ytd-playlist-panel-renderer #items').children];
      const bindings = rows.map(row => row.data);
      rows.forEach(row => { row.data = undefined; });
      window.dispatchEvent(new Event('yt-playlist-data-updated'));
      // A property-only binding emits neither a DOM mutation nor another event.
      queueMicrotask(() => rows.forEach((row, i) => { row.data = bindings[i]; }));
    };
  });
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.deepEqual((await snapshot(page)).moves, [D]);
  assert.equal((await snapshot(page)).adds.length, 1);
});

test('the bounded frame backstop confirms a native model-only commit that settles after the fast microtask', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const f = queueFixture;
    f.owner.handleDrop = ({ currDragItem }) => {
      f.moves.push(currDragItem.data.videoId);
      const next = [...currDragItem.parentNode.children].map(row => row.data.videoId);
      queueMicrotask(() => queueMicrotask(() => {
        f.ids = next;
        const data = f.owner.data;
        f.owner.data = { ...data, currentIndex: next.indexOf(f.current),
          contents: next.map(id => data.contents.find(item => item.playlistPanelVideoRenderer.videoId === id)) };
      }));
    };
  });
  await choose(page, C);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  assert.deepEqual((await snapshot(page)).moves, [C]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

for (const sheet of [false, true]) for (const result of ['false', 'throw']) test(`${sheet ? 'current sheet' : 'legacy menu'} cancels queued microtasks when a synchronous native dispatch returns ${result}`, async t => {
  const page = await open(t, { sheet });
  await page.evaluate(result => {
    const f = queueFixture;
    const resolve = endpoint => {
      const command = endpoint.signalServiceEndpoint.actions[0].addToPlaylistCommand;
      f.adds.push(structuredClone(command)); f.ids.push(command.videoId); f.render();
      if (result === 'throw') throw new Error('ambiguous native dispatch');
      return false;
    };
    document.querySelector('ytd-app').resolveCommand = resolve;
    if (f.popup.polymerController) f.popup.polymerController.resolveCommand = resolve;
  }, result);
  await choose(page, D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]'));
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C, D]);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), result === 'throw' ? /could not be completed/ : /could not accept/);
});

test("a silent native no-op recovers its row order without restamping and releases the next selection", { timeout: 20000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => {
    queueFixture.nativeDrop = queueFixture.owner.handleDrop;
    queueFixture.originalRows = [...document.querySelector('ytd-playlist-panel-renderer #items').childNodes];
    queueFixture.modelBeforeFailure = queueFixture.owner.data;
    queueFixture.owner.handleDrop = ({ currDragItem }) => queueFixture.moves.push(currDragItem.data.videoId);
  });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual(await page.evaluate(() => [...document.querySelector('ytd-playlist-panel-renderer #items').children].map(row => row.data.videoId)), [A, C, B]);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('Could not confirm'), null, { timeout: 10000 });
  assert.deepEqual((await snapshot(page)).moves, [C]);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C]);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.equal(await page.evaluate(() => {
    const f = queueFixture, items = document.querySelector('ytd-playlist-panel-renderer #items');
    return f.owner.data === f.modelBeforeFailure && f.originalRows.every((row, index) => items.childNodes[index] === row);
  }), true);
  await page.evaluate(() => { queueFixture.owner.handleDrop = queueFixture.nativeDrop; });
  await choose(page, C);
  await page.waitForFunction(() => queueFixture.ids[1] === 'ccccccccccc');
  assert.deepEqual((await snapshot(page)).moves, [C, C]);
  assert.equal((await snapshot(page)).adds.length, 0);
});

test('an unconfirmed newly appended item is retained once and can be moved on the next selection', { timeout: 20000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => {
    const f = queueFixture, render = f.render;
    f.nativeDrop = f.owner.handleDrop;
    f.render = () => {
      render();
      f.modelAfterAppend = f.owner.data;
      f.rowsAfterAppend = [...document.querySelector('ytd-playlist-panel-renderer #items').childNodes];
    };
    f.owner.handleDrop = ({ currDragItem }) => f.moves.push(currDragItem.data.videoId);
  });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C, D]);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('Could not confirm'), null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => {
    const f = queueFixture, items = document.querySelector('ytd-playlist-panel-renderer #items');
    return f.owner.data === f.modelAfterAppend && f.rowsAfterAppend.length === items.childNodes.length &&
      f.rowsAfterAppend.every((row, index) => items.childNodes[index] === row);
  }), true);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C, D]);
  assert.equal((await snapshot(page)).adds.length, 1);
  await page.evaluate(() => { queueFixture.owner.handleDrop = queueFixture.nativeDrop; });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.ids[1] === 'ddddddddddd');
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
  assert.deepEqual((await snapshot(page)).moves, [D, D]);
  assert.equal((await snapshot(page)).adds.length, 1, 'retrying the retained entry must not append a duplicate');
});

for (const suite of [false, true]) test(`the confirmation deadline recognises a native model-only commit with no later signal (${suite ? 'Suite' : 'source'})`, { timeout: 24000 }, async t => {
  const page = await open(t, { suite });
  await page.evaluate(() => {
    const f = queueFixture;
    f.owner.handleDrop = ({ currDragItem }) => {
      f.moves.push(currDragItem.data.videoId);
      const next = [...currDragItem.parentNode.children].map(row => row.data.videoId);
      // Settle after the bounded animation-frame backstop, without DOM work or
      // native update events. Only the final deadline check can confirm this.
      setTimeout(() => {
        const data = f.owner.data;
        f.ids = next;
        f.owner.data = f.modelAfterSilentCommit = { ...data, currentIndex: next.indexOf(f.current),
          contents: next.map(id => data.contents.find(item => item.playlistPanelVideoRenderer.videoId === id)) };
      }, 150);
    };
  });
  await choose(page, C);
  await page.waitForFunction(() => Boolean(queueFixture.modelAfterSilentCommit));
  assert.equal(await page.locator('[data-yt-master-queue-status]').count(), 0);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent === 'Playing next in queue', null, { timeout: 10000 });
  assert.deepEqual((await snapshot(page)).ids, [A, C, B]);
  assert.deepEqual((await snapshot(page)).moves, [C]);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.equal(await page.evaluate(() => queueFixture.owner.data === queueFixture.modelAfterSilentCommit), true);
  assert.deepEqual(await page.evaluate(() => [...document.querySelector('ytd-playlist-panel-renderer #items').children].map(row => row.data.videoId)), [A, C, B]);
});

test("rapid repeated requests are explained rather than appended twice", async t => {
  const page = await open(t, { delay: 250 });
  await choose(page, D);
  await choose(page, C);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /Please wait/);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  assert.equal((await snapshot(page)).adds.length, 1);
  assert.deepEqual((await snapshot(page)).ids, [A, D, B, C]);
});

test("an unsupported native reorder is refused before adding a video", async t => {
  const page = await open(t, { unsupported: true });
  await choose(page, D);
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(), /Nothing was added/);
  assert.equal((await snapshot(page)).adds.length, 0);
  assert.deepEqual((await snapshot(page)).moves, []);
  assert.deepEqual((await snapshot(page)).ids, [A, B, C]);
});

test("Play next installs no polling, custom queue storage or direct network client", () => {
  assert.doesNotMatch(INSTALLER, /setInterval|fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|\.loadVideo|\.loadPlaylist|innerHTML/);
});

const selection = page => page.evaluate(() => ({
  model: queueFixture.owner.data.contents.filter(item => item.playlistPanelVideoRenderer.selected).map(item => item.playlistPanelVideoRenderer.videoId),
  rows: [...document.querySelectorAll('ytd-playlist-panel-video-renderer[selected]')].map(row => row.data.videoId),
  properties: [...document.querySelectorAll('ytd-playlist-panel-video-renderer')].filter(row => row.selected).map(row => row.data.videoId),
}));

for (const suite of [false, true]) for (const previewTag of ['ytd-video-preview', 'ytd-reel-video-renderer'])
test(`playing-marker repair ignores a visible ${previewTag} player (${suite ? 'Suite' : 'source'})`, async t => {
  const page = await open(t, { suite });
  await page.waitForTimeout(80);
  await page.evaluate(previewTag => {
    const preview = document.createElement(previewTag); preview.id = 'marker-preview';
    const player = document.createElement('div'); player.id = 'movie_player';
    player.style.cssText = 'width:320px;height:180px';
    player.getVideoData = () => ({ video_id: 'zzzzzzzzzzz' });
    preview.append(player); document.body.prepend(preview);
    queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render();
  }, previewTag);
  await page.waitForFunction(() => queueFixture.owner.data.contents.filter(item => item.playlistPanelVideoRenderer.selected).length === 1);
  assert.deepEqual(await selection(page), { model: [A], rows: [A], properties: [A] });
  await page.evaluate(() => document.querySelector('#marker-preview').remove());
  await page.waitForTimeout(80);
  assert.deepEqual(await selection(page), { model: [A], rows: [A], properties: [A] });
});

for (const suite of [false, true]) test(`${suite ? 'generated Suite' : 'source'} clears stale playing flags after advance and Play next`, { timeout: 20000 }, async t => {
  const page = await open(t, { suite });
  await page.waitForTimeout(80);
  await page.evaluate(id => {
    queueFixture.originalRows = [...document.querySelectorAll('ytd-playlist-panel-video-renderer')];
    queueFixture.staleSelected.add(queueFixture.current);
    queueFixture.current = id; fixture.playerId = id;
    queueFixture.render();
  }, B);
  await page.waitForFunction(() => queueFixture.owner.data.contents.filter(item => item.playlistPanelVideoRenderer.selected).length === 1);
  assert.deepEqual(await selection(page), { model: [B], rows: [B], properties: [B] });
  const before = await snapshot(page);
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.moves.length === 1);
  await page.waitForFunction(() => document.querySelectorAll('ytd-playlist-panel-video-renderer[selected]').length === 1);
  assert.deepEqual(await selection(page), { model: [B], rows: [B], properties: [B] });
  const after = await snapshot(page);
  assert.deepEqual(after.ids, [A, B, D, C]);
  assert.equal(after.playing, B); assert.equal(after.title, before.title);
  assert.equal(after.comments, before.comments); assert.equal(after.url, before.url);
  assert.equal(await page.evaluate(() => queueFixture.originalRows.every(row => row.isConnected)), true);
});

test('a reused row with correct model but stale computed selection is rebound natively', async t => {
  const page = await open(t);
  await page.waitForTimeout(80);
  await page.evaluate(id => {
    queueFixture.staleRows.add(queueFixture.current);
    queueFixture.current = id; fixture.playerId = id;
    queueFixture.render();
  }, B);
  await page.waitForFunction(() => document.querySelectorAll('ytd-playlist-panel-video-renderer[selected]').length === 1);
  assert.deepEqual(await selection(page), { model: [B], rows: [B], properties: [B] });
  assert.equal(await page.evaluate(() => queueFixture.displayWrites), 0);
  assert.deepEqual((await snapshot(page)).moves, []);
});

for (const fault of ['wrong-index', 'wrong-list', 'duplicate-video', 'incomplete', 'unmatched-row', 'dragging', 'two-players', 'advert', 'missing-binding']) {
  test(`playing-marker correction leaves ${fault} state untouched`, async t => {
    const page = await open(t);
    await page.waitForTimeout(80);
    await page.evaluate(fault => {
      const f = queueFixture, panel = f.owner;
      f.staleSelected.add('ccccccccccc'); f.render();
      if (fault === 'wrong-index') panel.data.currentIndex = 1;
      if (fault === 'wrong-list') document.getElementById('movie_player').getPlaylistId = () => 'TLPQother';
      if (fault === 'duplicate-video') {
        panel.data.contents[2].playlistPanelVideoRenderer.videoId = f.current;
        document.querySelectorAll('ytd-playlist-panel-video-renderer')[2].data.videoId = f.current;
      }
      if (fault === 'incomplete') panel.data.totalVideos++;
      if (fault === 'unmatched-row') document.querySelector('ytd-playlist-panel-video-renderer').data = { videoId: 'zzzzzzzzzzz' };
      if (fault === 'dragging') panel.ytReorderableController = { native_dragListGroup: { isDragging: () => true } };
      if (fault === 'two-players') {
        const player = document.createElement('div'); player.id = 'movie_player'; player.style.cssText = 'width:10px;height:10px';
        player.getVideoData = () => ({ video_id: f.current }); document.body.append(player);
      }
      if (fault === 'advert') document.getElementById('movie_player').classList.add('ad-showing');
      if (fault === 'missing-binding') delete panel.set;
    }, fault);
    const before = await selection(page);
    await page.waitForTimeout(120);
    assert.deepEqual(await selection(page), before);
    assert.equal(await page.evaluate(() => queueFixture.displayWrites), 0);
    assert.deepEqual((await snapshot(page)).moves, []);
  });
}

test('saved playlists retain their native selection flags', async t => {
  const page = await open(t, { listId: 'PLfixture' });
  await page.evaluate(() => { queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render(); });
  await page.waitForTimeout(100);
  assert.deepEqual((await selection(page)).model, [A, C]);
  assert.equal(await page.evaluate(() => queueFixture.displayWrites), 0);
});

test('navigation suspends marker correction until the new page finishes', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('yt-navigate-start'));
    queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render();
  });
  await page.waitForTimeout(100);
  assert.deepEqual((await selection(page)).model, [A, C]);
  await page.evaluate(() => window.dispatchEvent(new Event('yt-navigate-finish')));
  await page.waitForFunction(() => queueFixture.displayWrites === 1);
  assert.deepEqual(await selection(page), { model: [A], rows: [A], properties: [A] });
});

test('a native setter which ignores correction cannot trigger a restamping loop', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    queueFixture.owner.set = () => {
      queueFixture.displayWrites++;
      queueFixture.popup.dispatchEvent(new Event('yt-playlist-data-updated', { bubbles: true }));
    };
    queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render();
  });
  await page.waitForTimeout(180);
  assert.equal(await page.evaluate(() => queueFixture.displayWrites), 1);
});

test('marker repair is idle once coherent and can repair a later recurrence', async t => {
  const page = await open(t);
  for (let round = 1; round <= 2; round++) {
    await page.evaluate(() => { queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render(); });
    await page.waitForFunction(round => queueFixture.displayWrites === round, round);
    await page.waitForTimeout(80);
    const writes = await page.evaluate(() => queueFixture.rowWrites);
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++) window.dispatchEvent(new Event('yt-playlist-data-updated'));
    });
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => queueFixture.rowWrites), writes);
  }
  assert.deepEqual(await selection(page), { model: [A], rows: [A], properties: [A] });
});

test('panel repair preserves unchanged entries, native endpoints and unrelated metadata', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render();
    const data = queueFixture.owner.data;
    data.fixtureMetadata = { preserved: true };
    const video = data.contents[2].playlistPanelVideoRenderer;
    video.title = { simpleText: 'DeArrow replacement' };
    video.navigationEndpoint = { watchEndpoint: { videoId: video.videoId } };
    queueFixture.beforeRepair = { data, video };
  });
  await page.waitForFunction(() => queueFixture.displayWrites === 1);
  assert.deepEqual(await page.evaluate(() => {
    const before = queueFixture.beforeRepair, after = queueFixture.owner.data;
    return { metadata: after.fixtureMetadata === before.data.fixtureMetadata,
      unchangedEntry: after.contents[0] === before.data.contents[0],
      title: after.contents[2].playlistPanelVideoRenderer.title === before.video.title,
      endpoint: after.contents[2].playlistPanelVideoRenderer.navigationEndpoint === before.video.navigationEndpoint,
      originalSelection: before.video.selected };
  }), { metadata: true, unchangedEntry: true, title: true, endpoint: true, originalSelection: true });
});

test('the existing rail observer repairs a stale attribute without a native data event', { timeout: 20000 }, async t => {
  const page = await open(t, { suite: true });
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    const row = document.querySelectorAll('ytd-playlist-panel-video-renderer')[2];
    row.selected = true; row.setAttribute('selected', '');
  });
  await page.waitForFunction(() => document.querySelectorAll('ytd-playlist-panel-video-renderer[selected]').length === 1);
  assert.deepEqual(await selection(page), { model: [A], rows: [A], properties: [A] });
  assert.equal(await page.evaluate(() => queueFixture.displayWrites), 0);
});

test('a collapsed miniplayer panel with the active queue ID also loses its stale marker', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    document.querySelector('ytd-playlist-panel-renderer').style.display = 'none';
    queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render();
  });
  await page.waitForFunction(() => queueFixture.displayWrites === 1);
  assert.deepEqual(await selection(page), { model: [A], rows: [A], properties: [A] });
});

test('an unavailable player API fails closed without a runtime error', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    document.getElementById('movie_player').getPlaylistId = () => { throw new Error('disposed player'); };
    queueFixture.staleSelected.add('ccccccccccc'); queueFixture.render();
  });
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => queueFixture.displayWrites), 0);
});

test('playing-marker reconciliation adds no polling, observer or playback command', () => {
  assert.doesNotMatch(SELECTION_INSTALLER, /setInterval|setTimeout|MutationObserver|fetch\s*\(|XMLHttpRequest|\.loadVideo|\.loadPlaylist|\.selected\s*=(?!=)/);
});

for (const sheet of [false,true]) test(`cached owned Play next reopens without restamping native rows (${sheet ? 'current sheet' : 'legacy'})`, async t => {
  const page = await open(t,{sheet});
  await page.evaluate(id=>{queueFixture.open(id);queueFixture.firstRows=[...queueFixture.popup.querySelectorAll('ytd-menu-service-item-renderer,yt-list-item-view-model')];queueFixture.firstWrites=queueFixture.menuWrites;},D);
  await page.evaluate(()=>{for(let i=0;i<3;i++)queueFixture.popup.dispatchEvent(new CustomEvent('yt-popup-opened',{bubbles:true}));});
  assert.deepEqual(await page.evaluate(()=>({sameRows:queueFixture.firstRows.every(row=>row.isConnected),writes:queueFixture.menuWrites-queueFixture.firstWrites})),{sameRows:true,writes:0});
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);assert.equal((await snapshot(page)).adds.length,1);
});

for (const sheet of [false,true]) test(`owned Play next supplies an immediate cold-icon glyph and yields to native SVG (${sheet ? 'current sheet' : 'legacy'})`,async t=>{
  const page=await open(t,{sheet,iconSlots:true});
  const immediate=await page.evaluate(id=>{queueFixture.open(id);return queueFixture.popup.querySelectorAll('[data-ytms-play-next-fallback]').length;},D);
  assert.equal(immediate,1,'the owned icon must exist before any frame or remote asset finishes');
  const dimensions=await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).boundingBox();
  await page.evaluate(()=>{
    const fallback=queueFixture.popup.querySelector('[data-ytms-play-next-fallback]');const slot=fallback.parentElement;
    const native=document.createElementNS('http://www.w3.org/2000/svg','svg');native.setAttribute('data-native-icon','1');native.style.cssText='width:24px;height:24px;display:block';
    slot.replaceChildren(native);queueFixture.loadedNative=native;
    queueFixture.popup.dispatchEvent(new CustomEvent('yt-popup-opened',{bubbles:true}));
  });
  assert.equal(await page.locator('[data-ytms-play-next-fallback]').count(),0);
  assert.equal(await page.evaluate(()=>queueFixture.loadedNative.isConnected),true);
  const after=await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).boundingBox();
  assert.equal(after.width,dimensions.width);assert.equal(after.height,dimensions.height);
});

test('a native-owned icon and native Play next action are never replaced by the fallback',async t=>{
  const page=await open(t,{sheet:true,iconSlots:true,iconLoaded:true});await page.evaluate(id=>queueFixture.open(id),D);
  assert.equal(await page.locator('[data-ytms-play-next-fallback]').count(),0);
  assert.equal(await page.locator('[data-native-icon]').count(),2);
  const nativePage=await open(t,{sheet:true,nativeNext:true,iconSlots:true});await nativePage.evaluate(id=>queueFixture.open(id),D);
  assert.equal(await nativePage.locator('[data-ytms-play-next-fallback]').count(),0);
  assert.equal(await nativePage.getByRole('menuitem',{name:'Play next in queue',exact:true}).count(),0);
});

for (const consistent of [false,true]) for (const sheet of [false,true]) test(`in-place cached queue-command changes invalidate the restamp fast path (${sheet ? 'current sheet' : 'legacy'}, consistent ${consistent})`,async t=>{
  const page=await open(t,{sheet});await page.evaluate(id=>queueFixture.open(id),D);
  await page.evaluate(({id,consistent})=>{
    const popup=queueFixture.popup,data=popup.componentProps?.data()||popup.polymerController.data;
    const items=data.content?.listViewModel.listItems||data.items;
    const model=items[1].listItemViewModel||items[1].menuServiceItemRenderer;
    const command=(model.serviceEndpoint||model.rendererContext.commandContext.onTap.innertubeCommand).signalServiceEndpoint.actions[0].addToPlaylistCommand;
    queueFixture.beforeChangedWrites=queueFixture.menuWrites;command.videoId=id;command.videoIds=[id];
    if (consistent) command.onCreateListCommand.createPlaylistServiceEndpoint.videoIds=[id];
    popup.dispatchEvent(new CustomEvent('yt-popup-opened',{bubbles:true}));
  },{id:C,consistent});
  assert.equal(await page.evaluate(()=>queueFixture.menuWrites-queueFixture.beforeChangedWrites),1);
  if (!consistent) {
    assert.equal(await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).count(),0);
    assert.equal(await page.getByRole('menuitem',{name:'Add to queue',exact:true}).count(),1);
    assert.deepEqual((await snapshot(page)).ids,[A,B,C]);
    assert.equal((await snapshot(page)).adds.length,0);
    return;
  }
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,C,B]);assert.equal((await snapshot(page)).adds.length,0);
});

for(const suite of [false,true])for(const sheet of [false,true])test(`an in-place repurposed owned menu row cannot dispatch its old Play next action (${suite?'Suite':'source'}, ${sheet?'sheet':'legacy'})`,async t=>{
  const page=await open(t,{suite,sheet});
  const before=await snapshot(page);
  await page.evaluate(id=>queueFixture.open(id),C);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).waitFor();
  await page.evaluate(sheet=>{
    const popup=queueFixture.popup;
    const data=sheet?popup.componentProps.data():popup.polymerController.data;
    const items=sheet?data.content.listViewModel.listItems:data.items;
    const owned=items.find(item=>(item.menuServiceItemRenderer||item.listItemViewModel).ytMasterPlayNext);
    const record=owned.menuServiceItemRenderer||owned.listItemViewModel;
    if(sheet)record.title.content='Different native action';else record.text.simpleText='Different native action';
    const row=sheet?popup.querySelector('[data-target-id="yt-master-play-next"]'):Array.from(popup.children).find(node=>node.polymerController?.data===record);
    const target=sheet?row.querySelector('button'):row;
    target.textContent='Different native action';target.setAttribute('data-repurposed-action','');
  },sheet);
  await page.locator('[data-repurposed-action]').click();
  await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual(await snapshot(page),before,'a visibly repurposed row cannot act through its stale owned binding');
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(),/menu changed/i);
  await choose(page,C);
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,C,B],'a fresh unmodified native menu still works');
});

for(const suite of [false,true])for(const sheet of [false,true])test(`moving an unchanged owned menu record within the current list preserves Play next (${suite?'Suite':'source'}, ${sheet?'sheet':'legacy'})`,async t=>{
  const page=await open(t,{suite,sheet});
  await page.evaluate(id=>queueFixture.open(id),C);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).waitFor();
  await page.evaluate(sheet=>{
    const popup=queueFixture.popup;
    const data=sheet?popup.componentProps.data():popup.polymerController.data;
    const items=sheet?data.content.listViewModel.listItems:data.items;
    const index=items.findIndex(item=>(item.menuServiceItemRenderer||item.listItemViewModel).ytMasterPlayNext);
    const [owned]=items.splice(index,1);items.push(owned);
    const record=owned.menuServiceItemRenderer||owned.listItemViewModel;
    const row=sheet?popup.querySelector('[data-target-id="yt-master-play-next"]'):Array.from(popup.children).find(node=>node.polymerController?.data===record);
    row.parentElement.append(row);
  },sheet);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,C,B]);
});

for(const reason of ['native-arrival','recycled','detached','closed','reset'])test(`pending Play next icon ownership releases on ${reason}`,async t=>{
  const page=await open(t,{sheet:true,iconSlots:true});
  await page.evaluate(()=>{
    const Native=MutationObserver;window.activePendingWatchers=0;
    window.MutationObserver=class extends Native{observe(...args){if(!this.active){this.active=true;activePendingWatchers++;}return super.observe(...args);}disconnect(){if(this.active){this.active=false;activePendingWatchers--;}return super.disconnect();}};
  });
  await page.evaluate(id=>queueFixture.open(id),D);
  assert.equal(await page.locator('[data-ytms-play-next-fallback]').count(),1);
  assert.equal(await page.evaluate(()=>activePendingWatchers),1);
  await page.evaluate(reason=>{
    const popup=queueFixture.popup;window.savedPendingIcon=popup.querySelector('[data-ytms-play-next-fallback]');
    const row=savedPendingIcon.closest('yt-list-item-view-model');
    if(reason==='native-arrival'){const native=document.createElementNS('http://www.w3.org/2000/svg','svg');native.setAttribute('data-native-icon','1');savedPendingIcon.parentElement.append(native);window.arrivedNativeIcon=native;}
    else if(reason==='recycled'){popup.componentProps.data().content.listViewModel.listItems[0].listItemViewModel.title.content='Other native action';row.setAttribute('data-target-id','other-native-action');}
    else if(reason==='detached')row.remove();
    else if(reason==='closed')popup.dispatchEvent(new CustomEvent('yt-popup-closed',{bubbles:true}));
    else disposeQueueNext();
  },reason);
  await page.waitForFunction(()=>activePendingWatchers===0);
  assert.equal(await page.evaluate(()=>savedPendingIcon.parentElement),null);
  if(reason==='native-arrival')assert.equal(await page.evaluate(()=>arrivedNativeIcon.isConnected),true);
});

for(const sheet of [false,true])for(const reset of [false,true])test(`Play next rejects a native command mutated after the menu opened${reset?' and navigation reset':''} (${sheet?'current sheet':'legacy'})`,async t=>{
  const page=await open(t,{sheet});await page.evaluate(id=>queueFixture.open(id),D);
  if(reset)await page.evaluate(()=>{
    window.dispatchEvent(new Event('yt-navigate-start'));
    window.dispatchEvent(new Event('yt-navigate-finish'));
  });
  await page.evaluate(id=>{
    const popup=queueFixture.popup,data=popup.componentProps?.data()||popup.polymerController.data;
    const items=data.content?.listViewModel.listItems||data.items;
    const model=items[1].listItemViewModel||items[1].menuServiceItemRenderer;
    const command=(model.serviceEndpoint||model.rendererContext.commandContext.onTap.innertubeCommand).signalServiceEndpoint.actions[0].addToPlaylistCommand;
    command.videoId=id;command.videoIds=[id];
  },C);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(),/menu changed/);
  assert.equal((await snapshot(page)).adds.length,0);assert.deepEqual((await snapshot(page)).moves,[]);
  assert.deepEqual((await snapshot(page)).ids,[A,B,C]);
});

for(const sheet of [false,true])test(`Play next revalidates its command after delayed native queue preparation (${sheet?'current sheet':'legacy'})`,async t=>{
  const page=await open(t,{sheet,homeMiniplayer:true,collapsed:true,stampDelay:200});
  await choose(page,D);
  await page.evaluate(id=>{
    const model=queueFixture.nativeItems[0].listItemViewModel||queueFixture.nativeItems[0].menuServiceItemRenderer;
    const command=(model.serviceEndpoint||model.rendererContext.commandContext.onTap.innertubeCommand).signalServiceEndpoint.actions[0].addToPlaylistCommand;
    command.videoId=id;command.videoIds=[id];
  },C);
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('menu changed'));
  assert.equal((await snapshot(page)).adds.length,0);assert.deepEqual((await snapshot(page)).moves,[]);
  assert.deepEqual((await snapshot(page)).ids,[A,B,C]);
});

for (const suite of [false,true]) for (const replacement of ['queue-id','queue-id-disappeared','player']) test(`collapsed queue preparation refuses a replaced ${replacement} (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{suite,sheet:true,homeMiniplayer:true,collapsed:true,stampDelay:180});
  await page.evaluate(()=>{document.getElementById('movie_player').getPlaylistId=()=> 'TLPQfixture';});
  const before=await snapshot(page);
  await choose(page,D);
  await page.evaluate(replacement=>{
    const player=document.getElementById('movie_player');
    if(replacement.startsWith('queue-id')){
      player.getPlaylistId=()=> replacement==='queue-id-disappeared'?null:'TLPQreplacement';
      const bind=queueFixture.bind;
      queueFixture.bind=data=>bind({...data,playlistId:'TLPQreplacement'});
    }else{
      const next=player.cloneNode(true);
      for(const method of ['getPlaylistId','getPlaylist','getVideoData']) next[method]=player[method];
      player.replaceWith(next);
    }
  },replacement);
  await page.waitForFunction(()=>document.querySelector('ytd-miniplayer ytd-playlist-panel-renderer'));
  await page.evaluate(async()=>{for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual(await snapshot(page),before,'a preparation request cannot carry its selection into a different native queue/player');
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(),/queue changed/i);
  await choose(page,D);
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  assert.deepEqual((await snapshot(page)).adds.map(command=>command.videoId),[D],'a fresh choice can act on the replacement queue once');
  assert.deepEqual((await snapshot(page)).moves,[D]);
});

for (const suite of [false,true]) test(`Play next expands the queue while an adjacent action menu is closed (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{suite,sheet:true,homeMiniplayer:true,collapsed:true,stampDelay:100});
  await page.evaluate(()=>{
    const actions=document.createElement('button');
    actions.textContent='Queue actions'; actions.setAttribute('aria-haspopup','menu'); actions.setAttribute('aria-expanded','false');
    actions.onclick=()=>{queueFixture.openedActions=true;};
    queueFixture.queueToggle.before(actions);
  });
  await choose(page,D);
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);
  assert.equal(await page.evaluate(()=>Boolean(queueFixture.openedActions)),false);
});

for (const suite of [false,true]) for (const knownId of [false,true,'disappears']) test(`collapsed queue preparation preserves an intact native queue (${suite?'Suite':'source'}, known ID ${knownId})`,async t=>{
  const page=await open(t,{suite,sheet:true,homeMiniplayer:true,collapsed:true,stampDelay:100});
  if(knownId)await page.evaluate(()=>{document.getElementById('movie_player').getPlaylistId=()=> 'TLPQfixture';});
  const before=await snapshot(page);await choose(page,D);
  if(knownId==='disappears')await page.evaluate(()=>{document.getElementById('movie_player').getPlaylistId=()=>null;});
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  const after=await snapshot(page);
  assert.deepEqual(after.ids,[A,D,B,C]);assert.deepEqual(after.adds.map(command=>command.videoId),[D]);assert.deepEqual(after.moves,[D]);
  assert.equal(after.playing,before.playing);assert.equal(after.title,before.title);assert.equal(after.comments,before.comments);
});

for (const suite of [false,true]) for (const hiddenBy of ['opacity','visibility','aria-hidden','inert','scale']) test(`collapsed queue preparation ignores a retained toggle hidden by ${hiddenBy} (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{suite,sheet:true,homeMiniplayer:true,collapsed:true});
  await page.evaluate(hiddenBy=>{
    const retained=queueFixture.queueToggle.cloneNode(true);retained.dataset.retainedToggle='1';
    if(hiddenBy==='opacity')retained.style.opacity='0';
    if(hiddenBy==='visibility')retained.style.visibility='hidden';
    if(hiddenBy==='aria-hidden')retained.setAttribute('aria-hidden','true');
    if(hiddenBy==='inert')retained.inert=true;
    if(hiddenBy==='scale')retained.style.transform='scale(0)';
    retained.onclick=()=>{queueFixture.retainedClicks=(queueFixture.retainedClicks||0)+1;};
    queueFixture.queueToggle.before(retained);
  },hiddenBy);
  await choose(page,D);
  assert.equal(await page.evaluate(()=>queueFixture.queueToggle.getAttribute('aria-expanded')),'true','the sole visible queue toggle is available during a native transition');
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);assert.deepEqual((await snapshot(page)).moves,[D]);
  assert.equal(await page.evaluate(()=>queueFixture.retainedClicks||0),0,'the retained transition control is never activated');
  assert.equal(await page.evaluate(()=>queueFixture.addsAtExpansion),0,'the real queue is expanded before appending');
});

async function moveWithLaggingNativePlaylist(t,{sheet=true,suite=false,fixed=false}={}) {
  const page=await open(t,{sheet,suite,homeMiniplayer:true});
  await page.evaluate(fixed=>{
    const f=queueFixture,player=document.getElementById('movie_player');
    f.nativePlaylist=null;
    player.getPlaylist=()=>f.nativePlaylist ? [...f.nativePlaylist] : [...f.ids];
    f.owner.handleDrop=({currDragItem})=>{
      if (!fixed || !f.nativePlaylist) f.nativePlaylist=[...f.ids];
      f.moves.push(currDragItem.data.videoId);
      f.ids=[...currDragItem.parentNode.children].map(row=>row.data.videoId);
      f.render();
    };
  },fixed);
  await choose(page,C);
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  return page;
}

for (const sheet of [false,true]) test(`Home native player order can lag its own committed panel without blocking subsequent selections (${sheet ? 'sheet' : 'legacy'})`,async t=>{
  const page=await moveWithLaggingNativePlaylist(t,{sheet});
  const before=await snapshot(page);
  assert.deepEqual(before.ids,[A,C,B]);
  assert.deepEqual(await page.evaluate(()=>document.getElementById('movie_player').getPlaylist()),[A,B,C]);
  await choose(page,B);
  await page.waitForFunction(()=>queueFixture.moves.length===2 && document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  const after=await snapshot(page);
  assert.deepEqual(after.ids,[A,B,C]);assert.deepEqual(after.moves,[C,B]);assert.equal(after.adds.length,0);
  assert.equal(after.playing,before.playing);assert.equal(after.url,before.url);
  assert.equal(after.title,before.title);assert.equal(after.comments,before.comments);
});

for (const suite of [false,true]) for (const sheet of [false,true]) test(`${suite ? 'Suite' : 'source'} keeps Play next available after a confirmed Home queue advances (${sheet ? 'sheet' : 'legacy'})`,async t=>{
  const page=await moveWithLaggingNativePlaylist(t,{sheet,suite,fixed:true});
  await page.evaluate(id=>{
    fixture.playerId=id; queueFixture.current=id; queueFixture.render();
  },C);
  await choose(page,D);
  assert.doesNotMatch(await page.locator('[data-yt-master-queue-status]').textContent(),/still updating/);
  await page.waitForFunction(()=>queueFixture.ids.join(',')==='aaaaaaaaaaa,ccccccccccc,ddddddddddd,bbbbbbbbbbb');
  const result=await snapshot(page);
  assert.equal(result.playing,C);assert.equal(result.adds.length,1);assert.deepEqual(result.moves,[C,D]);
  await page.evaluate(id=>{ fixture.playerId=id; queueFixture.current=id; queueFixture.render(); },D);
  await choose(page,B);
  assert.doesNotMatch(await page.locator('[data-yt-master-queue-status]').textContent(),/still updating/);
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  assert.equal((await snapshot(page)).adds.length,1);
});

for (const suite of [false,true]) for (const signal of ['yt-playlist-data-updated','yt-page-data-updated']) test(`${suite ? 'Suite' : 'source'} retains completed queue proof through consecutive idle advances (${signal})`,async t=>{
  const page=await moveWithLaggingNativePlaylist(t,{sheet:true,suite,fixed:true});
  await page.evaluate(({ids,signal})=>{
    const f=queueFixture;
    // Both transitions occur on one stack. A microtask/frame-only listener
    // would miss the verified intermediate currentIndex and still fail.
    for(const id of ids) {
      fixture.playerId=id;f.current=id;
      f.bind({...f.owner.data,currentIndex:f.ids.indexOf(id),contents:f.ids.map(videoId=>({playlistPanelVideoRenderer:{videoId,playlistSetVideoId:`set-${videoId}`,selected:videoId===id}}))});
      window.dispatchEvent(new CustomEvent(signal));
    }
  },{ids:[C,B],signal});
  await choose(page,D);
  assert.doesNotMatch(await page.locator('[data-yt-master-queue-status]').textContent(),/still updating/);
  await page.waitForFunction(()=>queueFixture.ids.join(',')==='aaaaaaaaaaa,ccccccccccc,bbbbbbbbbbb,ddddddddddd');
  const result=await snapshot(page);
  assert.equal(result.playing,B);assert.equal(result.adds.length,1);assert.deepEqual(result.moves,[C]);
});

for (const suite of [false,true]) for (const hidden of ['display','opacity','visibility','aria-hidden','ancestor']) test(`${suite ? 'Suite' : 'source'} ignores a hidden retained watch panel with the active miniplayer queue ID (${hidden})`,async t=>{
  const page=await open(t,{suite,sheet:true,homeMiniplayer:true});
  await page.evaluate(hidden=>{
    const f=queueFixture, listId=f.owner.data.playlistId;
    document.getElementById('movie_player').getPlaylistId=()=>listId;
    const stale=document.createElement('ytd-playlist-panel-renderer');stale.style.cssText='display:block;width:100px;height:100px';
    if(hidden==='display')stale.style.display='none';
    if(hidden==='opacity')stale.style.opacity='0';
    if(hidden==='visibility')stale.style.visibility='hidden';
    if(hidden==='aria-hidden')stale.setAttribute('aria-hidden','true');
    stale.polymerController={canReorder:false,data:{playlistId:listId,contents:[]}};
    const wrapper=document.createElement('div');if(hidden==='ancestor')wrapper.style.opacity='0';
    wrapper.append(stale);document.querySelector('#secondary').prepend(wrapper);
  },hidden);
  await choose(page,C);
  await page.waitForFunction(()=>queueFixture.ids.join(',')==='aaaaaaaaaaa,ccccccccccc,bbbbbbbbbbb');
  const result=await snapshot(page);
  assert.deepEqual(result.moves,[C]);assert.equal(result.adds.length,0);assert.equal(result.playing,A);
});

for (const [name,faults] of [
  ['changed player playlist',['player-order']],
  ['changed playback or playlist identity',['playback','playlist-id']],
  ['changed native queue-entry identity',['model-entry']],
  ['replaced controller or mismatched row binding',['owner','row-binding']],
]) test(`confirmed stale-player evidence rejects ${name}`,async t=>{
  for (const fault of faults) {
    const page=await moveWithLaggingNativePlaylist(t);
    await page.evaluate(fault=>{
      const f=queueFixture,player=document.getElementById('movie_player');
      const panel=f.mini.querySelector('ytd-playlist-panel-renderer');
      if (fault==='player-order') f.nativePlaylist=['ccccccccccc','aaaaaaaaaaa','bbbbbbbbbbb'];
      if (fault==='playback') { fixture.playerId='bbbbbbbbbbb'; f.current='bbbbbbbbbbb'; f.render(); }
      if (fault==='playlist-id') player.getPlaylistId=()=> 'TLPQchanged';
      if (fault==='model-entry') {
        const data=f.owner.data;
        const contents=data.contents.map((item,index)=>index===1 ? {playlistPanelVideoRenderer:{...item.playlistPanelVideoRenderer,playlistSetVideoId:'foreign-entry'}} : item);
        f.bind({...data,contents});
      }
      if (fault==='owner') panel.polymerController={...f.owner};
      if (fault==='row-binding') {
        const row=panel.querySelector('#items').lastElementChild;
        row.data={...row.data,playlistSetVideoId:'mismatched-row'};
      }
    },fault);
    await choose(page,D);
    assert.match(await page.locator('[data-yt-master-queue-status]').textContent(),/still updating|Could not identify/,fault);
    const after=await snapshot(page);
    assert.equal(after.adds.length,0,fault);assert.deepEqual(after.moves,[C],fault);
  }
});

test('Home queue continues adding new videos while the native player API retains its original playlist',async t=>{
  const page=await open(t,{sheet:true,homeMiniplayer:true});
  await page.evaluate(()=>{
    const f=queueFixture,player=document.getElementById('movie_player');
    f.nativePlaylist=[...f.ids];
    player.getPlaylist=()=>[...f.nativePlaylist];
    f.owner.handleDrop=({currDragItem})=>{
      f.moves.push(currDragItem.data.videoId);
      f.ids=[...currDragItem.parentNode.children].map(row=>row.data.videoId);
      f.render();
    };
  });
  const before=await snapshot(page);
  for(const id of [D,'eeeeeeeeeee']) {
    await choose(page,id);
    await page.waitForFunction(({id})=>queueFixture.ids[1]===id && document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue',{id});
  }
  assert.deepEqual((await snapshot(page)).ids,[A,'eeeeeeeeeee',D,B,C]);
  assert.deepEqual(await page.evaluate(()=>document.getElementById('movie_player').getPlaylist()),[A,B,C]);
  await choose(page,B);
  await page.waitForFunction(()=>queueFixture.moves.length===3 && document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  const after=await snapshot(page);
  assert.deepEqual(after.ids,[A,B,'eeeeeeeeeee',D,C]);
  assert.deepEqual(after.moves,[D,'eeeeeeeeeee',B]);
  assert.deepEqual(after.adds.map(command=>command.videoId),[D,'eeeeeeeeeee']);
  assert.equal(after.playing,before.playing);assert.equal(after.url,before.url);
  assert.equal(after.title,before.title);assert.equal(after.comments,before.comments);
});

test('Home queue keeps confirmed append-only evidence before the first native reorder',async t=>{
  const page=await open(t,{sheet:true,homeMiniplayer:true,ids:[A]});
  await page.evaluate(()=>{
    const f=queueFixture,player=document.getElementById('movie_player');
    f.nativePlaylist=[...f.ids];player.getPlaylist=()=>[...f.nativePlaylist];
  });
  await choose(page,D);
  await page.waitForFunction(()=>queueFixture.ids[1]==='ddddddddddd' && document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  assert.deepEqual((await snapshot(page)).moves,[]);
  await choose(page,'eeeeeeeeeee');
  await page.waitForFunction(()=>queueFixture.moves.length===1 && document.querySelector('[data-yt-master-queue-status]')?.textContent==='Playing next in queue');
  const after=await snapshot(page);
  assert.deepEqual(after.ids,[A,'eeeeeeeeeee',D]);
  assert.deepEqual(after.moves,['eeeeeeeeeee']);
  assert.deepEqual(after.adds.map(command=>command.videoId),[D,'eeeeeeeeeee']);
  assert.deepEqual(await page.evaluate(()=>document.getElementById('movie_player').getPlaylist()),[A]);
});

test('a rejected stale-player append recovers only its DOM move without retrying the native command',{timeout:25000},async t=>{
  for(const fault of ['throw','no-op']) {
    const page=await open(t,{sheet:true,homeMiniplayer:true});
    await page.evaluate(fault=>{
      const f=queueFixture,player=document.getElementById('movie_player');
      f.nativePlaylist=[...f.ids];player.getPlaylist=()=>[...f.nativePlaylist];
      f.dropCalls=0;
      f.owner.handleDrop=({currDragItem})=>{
        f.dropCalls++;
        f.rejectedModel=f.owner.data;
        const rows=[...currDragItem.parentNode.children];
        f.nativeRowOrder=f.owner.data.contents.map(item=>rows.find(row=>row.data===item.playlistPanelVideoRenderer));
        if(fault==='throw') throw new Error('Synthetic rejected stale-player move');
      };
    },fault);
    const before=await snapshot(page);
    await choose(page,D);
    await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('Could not confirm'),null,{timeout:10000});
    const after=await snapshot(page);
    assert.deepEqual(after.ids,[A,B,C,D],fault);
    assert.deepEqual(after.adds.map(command=>command.videoId),[D],fault);
    assert.equal(await page.evaluate(()=>queueFixture.dropCalls),1,fault);
    assert.equal(await page.evaluate(()=>{
      const f=queueFixture,items=f.mini.querySelector('ytd-playlist-panel-renderer #items');
      return f.owner.data===f.rejectedModel && [...items.children].every((row,index)=>row===f.nativeRowOrder[index]);
    }),true,fault);
    assert.equal(after.playing,before.playing,fault);assert.equal(after.url,before.url,fault);
    assert.equal(after.title,before.title,fault);assert.equal(after.comments,before.comments,fault);
  }
});

// Language: en-GB. Review123 explicit row identity and navigation regressions.
for (const suite of [false,true]) for (const sheet of [false,true]) for (const collapsed of [false,true]) test(`Play next refuses a contradictory explicit row before ${collapsed?'queue preparation':'dispatch'} (${suite?'Suite':'source'}, ${sheet?'sheet':'legacy'})`,async t=>{
  const page=await open(t,{sheet,suite,homeMiniplayer:collapsed,collapsed,stampDelay:120});
  await page.evaluate(id=>{
    queueFixture.open(id);
    const row=queueFixture.popup.matches('yt-sheet-view-model')
      ?queueFixture.popup.querySelector('[data-target-id="yt-master-play-next"]')
      :[...queueFixture.popup.querySelectorAll('ytd-menu-service-item-renderer')].find(row=>row.polymerController?.data?.ytMasterPlayNext===true);
    const different={title:{content:'Other native action'},rendererContext:{commandContext:{onTap:{innertubeCommand:{}}}}};
    row.componentProps={data:()=>different};
  },D);
  const before=await snapshot(page);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual(await snapshot(page),before,'A retained target marker must not supersede an explicit contradictory native binding');
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(),/menu changed/i);
  if(collapsed)assert.equal(await page.evaluate(()=>queueFixture.queueToggle.getAttribute('aria-expanded')),'false','rejection must not start native preparation');
});
for(const suite of [false,true])for(const binding of ['direct','clone','wrapper','opaque'])test(`valid explicit native sheet ${binding} binding remains usable (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{sheet:true,suite});
  await page.evaluate(({id,binding})=>{
    queueFixture.open(id);
    const data=queueFixture.popup.componentProps.data();
    const record=data.content.listViewModel.listItems.find(item=>item.listItemViewModel?.ytMasterPlayNext).listItemViewModel;
    const bound=binding==='direct'?record:binding==='clone'?structuredClone(record):binding==='wrapper'?{listItemViewModel:structuredClone(record)}:Symbol('opaque');
    queueFixture.popup.querySelector('[data-target-id="yt-master-play-next"]').componentProps={data:()=>bound};
  },{id:D,binding});
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);assert.equal((await snapshot(page)).adds.length,1);
});
for(const suite of [false,true])test(`accepted explicit sheet action survives native teardown during preparation (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{sheet:true,suite,homeMiniplayer:true,collapsed:true,stampDelay:120});
  await page.evaluate(id=>{
    queueFixture.open(id);
    const row=queueFixture.popup.querySelector('[data-target-id="yt-master-play-next"]');
    const record=queueFixture.popup.componentProps.data().content.listViewModel.listItems.find(item=>item.listItemViewModel?.ytMasterPlayNext).listItemViewModel;
    row.componentProps={data:()=>record};
    queueFixture.popup.closest('tp-yt-iron-dropdown').close=()=>{queueFixture.popup.remove();row.componentProps.data=()=>{throw new Error('Disposed native binding');};};
  },D);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);assert.equal((await snapshot(page)).adds.length,1);
});
for(const suite of [false,true])test(`Play next does not start a new queue command during SPA navigation (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{sheet:true,suite});
  await page.evaluate(id=>{queueFixture.open(id);dispatchEvent(new Event('yt-navigate-start'));},D);
  const before=await snapshot(page);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual(await snapshot(page),before,'Navigation cancellation must also block newly activated stale-page commands until finish');
});
for(const suite of [false,true])test(`late initial pageshow keeps Play next suspended until navigation finishes (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{sheet:true,suite});
  await page.evaluate(id=>{queueFixture.open(id);dispatchEvent(new Event('yt-navigate-start'));dispatchEvent(new PageTransitionEvent('pageshow',{persisted:false}));},D);
  const before=await snapshot(page);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual(await snapshot(page),before);
  await page.evaluate(()=>dispatchEvent(new Event('yt-navigate-finish')));
  await choose(page,D);await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);assert.equal((await snapshot(page)).adds.length,1);
});
for(const suite of [false,true])for(const hide of [false,true])test(`BFCache restores cached Play next after interrupted navigation (${suite?'Suite':'source'}, pagehide ${hide})`,async t=>{
  const page=await open(t,{sheet:true,suite});
  await page.evaluate(({id,hide})=>{
    queueFixture.open(id);dispatchEvent(new Event('yt-navigate-start'));
    if(hide)dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
    dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  },{id:D,hide});
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);assert.equal((await snapshot(page)).adds.length,1);
});
for(const suite of [false,true])test(`disposed explicit row getter cannot cancel an earlier accepted queue request (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{sheet:true,suite,delay:450});
  await choose(page,D);
  await page.evaluate(id=>{
    queueFixture.open(id);
    const row=queueFixture.popup.querySelector('[data-target-id="yt-master-play-next"]');
    row.componentProps={data:()=>{throw new Error('Disposed native row getter');}};
  },C);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.waitForFunction(()=>queueFixture.ids.length===4);
  await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);
  assert.deepEqual((await snapshot(page)).moves,[D]);assert.equal((await snapshot(page)).adds.length,1);
});

for(const suite of [false,true])test(`disposed legacy row lookup preserves another request and the native handler (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{sheet:false,suite,delay:450});
  await choose(page,D);
  await page.evaluate(id=>{
    queueFixture.open(id);
    const row=[...queueFixture.popup.querySelectorAll('ytd-menu-service-item-renderer')].find(row=>row.polymerController.data.ytMasterPlayNext===true);
    Object.defineProperty(row.polymerController,'data',{get:()=>{throw new Error('Disposed native legacy getter');}});
    row.onclick=()=>{queueFixture.nativeUnknownClicks=(queueFixture.nativeUnknownClicks||0)+1;};
  },C);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);assert.equal((await snapshot(page)).adds.length,1);
  assert.equal(await page.evaluate(()=>queueFixture.nativeUnknownClicks),1,'No verified owned row means native handlers retain control');
});

// Language: en-GB. Hidden native watch panels can dispose while the active queue is adopted.
for(const suite of [false,true])for(const getter of ['controller','data'])for(const hidden of ['display','ancestor'])test(`Play next skips a disposed hidden retained ${getter} before reading it (${suite?'Suite':'source'}, ${hidden})`,async t=>{
  const page=await open(t,{sheet:true,suite,homeMiniplayer:true});
  await page.evaluate(({getter,hidden})=>{
    const panel=document.createElement('ytd-playlist-panel-renderer');
    panel.style.cssText='display:block;width:400px;height:100px';
    const wrapper=document.createElement('div');wrapper.append(panel);
    if(hidden==='display')panel.style.display='none';else wrapper.style.opacity='0';
    queueFixture.disposedReads=0;
    const disposed=()=>{queueFixture.disposedReads++;throw new Error('Disposed retained native binding');};
    if(getter==='controller')Object.defineProperty(panel,'polymerController',{get:disposed});
    else panel.polymerController=Object.defineProperty({},'data',{get:disposed});
    document.querySelector('#secondary').prepend(wrapper);
  },{getter,hidden});
  await choose(page,D);
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  const after=await snapshot(page);
  assert.deepEqual(after.ids,[A,D,B,C]);assert.equal(after.adds.length,1);assert.equal(after.playing,A);
  assert.equal(await page.evaluate(()=>queueFixture.disposedReads),0,'An unrelated hidden native binding must not be read');
});

for(const suite of [false,true])for(const hidden of ['opacity','visibility'])test(`an accepted Play next survives a temporary native player fade (${suite?'Suite':'source'}, ${hidden})`,async t=>{
  const page=await open(t,{sheet:true,suite,homeMiniplayer:true,delay:150});
  await page.evaluate(hidden=>{
    const app=document.querySelector('ytd-app'),player=document.getElementById('movie_player');
    const resolve=app.resolveCommand;
    app.resolveCommand=function(endpoint){
      const result=resolve.call(this,endpoint);
      player.style[hidden]=hidden==='opacity'?'0':'hidden';
      setTimeout(()=>{player.style[hidden]='';},50);
      return result;
    };
  },hidden);
  const before=await snapshot(page);
  await choose(page,D);
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  const after=await snapshot(page);
  assert.deepEqual(after.ids,[A,D,B,C]);assert.equal(after.adds.length,1);assert.equal(after.playing,before.playing);
  assert.equal(after.url,before.url);assert.equal(after.title,before.title);assert.equal(after.comments,before.comments);
});

for(const suite of [false,true])for(const cancellation of ['yt-navigate-start','pagehide','playback'])test(`an accepted faded-player request still cancels on ${cancellation} (${suite?'Suite':'source'})`,async t=>{
  const page=await open(t,{sheet:true,suite,homeMiniplayer:true,delay:150});
  await page.evaluate(cancellation=>{
    const app=document.querySelector('ytd-app'),player=document.getElementById('movie_player');
    const resolve=app.resolveCommand;
    app.resolveCommand=function(endpoint){
      const result=resolve.call(this,endpoint);player.style.opacity='0';
      setTimeout(()=>{
        if(cancellation==='playback'){queueFixture.current='bbbbbbbbbbb';fixture.playerId=queueFixture.current;queueFixture.render();}
        else dispatchEvent(new Event(cancellation));
      },25);
      setTimeout(()=>{player.style.opacity='';},50);
      return result;
    };
  },cancellation);
  await choose(page,D);
  await page.waitForFunction(()=>queueFixture.ids.length===4);
  await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  assert.deepEqual((await snapshot(page)).ids,[A,B,C,D]);assert.equal((await snapshot(page)).adds.length,1);
  assert.deepEqual((await snapshot(page)).moves,[],'The original native append must never be retried or committed after cancellation');
});

for (const suite of [false, true]) {
  for (const state of ['discarded binding', 'previous queue model']) {
    test(`Play next after maximising ignores a hidden floating panel with a ${state} (${suite ? 'Suite' : 'source'})`, async t => {
      const page = await open(t, { suite, sheet: true });
      await page.evaluate(state => {
        const mini = document.createElement('ytd-miniplayer');
        mini.hidden = true;
        const stale = document.createElement('ytd-playlist-panel-renderer');
        const oldModel = structuredClone(queueFixture.owner.data);
        stale.polymerController = {
          get data() {
            if (state === 'discarded binding') throw new Error('Disposed floating panel');
            return oldModel;
          },
          canReorder: false,
        };
        mini.append(stale);
        document.querySelector('ytd-app').prepend(mini);
      }, state);
      await choose(page, D);
      await page.waitForFunction(() => queueFixture.moves.length === 1, null, { timeout: 1600 });
      const result = await snapshot(page);
      assert.deepEqual(result.ids, [A, D, B, C]);
      assert.equal(result.adds.length, 1);
      assert.equal(result.playing, A);
    });
  }

  test(`Play next waits for a visible queue panel to join its watch player (${suite ? 'Suite' : 'source'})`, async t => {
    const page = await open(t, { suite, sheet: true });
    await page.evaluate(() => {
      const mini = document.createElement('ytd-miniplayer');
      mini.style.display = 'block';
      const panel = document.querySelector('ytd-playlist-panel-renderer');
      mini.append(panel);
      document.querySelector('ytd-app').append(mini);
    });
    await choose(page, D);
    assert.equal((await snapshot(page)).adds.length, 0, 'The detached floating queue must not receive the command');
    await page.evaluate(() => {
      const panel = document.querySelector('ytd-miniplayer ytd-playlist-panel-renderer');
      document.querySelector('#secondary').append(panel);
      queueFixture.render();
    });
    await page.waitForFunction(() => queueFixture.moves.length === 1);
    const result = await snapshot(page);
    assert.deepEqual(result.ids, [A, D, B, C]);
    assert.equal(result.adds.length, 1);
    assert.equal(result.playing, A);
  });
}

for (const suite of [false, true]) for (const mode of ['ready','rows']) test(`Play next retains the model ID during a ${mode} wait (${suite?'Suite':'source'})`, async t => {
  const page = await open(t, { suite, homeMiniplayer: true, sheet: true });
  await page.evaluate(mode => {
    const f = queueFixture;
    if (mode === 'ready') f.owner.canReorder = false;
    else f.mini.querySelector('ytd-playlist-panel-renderer #items').replaceChildren();
  }, mode);
  await choose(page, D);
  await page.evaluate(() => {
    const f = queueFixture, render = f.render;
    f.render = () => { render(); f.owner.data.playlistId = 'TLPQdifferent'; };
    f.owner.canReorder = true;
    f.render();
  });
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('queue changed'));
  const state = await snapshot(page);
  assert.deepEqual(state.moves, []);
  assert.deepEqual(state.adds, []);
  assert.deepEqual(state.ids, [A,B,C]);
});

for (const swap of [true,false]) test('first ID during miniplayer expansion stays pinned, swap ' + swap, async t => {
  const page = await open(t, {suite:true,homeMiniplayer:true,sheet:true,collapsed:true,stampDelay:850});
  await page.evaluate(() => {
    const f = queueFixture;
    f.reads = 0;
    document.querySelector('#movie_player').getPlaylistId = () => {
      if (f.liveId) f.reads++;
      return f.liveId || null;
    };
    f.queueToggle.addEventListener('click', () => {
      f.liveId = 'TLPQfirst';
      dispatchEvent(new Event('yt-playlist-data-updated'));
    });
    const render = f.render;
    f.render = () => { render(); f.owner.data.playlistId = f.liveId; };
  });
  await choose(page,D);
  await page.waitForFunction(() => queueFixture.reads >= 2);
  if (swap) await page.evaluate(() => { queueFixture.liveId = 'TLPQreplacement'; });
  await page.waitForFunction(swap => swap ? document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('queue changed') : queueFixture.moves.length, swap);
  const state = await snapshot(page);
  assert.equal(state.adds.length, swap ? 0 : 1);
  assert.equal(state.moves.length, swap ? 0 : 1);
});

for (const change of ['player','model','order']) test('native dispatch rejects late ' + change + ' replacement', async t => {
  const page = await open(t, {suite:true,homeMiniplayer:true,sheet:true});
  await page.evaluate(change => {
    const app = document.querySelector('ytd-app'), original = app.resolveCommand;
    Object.defineProperty(app, 'resolveCommand', { get() {
      if (change === 'player') document.querySelector('#movie_player').getPlaylistId = () => 'TLPQother';
      else if (change==='order') document.querySelector('#movie_player').getPlaylist=()=>[...queueFixture.ids].reverse();
      else queueFixture.owner.data.playlistId = 'TLPQother';
      return original;
    }});
  }, change);
  await choose(page,D);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('queue changed'));
  assert.deepEqual((await snapshot(page)).adds, []);
});

for (const mode of ['matching','empty','undefined']) test('matching model ID can arrive while waiting for reorder, '+mode, async t => {
  const page = await open(t,{suite:true,homeMiniplayer:true,sheet:true});
  await page.evaluate(() => { queueFixture.owner.canReorder=false; });
  await choose(page,D);
  await page.evaluate(mode => {
    const f=queueFixture;
    f.owner.canReorder=true;
    document.querySelector('#movie_player').getPlaylistId=()=>mode==='matching'?f.owner.data.playlistId:mode==='empty'?'':undefined;
    f.render();
    dispatchEvent(new Event('yt-playlist-data-updated'));
  },mode);
  await page.waitForFunction(()=>queueFixture.moves.length===1);
  assert.deepEqual((await snapshot(page)).ids,[A,D,B,C]);
});

for (const mode of ['reorder','drag','advert','duplicate']) test('rechecks queue readiness after resolving the command, '+mode, async t=>{
  const page=await open(t,{suite:true,homeMiniplayer:true,sheet:true});
  await page.evaluate(mode=>{
    const app=document.querySelector('ytd-app'), original=app.resolveCommand;
    Object.defineProperty(app,'resolveCommand',{get(){
      const owner=queueFixture.owner;
      if (mode==='duplicate') {
        const panel=queueFixture.mini.querySelector('ytd-playlist-panel-renderer');
        const second=panel.cloneNode(true);
        second.polymerController=owner;
        panel.after(second);
      }
      if (mode==='reorder') owner.canReorder=false;
      if (mode==='drag') owner.ytReorderableController={dragListGroup:{isDragging:()=>true}};
      if (mode==='advert') document.querySelector('#movie_player').classList.add('ad-showing');
      return original;
    }});
  },mode);
  await choose(page,D);
  await page.waitForFunction(()=>document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('Nothing was added'),null,{timeout:4000});
  assert.deepEqual((await snapshot(page)).adds,[]);
});

for (const suite of [false,true]) for (const opaque of [false,true]) test(`Play next rejects conflicting controller data despite a ${opaque?'hidden':'matching'} sheet binding (${suite?'Suite':'source'})`, async t => {
  const page = await open(t,{sheet:true,suite});
  await page.evaluate(({id,opaque}) => {
    queueFixture.open(id);
    const popup = queueFixture.popup;
    const record = popup.componentProps.data().content.listViewModel.listItems.find(item => item.listItemViewModel?.ytMasterPlayNext).listItemViewModel;
    const row = popup.querySelector('[data-target-id="yt-master-play-next"]');
    row.componentProps = {data:() => opaque ? Symbol('opaque') : record};
    row.polymerController = {data:{title:{content:'Share'}}};
  },{id:D,opaque});
  const before = await snapshot(page);
  await page.getByRole('menuitem',{name:'Play next in queue',exact:true}).click();
  assert.match(await page.locator('[data-yt-master-queue-status]').textContent(),/menu changed/i);
  assert.deepEqual(await snapshot(page),before);
});

for (const change of ['order', 'set ID']) test('Play next cancels a pending append after a change of ' + change, async t => {
  const page = await open(t);
  await page.evaluate(({ change, ids }) => {
    const f = queueFixture;
    f.beforeRender = () => {
      if (change === 'order') f.ids = ids;
      else {
        const render = f.render;
        f.render = () => {
          render();
          f.owner.data.contents[1].playlistPanelVideoRenderer.playlistSetVideoId = 'changed';
        };
      }
    };
  }, { change, ids: [A, C, D, B] });
  await choose(page, D);
  await page.waitForFunction(() => queueFixture.ids.length === 4);
  await page.waitForFunction(() => document.querySelector('[data-yt-master-queue-status]')?.textContent.includes('The queue changed'));
  const result = await snapshot(page);
  assert.deepEqual(result.moves, []);
  assert.deepEqual(result.ids, change === 'order' ? [A, C, D, B] : [A, B, C, D]);
});
