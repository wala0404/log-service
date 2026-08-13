CREATE TABLE IF NOT EXISTS log_rollups_1m (
  bucket_start TIMESTAMPTZ NOT NULL,
  service TEXT NOT NULL,
  level TEXT NOT NULL,
  count BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_start, service, level)
);

CREATE INDEX IF NOT EXISTS idx_log_rollups_1m_bucket
ON log_rollups_1m (bucket_start);

CREATE INDEX IF NOT EXISTS idx_log_rollups_1m_service_bucket
ON log_rollups_1m (service, bucket_start);

CREATE INDEX IF NOT EXISTS idx_log_rollups_1m_level_bucket
ON log_rollups_1m (level, bucket_start);
