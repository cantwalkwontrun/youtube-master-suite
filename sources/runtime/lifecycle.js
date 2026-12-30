function executeModule(id, label, initialise) {
  if (!ENABLED_MODULES[id]) {
    moduleStates.set(id, { status: "disabled" });
    return;
  }
  const previousModuleId = activeModuleId;
  activeModuleId = id;
  try {
    runWithDiagnostics(id, "initialise", 1, initialise);
    moduleStates.set(id, { status: "initialised" });
  } catch (error) {
    moduleStates.set(id, { status: "failed" });
    reportModuleError(id, label, error);
  } finally {
    activeModuleId = previousModuleId;
  }
}

function registerModule(id, label, phase, initialise) {
  if (!Object.hasOwn(ENABLED_MODULES, id)) {
    throw new Error(`Unknown module registration: ${id}`);
  }
  if (registeredModuleIds.has(id)) {
    throw new Error(`Duplicate module registration: ${id}`);
  }
  registeredModuleIds.add(id);
  moduleStates.set(id, {
    status: ENABLED_MODULES[id] ? "pending" : "disabled",
  });

  if (phase === "document-start") {
    executeModule(id, label, initialise);
    return;
  }
  idleModules.push({ id, label, initialise });
}

function startIdleModules() {
  const start = () => {
    beginBatch();
    try {
      idleModules.forEach(({ id, label, initialise }) =>
        executeModule(id, label, initialise),
      );
    } finally {
      endBatch();
      publishHealthMarker();
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    queueMicrotask(start);
  }
}

function publishHealthMarker() {
  const root = document.documentElement;
  if (!root) return false;

  const registeredModules = registeredModuleIds.size;
  const states = [...registeredModuleIds].map((id) => ({
    id,
    ...(moduleStates.get(id) || { status: "pending" }),
  }));
  const moduleIdsWithStatus = (status) =>
    states.filter((entry) => entry.status === status).map(({ id }) => id);
  const enabledModules = states
    .filter((entry) => entry.status !== "disabled")
    .map(({ id }) => id);
  const initialisedModules = moduleIdsWithStatus("initialised");
  const pendingModules = moduleIdsWithStatus("pending");
  const disabledModules = moduleIdsWithStatus("disabled");
  const failedModules = states
    .filter((entry) => entry.status === "failed")
    .map(({ id }) => ({ id }));
  const ready = pendingModules.length === 0;
  root.setAttribute(
    HEALTH_ATTRIBUTE,
    JSON.stringify({
      version: MASTER_VERSION,
      registeredModules,
      expectedModules: EXPECTED_MODULE_COUNT,
      enabledModules,
      initialisedModules,
      pendingModules,
      disabledModules,
      failedModules,
      ready,
      healthy:
        registeredModules === EXPECTED_MODULE_COUNT &&
        ready &&
        failedModules.length === 0,
    }),
  );
  return true;
}
