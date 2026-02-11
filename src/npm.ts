import type { Env, PackageSnapshot, PackageVersionSnapshot, SnapshotDiff } from "./types";
import { nowIso, stableStringify, toInt } from "./utils";

const SNAPSHOT_SCHEMA_VERSION = 1;
const DEFAULT_VERSION_SAMPLE_SIZE = 40;

interface RegistryMaintainer {
  name?: string;
  email?: string;
}

interface RegistryVersionMeta {
  deprecated?: string;
  dist?: {
    integrity?: string;
    shasum?: string;
    tarball?: string;
    unpackedSize?: number;
    fileCount?: number;
  };
  engines?: {
    node?: string;
  };
}

interface RegistryPackageDoc {
  name?: string;
  maintainers?: RegistryMaintainer[];
  "dist-tags"?: Record<string, string>;
  versions?: Record<string, RegistryVersionMeta>;
  time?: Record<string, string>;
}

function normalizedRegistryBase(env: Env): string {
  return (env.NPM_REGISTRY_URL || "https://registry.npmjs.org").replace(/\/+$/, "");
}

function packageRegistryUrl(env: Env, packageName: string): string {
  return `${normalizedRegistryBase(env)}/${encodeURIComponent(packageName)}`;
}

async function fetchRegistryPackage(env: Env, packageName: string): Promise<RegistryPackageDoc | null> {
  const response = await fetch(packageRegistryUrl(env, packageName), {
    headers: {
      accept: "application/vnd.npm.install-v1+json",
      "cache-control": "no-store"
    }
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`NPM registry lookup failed for ${packageName}: HTTP ${response.status}`);
  }

  return (await response.json()) as RegistryPackageDoc;
}

function normalizeMaintainers(maintainers: RegistryMaintainer[] | undefined): string[] {
  if (!maintainers || !Array.isArray(maintainers)) {
    return [];
  }

  const values = maintainers
    .map((maintainer) => {
      const name = String(maintainer?.name || "").trim();
      const email = String(maintainer?.email || "").trim();
      if (!name && !email) {
        return "";
      }
      if (name && email) {
        return `${name} <${email}>`;
      }
      return name || `<${email}>`;
    })
    .filter(Boolean)
    .map((value) => value.toLowerCase());

  return Array.from(new Set(values)).sort();
}

function normalizeDistTags(distTags: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!distTags || typeof distTags !== "object") {
    return out;
  }

  for (const [tag, version] of Object.entries(distTags)) {
    const cleanTag = String(tag || "").trim().toLowerCase();
    const cleanVersion = String(version || "").trim();
    if (!cleanTag || !cleanVersion) {
      continue;
    }
    out[cleanTag] = cleanVersion;
  }

  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function selectTrackedVersions(
  allVersionNames: string[],
  timeMap: Record<string, string> | undefined,
  distTags: Record<string, string>,
  sampleSize: number
): string[] {
  const entries = allVersionNames.map((version) => {
    const rawTime = timeMap?.[version] || "";
    const parsed = rawTime ? Date.parse(rawTime) : Number.NaN;
    return {
      version,
      publishedAt: Number.isFinite(parsed) ? parsed : -1
    };
  });

  entries.sort((a, b) => {
    if (a.publishedAt !== b.publishedAt) {
      return b.publishedAt - a.publishedAt;
    }
    return a.version.localeCompare(b.version);
  });

  const selected = entries.slice(0, sampleSize).map((entry) => entry.version);
  for (const taggedVersion of Object.values(distTags)) {
    if (taggedVersion && !selected.includes(taggedVersion)) {
      selected.push(taggedVersion);
    }
  }

  return selected;
}

function toVersionSnapshot(
  versionMeta: RegistryVersionMeta | undefined,
  publishedAt: string | undefined
): PackageVersionSnapshot {
  const dist = versionMeta?.dist;
  return {
    publishedAt: publishedAt || null,
    deprecated: Boolean(versionMeta?.deprecated),
    integrity: dist?.integrity || null,
    shasum: dist?.shasum || null,
    tarball: dist?.tarball || null,
    unpackedSize: typeof dist?.unpackedSize === "number" ? dist.unpackedSize : null,
    fileCount: typeof dist?.fileCount === "number" ? dist.fileCount : null,
    nodeEngine: versionMeta?.engines?.node || null
  };
}

export async function buildSnapshot(env: Env, packageName: string): Promise<{ snapshot: PackageSnapshot; warnings: string[] }> {
  const doc = await fetchRegistryPackage(env, packageName);
  const warnings: string[] = [];

  if (!doc) {
    return {
      snapshot: {
        packageName,
        packageMissing: true,
        maintainers: [],
        distTags: {},
        versions: {},
        observedVersionCount: 0,
        checkedAt: nowIso(),
        schemaVersion: SNAPSHOT_SCHEMA_VERSION
      },
      warnings
    };
  }

  const distTags = normalizeDistTags(doc["dist-tags"]);
  const maintainers = normalizeMaintainers(doc.maintainers);
  const versions = doc.versions || {};
  const versionNames = Object.keys(versions);
  const sampleSize = Math.max(1, toInt(env.VERSION_SAMPLE_SIZE || null, DEFAULT_VERSION_SAMPLE_SIZE));
  const trackedVersions = selectTrackedVersions(versionNames, doc.time, distTags, sampleSize);

  const versionSnapshots: Record<string, PackageVersionSnapshot> = {};
  for (const version of trackedVersions.sort()) {
    versionSnapshots[version] = toVersionSnapshot(versions[version], doc.time?.[version]);
  }

  return {
    snapshot: {
      packageName,
      packageMissing: false,
      maintainers,
      distTags,
      versions: versionSnapshots,
      observedVersionCount: versionNames.length,
      checkedAt: nowIso(),
      schemaVersion: SNAPSHOT_SCHEMA_VERSION
    },
    warnings
  };
}

