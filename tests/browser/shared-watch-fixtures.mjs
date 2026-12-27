import assert from "node:assert/strict";

export async function openSettingsFixture({ browser, FIXTURE, WATCH_URL, KEY, SUITE, healthy }, t, seed, viewport = { width: 1280, height: 900 }, strictTrustedTypes = false, trackSettingsDiscovery = false) {
  const context = await browser.newContext({ viewport, serviceWorkers: "block" });
  await context.route("**/*", route => route.request().url().startsWith("https://www.youtube.com/watch?")
    ? route.fulfill({ contentType: "text/html", body: FIXTURE,
      headers: strictTrustedTypes ? { 'Content-Security-Policy': "require-trusted-types-for 'script'; trusted-types 'none'" } : {},
    }) : route.abort());
  if (seed !== undefined) await context.addInitScript(({ key, raw }) => {
    if (window.location.origin !== "https://www.youtube.com") return;
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key, raw); sessionStorage.setItem("seeded", "1");
    }
  }, { key: KEY, raw: typeof seed === "string" ? seed : JSON.stringify({ version: 1, values: seed }) });
  const discoveryProbe = () => {
    const nativeFrame = window.requestAnimationFrame.bind(window);
    window.settingsDiscoveryPasses = 0;
    window.requestAnimationFrame = callback => nativeFrame(callback.name === 'installButton' ? timestamp => {
      window.settingsDiscoveryPasses++;
      callback(timestamp);
    } : callback);
  };
  await context.addInitScript({ content: trackSettingsDiscovery ? `(${discoveryProbe.toString()})();\n${SUITE}` : SUITE });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    try {
      assert.deepEqual(errors, []);
      const runtime = await page.getAttribute("html", "data-yt-master-runtime-errors");
      assert.ok(!runtime || runtime === "[]", runtime);
    } finally { await context.close(); }
  });
  await page.goto(WATCH_URL);
  await healthy(page, errors);
  return page;
}

export async function openExtensionFixture({ browser, FIXTURE, WATCH_URL, KEY, SUITE, healthy }, t, values = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "block" });
  await context.route("**/*", route => route.request().url() === WATCH_URL
    ? route.fulfill({ contentType: "text/html", body: FIXTURE }) : route.abort());
  await context.addInitScript(({ key, values }) => {
    if (location.origin !== "https://www.youtube.com" || sessionStorage.getItem("seeded")) return;
    localStorage.setItem(key, JSON.stringify({ version: 1, values }));
    sessionStorage.setItem("seeded", "1");
  }, { key: KEY, values: { theatreMode: false, hideChat: false, ...values } });
  await context.addInitScript({ content: SUITE });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    try {
      assert.deepEqual(errors, [], "The integrated fixture must not produce uncaught errors");
      const runtime = await page.getAttribute("html", "data-yt-master-runtime-errors");
      assert.ok(!runtime || runtime === "[]", `Suite runtime errors: ${runtime}`);
    } finally { await context.close(); }
  });
  await page.goto(WATCH_URL);
  await healthy(page, errors);
  assert.equal(await page.locator("html").getAttribute("lang"), "en-GB");
  return page;
}
