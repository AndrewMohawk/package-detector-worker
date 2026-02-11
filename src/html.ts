import type { ChangeEvent, PackageConfig } from "./types";
import { escapeHtml } from "./utils";

interface DashboardData {
  packages: PackageConfig[];
  changes: ChangeEvent[];
  message?: string;
  error?: string;
  chartLabels: string[];
  chartValues: number[];
  globalSlackWebhook: string;
  globalWebhookUrl: string;
}

function layout(title: string, body: string, opts?: { extraHead?: string; extraBody?: string }): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Sora:wght@500;600;700&display=swap" rel="stylesheet" />
    <style>
      :root {
        --bg: #eef3fa;
        --panel: #ffffff;
        --ink: #1a2638;
        --muted: #5e6e83;
        --line: #d9e2ef;
        --line-strong: #c7d4e6;
        --accent: #1f6feb;
        --ok: #117a4b;
        --error: #bd2f3a;
        --radius: 16px;
        --shadow: 0 16px 40px rgba(15, 30, 61, 0.08);
      }

      * { box-sizing: border-box; }

      body {
        margin: 0;
        color: var(--ink);
        font-family: "IBM Plex Sans", "Segoe UI", sans-serif;
        background:
          radial-gradient(circle at 10% 0%, #dbe7fb 0, transparent 38%),
          radial-gradient(circle at 90% 12%, #ffe8d6 0, transparent 34%),
          linear-gradient(180deg, #f5f9ff 0%, var(--bg) 56%, #edf3fb 100%);
      }

      h1, h2, h3 {
        margin: 0;
        font-family: "Sora", "IBM Plex Sans", sans-serif;
        letter-spacing: -0.02em;
      }

      p { margin: 0; }
      form { margin: 0; }

      .app-shell {
        max-width: 1220px;
        margin: 0 auto;
        padding: 24px 16px 56px;
      }

      .topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 18px;
        border: 1px solid var(--line);
        border-radius: var(--radius);
        background: color-mix(in srgb, var(--panel) 96%, #eff5ff 4%);
        box-shadow: var(--shadow);
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .brand-mark {
        width: 34px;
        height: 34px;
        border-radius: 10px;
        background: linear-gradient(160deg, var(--accent), #2fa6ff 72%);
      }

      .brand-title {
        font-size: 19px;
        font-weight: 700;
      }

      .brand-subtitle {
        color: var(--muted);
        font-size: 13px;
        margin-top: 2px;
      }

      .hero {
        margin-top: 16px;
        padding: 20px 22px;
        border: 1px solid var(--line);
        border-radius: var(--radius);
        background: linear-gradient(120deg, #ffffff, #f5faff 75%);
        box-shadow: var(--shadow);
      }

      .hero-title {
        font-size: clamp(26px, 3.5vw, 34px);
      }

      .hero-subtitle {
        margin-top: 8px;
        color: var(--muted);
        max-width: 720px;
      }

      .flash {
        margin-top: 14px;
        border-radius: 12px;
        border: 1px solid var(--line-strong);
        background: #f0f6ff;
        padding: 10px 12px;
        font-size: 14px;
      }

      .flash.error {
        background: #fff4f4;
        border-color: #efc8cc;
        color: #8f232d;
      }

      .stats {
        margin-top: 16px;
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }

      .stat-card {
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--panel);
        padding: 14px 14px 12px;
        box-shadow: var(--shadow);
      }

      .stat-label {
        color: var(--muted);
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.08em;
      }

      .stat-value {
        margin-top: 6px;
        font-size: 30px;
        font-weight: 700;
        line-height: 1;
      }

      .stat-meta {
        margin-top: 8px;
        color: var(--muted);
        font-size: 13px;
      }

      .workspace {
        margin-top: 16px;
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(12, minmax(0, 1fr));
      }

      .card {
        border: 1px solid var(--line);
        border-radius: var(--radius);
        background: var(--panel);
        box-shadow: var(--shadow);
        padding: 16px;
      }

      .card h2 {
        font-size: 19px;
      }

      .card-subtitle {
        color: var(--muted);
        margin-top: 6px;
        font-size: 14px;
      }

      .col-4 { grid-column: span 4; }
      .col-8 { grid-column: span 8; }
      .col-12 { grid-column: span 12; }

      .field-grid {
        margin-top: 12px;
        display: grid;
        gap: 10px;
      }

      .field-grid.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .field-grid.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }

      .field-label { display: block; }

      .field-meta {
        color: var(--muted);
        font-size: 12px;
        margin-bottom: 5px;
      }

      input[type="text"],
      input[type="password"],
      input[type="url"] {
        width: 100%;
        border: 1px solid var(--line);
        border-radius: 10px;
        font: inherit;
        color: var(--ink);
        background: #ffffff;
        padding: 10px 11px;
        outline: none;
      }

      input:focus {
        border-color: color-mix(in srgb, var(--accent) 60%, #8db6ff 40%);
        box-shadow: 0 0 0 3px rgba(31, 111, 235, 0.14);
      }

      button {
        border: 1px solid color-mix(in srgb, var(--accent) 80%, #123f8a 20%);
        border-radius: 10px;
        background: linear-gradient(180deg, #2a7dff, var(--accent));
        color: #ffffff;
        font: inherit;
        font-weight: 600;
        padding: 9px 12px;
        cursor: pointer;
      }

      button.secondary {
        background: #f4f8ff;
        color: var(--ink);
        border-color: var(--line-strong);
      }

      button.warn {
        background: linear-gradient(180deg, #e0535d, #cb3541);
        border-color: #ad2832;
      }

      .form-actions {
        margin-top: 10px;
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }

      .chart-shell {
        margin-top: 12px;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: linear-gradient(180deg, #fafdff, #f4f8ff);
        padding: 10px 12px;
      }

      .chart-canvas-wrap {
        position: relative;
        height: 280px;
      }

      .chart-empty {
        margin-top: 10px;
        color: var(--muted);
        font-size: 13px;
      }

      .package-grid {
        margin-top: 12px;
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .package-card {
        border: 1px solid var(--line);
        border-radius: 14px;
        background: #fbfdff;
        padding: 12px;
      }

      .package-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }

      .package-name {
        font-family: "Sora", "IBM Plex Sans", sans-serif;
        font-size: 15px;
        font-weight: 600;
        word-break: break-word;
      }

      .pill {
        display: inline-flex;
        align-items: center;
        padding: 4px 9px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
      }

      .pill.enabled {
        background: #e9fbf2;
        color: var(--ok);
      }

      .pill.disabled {
        background: #f5f6f8;
        color: #6f7c90;
      }

      .meta-line {
        color: var(--muted);
        font-size: 13px;
        margin-top: 4px;
      }

      .package-error {
        margin-top: 8px;
        border: 1px solid #f3d5d8;
        background: #fff4f4;
        color: #9a2832;
        border-radius: 10px;
        padding: 8px;
        font-size: 13px;
      }

      .package-ok {
        margin-top: 8px;
        border: 1px solid #ccefdc;
        background: #ebfaf2;
        color: #136740;
        border-radius: 10px;
        padding: 8px;
        font-size: 13px;
      }

      .chip-wrap {
        margin-top: 8px;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .chip {
        display: inline-flex;
        align-items: center;
        border: 1px solid #dbe6f3;
        border-radius: 999px;
        background: #ffffff;
        color: #2b3b54;
        font-size: 12px;
        padding: 4px 8px;
      }

      .changes {
        margin-top: 12px;
        display: grid;
        gap: 10px;
      }

      details.change-item {
        border: 1px solid var(--line);
        border-radius: 12px;
        background: #fbfdff;
        padding: 8px 10px;
      }

      details.change-item summary {
        cursor: pointer;
        font-weight: 600;
      }

      .change-meta {
        color: var(--muted);
        font-size: 12px;
        margin-top: 8px;
      }

      pre {
        margin: 5px 0 8px;
        border: 1px solid var(--line);
        border-radius: 10px;
        background: #f4f8ff;
        color: #1f2f43;
        padding: 9px;
        font-size: 12px;
        line-height: 1.4;
        white-space: pre-wrap;
        word-break: break-word;
      }

      .empty {
        color: var(--muted);
        font-size: 14px;
      }

      .auth-wrapper {
        max-width: 560px;
        margin: 10vh auto 0;
      }

      .auth-card {
        margin-top: 14px;
        border: 1px solid var(--line);
        border-radius: var(--radius);
        background: var(--panel);
        box-shadow: var(--shadow);
        padding: 20px;
      }

      @media (max-width: 1080px) {
        .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .field-grid.three { grid-template-columns: 1fr; }
        .field-grid.two { grid-template-columns: 1fr; }
        .package-grid { grid-template-columns: 1fr; }
      }

      @media (max-width: 860px) {
        .workspace { grid-template-columns: 1fr; }
        .col-4, .col-8, .col-12 { grid-column: span 1; }
        .topbar { flex-direction: column; align-items: flex-start; }
      }

      @media (max-width: 560px) {
        .stats { grid-template-columns: 1fr; }
      }
    </style>
    ${opts?.extraHead || ""}
  </head>
  <body>
    <main class="app-shell">
      ${body}
    </main>
    ${opts?.extraBody || ""}
  </body>
</html>`;
}

function formatDate(date: string | null): string {
  if (!date) {
    return "-";
  }
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }
  return parsed.toLocaleString();
}

function safePrettyJson(raw: string | null): string {
  if (!raw) {
    return "{}";
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function parseSource(raw: string | null): { packageMissing?: boolean; versionCount?: number; distTags?: Record<string, string> } {
  if (!raw) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as { packageMissing?: boolean; versionCount?: number; distTags?: Record<string, string> };
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function renderAlerts(opts?: { error?: string; message?: string }): string {
  return [
    opts?.error ? `<div class="flash error">${escapeHtml(opts.error)}</div>` : "",
    opts?.message ? `<div class="flash">${escapeHtml(opts.message)}</div>` : ""
  ].join("");
}

export function renderSetupPage(opts?: { error?: string; message?: string }): string {
  return layout(
    "PackageDetector Setup",
    `<section class="auth-wrapper">
      <header class="hero">
        <h1 class="hero-title">PackageDetector</h1>
        <p class="hero-subtitle">Set an admin password, optional package list, and alert destinations.</p>
      </header>
      <section class="auth-card">
        <h2>Create Admin Password</h2>
        <p class="card-subtitle">Password protects dashboard access.</p>
        ${renderAlerts(opts)}
        <form method="post" action="/setup" class="field-grid" style="margin-top: 12px;">
          <label class="field-label">
            <div class="field-meta">Password</div>
            <input required type="password" name="password" autocomplete="new-password" />
          </label>
          <div class="field-grid three">
            <label class="field-label">
              <div class="field-meta">Initial packages (comma-separated)</div>
              <input type="text" name="packages_csv" placeholder="react, next, @scope/package" />
            </label>
            <label class="field-label">
              <div class="field-meta">Global Slack webhook (optional)</div>
              <input type="url" name="global_slack_webhook" placeholder="https://hooks.slack.com/services/..." />
            </label>
            <label class="field-label">
              <div class="field-meta">Global webhook URL (optional)</div>
              <input type="url" name="global_webhook_url" placeholder="https://your-endpoint.example/webhook" />
            </label>
          </div>
          <div class="form-actions">
            <button type="submit">Initialize PackageDetector</button>
          </div>
        </form>
      </section>
    </section>`
  );
}

export function renderLoginPage(opts?: { error?: string; message?: string }): string {
  return layout(
    "PackageDetector Login",
    `<section class="auth-wrapper">
      <header class="hero">
        <h1 class="hero-title">PackageDetector</h1>
        <p class="hero-subtitle">NPM package release monitoring control plane.</p>
      </header>
      <section class="auth-card">
        <h2>Sign In</h2>
        <p class="card-subtitle">Use your admin password.</p>
        ${renderAlerts(opts)}
        <form method="post" action="/login" class="field-grid" style="margin-top: 12px;">
          <label class="field-label">
            <div class="field-meta">Password</div>
            <input required type="password" name="password" autocomplete="current-password" />
          </label>
          <div class="form-actions">
            <button type="submit">Login</button>
          </div>
        </form>
      </section>
    </section>`
  );
}

function renderPackageCard(pkg: PackageConfig): string {
  const source = parseSource(pkg.last_source_json);
  const statusClass = pkg.enabled ? "enabled" : "disabled";
  const statusText = pkg.enabled ? "Enabled" : "Disabled";
  const sourceStatus = source.packageMissing ? "Package currently missing in registry" : "Package present in registry";

  const tagChips = source.distTags && Object.keys(source.distTags).length > 0
    ? Object.entries(source.distTags)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([tag, version]) => `<span class="chip">${escapeHtml(tag)} → ${escapeHtml(version)}</span>`)
        .join("")
    : '<span class="empty">No dist-tags recorded yet.</span>';

  const lastError = pkg.last_error
    ? `<p class="package-error">${escapeHtml(pkg.last_error)}</p>`
    : '<p class="package-ok">No current errors.</p>';

  return `<article class="package-card">
    <div class="package-head">
      <div class="package-name">${escapeHtml(pkg.package_name)}</div>
      <span class="pill ${statusClass}">${statusText}</span>
    </div>

    <div class="meta-line">Last check: ${escapeHtml(formatDate(pkg.last_checked_at))}</div>
    <div class="meta-line">Last change: ${escapeHtml(formatDate(pkg.last_change_at))}</div>
    <div class="meta-line">${escapeHtml(sourceStatus)}${typeof source.versionCount === "number" ? ` | versions tracked: ${source.versionCount}` : ""}</div>

    ${lastError}

    <form method="post" action="/packages/${pkg.id}/update" class="field-grid" style="margin-top: 10px;">
      <label class="field-label">
        <div class="field-meta">Package name</div>
        <input type="text" name="package_name" value="${escapeHtml(pkg.package_name)}" required />
      </label>
      <label class="field-meta">
        <input type="checkbox" name="enabled" ${pkg.enabled ? "checked" : ""} /> monitoring enabled
      </label>
      <label class="field-label">
        <div class="field-meta">Slack webhook (optional)</div>
        <input type="url" name="slack_webhook_url" value="${escapeHtml(pkg.slack_webhook_url || "")}" />
      </label>
      <label class="field-label">
        <div class="field-meta">Webhook URL (optional)</div>
        <input type="url" name="webhook_url" value="${escapeHtml(pkg.webhook_url || "")}" />
      </label>
      <div class="form-actions">
        <button type="submit">Save</button>
        <button class="secondary" type="submit" formaction="/packages/${pkg.id}/check">Run Check</button>
        <button class="warn" type="submit" formaction="/packages/${pkg.id}/delete" onclick="return confirm('Delete ${escapeHtml(pkg.package_name)}?');">Delete</button>
      </div>
    </form>

    <div style="margin-top: 10px;">
      <div class="field-meta">Last observed dist-tags</div>
      <div class="chip-wrap">${tagChips}</div>
    </div>
  </article>`;
}

function renderChange(change: ChangeEvent): string {
  return `<details class="change-item">
    <summary>${escapeHtml(change.package_name)} | ${escapeHtml(change.summary)}</summary>
    <div class="change-meta">Detected at ${escapeHtml(formatDate(change.changed_at))}</div>
    <div class="change-meta">Diff</div>
    <pre>${escapeHtml(safePrettyJson(change.diff_json))}</pre>
    <div class="change-meta">Current snapshot</div>
    <pre>${escapeHtml(safePrettyJson(change.current_snapshot_json))}</pre>
    <div class="change-meta">Previous snapshot</div>
    <pre>${escapeHtml(safePrettyJson(change.previous_snapshot_json))}</pre>
  </details>`;
}

export function renderDashboard(data: DashboardData): string {
  const totalPackages = data.packages.length;
  const enabledPackages = data.packages.filter((pkg) => Boolean(pkg.enabled)).length;
  const failingPackages = data.packages.filter((pkg) => Boolean(pkg.last_error)).length;
  const totalChangesWindow = data.chartValues.reduce((sum, value) => sum + value, 0);
  const latestChangeAt = data.changes.length > 0 ? formatDate(data.changes[0].changed_at) : "No changes captured yet";

  const changes = data.changes.map(renderChange).join("\n");
  const packageCards = data.packages.map(renderPackageCard).join("\n");
  const chartData = JSON.stringify({ labels: data.chartLabels, values: data.chartValues }).replace(/</g, "\\u003c");

  return layout(
    "PackageDetector Dashboard",
    `<section class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true"></div>
        <div>
          <div class="brand-title">PackageDetector</div>
          <div class="brand-subtitle">NPM release and integrity monitor</div>
        </div>
      </div>
      <form method="post" action="/logout">
        <button class="secondary" type="submit">Logout</button>
      </form>
    </section>

    <section class="hero">
      <h1 class="hero-title">Control Plane</h1>
      <p class="hero-subtitle">Detect new package versions, dist-tag movement, maintainer changes, and release metadata drift.</p>
    </section>

    ${renderAlerts({ error: data.error, message: data.message })}

    <section class="stats">
      <article class="stat-card">
        <div class="stat-label">Monitored Packages</div>
        <div class="stat-value">${totalPackages}</div>
        <div class="stat-meta">${enabledPackages} enabled</div>
      </article>
      <article class="stat-card">
        <div class="stat-label">Packages With Errors</div>
        <div class="stat-value">${failingPackages}</div>
        <div class="stat-meta">${failingPackages === 0 ? "Healthy" : "Needs attention"}</div>
      </article>
      <article class="stat-card">
        <div class="stat-label">Changes (30 Days)</div>
        <div class="stat-value">${totalChangesWindow}</div>
        <div class="stat-meta">Across all monitored packages</div>
      </article>
      <article class="stat-card">
        <div class="stat-label">Latest Change</div>
        <div class="stat-value" style="font-size: 17px; line-height: 1.3;">${escapeHtml(latestChangeAt)}</div>
        <div class="stat-meta">Most recent package event</div>
      </article>
    </section>

    <section class="workspace">
      <article class="card col-8">
        <h2>Package Change Activity</h2>
        <p class="card-subtitle">Daily package event volume for the last 30 days.</p>
        <div class="chart-shell">
          <div class="chart-canvas-wrap">
            <canvas id="changes-chart"></canvas>
          </div>
          <div id="changes-chart-empty" class="chart-empty" style="display: none;">No changes in the selected window.</div>
        </div>
      </article>

      <article class="card col-4">
        <h2>Global Alert Destinations</h2>
        <p class="card-subtitle">Applied to all package monitors unless overridden per package.</p>
        <form method="post" action="/settings/update" class="field-grid">
          <label class="field-label">
            <div class="field-meta">Global Slack webhook</div>
            <input type="url" name="global_slack_webhook" value="${escapeHtml(data.globalSlackWebhook)}" />
          </label>
          <label class="field-label">
            <div class="field-meta">Global webhook URL</div>
            <input type="url" name="global_webhook_url" value="${escapeHtml(data.globalWebhookUrl)}" />
          </label>
          <div class="form-actions">
            <button type="submit">Save Alert Settings</button>
          </div>
        </form>
      </article>

      <article class="card col-12">
        <h2>Add Package</h2>
        <p class="card-subtitle">Example: react, next, @cloudflare/workers-types.</p>
        <form method="post" action="/packages/add" class="field-grid two">
          <label class="field-label">
            <div class="field-meta">Package name</div>
            <input required type="text" name="package_name" placeholder="react" />
          </label>
          <label class="field-label">
            <div class="field-meta">Slack webhook (optional)</div>
            <input type="url" name="slack_webhook_url" />
          </label>
          <label class="field-label">
            <div class="field-meta">Webhook URL (optional)</div>
            <input type="url" name="webhook_url" />
          </label>
          <div class="form-actions">
            <button type="submit">Add Package</button>
          </div>
        </form>
      </article>

      <article class="card col-12">
        <h2>Package Configuration</h2>
        <p class="card-subtitle">Manage monitored packages and run manual checks.</p>
        ${
          packageCards.length > 0
            ? `<div class="package-grid">${packageCards}</div>`
            : '<p class="empty" style="margin-top: 10px;">No packages configured yet.</p>'
        }
      </article>

      <article class="card col-12">
        <h2>Recent Changes</h2>
        <p class="card-subtitle">Snapshot diff and release metadata for each package change.</p>
        ${
          changes.length > 0
            ? `<div class="changes">${changes}</div>`
            : '<p class="empty" style="margin-top: 10px;">No changes captured yet.</p>'
        }
      </article>
    </section>`,
    {
      extraHead:
        '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js" integrity="sha384-JUh163oCRItcbPme8pYnROHQMC6fNKTBWtRG3I3I0erJkzNgL7uxKlNwcrcFKeqF" crossorigin="anonymous" defer></script>',
      extraBody: `<script>
        (() => {
          const renderChart = () => {
            const chartPayload = ${chartData};
            const canvas = document.getElementById("changes-chart");
            const emptyMessage = document.getElementById("changes-chart-empty");
            if (!canvas || !("getContext" in canvas)) return;
            const values = Array.isArray(chartPayload.values) ? chartPayload.values : [];
            const labels = Array.isArray(chartPayload.labels) ? chartPayload.labels : [];
            if (!window.Chart) {
              if (emptyMessage) {
                emptyMessage.textContent = "Chart engine failed to load.";
                emptyMessage.style.display = "block";
              }
              return;
            }
            if (!values.some((value) => Number(value) > 0) && emptyMessage) {
              emptyMessage.style.display = "block";
            }
            const context = canvas.getContext("2d");
            if (!context) return;
            const gradient = context.createLinearGradient(0, 0, 0, 280);
            gradient.addColorStop(0, "rgba(31, 111, 235, 0.26)");
            gradient.addColorStop(1, "rgba(31, 111, 235, 0.02)");
            new window.Chart(context, {
              type: "line",
              data: {
                labels,
                datasets: [{
                  label: "Package changes",
                  data: values,
                  borderColor: "#1f6feb",
                  backgroundColor: gradient,
                  fill: true,
                  pointBackgroundColor: "#1f6feb",
                  pointBorderColor: "#ffffff",
                  pointBorderWidth: 2,
                  pointRadius: 4,
                  pointHoverRadius: 5,
                  tension: 0.32
                }]
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                  legend: { display: false },
                  tooltip: {
                    backgroundColor: "#13243d",
                    titleColor: "#ffffff",
                    bodyColor: "#dbe6f7",
                    displayColors: false
                  }
                },
                scales: {
                  x: {
                    grid: { display: false },
                    ticks: {
                      color: "#6b7f96",
                      maxRotation: 0,
                      autoSkip: true,
                      maxTicksLimit: 8
                    }
                  },
                  y: {
                    beginAtZero: true,
                    ticks: { precision: 0, color: "#6b7f96" },
                    grid: { color: "rgba(98, 124, 159, 0.18)" }
                  }
                }
              }
            });
          };

          if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", renderChart, { once: true });
            return;
          }
          renderChart();
        })();
      </script>`
    }
  );
}
