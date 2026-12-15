
// Tab-local, bounded observer measurements. Never retain DOM records or content.
export function createPerformanceMonitor(clock, timers) {
  const names = new Map(Object.entries({
    commentCleaner:'Comments', feedUiCleaner:'Feed filters', miniplayerButtonRestorer:'Miniplayer button',
    pageCoherence:'Page checks', playerPreferencesLite:'Player preferences', scrollMiniplayer:'Scroll miniplayer',
    suiteSettings:'Settings', watchLayoutCleaner:'Watch layout'
  }));
  let timer = null, session = null;
  function stop() {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
    if (session && session.active) {
      session.active = false;
      session.duration = Math.min(60000, Math.max(0, clock() - session.start));
    }
  }
  function start(onEnd) {
    stop();
    const current = session = { start:clock(), active:true, batches:0, records:0, rows:new Map() };
    timer = timers.setTimeout(() => {
      if (session !== current || !current.active) return;
      stop();
      onEnd?.();
    }, 60000);
  }
  function batch(count) {
    if (!session?.active || !count || clock() - session.start >= 60000) return null;
    session.batches++;
    session.records += count;
    return session;
  }
  function record(sample, owner, count, duration) {
    if (sample !== session || !sample?.active) return;
    const label = names.get(owner) || 'Shared controls';
    let row = sample.rows.get(label);
    if (!row) sample.rows.set(label, row = {label, calls:0, records:0, total:0, peak:0});
    row.calls++;
    row.records += count;
    row.total += duration;
    row.peak = Math.max(row.peak, duration);
  }
  function snapshot() {
    if (!session) return null;
    const {active, start, duration, batches, records, rows} = session;
    return {active, seconds:Math.floor((active ? Math.min(60000, clock()-start) : duration)/1000),
      batches, records, rows:Array.from(rows.values(), row => ({...row})).sort((a,b) => b.total-a.total)};
  }
  return Object.freeze({ start, stop, batch, record, snapshot, clear() { stop(); session = null; } });
}
