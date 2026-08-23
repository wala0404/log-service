# Log Ingestion and Query Service

A high-throughput structured log ingestion, query, and aggregation service built with TypeScript, Express, PostgreSQL, Docker Compose, and k6.

The service implements the required API contract:
- GET /health
- POST /logs
- GET /logs
- GET /logs/aggregate

It supports structured log ingestion, validation, filtering, cursor pagination, time-bucketed aggregation, retention, PostgreSQL partitioning, and async rollup aggregation.

## Quick Start

Start the system:

docker compose up --build

The API is exposed at:

http://localhost:8080

Health check:

curl http://localhost:8080/health

Expected response:

{"status":"ok"}

Reset database:

docker compose down -v

## Configuration

Environment variables:

- PORT: default 8080
- DATABASE_URL: PostgreSQL connection string
- RETENTION_DAYS: default 30
- PG_POOL_MAX: PostgreSQL connection pool size, default 30

## System Flow

The service follows this flow:

```text
Client / Dashboard / Load Generator
        ↓
Express TypeScript API
        ↓
Validation + Query Builders
        ↓
PostgreSQL raw logs table
        ↓
Async Rollup Worker
        ↓
log_rollups_1m / log_rollups_5m
        ↓
Fast aggregation
```

For ingestion, clients send logs to `POST /logs`. The API validates each log, accepts valid entries, rejects invalid entries with reasons, and writes valid logs to the raw `logs` table in PostgreSQL.

The `logs` table is the source of truth. It stores the original log records and is used by `GET /logs` for normal querying and filtering.

After raw logs are committed, an async rollup worker updates pre-aggregated rollup tables. This keeps the request path fast because `POST /logs` does not wait for expensive aggregation work.

For aggregation, `GET /logs/aggregate` uses rollup tables when possible. This avoids scanning millions of raw log rows for common aggregation queries.

## API Documentation

### GET /health

Returns HTTP 200 when the database is connected, migrations are applied, partitions are ensured, and the service is ready.

### POST /logs

Ingests a batch of logs.

Example request body:

{
  "logs": [
    {
      "timestamp": "2026-08-13T08:40:23.500Z",
      "level": "error",
      "service": "checkout",
      "message": "payment declined",
      "attributes": {
        "user_id": "42",
        "region": "eu-west",
        "retries": 3
      }
    }
  ]
}

Example response:

{
  "accepted": 1,
  "rejected": []
}

Validation rules:
- timestamp is required, must be ISO 8601, and must not be more than 5 minutes in the future.
- level must be one of debug, info, warn, error.
- service must be a non-empty string.
- message must be a non-empty string.
- attributes is optional and must be a flat object.
- attribute values may be strings, numbers, or booleans.
- nested objects and arrays are rejected.

Invalid entries in a batch do not reject the whole batch. Valid entries are accepted, and invalid entries are returned with their array index and reason.

### GET /logs

Queries stored logs.

Supported query parameters:
- service: exact service match
- level: exact level match
- since: inclusive start timestamp
- until: exclusive end timestamp
- attr.<key>: attribute equality as string
- q: case-insensitive substring search in message
- limit: default 100, max 1000
- cursor: opaque pagination cursor

Example:

curl "http://localhost:8080/logs?limit=3"

Response shape:

{
  "logs": [
    {
      "id": "9534514",
      "timestamp": "2026-08-13T08:40:23.500Z",
      "level": "error",
      "service": "inventory",
      "message": "combined test 499",
      "attributes": {
        "region": "eu-west",
        "user_id": "499"
      }
    }
  ],
  "next_cursor": "opaque-cursor"
}

Results are ordered by timestamp descending, then id descending for deterministic ordering.

### GET /logs/aggregate

Returns time-bucketed log counts.

Required query parameters:
- since: inclusive start timestamp
- until: exclusive end timestamp
- bucket: one of 1m, 5m, 1h, 1d

Optional query parameters:
- service
- level
- attr.<key>
- q
- group_by: service or level

Example:

curl "http://localhost:8080/logs/aggregate?since=2026-08-13T00:00:00Z&until=2026-08-14T00:00:00Z&bucket=5m&group_by=service"

Example response:

{
  "buckets": [
    {
      "start": "2026-08-13T08:30:00.000Z",
      "group": "checkout",
      "count": 1123500
    }
  ]
}

When group_by is not provided, group is null.

Invalid query parameters return:

{
  "error": "<description>"
}

## Database Design

Raw logs are stored in PostgreSQL in a partitioned logs table.

Important columns:
- id: BIGINT identity unique log id
- ts: TIMESTAMPTZ log timestamp
- level: TEXT log level
- service: TEXT service name
- message: TEXT log message
- attributes: JSONB flat attributes

The logs table is partitioned by timestamp range. The application creates partitions at startup and also ensures the needed partition exists during ingestion.

## Index Design

Indexes are aligned with the required query patterns:

- ts DESC, id DESC for pagination and deterministic ordering
- service, ts DESC for service filtering
- level, ts DESC for level filtering
- GIN index on attributes for JSONB attribute filters
- GIN trigram index on message for substring search

## Attribute Storage Strategy

