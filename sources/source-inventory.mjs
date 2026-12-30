import { readdirSync } from "node:fs";
import { join } from "node:path";
import { modules } from "./runtime/module-config.mjs";

function canonicalSourcePaths(suiteDirectory) {
  return readdirSync(join(suiteDirectory, "sources", "modules"), {
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".user.js"))
    .map((entry) => `sources/modules/${entry.name}`)
    .sort();
}

function assertSameValues(actualValues, expectedValues, description) {
  const actual = [...actualValues].sort();
  const expected = [...expectedValues].sort();
  if (
    actual.length !== expected.length ||
    actual.some((value, index) => value !== expected[index])
  ) {
    throw new Error(
      `${description}: expected [${expected.join(", ")}], ` +
        `found [${actual.join(", ")}]`,
    );
  }
}

export function validateCanonicalInventory(sourceLock, suiteDirectory) {
  const moduleIds = modules.map(({ id }) => id);
  if (new Set(moduleIds).size !== moduleIds.length) {
    throw new Error("The build module registry contains duplicate IDs");
  }

  const lockedModules = Object.entries(sourceLock.modules || {});
  const lockedIds = lockedModules.map(([id]) => id);
  assertSameValues(
    lockedIds,
    moduleIds,
    "Build registry and source-lock IDs differ",
  );

  const lockedPaths = lockedModules.map(([, lockedSource]) => lockedSource.path);
  if (new Set(lockedPaths).size !== lockedPaths.length) {
    throw new Error("The source lock contains duplicate canonical source paths");
  }
  for (const { id, path } of modules) {
    if (sourceLock.modules[id].path !== path) {
      throw new Error(`Invalid source path for ${id}, expected ${path}`);
    }
  }
  assertSameValues(
    lockedPaths,
    canonicalSourcePaths(suiteDirectory),
    "Source lock and canonical module directory differ",
  );
}
