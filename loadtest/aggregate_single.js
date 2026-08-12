import http from "k6/http";
import { check } from "k6";

const BASE_URL = "http://localhost:8080";
const SINCE = __ENV.SINCE || "2026-08-12T00:00:00Z";
const UNTIL = __ENV.UNTIL || "2026-08-13T00:00:00Z";

export const options = {
  vus: 1,
  duration: "30s",
};

export default function () {
  const res = http.get(
    `${BASE_URL}/logs/aggregate?since=${SINCE}&until=${UNTIL}&bucket=5m&group_by=service`,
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
