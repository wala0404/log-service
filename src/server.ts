import express from "express";
import { config } from "./config";
import { pool, isReady } from "./db/pool";
import { runMigrations } from "./db/migrate";
import { ensurePartitions } from "./db/partitions";
import { startScheduler } from "./services/scheduler";
import logsRouter from "./routes/logs";
import { startRollupWorker } from "./services/rollupWorker";



const app = express();
app.use(express.json({ limit: "5mb" }));


app.use("/dashboard", express.static("public"));

app.get("/health", async (_req, res) => {
  const ready = await isReady();
  if (!ready) {
    res.status(503).json({ status: "unhealthy" });
    return;
  }
  res.status(200).json({ status: "ok" });
});

app.use("/logs", logsRouter);

async function start() {
  console.log("running migrations...");
  await runMigrations();

  console.log("ensuring partitions...");
  await ensurePartitions();

  console.log("starting scheduler...");
  startScheduler();

  startRollupWorker();

  const server = app.listen(config.port, () => {
    console.log(`log-service listening on :${config.port}`);
  });

  async function shutdown() {
    server.close();
    await pool.end();
    process.exit(0);
  }
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((err) => {
  console.error("failed to start:", err);
  process.exit(1);
});
