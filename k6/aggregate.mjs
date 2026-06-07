#!/usr/bin/env node
// Aggregates multi-run k6 summaries (reports/raw/<name>-run<N>-summary.json) into:
//   - reports/<name>-summary.json  — per-metric MEDIAN across runs, k6-summary-shaped,
//                                    so generate-report.mjs consumes it unchanged.
//   - reports/RESULTS.md           — the canonical benchmark results: environment,
//                                    median + (min–max) spread per metric, per-run detail.
// No external dependencies.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPORTS = join(dirname(fileURLToPath(import.meta.url)), "reports");
const RAW = join(REPORTS, "raw");

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const v = (d, metric, key) => {
  const x = d.metrics?.[metric]?.values?.[key];
  return typeof x === "number" ? x : null;
};
const fmt = (n, d = 2) => (n == null ? "—" : n.toFixed(d));

// ---- collect runs ----------------------------------------------------------
const groups = {}; // name -> [runData...] (run order preserved)
const files = existsSync(RAW) ? readdirSync(RAW).sort() : [];
for (const f of files) {
  const m = f.match(/^(.+)-run(\d+)-summary\.json$/);
  if (!m) continue;
  (groups[m[1]] ??= []).push(JSON.parse(readFileSync(join(RAW, f), "utf8")));
}
if (!Object.keys(groups).length) {
  console.error("No raw run summaries in k6/reports/raw — run ./run-tests.sh first.");
  process.exit(1);
}

// ---- median-merged summary per test (feeds generate-report.mjs) ------------
for (const [name, runs] of Object.entries(groups)) {
  const merged = JSON.parse(JSON.stringify(runs[0]));
  for (const metric of Object.keys(merged.metrics ?? {})) {
    for (const key of Object.keys(merged.metrics[metric].values ?? {})) {
      const vals = runs.map((r) => v(r, metric, key)).filter((x) => x != null);
      if (vals.length) merged.metrics[metric].values[key] = median(vals);
    }
  }
  writeFileSync(join(REPORTS, `${name}-summary.json`), JSON.stringify(merged, null, 2));
}

// ---- RESULTS.md -------------------------------------------------------------
// name grammar: [calc-]<framework>
const FRAMEWORKS = [
  ["express", "Express (Bun)"],
  ["bejibun", "Bejibun (Bun)"],
  ["express-node", "Express (Node)"],
];

let env = null;
try { env = JSON.parse(readFileSync(join(REPORTS, "environment.json"), "utf8")); } catch {}

const SECTIONS = [
  { test: "calc", title: `POST /api/calc — Stress test (VU ramp 0→500, ~3m)` },
  { test: "hello", title: `GET /api/hello — Stress test (VU ramp 0→500, ~3m)` },
];

const METRICS = [
  { label: "Throughput (req/s)", get: (d) => v(d, "http_reqs", "rate"), d: 1, best: "high" },
  { label: "Total requests", get: (d) => v(d, "http_reqs", "count"), d: 0, best: "high" },
  { label: "Error rate (%)", get: (d) => (v(d, "http_req_failed", "rate") ?? 0) * 100, d: 3, best: "low" },
  { label: "Latency avg (ms)", get: (d) => v(d, "http_req_duration", "avg"), d: 2, best: "low" },
  { label: "Latency med (ms)", get: (d) => v(d, "http_req_duration", "med"), d: 2, best: "low" },
  { label: "Latency p90 (ms)", get: (d) => v(d, "http_req_duration", "p(90)"), d: 2, best: "low" },
  { label: "Latency p95 (ms)", get: (d) => v(d, "http_req_duration", "p(95)"), d: 2, best: "low" },
  { label: "Latency p99 (ms)", get: (d) => v(d, "http_req_duration", "p(99)"), d: 2, best: "low" },
  { label: "Latency max (ms)", get: (d) => v(d, "http_req_duration", "max"), d: 2, best: "low" },
  { label: "Checks passed (%)", get: (d) => (v(d, "checks", "rate") ?? 0) * 100, d: 2, best: "high" },
];

