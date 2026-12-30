export function mutationOptionsCover(availableOptions, requestedOptions) {
  for (const optionName of [
    "attributes",
    "attributeOldValue",
    "childList",
    "characterData",
    "characterDataOldValue",
    "subtree",
  ]) {
    if (requestedOptions[optionName] && !availableOptions[optionName]) {
      return false;
    }
  }

  if (!requestedOptions.attributes) return true;

  const availableFilter = availableOptions.attributeFilter;
  const requestedFilter = requestedOptions.attributeFilter;
  if (!requestedFilter?.length) return !availableFilter?.length;
  if (!availableFilter?.length) return true;
  return requestedFilter.every((attributeName) =>
    availableFilter.includes(attributeName),
  );
}

export function mergeMutationOptions(leftOptions, rightOptions) {
  const optionSets = [leftOptions, rightOptions].filter(Boolean);
  const attributes = optionSets.some((options) => options.attributes);
  const observeAllAttributes = optionSets.some(
    (options) => options.attributes && !options.attributeFilter?.length,
  );
  const mergedOptions = {
    attributes,
    attributeOldValue: optionSets.some((options) => options.attributeOldValue),
    childList: optionSets.some((options) => options.childList),
    characterData: optionSets.some((options) => options.characterData),
    characterDataOldValue: optionSets.some(
      (options) => options.characterDataOldValue,
    ),
    subtree: optionSets.some((options) => options.subtree),
  };

  if (attributes && !observeAllAttributes) {
    const attributeFilter = [
      ...new Set(
        optionSets.flatMap((options) => options.attributeFilter || []),
      ),
    ];
    if (attributeFilter.length) mergedOptions.attributeFilter = attributeFilter;
  }

  return mergedOptions;
}

export function mutationCoverageCovers(availableCoverage, requestedCoverage) {
  if (
    !availableCoverage ||
    !requestedCoverage ||
    availableCoverage.root !== requestedCoverage.root ||
    (requestedCoverage.root && (!mutationOptionsCover(availableCoverage.rootAttributes, requestedCoverage.rootAttributes) ||
      !mutationOptionsCover(requestedCoverage.rootAttributes, availableCoverage.rootAttributes))) ||
    !(availableCoverage.registrations instanceof Map) ||
    !(requestedCoverage.registrations instanceof Map) ||
    availableCoverage.registrations.size !==
      requestedCoverage.registrations.size
  ) {
    return false;
  }

  // Require the same targets and equivalent per-target options. Retaining a
  // broader native registration after logical observers narrow would preserve
  // needless DOM traffic, while retaining removed targets can keep detached
  // YouTube surfaces alive.
  return [...requestedCoverage.registrations].every(
    ([target, requestedOptions]) => {
      const availableOptions = availableCoverage.registrations.get(target);
      return Boolean(
        availableOptions &&
          mutationOptionsCover(availableOptions, requestedOptions) &&
          mutationOptionsCover(requestedOptions, availableOptions),
      );
    },
  );
}

export function normaliseMutationOptions(options = {}) {
  options ??= {};
  const normalisedOptions = {
    ...options,
    attributes: Boolean(options.attributes),
    attributeOldValue: Boolean(options.attributeOldValue),
    childList: Boolean(options.childList),
    characterData: Boolean(options.characterData),
    characterDataOldValue: Boolean(options.characterDataOldValue),
    subtree: Boolean(options.subtree),
  };

  if (
    options.attributes === undefined &&
    (options.attributeOldValue !== undefined ||
      options.attributeFilter !== undefined)
  ) {
    normalisedOptions.attributes = true;
  }
  if (
    options.characterData === undefined &&
    options.characterDataOldValue !== undefined
  ) {
    normalisedOptions.characterData = true;
  }
  if (options.attributeFilter !== undefined) {
    normalisedOptions.attributeFilter = [...options.attributeFilter].map(String);
  } else {
    delete normalisedOptions.attributeFilter;
  }

  if (
    !normalisedOptions.attributes &&
    !normalisedOptions.childList &&
    !normalisedOptions.characterData
  ) {
    throw new TypeError(
      "MutationObserver options must enable attributes, childList, or characterData",
    );
  }
  if (
    !normalisedOptions.attributes &&
    (normalisedOptions.attributeOldValue ||
      options.attributeFilter !== undefined)
  ) {
    throw new TypeError(
      "MutationObserver attribute options require attributes to be enabled",
    );
  }
  if (
    !normalisedOptions.characterData &&
    normalisedOptions.characterDataOldValue
  ) {
    throw new TypeError(
      "MutationObserver characterDataOldValue requires characterData",
    );
  }

  return normalisedOptions;
}

