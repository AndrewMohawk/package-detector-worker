import assert from "node:assert/strict";
import test from "node:test";

import { diffSnapshots, hashSnapshot, summarizeDiff } from "../src/npm";
import type { PackageSnapshot } from "../src/types";

function snapshot(overrides?: Partial<PackageSnapshot>): PackageSnapshot {
  return {
    packageName: "react",
    packageMissing: false,
    maintainers: ["react-bot <bot@react.dev>"],
    distTags: {
      latest: "19.0.0"
    },
    versions: {
      "19.0.0": {
        publishedAt: "2026-01-01T00:00:00.000Z",
        deprecated: false,
        integrity: "sha512-abc",
        shasum: "abc",
        tarball: "https://registry.npmjs.org/react/-/react-19.0.0.tgz",
        unpackedSize: 100,
        fileCount: 10,
        nodeEngine: ">=18"
      }
    },
    observedVersionCount: 1,
    checkedAt: "2026-02-11T00:00:00.000Z",
    schemaVersion: 1,
    ...overrides
  };
}

test("hashSnapshot ignores checkedAt but tracks release metadata", () => {
  const a = snapshot({ checkedAt: "2026-02-11T01:00:00.000Z" });
  const b = snapshot({ checkedAt: "2026-02-11T02:00:00.000Z" });
  assert.equal(hashSnapshot(a), hashSnapshot(b));

  const c = snapshot({
    versions: {
      ...snapshot().versions,
      "19.0.1": {
        ...snapshot().versions["19.0.0"],
        tarball: "https://registry.npmjs.org/react/-/react-19.0.1.tgz"
      }
    }
  });
  assert.notEqual(hashSnapshot(a), hashSnapshot(c));
});

test("diffSnapshots captures new versions and dist-tag movement", () => {
  const previous = snapshot();
  const current = snapshot({
    distTags: {
      latest: "19.0.1"
    },
    versions: {
      ...previous.versions,
      "19.0.1": {
        ...previous.versions["19.0.0"],
        tarball: "https://registry.npmjs.org/react/-/react-19.0.1.tgz"
      }
    },
    observedVersionCount: 2
  });

  const diff = diffSnapshots(previous, current);
  assert.deepEqual(diff.addedVersions, ["19.0.1"]);
  assert.equal(diff.distTagsChanged, true);
  assert.equal(diff.distTagsUpdated.latest.after, "19.0.1");
  assert.match(summarizeDiff(diff), /new versions/);
});