Attributes are stored as JSONB.

Reasons:
- different services can send different attributes
- no schema migration is needed for new attribute keys
- JSONB supports flexible filtering
- a GIN index improves attribute filter performance

The service validates attributes to keep them flat and predictable.

## Aggregation Strategy

Raw aggregation over millions of logs is expensive, especially while ingestion is active.

To keep aggregation fast, the service uses pre-aggregated rollup tables:
- log_rollups_1m
- log_rollups_5m

Each rollup row stores:

bucket_start + service + level + count

Aggregation uses:
- bucket=1m: log_rollups_1m
- bucket=5m: log_rollups_5m
- bucket=1h: log_rollups_5m
- bucket=1d: log_rollups_5m

Rollups are updated by an async background worker. This keeps POST /logs fast because ingestion commits raw logs first, then rollup updates happen outside the request path.

If an aggregate query uses q or attr.<key>, the service falls back to raw logs because the rollup tables are grouped only by time, service, and level.

## Retention Strategy

Logs are stored in daily partitions.

A scheduler applies the retention policy using RETENTION_DAYS, default 30.

Expired partitions are dropped instead of deleting rows one by one. This avoids long-running delete queries and reduces table bloat.

## Load Testing

Load tests are stored in the loadtest directory.

Ingestion test:

k6 run loadtest/ingest.js

Seed ranged data:

k6 run loadtest/seed_range.js

Aggregation test:

SINCE=2026-08-13T00:00:00Z UNTIL=2026-08-14T00:00:00Z k6 run loadtest/aggregate_single.js

Combined ingestion and aggregation test:

SINCE=2026-08-13T00:00:00Z UNTIL=2026-08-14T00:00:00Z k6 run loadtest/combined.js

## Measured Performance Results

Tests were run locally with Docker Compose.

Dataset:
- Raw logs: 9,535,000
- 1-minute rollup rolled log count: 9,535,000
- 5-minute rollup rolled log count: 9,535,000

Ingestion test:

- Iterations: 11,235
- Batch size: 500 logs
- Duration: 160 seconds
- Logs inserted: 5,617,500
- Throughput: about 35,109 logs/sec
- Failed requests: 0
- Checks succeeded: 100%
- p95 latency: 472.9 ms

This exceeds the 15,000 logs/sec baseline target.

Combined ingestion and aggregation test:

- Aggregation rate: 1 request/sec
- Total HTTP requests: 3,697
- Failed requests: 0
- Checks succeeded: 100%
- aggregate_duration p95: 325.42 ms
- ingest_duration p95: 402.87 ms
- overall HTTP p95: 401.82 ms
- approximate ingestion throughput during combined test: about 30,000 logs/sec

The primary aggregation query remained under 1 second at p95 while ingestion was active.

## Bottlenecks and Optimizations

Raw aggregation bottleneck:
- Aggregating directly from raw logs became expensive with millions of rows.
- Optimization: added 1-minute and 5-minute rollup tables.

Synchronous rollup bottleneck:
- Updating rollups inside POST /logs reduced ingestion throughput.
- Optimization: moved rollup writes to an async background worker.

Partition availability:
- Timestamp-based partitioning requires matching partitions.
- Optimization: partitions are created at startup and also ensured during ingestion.

## Reliability

The service handles:
- invalid request body
- malformed JSON
- invalid log level
- empty service or message
- invalid timestamps
- future timestamps over 5 minutes
- nested attributes
- invalid limits
- invalid cursors
- invalid buckets
- invalid group_by
- until earlier than since

## Optional Features Implemented

Pre-aggregated rollup tables:
- enabled by default
- improves aggregation latency on large datasets
- maintains query performance while ingestion is active

Async rollup worker:
- enabled by default
- preserves high ingestion throughput
- batches rollup updates outside the request path

No authentication, API keys, multi-tenancy, or rate limiting are implemented or required.

## Known Limitations

- Rollups are eventually consistent because they are updated asynchronously.
- Aggregation with q or attr.<key> falls back to raw logs.
- The rollup worker is in-process. A production version could use a durable queue or checkpointing.
- No live tail, alerting, authentication, or multi-tenancy is implemented.
- CPU and memory usage were not recorded separately beyond Docker Compose resource limits.

## Useful Commands

Typecheck:

npm run typecheck

Start:

docker compose up --build

Health:

curl http://localhost:8080/health

Check raw logs and rollups:

docker exec -it log-service-db-1 psql -U postgres -d logs -c "SELECT (SELECT count(*) FROM logs) AS logs, (SELECT COALESCE(SUM(count),0) FROM log_rollups_1m) AS rolled_1m, (SELECT COALESCE(SUM(count),0) FROM log_rollups_5m) AS rolled_5m;"

## Dashboard

A simple optional demo dashboard is available at:

http://localhost:8080/dashboard/

The dashboard is enabled by default and is additive only. It does not change or replace any required API endpoint.

It can be used during the demo to:

- Check service health
- Send a sample log using POST /logs
- Query logs using GET /logs
- View aggregate buckets using GET /logs/aggregate

This feature was added as a stretch goal to make the project easier to demonstrate. The required API contract still works normally without using the dashboard.
