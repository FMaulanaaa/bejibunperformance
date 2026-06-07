# Benchmark Results — Bejibun vs Express (Bun) vs Express (Node)

Generated: 2026-06-06T13:31:54Z · Runs per test: 3 (median reported, spread = min–max across runs) · warm-up run before each series, discarded.

## Environment

| | |
|---|---|
| Host | Apple M1 Pro · 10 cores · 32 GB RAM · macOS 15.7.2 |
| Docker | 29.5.2, build 79eb04c · VM: 10 CPUs / 9 GB |
| Per-app limits | 1 CPU · 1 GB RAM (identical for all services) |
| Runtimes | Bun 1.3.14 (oven/bun:1-alpine) · Node v22.22.3 (node:22-alpine) |
| Frameworks | Express 4.22.2 · Bejibun core 0.4.24 |
| Load generator | k6 v2.0.0+dirty (same host — see caveats) |

> Caveat: load generator and servers share one host (Docker Desktop/macOS VM). Apps are capped at 1 CPU each and tests run sequentially, so k6 has spare cores, but absolute numbers are environment-specific — relative comparison is the meaningful result.

## POST /api/calc — Stress test (VU ramp 0→500, ~3m)

| Metric | Express (Bun) | Bejibun (Bun) | Express (Node) |
|---|---|---|---|
| Throughput (req/s) | 26785.5 (26692.7–27463.8) | 43131.2 (42621.9–43316.4) | 8601.2 (8574.7–8608.5) |
| Total requests | 4821331 (4804620–4943422) | 7763526 (7671861–7796874) | 1548230 (1543445–1549543) |
| Error rate (%) | 0.000 (0.000–0.000) | 0.000 (0.000–0.000) | 0.000 (0.000–0.000) |
| Latency avg (ms) | 9.24 (9.01–9.28) | 5.42 (5.38–5.46) | 29.00 (28.97–29.09) |
| Latency med (ms) | 8.60 (8.56–8.77) | 5.02 (5.00–5.08) | 27.86 (27.80–27.96) |
| Latency p90 (ms) | 17.12 (16.88–17.44) | 10.19 (9.99–10.26) | 54.89 (54.74–55.18) |
| Latency p95 (ms) | 18.80 (18.44–19.15) | 11.22 (10.84–11.24) | 61.89 (61.77–61.93) |
| Latency p99 (ms) | 23.69 (22.15–24.35) | 14.92 (13.97–15.16) | 71.60 (71.34–72.34) |
| Latency max (ms) | 119.47 (59.90–144.15) | 77.35 (48.64–140.77) | 185.16 (172.21–218.99) |
| Checks passed (%) | 100.00 (100.00–100.00) | 100.00 (100.00–100.00) | 100.00 (100.00–100.00) |

<details><summary>Per-run detail (throughput · p95)</summary>

| Run | Express (Bun) | Bejibun (Bun) | Express (Node) |
|---|---|---|---|
| 1 | 27463.8 req/s · 18.44 ms | 43316.4 req/s · 10.84 ms | 8574.7 req/s · 61.89 ms |
| 2 | 26785.5 req/s · 18.80 ms | 43131.2 req/s · 11.22 ms | 8608.5 req/s · 61.77 ms |
| 3 | 26692.7 req/s · 19.15 ms | 42621.9 req/s · 11.24 ms | 8601.2 req/s · 61.93 ms |

</details>

## GET /api/hello — Stress test (VU ramp 0→500, ~3m)

| Metric | Express (Bun) | Bejibun (Bun) | Express (Node) |
|---|---|---|---|
| Throughput (req/s) | 41149.3 (41146.9–41248.4) | 75143.9 (70433.0–77238.3) | 10830.7 (10812.3–10849.4) |
| Total requests | 7406402 (7406362–7423096) | 13525878 (12677783–13902870) | 1950607 (1946146–1952877) |
| Error rate (%) | 0.000 (0.000–0.000) | 0.000 (0.000–0.000) | 0.000 (0.000–0.000) |
| Latency avg (ms) | 6.01 (6.00–6.01) | 2.46 (2.31–2.58) | 23.04 (22.99–23.07) |
| Latency med (ms) | 5.64 (5.60–5.64) | 1.66 (1.64–1.93) | 21.96 (21.86–22.33) |
| Latency p90 (ms) | 11.26 (11.20–11.33) | 5.44 (5.10–5.59) | 43.50 (43.18–44.04) |
| Latency p95 (ms) | 12.47 (12.40–12.62) | 6.83 (6.54–7.31) | 50.31 (49.84–50.86) |
| Latency p99 (ms) | 14.98 (14.91–15.67) | 10.74 (10.45–11.74) | 58.89 (58.72–61.56) |
| Latency max (ms) | 62.61 (55.17–77.14) | 90.80 (89.37–204.64) | 158.16 (141.92–178.79) |
| Checks passed (%) | 100.00 (100.00–100.00) | 100.00 (100.00–100.00) | 100.00 (100.00–100.00) |

<details><summary>Per-run detail (throughput · p95)</summary>

| Run | Express (Bun) | Bejibun (Bun) | Express (Node) |
|---|---|---|---|
| 1 | 41248.4 req/s · 12.40 ms | 70433.0 req/s · 7.31 ms | 10849.4 req/s · 49.84 ms |
| 2 | 41149.3 req/s · 12.62 ms | 77238.3 req/s · 6.83 ms | 10812.3 req/s · 50.31 ms |
| 3 | 41146.9 req/s · 12.47 ms | 75143.9 req/s · 6.54 ms | 10830.7 req/s · 50.86 ms |

</details>

---
Methodology: identical endpoints & validation per framework; identical container resources (1 CPU/1 GB, same Alpine bases, non-root, lockfile-frozen installs); `NODE_ENV=production`; Bejibun rate-limiter disabled; tests run sequentially, one k6 process at a time; JIT warm-up run discarded; stress profile = VU ramp 0→500 (closed model — throughput under load); no k6 thresholds (comparison, not CI gate).
