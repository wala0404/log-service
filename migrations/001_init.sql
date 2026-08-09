CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS logs (
  id         BIGINT GENERATED ALWAYS AS IDENTITY,
  ts         TIMESTAMPTZ NOT NULL,
  level      TEXT        NOT NULL,
  service    TEXT        NOT NULL,
  message    TEXT        NOT NULL,
  attributes JSONB       NOT NULL DEFAULT '{}',
  PRIMARY KEY (id, ts)
) PARTITION BY RANGE (ts);

CREATE INDEX IF NOT EXISTS idx_logs_ts_id      ON logs (ts DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_logs_service_ts ON logs (service, ts DESC);
CREATE INDEX IF NOT EXISTS idx_logs_level_ts   ON logs (level, ts DESC);
CREATE INDEX IF NOT EXISTS idx_logs_attrs      ON logs USING GIN (attributes jsonb_path_ops);
CREATE INDEX IF NOT EXISTS idx_logs_msg_trgm   ON logs USING GIN (message gin_trgm_ops);
