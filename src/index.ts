import {
  cleanupExpiredSessions,
  clearSession,
  consumeOneTimeLoginToken,
  getAuthenticatedUserId,
  hasAnyUsers,
  issueSessionCookie,
  setPrimaryPassword,
  verifyLogin
} from "./auth";
import { dispatchAlerts } from "./alerts";
import { buildSnapshot, diffSnapshots, hashSnapshot, summarizeDiff } from "./npm";
import { renderDashboard, renderLoginPage, renderSetupPage } from "./html";
import {
  addPackage,
  deletePackage,
  getChangeActivity,
  getPackageById,
  getSetting,
  insertChange,
  insertCheck,
  listPackages,
  listRecentChanges,
  updatePackage,
  updatePackageState,
  upsertSetting
} from "./store";
import type { AlertPayload, Env, PackageConfig, PackageSnapshot } from "./types";
import { normalizePackageInput, sha256Hex, splitAndTrimCsv } from "./utils";

function htmlResponse(html: string, status = 200, headers?: HeadersInit): Response {
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      ...(headers || {})
    }
  });
}

function redirect(path: string, opts?: { message?: string; error?: string; cookie?: string }): Response {
  const url = new URL(path, "https://localhost");
  if (opts?.message) {
    url.searchParams.set("msg", opts.message);
  }
  if (opts?.error) {
    url.searchParams.set("err", opts.error);
  }

  const headers = new Headers({
    Location: url.pathname + (url.search || "")
  });

  if (opts?.cookie) {
    headers.append("Set-Cookie", opts.cookie);
  }

  return new Response(null, { status: 302, headers });
}