const lines = [];
lines.push(`# Benchmark Results — Bejibun vs Express (Bun) vs Express (Node)`);
lines.push(``);
if (env) {
  lines.push(`Generated: ${env.date} · Runs per test: ${env.config?.runs} (median reported, spread = min–max across runs) · warm-up run before each series, discarded.`);
  lines.push(``);
  lines.push(`## Environment`);
  lines.push(``);
  lines.push(`| | |`);
  lines.push(`|---|---|`);
  lines.push(`| Host | ${env.host?.cpu ?? "?"} · ${env.host?.cores ?? "?"} cores · ${env.host?.ramGb ?? "?"} GB RAM · ${env.host?.os ?? "?"} |`);
  lines.push(`| Docker | ${env.docker?.version ?? "?"} · VM: ${env.docker?.vmCpus ?? "?"} CPUs / ${env.docker?.vmMemGb ?? "?"} GB |`);
  lines.push(`| Per-app limits | 1 CPU · 1 GB RAM (identical for all services) |`);
  lines.push(`| Runtimes | Bun ${env.versions?.bun ?? "?"} (oven/bun:1-alpine) · Node ${env.versions?.node ?? "?"} (node:22-alpine) |`);
  lines.push(`| Frameworks | Express ${env.versions?.express ?? "?"} · Bejibun core ${env.versions?.bejibun ?? "?"} |`);
  lines.push(`| Load generator | k6 ${env.versions?.k6 ?? "?"} (same host — see caveats) |`);
  lines.push(``);
  lines.push(`> Caveat: load generator and servers share one host (Docker Desktop/macOS VM). Apps are capped at 1 CPU each and tests run sequentially, so k6 has spare cores, but absolute numbers are environment-specific — relative comparison is the meaningful result.`);
  lines.push(``);
}

for (const sec of SECTIONS) {
  const cols = FRAMEWORKS
    .map(([fw, label]) => {
      const name = `${sec.test === "calc" ? "calc-" : ""}${fw}`;
      return { fw, label, runs: groups[name] };
    })
    .filter((c) => c.runs?.length);
  if (!cols.length) continue;

  lines.push(`## ${sec.title}`);
  lines.push(``);
  lines.push(`| Metric | ${cols.map((c) => c.label).join(" | ")} |`);
  lines.push(`|---|${cols.map(() => "---").join("|")}|`);
  for (const m of METRICS) {
    const cells = cols.map((c) => {
      const vals = c.runs.map((r) => m.get(r)).filter((x) => x != null);
      if (!vals.length) return "—";
      const med = median(vals);
      const spread = vals.length > 1 ? ` (${fmt(Math.min(...vals), m.d)}–${fmt(Math.max(...vals), m.d)})` : "";
      return `${fmt(med, m.d)}${spread}`;
    });
    lines.push(`| ${m.label} | ${cells.join(" | ")} |`);
  }
  lines.push(``);

  // per-run detail for transparency
  const nRuns = Math.max(...cols.map((c) => c.runs.length));
  lines.push(`<details><summary>Per-run detail (throughput · p95)</summary>`);
  lines.push(``);
  lines.push(`| Run | ${cols.map((c) => c.label).join(" | ")} |`);
  lines.push(`|---|${cols.map(() => "---").join("|")}|`);
  for (let i = 0; i < nRuns; i++) {
    const cells = cols.map((c) => {
      const r = c.runs[i];
      if (!r) return "—";
      return `${fmt(v(r, "http_reqs", "rate"), 1)} req/s · ${fmt(v(r, "http_req_duration", "p(95)"), 2)} ms`;
    });
    lines.push(`| ${i + 1} | ${cells.join(" | ")} |`);
  }
  lines.push(``);
  lines.push(`</details>`);
  lines.push(``);
}

lines.push(`---`);
lines.push(`Methodology: identical endpoints & validation per framework; identical container resources (1 CPU/1 GB, same Alpine bases, non-root, lockfile-frozen installs); \`NODE_ENV=production\`; Bejibun rate-limiter disabled; tests run sequentially, one k6 process at a time; JIT warm-up run discarded; stress profile = VU ramp 0→500 (closed model — throughput under load); no k6 thresholds (comparison, not CI gate).`);
lines.push(``);

writeFileSync(join(REPORTS, "RESULTS.md"), lines.join("\n"));
console.log(`  ✓ Median summaries + RESULTS.md written to k6/reports/ (${Object.keys(groups).length} datasets)`);