export function setLogicalMutationRegistration(registrations, target, options) {
  const normalized = normaliseMutationOptions(options);
  const previous = registrations.get(target);
  if (previous && logicalMutationOptionsEqual(previous, normalized)) return false;
  registrations.set(target, normalized);
  return true;
}

export function clearLogicalMutationRegistrations(registrations) {
  registrations.clear();
}

export function setSharedMutationObserverRegistryState(
  observers,
  observer,
  active,
) {
  if (active) {
    observers.add(observer);
  } else {
    observers.delete(observer);
  }
}

export function logicalMutationOptionsEqual(leftOptions, rightOptions) {
  for (const optionName of [
    "attributes",
    "attributeOldValue",
    "childList",
    "characterData",
    "characterDataOldValue",
    "subtree",
  ]) {
    if (leftOptions[optionName] !== rightOptions[optionName]) return false;
  }

  const leftHasAttributeFilter = Object.hasOwn(
    leftOptions,
    "attributeFilter",
  );
  const rightHasAttributeFilter = Object.hasOwn(
    rightOptions,
    "attributeFilter",
  );
  if (leftHasAttributeFilter !== rightHasAttributeFilter) return false;
  if (!leftHasAttributeFilter) return true;

  const leftFilter = new Set(leftOptions.attributeFilter);
  const rightFilter = new Set(rightOptions.attributeFilter);
  return (
    leftFilter.size === rightFilter.size &&
    [...leftFilter].every((attributeName) => rightFilter.has(attributeName))
  );
}

export function logicalMutationRegistrationsEqual(leftRegistrations, rightRegistrations) {
  if (leftRegistrations.size !== rightRegistrations.size) return false;

  return [...rightRegistrations].every(([target, rightOptions]) => {
    const leftOptions = leftRegistrations.get(target);
    return Boolean(
      leftOptions &&
        logicalMutationOptionsEqual(leftOptions, rightOptions),
    );
  });
}

export function refreshImmediatelyPreservingPendingState(
  getPending,
  setPending,
  refresh,
) {
  const wasPending = getPending();
  try {
    return refresh();
  } catch (error) {
    setPending(wasPending);
    throw error;
  }
}

export function replaceLogicalMutationRegistrations(
  observer,
  observers,
  registrations,
  refresh,
) {
  const nextRegistrations = new Map();
  for (const [target, options] of registrations) {
    setLogicalMutationRegistration(nextRegistrations, target, options);
  }

  const wasActive = observer.active;
  const nextActive = nextRegistrations.size > 0;
  if (
    wasActive === nextActive &&
    logicalMutationRegistrationsEqual(
      observer.registrations,
      nextRegistrations,
    )
  ) {
    return false;
  }

  const previousRegistrations = observer.registrations;
  const previousGeneration = observer.generation;
  const wasRegistered = observers.has(observer);
  observer.registrations = nextRegistrations;
  observer.active = nextActive;
  // Active-to-active replacement retains the generation so records already
  // queued under the old native coverage remain deliverable against the
  // captured registration snapshot.
  if (wasActive !== nextActive) observer.generation += 1;
  setSharedMutationObserverRegistryState(
    observers,
    observer,
    nextActive,
  );
  try {
    refresh();
  } catch (error) {
    observer.registrations = previousRegistrations;
    observer.active = wasActive;
    observer.generation = previousGeneration;
    setSharedMutationObserverRegistryState(
      observers,
      observer,
      wasRegistered,
    );
    throw error;
  }
  return true;
}

