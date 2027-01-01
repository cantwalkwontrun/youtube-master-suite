// The Suite owns document-lifetime installation. Each feature owns its route
// and page suspension handling. Mark startup before calling any installer.
export function connectFeatureControls(suite, document, window, installQueue, installers) {
  const { settings, reportModuleError, SharedMutationObserver: MutationObserver } = suite;
  const common = { document, window, MutationObserver };
  function start(id, install, options) {
    const reportError = () => reportModuleError('suiteSettings', id);
    try { install({ ...common, ...options, reportError }); }
    catch { reportError(); }
  }

  let queueStarted = false;
  suite.startNativeQueueLayout = () => {
    if (queueStarted) return;
    queueStarted = true;
    start('native queue layout', installQueue, { enabled: settings.initial.compactNativeQueue });
  };

  let controlsStarted = false;
  suite.startFeatureControls = () => {
    if (controlsStarted) return;
    controlsStarted = true;
    const options = {
      watchStyle: suite.watchStyle,
      preferences: settings.initial,
      sidebarLinks: settings.sidebarLinks,
      menuLayout: suite.menuLayout,
      classifyFilm: suite.classifyFilm,
      ownsVideoMenuAction: (popup, target) => suite.ownsVideoMenuAction?.(popup, target),
      isUnrelatedFeedDecorationMutation: suite.isUnrelatedFeedDecorationMutation,
    };
    for (const [id, install] of Object.entries(installers)) start(id, install, options);
  };
}
