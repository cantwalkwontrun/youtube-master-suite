import {
  mutationCoverageCovers,
  normaliseMutationOptions,
  setLogicalMutationRegistration,
  clearLogicalMutationRegistrations,
  setSharedMutationObserverRegistryState,
  logicalMutationOptionsEqual,
  refreshImmediatelyPreservingPendingState,
  replaceLogicalMutationRegistrations,
  installReplacementMutationObserver,
  cloneLogicalMutationRegistrations,
  mutationMatchesRegistrations,
  buildMutationCoverage,
} from "./runtime/mutation-coverage.mjs";

export function runTransformSelfTests({ BUILD_USAGE, parseBuildArguments, transformModuleBody }) {
  const checkArguments = parseBuildArguments(["--check"]);
  if (!checkArguments.checkOnly || checkArguments.selfTestMode) {
    throw new Error("Build argument parsing self-test failed");
  }
  for (const invalidArguments of [
    ["--chek"],
    ["--check", "--self-test"],
    ["--check", "--check"],
  ]) {
    let rejected = false;
    try {
      parseBuildArguments(invalidArguments);
    } catch (error) {
      rejected = String(error?.message || error) === BUILD_USAGE;
    }
    if (!rejected) {
      throw new Error(
        `Build argument rejection self-test failed: ${invalidArguments.join(" ")}`,
      );
    }
  }

  const fixtureDefinition = {
    id: "fixture",
    source: "fixture.user.js",
  };
  const transformedListener = transformModuleBody(
    fixtureDefinition,
    'window \n  . addEventListener ( "pageshow", callback );',
  );
  if (
    transformedListener !==
    'suite.addWindowListener( "pageshow", callback );'
  ) {
    throw new Error("Window-listener transform self-test failed");
  }

  let rejectedStyleCreation = false;
  try {
    transformModuleBody(
      fixtureDefinition,
      "const style = document \n  . createElement ( 'style' );",
    );
  } catch (error) {
    rejectedStyleCreation = /stylesheet transform incomplete/.test(
      String(error?.message || error),
    );
  }
  if (!rejectedStyleCreation) {
    throw new Error("Stylesheet residual-guard self-test failed");
  }

  const descendantTarget = { contains: () => false };
  const unrelatedTarget = { contains: () => false };
  const rootTarget = {
    contains: (target) => target === descendantTarget,
  };
  const atomicObserverRegistry = new Set();
  const atomicObserver = {
    active: true,
    generation: 4,
    registrations: new Map([
      [rootTarget, normaliseMutationOptions({ attributes: true })],
    ]),
  };
  atomicObserverRegistry.add(atomicObserver);
  let atomicRefreshes = 0;
  const nextAtomicAttributeFilter = ["class"];
  replaceLogicalMutationRegistrations(
    atomicObserver,
    atomicObserverRegistry,
    [
      [rootTarget, {
        attributes: true,
        attributeFilter: nextAtomicAttributeFilter,
      }],
      [descendantTarget, { childList: true }],
    ],
    () => {
      atomicRefreshes += 1;
    },
  );
  nextAtomicAttributeFilter.push("style");
  if (
    atomicRefreshes !== 1 ||
    !atomicObserver.active ||
    atomicObserver.generation !== 4 ||
    !atomicObserverRegistry.has(atomicObserver) ||
    atomicObserver.registrations.size !== 2 ||
    atomicObserver.registrations
      .get(rootTarget)
      ?.attributeFilter?.join(",") !== "class" ||
    !atomicObserver.registrations.get(descendantTarget)?.childList
  ) {
    throw new Error("Mutation atomic replacement self-test failed");
  }
  const unrestrictedAttributeOptions = normaliseMutationOptions({
    attributes: true,
  });
  const emptyAttributeFilterOptions = normaliseMutationOptions({
    attributes: true,
    attributeFilter: [],
  });
  const orderedAttributeFilterOptions = normaliseMutationOptions({
    attributes: true,
    attributeFilter: ["class", "style", "class"],
  });
  const reorderedAttributeFilterOptions = normaliseMutationOptions({
    attributes: true,
    attributeFilter: ["style", "class"],
  });
  if (
    logicalMutationOptionsEqual(
      unrestrictedAttributeOptions,
      emptyAttributeFilterOptions,
    ) ||
    !logicalMutationOptionsEqual(
      orderedAttributeFilterOptions,
      reorderedAttributeFilterOptions,
    )
  ) {
    throw new Error("Mutation logical option equality self-test failed");
  }
  replaceLogicalMutationRegistrations(
    atomicObserver,
    atomicObserverRegistry,
    [
      [rootTarget, {
        attributes: true,
        attributeFilter: ["class"],
      }],
      [descendantTarget, { childList: true }],
    ],
    () => {
      atomicRefreshes += 1;
    },
  );
  if (atomicRefreshes !== 1 || atomicObserver.generation !== 4) {
    throw new Error("Mutation equivalent replacement self-test failed");
  }

  const rollbackRegistrations = atomicObserver.registrations;
  let replacementFailureCaught = false;
  try {
    replaceLogicalMutationRegistrations(
      atomicObserver,
      atomicObserverRegistry,
      [[unrelatedTarget, { childList: true }]],
      () => {
        throw new Error("simulated native replacement failure");
      },
    );
  } catch (error) {
    replacementFailureCaught =
      error.message === "simulated native replacement failure";
  }
  if (
    !replacementFailureCaught ||
    atomicObserver.registrations !== rollbackRegistrations ||
    !atomicObserver.active ||
    atomicObserver.generation !== 4 ||
    !atomicObserverRegistry.has(atomicObserver)
  ) {
    throw new Error("Mutation replacement rollback self-test failed");
  }

  let pendingRefreshState = true;
  let pendingRefreshFailureCaught = false;
  try {
    refreshImmediatelyPreservingPendingState(
      () => pendingRefreshState,
      (pending) => {
        pendingRefreshState = pending;
      },
      () => {
        pendingRefreshState = false;
        throw new Error("simulated pending refresh failure");
      },
    );
  } catch (error) {
    pendingRefreshFailureCaught =
      error.message === "simulated pending refresh failure";
  }
  if (!pendingRefreshFailureCaught || !pendingRefreshState) {
    throw new Error("Mutation pending refresh rollback self-test failed");
  }

  let invalidReplacementCaught = false;
  try {
    replaceLogicalMutationRegistrations(
      atomicObserver,
      atomicObserverRegistry,
      [[unrelatedTarget, { attributes: false }]],
      () => {
        atomicRefreshes += 1;
      },
    );
  } catch (error) {
    invalidReplacementCaught = error instanceof TypeError;
  }
  if (
    !invalidReplacementCaught ||
    atomicObserver.registrations !== rollbackRegistrations ||
    atomicRefreshes !== 1
  ) {
    throw new Error("Mutation replacement validation self-test failed");
  }

  replaceLogicalMutationRegistrations(
    atomicObserver,
    atomicObserverRegistry,
    [],
    () => {
      atomicRefreshes += 1;
    },
  );
  if (
    atomicRefreshes !== 2 ||
    atomicObserver.active ||
    atomicObserver.generation !== 5 ||
    atomicObserver.registrations.size ||
    atomicObserverRegistry.has(atomicObserver)
  ) {
    throw new Error("Mutation empty replacement self-test failed");
  }

  const replacementOrder = [];
  class FixtureNativeObserver {
    observe() {
      replacementOrder.push("replacement-observe");
    }

    disconnect() {
      replacementOrder.push("replacement-disconnect");
    }
  }
  const fixtureCurrentObserver = {
    takeRecords() {
      replacementOrder.push("current-take-records");
      return ["record"];
    },
    disconnect() {
      replacementOrder.push("current-disconnect");
    },
  };
  const installedReplacement = installReplacementMutationObserver(
    FixtureNativeObserver,
    () => {},
    {
      registrations: new Map([
        [rootTarget, normaliseMutationOptions({ childList: true })],
      ]),
    },
    fixtureCurrentObserver,
    (records) => {
      if (records.join(",") !== "record") {
        throw new Error("Mutation replacement record self-test failed");
      }
      replacementOrder.push("current-records-preserved");
    },
  );
  if (
    !(installedReplacement instanceof FixtureNativeObserver) ||
    replacementOrder.join(",") !==
      "replacement-observe,current-take-records,current-records-preserved,current-disconnect"
  ) {
    throw new Error("Mutation replacement ordering self-test failed");
  }

  const failureOrder = [];
  class FailingFixtureNativeObserver {
    observe() {
      failureOrder.push("replacement-observe");
      throw new Error("simulated observe failure");
    }

    disconnect() {
      failureOrder.push("replacement-disconnect");
    }
  }
  let nativeReplacementFailureCaught = false;
  try {
    installReplacementMutationObserver(
      FailingFixtureNativeObserver,
      () => {},
      {
        registrations: new Map([
          [rootTarget, normaliseMutationOptions({ childList: true })],
        ]),
      },
      fixtureCurrentObserver,
      () => {
        failureOrder.push("current-records-preserved");
      },
    );
  } catch (error) {
    nativeReplacementFailureCaught = error.message === "simulated observe failure";
  }
  if (
    !nativeReplacementFailureCaught ||
    failureOrder.join(",") !==
      "replacement-observe,replacement-disconnect"
  ) {
    throw new Error("Mutation replacement failure-order self-test failed");
  }


  const preservationFailureOrder = [];
  class PreservationFailureFixtureNativeObserver {
    observe() {
      preservationFailureOrder.push("replacement-observe");
    }

    disconnect() {
      preservationFailureOrder.push("replacement-disconnect");
    }
  }
  let preservationFailureCaught = false;
  try {
    installReplacementMutationObserver(
      PreservationFailureFixtureNativeObserver,
      () => {},
      {
        registrations: new Map([
          [rootTarget, normaliseMutationOptions({ childList: true })],
        ]),
      },
      {
        takeRecords() {
          preservationFailureOrder.push("current-take-records");
          return ["record"];
        },
        disconnect() {
          preservationFailureOrder.push("current-disconnect");
        },
      },
      () => {
        preservationFailureOrder.push("current-preserve-failed");
        throw new Error("simulated preservation failure");
      },
    );
  } catch (error) {
    preservationFailureCaught =
      error.message === "simulated preservation failure";
  }
  if (
    !preservationFailureCaught ||
    preservationFailureOrder.join(",") !==
      "replacement-observe,current-take-records,current-preserve-failed,replacement-disconnect"
  ) {
    throw new Error("Mutation preservation rollback self-test failed");
  }

  const broadOptions = {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  };
  const broadCoverage = {
    registrations: new Map([
      [rootTarget, broadOptions],
      [descendantTarget, broadOptions],
    ]),
  };
  const equivalentCoverage = {
    registrations: new Map([
      [rootTarget, { ...broadOptions }],
      [descendantTarget, { ...broadOptions }],
    ]),
  };
  const narrowerCoverage = {
    registrations: new Map([
      [rootTarget, {
        attributes: true,
        attributeFilter: ["class", "style"],
        childList: true,
        characterData: false,
        subtree: true,
      }],
    ]),
  };
  if (!mutationCoverageCovers(broadCoverage, equivalentCoverage)) {
    throw new Error("Mutation equivalent coverage self-test failed");
  }
  if (
    mutationCoverageCovers(broadCoverage, {
      registrations: new Map([[rootTarget, broadOptions]]),
    })
  ) {
    throw new Error("Mutation target shrink self-test failed");
  }
  if (mutationCoverageCovers(broadCoverage, narrowerCoverage)) {
    throw new Error("Mutation coverage shrink self-test failed");
  }
  if (
    mutationCoverageCovers(
      {
        registrations: new Map([
          [rootTarget, {
            attributes: true,
            attributeFilter: ["class"],
            childList: true,
            characterData: false,
            subtree: true,
          }],
        ]),
      },
      narrowerCoverage,
    )
  ) {
    throw new Error("Mutation attribute expansion self-test failed");
  }
  if (
    mutationCoverageCovers(broadCoverage, {
      registrations: new Map([
        [unrelatedTarget, narrowerCoverage.registrations.get(rootTarget)],
      ]),
    })
  ) {
    throw new Error("Mutation target expansion self-test failed");
  }

  const registrations = new Map();
  const rootAttributeFilter = ["class"];
  setLogicalMutationRegistration(registrations, rootTarget, {
    attributes: true,
    attributeFilter: rootAttributeFilter,
    subtree: true,
  });
  setLogicalMutationRegistration(registrations, descendantTarget, {
    childList: true,
  });
  rootAttributeFilter.push("style");
  if (
    registrations.size !== 2 ||
    registrations.get(rootTarget)?.attributeFilter?.join(",") !== "class" ||
    !registrations.get(descendantTarget)?.childList
  ) {
    throw new Error("Mutation multi-target registration self-test failed");
  }
  if (
    !mutationMatchesRegistrations(
      registrations,
      {
        type: "attributes",
        target: descendantTarget,
        attributeName: "class",
      },
      "data-runtime-errors",
    ) ||
    !mutationMatchesRegistrations(
      registrations,
      { type: "childList", target: descendantTarget },
      "data-runtime-errors",
    ) ||
    mutationMatchesRegistrations(
      registrations,
      {
        type: "attributes",
        target: descendantTarget,
        attributeName: "style",
      },
      "data-runtime-errors",
    )
  ) {
    throw new Error("Mutation per-target filtering self-test failed");
  }

  const replacementAttributeFilter = ["style"];
  setLogicalMutationRegistration(registrations, rootTarget, {
    attributes: true,
    attributeFilter: replacementAttributeFilter,
    subtree: true,
  });
  replacementAttributeFilter.push("title");
  if (
    registrations.size !== 2 ||
    registrations.get(rootTarget)?.attributeFilter?.join(",") !== "style" ||
    !registrations.get(descendantTarget)?.childList ||
    mutationMatchesRegistrations(
      registrations,
      {
        type: "attributes",
        target: descendantTarget,
        attributeName: "class",
      },
      "data-runtime-errors",
    ) ||
    !mutationMatchesRegistrations(
      registrations,
      {
        type: "attributes",
        target: descendantTarget,
        attributeName: "style",
      },
      "data-runtime-errors",
    )
  ) {
    throw new Error("Mutation target option-update self-test failed");
  }

  const registrationCoverage = buildMutationCoverage([
    { registrations },
  ]);
  const rootCoverageOptions = registrationCoverage.registrations.get(rootTarget);
  const descendantCoverageOptions =
    registrationCoverage.registrations.get(descendantTarget);
  if (
    registrationCoverage.registrations.size !== 2 ||
    !rootCoverageOptions?.attributes ||
    // Subtree removals are captured by the broker only. They must never
    // leak through an attribute-only logical registration.
    !rootCoverageOptions.childList ||
    registrations.get(rootTarget).childList ||
    mutationMatchesRegistrations(registrations, { type: "childList", target: rootTarget }, "data-runtime-errors") ||
    !rootCoverageOptions.subtree ||
    rootCoverageOptions.attributeFilter?.join(",") !== "style" ||
    descendantCoverageOptions?.attributes ||
    !descendantCoverageOptions?.childList ||
    descendantCoverageOptions.subtree
  ) {
    throw new Error("Mutation multi-target coverage self-test failed");
  }

  const mergedExactTargetCoverage = buildMutationCoverage([
    {
      registrations: new Map([
        [rootTarget, {
          attributes: true,
          attributeFilter: ["class"],
          subtree: true,
        }],
      ]),
    },
    {
      registrations: new Map([
        [rootTarget, {
          attributes: true,
          attributeFilter: ["style"],
          childList: true,
        }],
      ]),
    },
  ]);
  const mergedExactTargetOptions =
    mergedExactTargetCoverage.registrations.get(rootTarget);
  if (
    mergedExactTargetCoverage.registrations.size !== 1 ||
    !mergedExactTargetOptions?.attributes ||
    !mergedExactTargetOptions?.childList ||
    !mergedExactTargetOptions?.subtree ||
    mergedExactTargetOptions.attributeFilter?.join(",") !== "class,style"
  ) {
    throw new Error("Mutation exact-target option merge self-test failed");
  }

  const unfilteredExactTargetCoverage = buildMutationCoverage([
    {
      registrations: new Map([
        [rootTarget, {
          attributes: true,
          attributeFilter: ["class"],
        }],
      ]),
    },
    {
      registrations: new Map([[rootTarget, { attributes: true }]]),
    },
  ]);
  if (
    "attributeFilter" in
    unfilteredExactTargetCoverage.registrations.get(rootTarget)
  ) {
    throw new Error("Mutation unrestricted attribute merge self-test failed");
  }

  const registrationSnapshot =
    cloneLogicalMutationRegistrations(registrations);
  registrations.get(rootTarget).attributeFilter.push("class");
  if (
    registrationSnapshot.get(rootTarget)?.attributeFilter?.join(",") !==
    "style"
  ) {
    throw new Error("Mutation registration snapshot self-test failed");
  }
  clearLogicalMutationRegistrations(registrations);
  if (registrations.size || registrationSnapshot.size !== 2) {
    throw new Error("Mutation registration disconnect self-test failed");
  }

  const observerRegistry = new Set();
  const logicalObserver = {};
  setSharedMutationObserverRegistryState(
    observerRegistry,
    logicalObserver,
    true,
  );
  if (
    observerRegistry.size !== 1 ||
    !observerRegistry.has(logicalObserver)
  ) {
    throw new Error("Mutation observer registration self-test failed");
  }
  setSharedMutationObserverRegistryState(
    observerRegistry,
    logicalObserver,
    false,
  );
  if (observerRegistry.size || observerRegistry.has(logicalObserver)) {
    throw new Error("Mutation observer release self-test failed");
  }
  setSharedMutationObserverRegistryState(
    observerRegistry,
    logicalObserver,
    true,
  );
  if (
    observerRegistry.size !== 1 ||
    !observerRegistry.has(logicalObserver)
  ) {
    throw new Error("Mutation observer re-registration self-test failed");
  }
  setSharedMutationObserverRegistryState(
    observerRegistry,
    logicalObserver,
    false,
  );
  if (observerRegistry.size || observerRegistry.has(logicalObserver)) {
    throw new Error("Mutation observer final release self-test failed");
  }

  const impliedAttributeOptions = normaliseMutationOptions({
    attributeFilter: ["class"],
  });
  if (
    !impliedAttributeOptions.attributes ||
    impliedAttributeOptions.attributeFilter.join(",") !== "class"
  ) {
    throw new Error("Mutation option normalisation self-test failed");
  }
  let rejectedInvalidMutationOptions = false;
  try {
    normaliseMutationOptions({
      attributes: false,
      attributeFilter: [],
      childList: true,
    });
  } catch (error) {
    rejectedInvalidMutationOptions = error instanceof TypeError;
  }
  if (!rejectedInvalidMutationOptions) {
    throw new Error("Mutation option validation self-test failed");
  }

  console.log("Verified build transform safeguards");
}
