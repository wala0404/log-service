import http from "k6/http";
import { check } from "k6";

const BASE_URL = "http://localhost:18080";

export const options = {
  vus: 5,
  duration: "1m",
};

const SINCE = "2026-08-09T00:00:00Z";
const UNTIL = "2026-08-10T00:00:00Z";

export default function () {
  const agg = http.get(
    `${BASE_URL}/logs/aggregate?since=${SINCE}&until=${UNTIL}&bucket=5m&group_by=service`,
    { timeout: "10s" }
  );
  check(agg, {
    "aggregate 200": (r) => r.status === 200,
    "has buckets":   (r) => {
      try { return Array.isArray(JSON.parse(r.body).buckets); }
      catch { return false; }
    },
  });

  const query = http.get(
    `${BASE_URL}/logs?service=checkout&level=error&limit=100`,
    { timeout: "10s" }
  );
  check(query, { "query 200": (r) => r.status === 200 });
}
