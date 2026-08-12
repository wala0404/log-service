import http from "k6/http";
import { check } from "k6";

const BASE_URL = "http://localhost:18080";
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
    timeout: "10s",
    tags: { name: "ingest" },
  });
  check(res, { "ingest 200": (r) => r.status === 200 });
}

export function runAggregate() {
  const res = http.get(
    `${BASE_URL}/logs/aggregate?since=2026-08-09T00:00:00Z&until=2026-08-10T00:00:00Z&bucket=5m&group_by=service`,
    { timeout: "10s", tags: { name: "aggregate" } }
  );
  check(res, { "aggregate 200": (r) => r.status === 200 });
}