export function installReplacementMutationObserver(
  NativeObserver,
  callback,
  requestedCoverage,
  currentObserver,
  preserveRecords,
) {
  const createObserver = () => new NativeObserver(callback);
  const direct = requestedCoverage.rootAttributes && createObserver();
  const replacementObserver = createObserver();
  const disconnect = () => {
    direct?.disconnect();
    replacementObserver.disconnect();
  };
  try {
    if (direct) direct.observe(requestedCoverage.root, requestedCoverage.rootAttributes);
    requestedCoverage.registrations.forEach((options, target) =>
      replacementObserver.observe(target, options),
    );
  } catch (error) {
    disconnect();
    throw error;
  }

  if (currentObserver) {
    try {
      preserveRecords(currentObserver.takeRecords());
      currentObserver.disconnect();
    } catch (error) {
      disconnect();
      throw error;
    }
  }
  if (!direct) return replacementObserver;
  return {
    disconnect,
    takeRecords: () => [...replacementObserver.takeRecords(), ...direct.takeRecords()],
  };
}

export function cloneLogicalMutationRegistrations(registrations) {
  return new Map(
    [...registrations].map(([target, options]) => [
      target,
      {
        ...options,
        ...(options.attributeFilter
          ? { attributeFilter: [...options.attributeFilter] }
          : {}),
      },
    ]),
  );
}

export function mutationMatchesRegistrations(
  registrations,
  mutation,
  ignoredAttributeName,
  path,
) {
  if (
    mutation.type === "attributes" &&
    mutation.attributeName === ignoredAttributeName
  ) {
    return false;
  }

  function matchesType(options) {
    return (mutation.type === "childList" && options.childList) ||
      (mutation.type === "characterData" && options.characterData) ||
      (mutation.type === "attributes" && options.attributes &&
        (!options.attributeFilter || options.attributeFilter.includes(mutation.attributeName)));
  }

  if (path) {
    for (const node of path) {
      const options = registrations.get(node);
      if (options && (node === mutation.target || options.subtree) && matchesType(options)) return true;
    }
    return false;
  }

  // A queue can register hundreds of individual rows. Only the record's
  // target and its DOM ancestors can match. parentNode stops at a shadow root,
  // just as contains() does, and follows the live tree if nodes were moved.
  if (registrations.size > 16) {
    for (let node = mutation.target; node; node = node.parentNode) {
      const options = registrations.get(node);
      if (options && (node === mutation.target || options.subtree) && matchesType(options)) return true;
    }
    return false;
  }

  // Small observers can reject unrelated record types without walking the DOM.
  for (const [target, options] of registrations) {
    if (matchesType(options) &&
        (mutation.target === target || (options.subtree && target.contains(mutation.target)))) {
      return true;
    }
  }

  return false;
}

export function buildMutationCoverage(activeObservers) {
  const registrations = new Map();
  activeObservers.forEach((observer) => {
    observer.registrations.forEach((options, target) => {
      registrations.set(
        target,
        // Capture subtree removals for ancestry reconstruction without
        // changing the record types requested by the logical listener.
        mergeMutationOptions(registrations.get(target), options.subtree && !options.childList
          ? { ...options, childList: true } : options),
      );
    });
  });

  // A direct attribute subscription on <html> must not widen unrelated
  // child-list observation to every descendant. Keep the filters disjoint.
  const root = globalThis.document?.documentElement;
  const merged = registrations.get(root);
  if (merged?.subtree && merged.attributeFilter && !registrations.has(root.ownerDocument)) {
    const deep = new Set();
    for (const observer of activeObservers) {
      const options = observer.registrations.get(root);
      if (options?.attributes && options.subtree) {
        for (const name of options.attributeFilter || []) deep.add(name);
      }
    }
    const direct = merged.attributeFilter.filter(name => !deep.has(name));
    if (direct.length) {
      const rootAttributes = { attributes: true, attributeFilter: direct, attributeOldValue: merged.attributeOldValue };
      if (deep.size) merged.attributeFilter = [...deep];
      else {
        delete merged.attributeFilter;
        merged.attributes = merged.attributeOldValue = false;
      }
      return { registrations, rootAttributes, root };
    }
  }
  return { registrations };
}

export const coverageHelpers = [
  mutationOptionsCover,
  mergeMutationOptions,
  mutationCoverageCovers,
  normaliseMutationOptions,
  setLogicalMutationRegistration,
  clearLogicalMutationRegistrations,
  setSharedMutationObserverRegistryState,
  logicalMutationOptionsEqual,
  logicalMutationRegistrationsEqual,
  refreshImmediatelyPreservingPendingState,
  replaceLogicalMutationRegistrations,
  installReplacementMutationObserver,
  cloneLogicalMutationRegistrations,
  mutationMatchesRegistrations,
  buildMutationCoverage,
];
