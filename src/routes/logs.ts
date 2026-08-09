import { Router, Request, Response } from "express";
import { ingestLogs } from "../services/ingest";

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

export default router;