function arrayDiff(before: string[], after: string[]): { added: string[]; removed: string[] } {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);

  const added = after.filter((item) => !beforeSet.has(item));
  const removed = before.filter((item) => !afterSet.has(item));

  return {
    added: Array.from(new Set(added)).sort(),
    removed: Array.from(new Set(removed)).sort()
  };
}

function diffDistTags(
  previous: Record<string, string>,
  current: Record<string, string>
): {
  changed: boolean;
  added: Record<string, string>;
  removed: Record<string, string>;
  updated: Record<string, { before: string; after: string }>;
} {
  const keys = Array.from(new Set([...Object.keys(previous), ...Object.keys(current)])).sort();
  const added: Record<string, string> = {};
  const removed: Record<string, string> = {};
  const updated: Record<string, { before: string; after: string }> = {};

  for (const key of keys) {
    const beforeValue = previous[key];
    const afterValue = current[key];
    if (beforeValue === undefined && afterValue !== undefined) {
      added[key] = afterValue;
      continue;
    }
    if (beforeValue !== undefined && afterValue === undefined) {
      removed[key] = beforeValue;
      continue;
    }
    if (beforeValue !== afterValue && beforeValue !== undefined && afterValue !== undefined) {
      updated[key] = {
        before: beforeValue,
        after: afterValue
      };
    }
  }

  const changed = Object.keys(added).length > 0 || Object.keys(removed).length > 0 || Object.keys(updated).length > 0;
  return {
    changed,
    added,
    removed,
    updated
  };
}

export function diffSnapshots(previous: PackageSnapshot, current: PackageSnapshot): SnapshotDiff {
  const maintainerDelta = arrayDiff(previous.maintainers, current.maintainers);
  const tagDelta = diffDistTags(previous.distTags, current.distTags);

  const previousVersions = Object.keys(previous.versions).sort();
  const currentVersions = Object.keys(current.versions).sort();
  const versionDelta = arrayDiff(previousVersions, currentVersions);

  const sharedVersions = currentVersions.filter((version) => previous.versions[version] !== undefined);
  const modifiedVersions: string[] = [];
  for (const version of sharedVersions) {
    if (stableStringify(previous.versions[version]) !== stableStringify(current.versions[version])) {
      modifiedVersions.push(version);
    }
  }

  return {
    packageMissingChanged: previous.packageMissing !== current.packageMissing,
    maintainersChanged: maintainerDelta.added.length > 0 || maintainerDelta.removed.length > 0,
    distTagsChanged: tagDelta.changed,
    addedVersions: versionDelta.added,
    removedVersions: versionDelta.removed,
    modifiedVersions: modifiedVersions.sort(),
    maintainersAdded: maintainerDelta.added,
    maintainersRemoved: maintainerDelta.removed,
    distTagsAdded: tagDelta.added,
    distTagsRemoved: tagDelta.removed,
    distTagsUpdated: tagDelta.updated
  };
}

export function hashSnapshot(snapshot: PackageSnapshot): string {
  const normalizedVersions: Record<string, PackageVersionSnapshot> = {};
  for (const version of Object.keys(snapshot.versions).sort()) {
    normalizedVersions[version] = snapshot.versions[version];
  }

  return stableStringify({
    schemaVersion: snapshot.schemaVersion || 1,
    packageName: snapshot.packageName,
    packageMissing: snapshot.packageMissing,
    maintainers: Array.from(new Set(snapshot.maintainers)).sort(),
    distTags: Object.fromEntries(Object.entries(snapshot.distTags).sort(([a], [b]) => a.localeCompare(b))),
    versions: normalizedVersions,
    observedVersionCount: snapshot.observedVersionCount
  });
}

export function summarizeDiff(diff: SnapshotDiff): string {
  const parts: string[] = [];

  if (diff.packageMissingChanged) {
    parts.push("package availability changed");
  }
  if (diff.addedVersions.length > 0) {
    parts.push(`new versions: ${diff.addedVersions.join(", ")}`);
  }
  if (diff.removedVersions.length > 0) {
    parts.push(`removed versions: ${diff.removedVersions.join(", ")}`);
  }
  if (diff.modifiedVersions.length > 0) {
    parts.push(`modified versions: ${diff.modifiedVersions.join(", ")}`);
  }
  if (diff.distTagsChanged) {
    parts.push("dist-tags changed");
  }
  if (diff.maintainersChanged) {
    parts.push("maintainers changed");
  }

  if (parts.length === 0) {
    return "No package release changes detected";
  }
  return `Changed: ${parts.join(" | ")}`;
}
