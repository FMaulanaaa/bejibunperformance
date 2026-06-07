#!/usr/bin/env node
// Reads N k6 summary JSONs and emits a self-contained "versus" HTML report.
// No external dependencies, no CDN — fully offline.
//
// Usage (2 or more engines — last arg is an optional title):
//   node k6/generate-report.mjs                                      → hello test (express vs bejibun)
//   node k6/generate-report.mjs calc-express calc-bejibun calc-express-node "Calculation"
//   node k6/generate-report.mjs express bejibun express-node "Hello World"
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPORTS = join(dirname(fileURLToPath(import.meta.url)), "reports");

// CLI: <name...> [title]. A trailing arg that has no matching summary JSON is the title.
let argv = process.argv.slice(2);
let testTitle = null;
const hasSummary = (n) => {
  try { readFileSync(join(REPORTS, `${n}-summary.json`)); return true; } catch { return false; }
};
if (argv.length && !hasSummary(argv[argv.length - 1])) testTitle = argv.pop();

const names = argv.length ? argv : ["express", "bejibun"];
testTitle = testTitle || (names[0].startsWith("calc") ? "Calculation" : "Hello World");
const outFile = `${names.join("-vs-")}-report.html`;

function load(name) {
  const path = join(REPORTS, `${name}-summary.json`);
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    console.error(`\n  Missing/invalid summary: ${path}`);
    console.error(`  Run the load tests first:`);
    console.error(`    docker compose run --rm k6-${name}`);
    process.exit(1);
  }
}

const v = (data, metric, key) => {
  const m = data.metrics?.[metric]?.values;
  return m && typeof m[key] === "number" ? m[key] : null;
};
const fmt = (n, d = 2) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: d });
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const engines = names.map((n) => ({
  name: n,
  data: load(n),
  label: n.replace("calc-", "").replace(/^\w/, (c) => c.toUpperCase()),
}));

// Longest match first so "express-node" doesn't fall through to "express".
const RUNTIMES = { "express-node": "Node", express: "Bun", bejibun: "Bun" };
const subRuntime = (n) => {
  for (const k of Object.keys(RUNTIMES).sort((a, b) => b.length - a.length))
    if (n.includes(k)) return RUNTIMES[k];
  return "";
};

// Palette cycles if more engines than colors.
const PALETTE = ["#22c55e", "#a855f7", "#38bdf8", "#f59e0b", "#ef4444"];
const colorOf = (i) => PALETTE[i % PALETTE.length];

// metric: label, unit, accessor, lowerIsBetter
const METRICS = [
  { label: "Throughput", unit: "req/s", get: (d) => v(d, "http_reqs", "rate"), lower: false },
  { label: "Total requests", unit: "", get: (d) => v(d, "http_reqs", "count"), lower: false, d: 0 },
  { label: "Iterations", unit: "", get: (d) => v(d, "iterations", "count"), lower: false, d: 0 },
  { label: "Error rate", unit: "%", get: (d) => (v(d, "http_req_failed", "rate") ?? 0) * 100, lower: true },
  { label: "Latency avg", unit: "ms", get: (d) => v(d, "http_req_duration", "avg"), lower: true },
  { label: "Latency med", unit: "ms", get: (d) => v(d, "http_req_duration", "med"), lower: true },
  { label: "Latency p90", unit: "ms", get: (d) => v(d, "http_req_duration", "p(90)"), lower: true },
  { label: "Latency p95", unit: "ms", get: (d) => v(d, "http_req_duration", "p(95)"), lower: true },
  { label: "Latency p99", unit: "ms", get: (d) => v(d, "http_req_duration", "p(99)"), lower: true },
  { label: "Latency max", unit: "ms", get: (d) => v(d, "http_req_duration", "max"), lower: true },
  { label: "Checks passed", unit: "%", get: (d) => (v(d, "checks", "rate") ?? 0) * 100, lower: false },
  { label: "Max VUs", unit: "", get: (d) => v(d, "vus_max", "value") ?? v(d, "vus_max", "max"), lower: false, d: 0 },
];

// Index of the winning engine for a metric across all columns (-1 = no winner).
function bestIndex(vals, lower) {
  let best = -1, bestVal = null;
  vals.forEach((val, i) => {
    if (val == null) return;
    if (bestVal == null || (lower ? val < bestVal : val > bestVal)) { bestVal = val; best = i; }
  });
  // No clear winner if every defined value ties.
  const defined = vals.filter((x) => x != null);
  if (defined.length < 2 || defined.every((x) => x === defined[0])) return -1;
  return best;
}

