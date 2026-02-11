export interface Env {
  DB: D1Database;
  AUTH_COOKIE_NAME?: string;
  SESSION_TTL_HOURS?: string;
  GLOBAL_SLACK_WEBHOOK?: string;
  GLOBAL_WEBHOOK_URL?: string;
  NPM_REGISTRY_URL?: string;
  VERSION_SAMPLE_SIZE?: string;
}

export interface User {
  id: number;
  password_salt: string;
  password_hash: string;
}

export interface Session {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: string;
}

export interface PackageConfig {
  id: number;
  package_name: string;
  enabled: number;
  slack_webhook_url: string | null;
  webhook_url: string | null;
  last_snapshot_json: string | null;
  last_snapshot_hash: string | null;
  last_checked_at: string | null;
  last_change_at: string | null;
  last_error: string | null;
  last_source_json: string | null;
  created_at: string;
  updated_at: string;
}

export interface PackageVersionSnapshot {
  publishedAt: string | null;
  deprecated: boolean;
  integrity: string | null;
  shasum: string | null;
  tarball: string | null;
  unpackedSize: number | null;
  fileCount: number | null;
  nodeEngine: string | null;
}

export interface PackageSnapshot {
  packageName: string;
  packageMissing: boolean;
  maintainers: string[];
  distTags: Record<string, string>;
  versions: Record<string, PackageVersionSnapshot>;
  observedVersionCount: number;
  checkedAt: string;
  schemaVersion?: number;
}

export interface SnapshotDiff {
  packageMissingChanged: boolean;
  maintainersChanged: boolean;
  distTagsChanged: boolean;
  addedVersions: string[];
  removedVersions: string[];
  modifiedVersions: string[];
  maintainersAdded: string[];
  maintainersRemoved: string[];
  distTagsAdded: Record<string, string>;
  distTagsRemoved: Record<string, string>;
  distTagsUpdated: Record<string, { before: string; after: string }>;
}

export interface ChangeEvent {
  id: number;
  package_id: number;
  changed_at: string;
  summary: string;
  diff_json: string;
  previous_snapshot_json: string | null;
  current_snapshot_json: string;
  package_name: string;
}

export interface AlertPayload {
  kind: "package_change" | "package_error";
  packageName: string;
  at: string;
  summary: string;
  diff?: SnapshotDiff;
  error?: string;
  currentSnapshot?: PackageSnapshot;
  previousSnapshot?: PackageSnapshot | null;
}
