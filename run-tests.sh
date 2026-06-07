#!/usr/bin/env bash
# Full fair benchmark — one command:
#   ./run-tests.sh
# Per framework × endpoint: 1 warm-up (discarded) + RUNS× stress, run strictly
# sequentially. Aggregates medians and writes k6/reports/RESULTS.md plus versus
# HTML reports.
#
# Tunables (env):
#   RUNS=3                          runs per test (median reported)
#   FRAMEWORKS="express bejibun express-node"
#   TESTS="hello calc"              endpoints
#   WARMUP_DURATION=30s
# Quick sanity run:  RUNS=1 TESTS=calc WARMUP_DURATION=10s ./run-tests.sh
set -euo pipefail
cd "$(dirname "$0")"

RUNS="${RUNS:-3}"
WARMUP_DURATION="${WARMUP_DURATION:-30s}"
read -ra FRAMEWORKS <<<"${FRAMEWORKS:-express bejibun express-node}"
read -ra TESTS <<<"${TESTS:-hello calc}"

svc() { [ "$2" = "calc" ] && echo "k6-calc-$1" || echo "k6-$1"; }

mkdir -p k6/reports/raw
# Clean previous raw runs for the SELECTED matrix only, so partial re-runs
# (e.g. FRAMEWORKS=express-node TESTS=hello) keep all other data intact.
for fw in "${FRAMEWORKS[@]}"; do
  for test in "${TESTS[@]}"; do
    base="$fw"; [ "$test" = "calc" ] && base="calc-$fw"
    rm -f k6/reports/raw/"$base"-run*-summary.json k6/reports/raw/"$base"-run*-report.html
  done
done

echo "==> Building & starting services (1 CPU / 1 GB each)"
docker compose up -d --build express bejibun express-node
sleep 3

echo "==> Capturing environment"
BUN_V="$(docker compose exec -T express bun --version 2>/dev/null | tr -d '\r' || echo '-')"
NODE_V="$(docker compose exec -T express-node node --version 2>/dev/null | tr -d '\r' || echo '-')"
EXPRESS_V="$(docker compose exec -T express-node node -p "require('express/package.json').version" 2>/dev/null | tr -d '\r' || echo '-')"
BEJIBUN_V="$(docker compose exec -T bejibun bun -e "console.log(require('@bejibun/core/package.json').version)" 2>/dev/null | tr -d '\r' || echo '-')"
K6_V="$(docker compose run --rm --no-deps -T k6-express version 2>/dev/null | head -1 | awk '{print $2}' || echo '-')"
DATE_UTC="$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
CPU_MODEL="$(sysctl -n machdep.cpu.brand_string 2>/dev/null || uname -m)" \
CORES="$(sysctl -n hw.ncpu 2>/dev/null || echo '-')" \
RAM_GB="$(($(sysctl -n hw.memsize 2>/dev/null || echo 0) / 1073741824))" \
OS_VER="$(sw_vers -productName 2>/dev/null || uname -s) $(sw_vers -productVersion 2>/dev/null || uname -r)" \
DOCKER_V="$(docker --version | sed 's/Docker version //')" \
VM_CPUS="$(docker info --format '{{.NCPU}}' 2>/dev/null || echo '-')" \
VM_MEM_GB="$(($(docker info --format '{{.MemTotal}}' 2>/dev/null || echo 0) / 1073741824))" \
BUN_V="$BUN_V" NODE_V="$NODE_V" EXPRESS_V="$EXPRESS_V" BEJIBUN_V="$BEJIBUN_V" K6_V="$K6_V" \
RUNS="$RUNS" \
node -e '
const e = process.env;
require("fs").writeFileSync("k6/reports/environment.json", JSON.stringify({
  date: e.DATE_UTC,
  host: { cpu: e.CPU_MODEL, cores: +e.CORES || e.CORES, ramGb: +e.RAM_GB, os: e.OS_VER },
  docker: { version: e.DOCKER_V, vmCpus: +e.VM_CPUS || e.VM_CPUS, vmMemGb: +e.VM_MEM_GB },
  versions: { bun: e.BUN_V, node: e.NODE_V, express: e.EXPRESS_V, bejibun: e.BEJIBUN_V, k6: e.K6_V },
  config: { runs: +e.RUNS, appLimits: "1 CPU / 1 GB each" },
}, null, 2));
'

total=$(( ${#FRAMEWORKS[@]} * ${#TESTS[@]} * RUNS ))
echo "==> Plan: ${#FRAMEWORKS[@]} frameworks × ${#TESTS[@]} endpoints × $RUNS stress runs = $total measured runs (+ warm-ups). Sequential."

i=0
for fw in "${FRAMEWORKS[@]}"; do
  for test in "${TESTS[@]}"; do
    s="$(svc "$fw" "$test")"
    echo "==> [$fw/$test] warm-up ($WARMUP_DURATION, discarded)"
    docker compose run --rm -T -e MODE=warmup -e WARMUP_DURATION="$WARMUP_DURATION" -e K6_WEB_DASHBOARD=false "$s" >/dev/null
    base="$fw"; [ "$test" = "calc" ] && base="calc-$fw"
    for run in $(seq 1 "$RUNS"); do
      i=$((i + 1))
      echo "==> [$i/$total] $fw/$test stress run $run/$RUNS"
      # Per-run k6 dashboard HTML (latency/VU/throughput time-series charts).
      # Identical overhead for every framework, so the comparison stays fair.
      docker compose run --rm -T \
        -e MODE=stress -e RUN_ID="$run" \
        -e K6_WEB_DASHBOARD=true \
        -e K6_WEB_DASHBOARD_EXPORT="/k6/reports/raw/${base}-run${run}-report.html" \
        "$s" | grep -E '===|http_reqs|latency|req_failed' || true
    done
  done
done

echo "==> Stopping services"
docker compose stop

echo "==> Aggregating (median of $RUNS runs) + RESULTS.md"
node k6/aggregate.mjs

# Versus HTML reports — only for combos whose median summaries all exist.
gen() {
  local title="$1"; shift
  for n in "$@"; do [ -f "k6/reports/$n-summary.json" ] || return 0; done
  node k6/generate-report.mjs "$@" "$title"
}
gen "Round 1 · Hello World — Bejibun vs Express (Node)" bejibun express-node
gen "Round 1 · Calculation — Bejibun vs Express (Node)" calc-bejibun calc-express-node
gen "Bonus Round · Hello World — Bejibun vs Express (Bun)" bejibun express
gen "Bonus Round · Calculation — Bejibun vs Express (Bun)" calc-bejibun calc-express

echo ""
echo "DONE. Read k6/reports/RESULTS.md for the full picture."