const rows = METRICS.map((m) => {
  const vals = engines.map((e) => m.get(e.data));
  const best = bestIndex(vals, m.lower);
  const max = Math.max(...vals.map((x) => Math.abs(x ?? 0)), 1);
  const cells = vals.map((val, i) => {
    const w = ((Math.abs(val ?? 0) / max) * 100).toFixed(1);
    const tag =
      best === -1 ? "" : best === i ? `<span class="win">&#9650; best</span>` : `<span class="lose">—</span>`;
    return `
      <td class="${best === i ? "best" : ""}">
        <div class="val">${fmt(val, m.d ?? 2)} ${tag}</div>
        <div class="bar"><span style="width:${w}%;background:${colorOf(i)}"></span></div>
      </td>`;
  });
  return `
    <tr>
      <th>${esc(m.label)}${m.unit ? ` <small>(${m.unit})</small>` : ""}</th>
      ${cells.join("")}
    </tr>`;
});

// headline: fastest by throughput + spread vs slowest
const tps = engines.map((e) => ({ label: e.label, tp: v(e.data, "http_reqs", "rate") }))
  .filter((x) => x.tp != null);
let headline = "Comparison";
if (tps.length >= 2) {
  const fast = tps.reduce((a, b) => (b.tp > a.tp ? b : a));
  const slow = tps.reduce((a, b) => (b.tp < a.tp ? b : a));
  const ratio = (fast.tp / slow.tp).toFixed(2);
  headline = `<strong>${esc(fast.label)}</strong> led throughput &mdash; ~<strong>${ratio}&times;</strong> over <strong>${esc(slow.label)}</strong>`;
}
const p95Line = engines
  .map((e) => `${esc(e.label)} <strong>${fmt(v(e.data, "http_req_duration", "p(95)"))}ms</strong>`)
  .join(" &middot; ");

const endpointLine = names[0].startsWith("calc")
  ? "POST /api/calc · payload {number1, number2} · returns {plus, minus, multiply, divide}"
  : "GET /api/hello · same stress profile";

const labelList = engines.map((e) => esc(e.label)).join(" vs ");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>k6 Versus &mdash; ${labelList} &mdash; ${esc(testTitle)}</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
         background:#0b0f17; color:#e5e7eb; padding:32px; }
  .wrap { max-width:900px; margin:0 auto; }
  h1 { font-size:24px; margin:0 0 4px; }
  .sub { color:#94a3b8; margin:0 0 24px; }
  .headline { background:#111827; border:1px solid #1f2937; border-radius:12px;
              padding:16px 20px; margin-bottom:24px; font-size:17px; }
  table { width:100%; border-collapse:collapse; }
  th,td { padding:12px 14px; text-align:left; border-bottom:1px solid #1f2937; vertical-align:top; }
  thead th { font-size:13px; text-transform:uppercase; letter-spacing:.05em; color:#94a3b8; }
  tbody th { font-weight:600; width:34%; color:#cbd5e1; }
  td small, th small { color:#64748b; font-weight:400; }
  .legend { display:inline-flex; align-items:center; gap:6px; }
  .dot { width:10px; height:10px; border-radius:50%; display:inline-block; }
  .val { font-variant-numeric:tabular-nums; font-weight:600; margin-bottom:6px; }
  .bar { background:#1f2937; border-radius:6px; height:8px; overflow:hidden; }
  .bar span { display:block; height:100%; border-radius:6px; }
  td.best { background:rgba(148,163,184,.06); }
  .win { color:#22c55e; font-size:12px; font-weight:600; margin-left:6px; }
  .lose { color:#64748b; font-size:12px; margin-left:6px; }
  footer { margin-top:24px; color:#64748b; font-size:13px; }
</style></head>
<body><div class="wrap">
  <h1>k6 Versus &mdash; ${labelList} &mdash; ${esc(testTitle)}</h1>
  <p class="sub">${esc(endpointLine)} &middot; lower latency &amp; higher throughput win.</p>
  <div class="headline">${headline} &middot; p95 latency: ${p95Line}.</div>
  <table>
    <thead><tr>
      <th>Metric</th>
      ${engines.map((e, i) => `<th><span class="legend"><span class="dot" style="background:${colorOf(i)}"></span>${esc(e.label)} <small>(${subRuntime(e.name)})</small></span></th>`).join("")}
    </tr></thead>
    <tbody>${rows.join("")}</tbody>
  </table>
  <footer>Generated from k6 summary JSON &middot; per-engine dashboards: ${engines.map((e) => `${esc(e.name)}-report.html`).join(", ")}</footer>
</div></body></html>`;

const out = join(REPORTS, outFile);
writeFileSync(out, html);
console.log(`\n  ✓ Versus report written: ${out}\n`);
