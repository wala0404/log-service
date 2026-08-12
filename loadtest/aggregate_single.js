import http from "k6/http";
import { check } from "k6";

const BASE_URL = "http://localhost:18080";

export const options = {
  vus: 1,
  duration: "30s",
};

export default function () {
  const res = http.get(
    `${BASE_URL}/logs/aggregate?since=2026-08-09T00:00:00Z&until=2026-08-10T00:00:00Z&bucket=5m&group_by=service`,
    { timeout: "30s" }
  );
  check(res, {
    "aggregate 200": (r) => r.status === 200,
    "has buckets": (r) => {
      try { return Array.isArray(JSON.parse(r.body).buckets); }
      catch { return false; }
    },
  });
}
