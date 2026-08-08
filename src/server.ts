import express from "express";
import { config } from "./config";
import { pool, checkDatabase } from "./db/pool";

const app = express();
app.use(express.json({ limit: "5mb" }));

app.get("/health", async (_req, res) => {
  const dbOk = await checkDatabase();
  if (!dbOk) {
    res.status(503).json({ status: "unhealthy", db: false });
    return;
  }
  res.status(200).json({ status: "ok" });
});

const server = app.listen(config.port, () => {
  console.log(`log-service listening on :${config.port}`);
});

async function shutdown() {
  console.log("shutting down...");
  server.close();
  await pool.end();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
