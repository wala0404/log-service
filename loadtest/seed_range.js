import http from "k6/http";
import { check } from "k6";
import exec from "k6/execution";

const BASE_URL = "http://localhost:8080";

const BATCH_SIZE = Number(__ENV.BATCH_SIZE || 500);
const ITERATIONS = Number(__ENV.ITERATIONS || 2000);
const TOTAL_LOGS = BATCH_SIZE * ITERATIONS;

const START = __ENV.START || "2026-08-09T00:00:00Z";
const END = __ENV.END || "2026-08-12T00:00:00Z";

const LEVELS = ["debug", "info", "warn", "error"];
const SERVICES = ["checkout", "auth", "gateway", "payment", "inventory"];
const REGIONS = ["eu-west", "us-east", "ap-south"];

export const options = {
  scenarios: {
    seed: {
      executor: "shared-iterations",
      vus: Number(__ENV.VUS || 20),
      iterations: ITERATIONS,
      maxDuration: __ENV.MAX_DURATION || "10m",
    },
  },
};

function timestampFor(globalIndex) {
  const start = new Date(START).getTime();
  const end = new Date(END).getTime();
  const span = end - start;

  return new Date(start + (globalIndex % TOTAL_LOGS) * (span / TOTAL_LOGS)).toISOString();
}

function makeBatch(iteration) {
  const logs = [];

  for (let i = 0; i < BATCH_SIZE; i++) {
    const globalIndex = iteration * BATCH_SIZE + i;

    logs.push({
      timestamp: timestampFor(globalIndex),
      level: LEVELS[globalIndex % LEVELS.length],
      service: SERVICES[globalIndex % SERVICES.length],
      message: `seed range log ${globalIndex}`,
      attributes: {
        user_id: String(globalIndex % 10000),
        region: REGIONS[globalIndex % REGIONS.length],
        request_id: `seed-${globalIndex}`,
      },
    });
  }

  return JSON.stringify({ logs });
}

export default function () {
  const iteration = exec.scenario.iterationInTest;

  const res = http.post(`${BASE_URL}/logs`, makeBatch(iteration), {
    headers: { "Content-Type": "application/json" },
    timeout: "30s",
  });

  check(res, {
    "seed status 200": (r) => r.status === 200,
    "accepted > 0": (r) => {
      try {
        return JSON.parse(r.body).accepted > 0;
      } catch {
        return false;
      }
    },
  });
}
