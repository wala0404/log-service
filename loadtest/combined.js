import http from "k6/http";
import { check } from "k6";
import { Trend } from "k6/metrics";


const aggregateDuration = new Trend("aggregate_duration", true);
const ingestDuration = new Trend("ingest_duration", true);
const BASE_URL = "http://localhost:8080";
const SINCE = __ENV.SINCE || "2026-08-12T00:00:00Z";
const UNTIL = __ENV.UNTIL || "2026-08-13T00:00:00Z";
const BATCH_SIZE = 500;
const LEVELS = ["debug", "info", "warn", "error"];
const SERVICES = ["checkout", "auth", "gateway", "payment", "inventory"];

export const options = {
  scenarios: {
    ingest: {
      executor: "constant-vus",
      vus: 15,
      duration: "1m",
      exec: "ingestBatch",
    },
    aggregate: {
      executor: "constant-arrival-rate",
      rate: 1,
      timeUnit: "1s",
      duration: "1m",
      preAllocatedVUs: 2,
      exec: "runAggregate",
    },
  },
};

function makeBatch() {
  const now = new Date().toISOString();
  const logs = [];
  for (let i = 0; i < BATCH_SIZE; i++) {
    logs.push({
      timestamp: now,
      level: LEVELS[i % LEVELS.length],
      service: SERVICES[i % SERVICES.length],
      message: `combined test ${i}`,
      attributes: { user_id: String(i), region: "eu-west" },
    });
  }
  return JSON.stringify({ logs });
}

export function ingestBatch() {
  const res = http.post(`${BASE_URL}/logs`, makeBatch(), {
    headers: { "Content-Type": "application/json" },
    timeout: "30s",
    tags: { name: "ingest" },
  });
  ingestDuration.add(res.timings.duration);
  check(res, { "ingest 200": (r) => r.status === 200 });
}

export function runAggregate() {
  const res = http.get(
    `${BASE_URL}/logs/aggregate?since=${SINCE}&until=${UNTIL}&bucket=5m&group_by=service`,
    { timeout: "30s", tags: { name: "aggregate" } }
  );

  aggregateDuration.add(res.timings.duration);
  check(res, { "aggregate 200": (r) => r.status === 200 });
}
