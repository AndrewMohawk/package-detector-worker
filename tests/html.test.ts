import assert from "node:assert/strict";
import test from "node:test";

import { renderDashboard, renderLoginPage, renderSetupPage } from "../src/html";
import type { ChangeEvent, PackageConfig } from "../src/types";

function samplePackage(overrides?: Partial<PackageConfig>): PackageConfig {
  return {
    id: 1,
    package_name: "react",
    enabled: 1,
    slack_webhook_url: null,
    webhook_url: null,
    last_snapshot_json: null,
    last_snapshot_hash: null,
    last_checked_at: "2026-02-11T12:00:00.000Z",
    last_change_at: "2026-02-10T18:30:00.000Z",
    last_error: null,
    last_source_json: JSON.stringify({
      packageMissing: false,
      versionCount: 10,
      distTags: {
        latest: "19.1.0"
      }
    }),
    created_at: "2026-02-01T00:00:00.000Z",
    updated_at: "2026-02-11T12:00:00.000Z",
    ...overrides
  };
}

function sampleChange(overrides?: Partial<ChangeEvent>): ChangeEvent {
  return {
    id: 9,
    package_id: 1,
    changed_at: "2026-02-11T11:00:00.000Z",
    summary: "Changed: new versions: 19.1.0",
    diff_json: JSON.stringify({ addedVersions: ["19.1.0"] }),
    previous_snapshot_json: JSON.stringify({ versions: { "19.0.0": {} } }),
    current_snapshot_json: JSON.stringify({ versions: { "19.0.0": {}, "19.1.0": {} } }),
    package_name: "react",
    ...overrides
  };
}

test("setup and login pages render password inputs", () => {
  const setup = renderSetupPage();
  const login = renderLoginPage();

  assert.match(setup, /type="password"/);
  assert.match(login, /type="password"/);
  assert.match(setup, /Initial packages \(comma-separated\)/);
});

test("dashboard renders chart.js and key package actions", () => {
  const html = renderDashboard({
    packages: [samplePackage()],
    changes: [sampleChange()],
    chartLabels: ["2026-02-10", "2026-02-11"],
    chartValues: [0, 2],
    globalSlackWebhook: "",
    globalWebhookUrl: ""
  });

  assert.match(html, /cdn\.jsdelivr\.net\/npm\/chart\.js/);
  assert.match(html, /<canvas id="changes-chart"><\/canvas>/);
  assert.match(html, /\/packages\/1\/update/);
  assert.match(html, /\/packages\/1\/check/);
  assert.match(html, /\/packages\/1\/delete/);
});

test("dashboard escapes user-controlled values", () => {
  const html = renderDashboard({
    packages: [
      samplePackage({
        package_name: 'react"><script>alert("xss")</script>',
        last_error: '<img src=x onerror=alert("xss")>'
      })
    ],
    changes: [sampleChange({ summary: '<script>alert("xss")</script>' })],
    chartLabels: ["2026-02-11"],
    chartValues: [1],
    globalSlackWebhook: "",
    globalWebhookUrl: "",
    message: '<script>alert("message")</script>'
  });

  assert.doesNotMatch(html, /<script>alert\("xss"\)<\/script>/);
  assert.doesNotMatch(html, /<img src=x onerror=alert\("xss"\)>/);
  assert.match(html, /&lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=alert\(&quot;xss&quot;\)&gt;/);
});
