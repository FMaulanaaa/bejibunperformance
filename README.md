# Bejibun vs Express (Bun) vs Express (Node) — Performance Test (k6)

Apples-to-apples benchmark of three stacks, each in its own Docker container, load-tested with
[k6](https://k6.io) (stress profile).

| Service      | Framework / Runtime | Host port |
|--------------|---------------------|-----------|
| express      | Express / Bun       | **3000**  |
| bejibun      | Bejibun / Bun       | **3001**  |
| express-node | Express / Node      | **3002**  |

## Test cases

| # | Method | Endpoint     | Payload                    | Response                                      |
|---|--------|--------------|----------------------------|-----------------------------------------------|
| 1 | GET    | `/api/hello` | —                          | `{message, method}`                           |
| 2 | POST   | `/api/calc`  | `{number1, number2}`       | `{plus, minus, multiply, divide}`             |

> Bejibun wraps all responses in its standard `{data, message, status}` envelope.

## Layout
```
.
├─ docker-compose.yml
├─ express/                    # minimal Express app on Bun (server.js, Dockerfile, ...)
├─ express-node/               # same Express app on Node (server.js, Dockerfile, ...)
├─ bejibun/                    # official Bejibun scaffold (Bun runtime)
└─ k6/
   ├─ common.js                # shared stress profile, hitHello, hitCalc, summary handler
   ├─ express.js               # GET /api/hello -> express
   ├─ bejibun.js               # GET /api/hello -> bejibun
   ├─ calc-express.js          # POST /api/calc  -> express (Bun)
   ├─ calc-bejibun.js          # POST /api/calc  -> bejibun
   ├─ calc-express-node.js     # POST /api/calc  -> express (Node)
   ├─ generate-report.mjs      # builds the combined "versus" HTML from the summary JSONs
   └─ reports/                 # generated output (HTML reports + summary JSONs)
```

## Prerequisites
- Docker + Docker Compose (k6 runs via the `grafana/k6` image — no local install needed).
- Node.js (only for the combined report generator — `node k6/generate-report.mjs`).

## Run — full benchmark (one command)

```bash
./run-tests.sh
```

Runs the complete fair matrix, strictly sequentially: **3 frameworks × 2 endpoints ×
3× stress + a discarded warm-up per series** (~60 min total). Then it aggregates
medians and writes everything to `k6/reports/`:

| Output | What it is |
|---|---|
| `RESULTS.md` | **The main report** — environment specs, median + (min–max) spread per metric, per-run detail |
| `environment.json` | Captured host/Docker/runtime/framework versions |
| `*-vs-*-report.html` | Versus dashboards (hello + calc) |
| `<name>-summary.json` | Median-of-runs k6 summaries |
| `raw/<name>-run<N>-summary.json` | Every individual run, for transparency |

Tunables via env: `RUNS` (default 3), `TESTS`, `FRAMEWORKS`. Quick sanity check:

```bash
RUNS=1 TESTS=calc WARMUP_DURATION=10s ./run-tests.sh
```

## Run — manual (single test)

### 1. Start the apps
```bash
docker compose up -d --build
```
Smoke-test all endpoints:
```bash
curl localhost:3000/api/hello
curl localhost:3001/api/hello
curl localhost:3002/api/hello
curl -X POST localhost:3000/api/calc -H "Content-Type: application/json" -d '{"number1":10,"number2":4}'
curl -X POST localhost:3001/api/calc -H "Content-Type: application/json" -d '{"number1":10,"number2":4}'
curl -X POST localhost:3002/api/calc -H "Content-Type: application/json" -d '{"number1":10,"number2":4}'
```

### 2. Run the load tests (~3 min each)
```bash
# Hello World
docker compose run --rm k6-express
docker compose run --rm k6-bejibun
docker compose run --rm k6-express-node

# Calculation
docker compose run --rm k6-calc-express
docker compose run --rm k6-calc-bejibun
docker compose run --rm k6-calc-express-node
```

Each run writes to `k6/reports/`:
- `<name>-report.html` — k6's built-in per-engine dashboard (charts for latency, VUs, throughput).
- `<name>-summary.json` — machine-readable metrics for the versus report.

### 3. Generate the combined "versus" reports
```bash
# Hello World comparison
node k6/generate-report.mjs express bejibun express-node "Hello World"

# Calculation comparison
node k6/generate-report.mjs calc-express calc-bejibun calc-express-node "Calculation"
```

Outputs a self-contained HTML page (`k6/reports/<a>-vs-<b>-report.html`) comparing throughput,
latency (avg/med/p90/p95/p99/max), error rate, and checks side-by-side — winner highlighted per
metric. No external libraries or CDN — fully offline.

### 4. Tear down
```bash
docker compose down
```

## Load profiles
Defined in `k6/common.js`, selected via `MODE` env (the runner does this for you):

**`stress`** — max throughput under ramping concurrency:

| Stage | Duration | Target VUs |
|-------|----------|------------|
| ramp  | 30s      | 100        |
| ramp  | 1m       | 300        |
| peak  | 1m       | 500        |
| down  | 30s      | 0          |

**`warmup`** — 20 VUs for 30s before each measured series; results discarded (JIT warm-up).

No k6 thresholds: this is a comparison, not a CI gate — a pass/fail threshold would mark
runs failed without changing the measured data.

## Notes

### Fairness — identical resources & containerization
Every app container is built and run the same way so the only variable is the framework/runtime:

- **Same CPU & memory** — all three services share one YAML anchor in `docker-compose.yml`:
  `cpus: "1"`, `mem_limit: 1g`. Node and Bun are single-threaded per process, so 1 core keeps the
  comparison per-core fair; remaining host cores are left free for k6 so the load generator never
  starves the system under test.
- **Same base images** — both Bun services use `oven/bun:1-alpine`; the Node service uses
  `node:22-alpine` (same Alpine base, current LTS).
- **Same Dockerfile shape** — lockfile-frozen production install (`bun install --production
  --frozen-lockfile` / `npm ci --omit=dev`), non-root user, identical layer structure.
- **Same env** — `NODE_ENV=production` (and `APP_ENV=production` for Bejibun) on all services.
- **Pinned k6** (`grafana/k6:2.0.0`) for reproducible runs; run load tests **one at a time**,
  never in parallel.

### Fairness — Bejibun rate limiter disabled
The Bejibun scaffold enables a global **rate-limiter** middleware (`bejibun/config/performance.ts`),
capped at **30 requests / 60s** with a Redis round-trip per request. Against bare Express (no such
middleware) this would throttle every load test unfairly, so it's disabled:
```ts
// bejibun/config/performance.ts
middlewares: { limiter: false, maintenance: false }
```

### Security / hygiene
- Pinned base images (`node:22-alpine`, `oven/bun:1-alpine`); all services run as non-root with
  lockfile-frozen installs.
- `x-powered-by` disabled on Express; `.dockerignore` keeps build contexts clean.
- Input validation on `/api/calc`: rejects non-finite numbers with `400`; divide-by-zero returns `null`.
