export interface Cursor {
  ts: string;
  id: string;
}

export function encodeCursor(ts: string, id: string): string {
  const json = JSON.stringify({ ts, id });
  return Buffer.from(json, "utf-8").toString("base64url");
}

export function decodeCursor(raw: string): Cursor {
  try {
    const json = Buffer.from(raw, "base64url").toString("utf-8");
    const parsed = JSON.parse(json);
    if (!parsed.ts || !parsed.id) throw new Error("invalid cursor");
    return { ts: parsed.ts, id: parsed.id };
  } catch {
    throw new Error("invalid cursor");
  }
}
