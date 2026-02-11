import type { ChangeEvent, Env, PackageConfig, PackageSnapshot } from "./types";
import { normalizePackageInput, nowIso } from "./utils";

interface PackageInput {
  packageName: string;
  enabled: boolean;
  slackWebhookUrl?: string | null;
  webhookUrl?: string | null;
}

export async function listPackages(env: Env): Promise<PackageConfig[]> {
  const result = await env.DB.prepare("SELECT * FROM packages ORDER BY package_name ASC").all<PackageConfig>();
  return result.results || [];
}

export async function getPackageById(env: Env, id: number): Promise<PackageConfig | null> {
  const row = await env.DB.prepare("SELECT * FROM packages WHERE id = ? LIMIT 1").bind(id).first<PackageConfig>();
  return row || null;
}

export async function addPackage(env: Env, input: PackageInput): Promise<number> {
  const packageName = normalizePackageInput(input.packageName);
  const insert = await env.DB.prepare(
    `INSERT INTO packages(package_name, enabled, slack_webhook_url, webhook_url, created_at, updated_at)
     VALUES(?, ?, ?, ?, ?, ?)`
  )
    .bind(
      packageName,
      input.enabled ? 1 : 0,
      input.slackWebhookUrl || null,
      input.webhookUrl || null,
      nowIso(),
      nowIso()
    )
    .run();

  if (!insert.success || !insert.meta.last_row_id) {
    throw new Error("Failed to create package monitor");
  }

  return Number(insert.meta.last_row_id);
}

export async function updatePackage(env: Env, id: number, input: PackageInput): Promise<void> {
  const packageName = normalizePackageInput(input.packageName);
  await env.DB.prepare(
    `UPDATE packages
     SET package_name = ?,
         enabled = ?,
         slack_webhook_url = ?,
         webhook_url = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(packageName, input.enabled ? 1 : 0, input.slackWebhookUrl || null, input.webhookUrl || null, nowIso(), id)
    .run();
}

export async function deletePackage(env: Env, id: number): Promise<void> {
  await env.DB.prepare("DELETE FROM packages WHERE id = ?").bind(id).run();
}

export async function upsertSetting(env: Env, key: string, value: string): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  )
    .bind(key, value)
    .run();
}

export async function getSetting(env: Env, key: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = ? LIMIT 1").bind(key).first<{ value: string }>();
  return row?.value || null;
}

export async function listRecentChanges(env: Env, limit = 30): Promise<ChangeEvent[]> {
  const result = await env.DB.prepare(
    `SELECT ce.id,
            ce.package_id,
            ce.changed_at,
            ce.summary,
            ce.diff_json,
            ce.previous_snapshot_json,
            ce.current_snapshot_json,
            p.package_name
     FROM change_events ce
     INNER JOIN packages p ON p.id = ce.package_id
     ORDER BY ce.changed_at DESC
     LIMIT ?`
  )
    .bind(limit)
    .all<ChangeEvent>();

  return result.results || [];
}

export async function getChangeActivity(env: Env, dayWindow = 30): Promise<{ labels: string[]; values: number[] }> {
  const result = await env.DB.prepare(
    `SELECT substr(changed_at, 1, 10) AS bucket, COUNT(*) AS count
     FROM change_events
     WHERE changed_at >= datetime('now', ?)
     GROUP BY substr(changed_at, 1, 10)
     ORDER BY bucket ASC`
  )
    .bind(`-${dayWindow} days`)
    .all<{ bucket: string; count: number }>();

  const map = new Map<string, number>();
  for (const row of result.results || []) {
    map.set(row.bucket, row.count);
  }

  const labels: string[] = [];
  const values: number[] = [];
  for (let i = dayWindow - 1; i >= 0; i -= 1) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const day = d.toISOString().slice(0, 10);
    labels.push(day);
    values.push(map.get(day) || 0);
  }

  return { labels, values };
}

export async function updatePackageState(
  env: Env,
  packageId: number,
  state: {
    snapshot?: PackageSnapshot;
    snapshotHash?: string;
    source?: Record<string, unknown>;
    error?: string | null;
    changed?: boolean;
  }
): Promise<void> {
  await env.DB.prepare(
    `UPDATE packages
     SET last_snapshot_json = COALESCE(?, last_snapshot_json),
         last_snapshot_hash = COALESCE(?, last_snapshot_hash),
         last_source_json = COALESCE(?, last_source_json),
         last_checked_at = ?,
         last_change_at = CASE WHEN ? = 1 THEN ? ELSE last_change_at END,
         last_error = ?,
         updated_at = ?
     WHERE id = ?`
  )
    .bind(
      state.snapshot ? JSON.stringify(state.snapshot) : null,
      state.snapshotHash || null,
      state.source ? JSON.stringify(state.source) : null,
      nowIso(),
      state.changed ? 1 : 0,
      nowIso(),
      state.error || null,
      nowIso(),
      packageId
    )
    .run();
}

export async function insertCheck(
  env: Env,
  packageId: number,
  status: "ok" | "error",
  opts?: { error?: string; snapshotHash?: string; source?: Record<string, unknown> }
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO checks(package_id, status, checked_at, error_message, snapshot_hash, source_json)
     VALUES(?, ?, ?, ?, ?, ?)`
  )
    .bind(
      packageId,
      status,
      nowIso(),
      opts?.error || null,
      opts?.snapshotHash || null,
      opts?.source ? JSON.stringify(opts.source) : null
    )
    .run();
}

export async function insertChange(
  env: Env,
  packageId: number,
  summary: string,
  diffJson: string,
  previousSnapshotJson: string | null,
  currentSnapshotJson: string
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO change_events(package_id, changed_at, summary, diff_json, previous_snapshot_json, current_snapshot_json)
     VALUES(?, ?, ?, ?, ?, ?)`
  )
    .bind(packageId, nowIso(), summary, diffJson, previousSnapshotJson, currentSnapshotJson)
    .run();
}
