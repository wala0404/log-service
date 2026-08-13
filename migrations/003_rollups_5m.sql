CREATE TABLE IF NOT EXISTS log_rollups_5m (
  bucket_start TIMESTAMPTZ NOT NULL,
  service TEXT NOT NULL,
  level TEXT NOT NULL,
  count BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket_start, service, level)
);

CREATE INDEX IF NOT EXISTS idx_log_rollups_5m_bucket
ON log_rollups_5m (bucket_start);

CREATE INDEX IF NOT EXISTS idx_log_rollups_5m_service_bucket
ON log_rollups_5m (service, bucket_start);

CREATE INDEX IF NOT EXISTS idx_log_rollups_5m_level_bucket
ON log_rollups_5m (level, bucket_start);
