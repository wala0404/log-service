CREATE INDEX IF NOT EXISTS idx_logs_service_ts_id
ON logs (service, ts DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_logs_level_ts_id
ON logs (level, ts DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_logs_service_level_ts_id
ON logs (service, level, ts DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_logs_level_service_ts_id
ON logs (level, service, ts DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_logs_attr_region_ts_id
ON logs ((attributes ->> 'region'), ts DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_logs_attr_user_id_ts_id
ON logs ((attributes ->> 'user_id'), ts DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_logs_attr_request_id_ts_id
ON logs ((attributes ->> 'request_id'), ts DESC, id DESC);
