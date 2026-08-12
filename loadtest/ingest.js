import http from "k6/http";
import { check } from "k6";

const BASE_URL = "http://localhost:18080";
const BATCH_SIZE = 500;
const LEVELS = ["debug", "info", "warn", "error"];
const SERVICES = ["checkout", "auth", "gateway", "payment", "inventory"];

export const options = {
  stages: [
    { duration: "30s", target: 20 },
    { duration: "2m",  target: 20 },
    { duration: "10s", target: 0  },
  ],
};

function makeBatch() {
  const now = new Date().toISOString();
  const logs = [];
  for (let i = 0; i < BATCH_SIZE; i++) {
    logs.push({
      timestamp: now,
      level: LEVELS[i % LEVELS.length],
      service: SERVICES[i % SERVICES.length],
      message: `test log entry ${i}`,
      attributes: {
        user_id: String(Math.floor(Math.random() * 10000)),
        region: "eu-west",
        request_id: `req-${i}`,
      },
    });
  }
  return JSON.stringify({ logs });
}

export default function () {
  const res = http.post(`${BASE_URL}/logs`, makeBatch(), {
    headers: { "Content-Type": "application/json" },
    timeout: "10s",
  });

  check(res, {
    "status 200": (r) => r.status === 200,
    "accepted > 0": (r) => {
      try { return JSON.parse(r.body).accepted > 0; }
      catch { return false; }
    },
  });
}
