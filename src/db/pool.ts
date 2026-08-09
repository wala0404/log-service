import { Pool } from "pg";
import { config } from "../config";

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
});

export async function isReady(): Promise<boolean> {
  try {
    await pool.query("SELECT 1 FROM logs LIMIT 0");
    return true;
  } catch {
    return false;
  }
}
