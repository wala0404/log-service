import { Router, Request, Response } from "express";
import { ingestLogs } from "../services/ingest";
import { parseQueryParams, QueryValidationError } from "../validation/query";
import { searchLogs } from "../services/search";
import { parseAggregateParams } from "../validation/aggregate";
import { aggregateLogs } from "../services/aggregate";

const router = Router();

router.post("/", async (req: Request, res: Response) => {
  const body = req.body;

  if (!body || !Array.isArray(body.logs)) {
    res.status(400).json({ error: "request body must have a 'logs' array" });
    return;
  }

  const result = await ingestLogs(body.logs);

  if (result.accepted === 0) {
    res.status(400).json(result);
    return;
  }

  res.status(200).json(result);
});

router.get("/aggregate", async (req: Request, res: Response) => {
  try {
    const filters = parseAggregateParams(req.query as Record<string, unknown>);
    const result = await aggregateLogs(filters);
    res.status(200).json(result);
  } catch (err) {
    if (err instanceof QueryValidationError) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }
    throw err;
  }
});

router.get("/", async (req: Request, res: Response) => {
  try {
    const filters = parseQueryParams(req.query as Record<string, unknown>);
    const result = await searchLogs(filters);
    res.status(200).json(result);
  } catch (err) {
    if (err instanceof QueryValidationError || (err as Error).message === "invalid cursor") {
      res.status(400).json({ error: (err as Error).message });
      return;
    }
    throw err;
  }
});

export default router;