function parseSnapshot(value: string | null): PackageSnapshot | null {
  if (!value) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as PackageSnapshot;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    if (typeof parsed.packageName !== "string" || !parsed.distTags || !parsed.versions) {
      return null;
    }
    if (!Array.isArray(parsed.maintainers)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function monitorSinglePackage(
  env: Env,
  pkg: PackageConfig
): Promise<{ changed: boolean; warningCount: number; error?: string }> {
  const previousSnapshot = parseSnapshot(pkg.last_snapshot_json);

  try {
    const { snapshot, warnings } = await buildSnapshot(env, pkg.package_name);
    const snapshotCanonical = hashSnapshot(snapshot);
    const snapshotHash = await sha256Hex(snapshotCanonical);

    await insertCheck(env, pkg.id, "ok", {
      snapshotHash,
      source: {
        packageMissing: snapshot.packageMissing,
        versionCount: snapshot.observedVersionCount,
        distTags: snapshot.distTags
      }
    });

    if (!previousSnapshot) {
      await updatePackageState(env, pkg.id, {
        snapshot,
        snapshotHash,
        source: {
          packageMissing: snapshot.packageMissing,
          versionCount: snapshot.observedVersionCount,
          distTags: snapshot.distTags
        },
        error: null,
        changed: false
      });

      return { changed: false, warningCount: warnings.length };
    }

    const previousSchemaVersion = previousSnapshot.schemaVersion || 1;
    const currentSchemaVersion = snapshot.schemaVersion || 1;
    if (previousSchemaVersion !== currentSchemaVersion) {
      await updatePackageState(env, pkg.id, {
        snapshot,
        snapshotHash,
        source: {
          packageMissing: snapshot.packageMissing,
          versionCount: snapshot.observedVersionCount,
          distTags: snapshot.distTags
        },
        error: null,
        changed: false
      });

      return { changed: false, warningCount: warnings.length };
    }

    const previousCanonical = hashSnapshot(previousSnapshot);
    const changed = previousCanonical !== snapshotCanonical;

    if (!changed) {
      await updatePackageState(env, pkg.id, {
        snapshot,
        snapshotHash,
        source: {
          packageMissing: snapshot.packageMissing,
          versionCount: snapshot.observedVersionCount,
          distTags: snapshot.distTags
        },
        error: null,
        changed: false
      });

      return { changed: false, warningCount: warnings.length };
    }

    const diff = diffSnapshots(previousSnapshot, snapshot);
    const summary = summarizeDiff(diff);

    await insertChange(
      env,
      pkg.id,
      summary,
      JSON.stringify(diff),
      JSON.stringify(previousSnapshot),
      JSON.stringify(snapshot)
    );

    await updatePackageState(env, pkg.id, {
      snapshot,
      snapshotHash,
      source: {
        packageMissing: snapshot.packageMissing,
        versionCount: snapshot.observedVersionCount,
        distTags: snapshot.distTags
      },
      error: null,
      changed: true
    });

    const alertPayload: AlertPayload = {
      kind: "package_change",
      packageName: pkg.package_name,
      at: snapshot.checkedAt,
      summary,
      diff,
      previousSnapshot,
      currentSnapshot: snapshot
    };

    await dispatchAlerts(env, pkg, alertPayload);

    return { changed: true, warningCount: warnings.length };
  } catch (error) {
    const message = String(error);

    await insertCheck(env, pkg.id, "error", {
      error: message
    });

    await updatePackageState(env, pkg.id, {
      error: message,
      changed: false
    });

    await dispatchAlerts(env, pkg, {
      kind: "package_error",
      packageName: pkg.package_name,
      at: new Date().toISOString(),
      summary: "Package monitor failed",
      error: message
    });

    return { changed: false, warningCount: 0, error: message };
  }
}

async function runAllMonitors(env: Env): Promise<void> {
  const packages = (await listPackages(env)).filter((pkg) => Boolean(pkg.enabled));
  if (packages.length === 0) {
    return;
  }

  const cursorRaw = await getSetting(env, "monitor_cursor");
  const parsed = cursorRaw ? Number.parseInt(cursorRaw, 10) : 0;
  const safeCursor = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  const index = safeCursor % packages.length;

  await monitorSinglePackage(env, packages[index]);
  await upsertSetting(env, "monitor_cursor", String((index + 1) % packages.length));
}

async function requireAuth(request: Request, env: Env): Promise<number | null> {
  return getAuthenticatedUserId(request, env);
}

function parsePackageForm(
  formData: FormData,
  enabledDefault = true
): { packageName: string; enabled: boolean; slackWebhookUrl?: string | null; webhookUrl?: string | null } {
  const packageName = normalizePackageInput(String(formData.get("package_name") || ""));
  const enabled = enabledDefault ? true : formData.get("enabled") === "on";
  const slackWebhookUrl = String(formData.get("slack_webhook_url") || "").trim() || null;
  const webhookUrl = String(formData.get("webhook_url") || "").trim() || null;

  return {
    packageName,
    enabled,
    slackWebhookUrl,
    webhookUrl
  };
}

async function renderHome(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const error = url.searchParams.get("err") || undefined;
  const message = url.searchParams.get("msg") || undefined;

  if (!(await hasAnyUsers(env))) {
    return htmlResponse(renderSetupPage({ error, message }));
  }

  const userId = await requireAuth(request, env);
  if (!userId) {
    return htmlResponse(renderLoginPage({ error, message }));
  }

  const [packages, changes, chart, globalSlackWebhook, globalWebhookUrl] = await Promise.all([
    listPackages(env),
    listRecentChanges(env, 30),
    getChangeActivity(env, 30),
    getSetting(env, "global_slack_webhook"),
    getSetting(env, "global_webhook_url")
  ]);

  return htmlResponse(
    renderDashboard({
      packages,
      changes,
      message,
      error,
      chartLabels: chart.labels,
      chartValues: chart.values,
      globalSlackWebhook: globalSlackWebhook || "",
      globalWebhookUrl: globalWebhookUrl || ""
    })
  );
}

async function handleOneTimeTokenLogin(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const loginToken = url.searchParams.get("login_token");
  if (!loginToken) {
    return null;
  }

  if (!(await hasAnyUsers(env))) {
    return redirect("/", { error: "Run setup first" });
  }

  const userId = await consumeOneTimeLoginToken(env, loginToken);
  if (!userId) {
    return redirect("/", { error: "Login link is invalid or expired" });
  }

  const cookie = await issueSessionCookie(env, userId);
  return redirect("/", { message: "Logged in via one-time link", cookie });
}

async function handleSetup(request: Request, env: Env): Promise<Response> {
  if (await hasAnyUsers(env)) {
    return redirect("/", { error: "Setup already completed" });
  }

  const formData = await request.formData();
  const password = String(formData.get("password") || "");
  if (password.length === 0) {
    return redirect("/", { error: "Password cannot be empty" });
  }

  const userId = await setPrimaryPassword(env, password);

  const globalSlackWebhook = String(formData.get("global_slack_webhook") || "").trim();
  const globalWebhookUrl = String(formData.get("global_webhook_url") || "").trim();
  await upsertSetting(env, "global_slack_webhook", globalSlackWebhook);
  await upsertSetting(env, "global_webhook_url", globalWebhookUrl);

  const packagesCsv = String(formData.get("packages_csv") || "");
  const packageNames = splitAndTrimCsv(packagesCsv);

  for (const packageName of packageNames) {
    try {
      await addPackage(env, {
        packageName,
        enabled: true,
        slackWebhookUrl: null,
        webhookUrl: null
      });
    } catch (error) {
      console.error("Failed to seed package", packageName, error);
    }
  }

  const cookie = await issueSessionCookie(env, userId);
  return redirect("/", { message: "Setup complete", cookie });
}

async function handleLogin(request: Request, env: Env): Promise<Response> {
  if (!(await hasAnyUsers(env))) {
    return redirect("/", { error: "Run setup first" });
  }

  const formData = await request.formData();
  const password = String(formData.get("password") || "");
  const userId = await verifyLogin(env, password);
  if (!userId) {
    return redirect("/", { error: "Invalid password" });
  }

  const cookie = await issueSessionCookie(env, userId);
  return redirect("/", { message: "Logged in", cookie });
}

async function handleLogout(request: Request, env: Env): Promise<Response> {
  const cookie = await clearSession(request, env);
  return redirect("/", { message: "Logged out", cookie });
}

async function handleAddPackage(request: Request, env: Env): Promise<Response> {
  const userId = await requireAuth(request, env);
  if (!userId) {
    return redirect("/", { error: "Please login" });
  }

  const formData = await request.formData();
  try {
    const input = parsePackageForm(formData, true);
    await addPackage(env, input);
    return redirect("/", { message: `Added ${input.packageName}` });
  } catch (error) {
    return redirect("/", { error: String(error) });
  }
}

async function handleUpdatePackage(request: Request, env: Env, packageId: number): Promise<Response> {
  const userId = await requireAuth(request, env);
  if (!userId) {
    return redirect("/", { error: "Please login" });
  }

  const existing = await getPackageById(env, packageId);
  if (!existing) {
    return redirect("/", { error: "Package not found" });
  }

  const formData = await request.formData();
  try {
    const input = parsePackageForm(formData, false);
    await updatePackage(env, packageId, input);
    return redirect("/", { message: `Updated ${input.packageName}` });
  } catch (error) {
    return redirect("/", { error: String(error) });
  }
}

async function handleDeletePackage(request: Request, env: Env, packageId: number): Promise<Response> {
  const userId = await requireAuth(request, env);
  if (!userId) {
    return redirect("/", { error: "Please login" });
  }

  const existing = await getPackageById(env, packageId);
  if (!existing) {
    return redirect("/", { error: "Package not found" });
  }

  await deletePackage(env, packageId);
  return redirect("/", { message: `Deleted ${existing.package_name}` });
}

async function handleManualCheck(request: Request, env: Env, packageId: number): Promise<Response> {
  const userId = await requireAuth(request, env);
  if (!userId) {
    return redirect("/", { error: "Please login" });
  }

  const pkg = await getPackageById(env, packageId);
  if (!pkg) {
    return redirect("/", { error: "Package not found" });
  }

  const result = await monitorSinglePackage(env, pkg);
  if (result.error) {
    return redirect("/", { error: `Check failed for ${pkg.package_name}: ${result.error}` });
  }

  const status = result.changed ? "changes detected" : "no changes";
  const warningSuffix = result.warningCount > 0 ? `, warnings: ${result.warningCount}` : "";
  return redirect("/", { message: `Checked ${pkg.package_name}: ${status}${warningSuffix}` });
}

async function handleUpdateSettings(request: Request, env: Env): Promise<Response> {
  const userId = await requireAuth(request, env);
  if (!userId) {
    return redirect("/", { error: "Please login" });
  }

  const formData = await request.formData();
  const globalSlackWebhook = String(formData.get("global_slack_webhook") || "").trim();
  const globalWebhookUrl = String(formData.get("global_webhook_url") || "").trim();

  await upsertSetting(env, "global_slack_webhook", globalSlackWebhook);
  await upsertSetting(env, "global_webhook_url", globalWebhookUrl);
  return redirect("/", { message: "Global alert settings saved" });
}

export default {
  async fetch(request, env, _ctx): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "GET" && path === "/") {
      const tokenLogin = await handleOneTimeTokenLogin(request, env);
      if (tokenLogin) {
        return tokenLogin;
      }
      return renderHome(request, env);
    }

    if (request.method === "GET" && path === "/health") {
      return new Response(JSON.stringify({ ok: true, at: new Date().toISOString() }), {
        headers: { "content-type": "application/json" }
      });
    }

    if (request.method === "POST" && path === "/setup") {
      return handleSetup(request, env);
    }
    if (request.method === "POST" && path === "/login") {
      return handleLogin(request, env);
    }
    if (request.method === "POST" && path === "/logout") {
      return handleLogout(request, env);
    }
    if (request.method === "POST" && path === "/packages/add") {
      return handleAddPackage(request, env);
    }
    if (request.method === "POST" && path === "/settings/update") {
      return handleUpdateSettings(request, env);
    }

    const packageRoute = path.match(/^\/packages\/(\d+)\/(update|delete|check)$/);
    if (request.method === "POST" && packageRoute) {
      const packageId = Number.parseInt(packageRoute[1], 10);
      const action = packageRoute[2];

      if (action === "update") {
        return handleUpdatePackage(request, env, packageId);
      }
      if (action === "delete") {
        return handleDeletePackage(request, env, packageId);
      }
      if (action === "check") {
        return handleManualCheck(request, env, packageId);
      }
    }

    return new Response("Not found", { status: 404 });
  },

  async scheduled(_event, env, ctx): Promise<void> {
    ctx.waitUntil(
      (async () => {
        await cleanupExpiredSessions(env);
        await runAllMonitors(env);
      })()
    );
  }
} satisfies ExportedHandler<Env>;
