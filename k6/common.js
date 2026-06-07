import { check } from "k6";
import http from "k6/http";

// MODE (via env):
//   stress (default) — closed model, VU ramp 0→500. Measures max throughput under load.
//   warmup           — short fixed-VU burst to warm the JIT before measured runs.
//                      Its results are discarded (no summary JSON written).
const MODE = __ENV.MODE || "stress";

// No pass/fail thresholds on purpose: this is a comparison, not a CI gate.
// A breached threshold would flag the run as "failed" without changing the data.
const base = {
  // Ensure p(90)/p(95)/p(99) land in the summary JSON for the versus report.
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
};

const profiles = {
  stress: {
    ...base,
    stages: [
      { duration: "30s", target: 100 },
      { duration: "1m", target: 300 },
      { duration: "1m", target: 500 }, // peak stress
      { duration: "30s", target: 0 },
    ],
  },
  warmup: {
    ...base,
    vus: 20,
    duration: __ENV.WARMUP_DURATION || "30s",
  },
};

export const options = profiles[MODE] || profiles.stress;

// One iteration: GET /api/hello and assert it returns Hello, world!.
export function hitHello(base) {
  const res = http.get(`${base}/api/hello`);
  check(res, {
    "status 200": (r) => r.status === 200,
    "has hello": (r) => r.body && r.body.includes("Hello, world!"),
  });
}

// One iteration: POST /api/calc with random numbers and assert all 4 fields.
export function hitCalc(base) {
  const payload = JSON.stringify({ number1: Math.floor(Math.random() * 1000) + 1, number2: Math.floor(Math.random() * 99) + 1 });
  const res = http.post(`${base}/api/calc`, payload, { headers: { "Content-Type": "application/json" } });
  check(res, {
    "status 200": (r) => r.status === 200,
    "has plus": (r) => r.body && r.body.includes("plus"),
    "has minus": (r) => r.body && r.body.includes("minus"),
    "has multiply": (r) => r.body && r.body.includes("multiply"),
    "has divide": (r) => r.body && r.body.includes("divide"),
  });
}

function num(v, d = 2) {
  return typeof v === "number" ? v.toFixed(d) : "-";
}

// Minimal stdout summary (no remote jslib needed) so the console isn't empty
// once a custom handleSummary is defined.
function miniSummary(name, data) {
  const m = data.metrics || {};
  const dur = (m.http_req_duration && m.http_req_duration.values) || {};
  const reqs = (m.http_reqs && m.http_reqs.values) || {};
  const failed = (m.http_req_failed && m.http_req_failed.values) || {};
  const lines = [
    ``,
    `  === ${name} ===`,
    `  http_reqs ........ ${num(reqs.count, 0)} (${num(reqs.rate, 1)}/s)`,
    `  req_failed ....... ${num((failed.rate || 0) * 100, 2)}%`,
    `  latency avg ...... ${num(dur.avg)} ms`,
    `  latency p95 ...... ${num(dur["p(95)"])} ms`,
    `  latency p99 ...... ${num(dur["p(99)"])} ms`,
    `  latency max ...... ${num(dur.max)} ms`,
    ``,
  ];
  return lines.join("\n");
}

// Returns a handleSummary fn. Naming:
//   RUN_ID=<n> (set by run-tests.sh) writes to reports/raw/<name>-run<n>-summary.json
//   for the multi-run aggregator; without RUN_ID it writes the single-run summary
//   the versus report reads. Warm-up runs write nothing.
export function handleSummaryFor(name) {
  return function (data) {
    const out = { stdout: miniSummary(`${name}${__ENV.RUN_ID ? ` run ${__ENV.RUN_ID}` : ""}`, data) };
    if (MODE === "warmup") return out; // discarded
    const file = __ENV.RUN_ID
      ? `/k6/reports/raw/${name}-run${__ENV.RUN_ID}-summary.json`
      : `/k6/reports/${name}-summary.json`;
    out[file] = JSON.stringify(data, null, 2);
    return out;
  };
}
