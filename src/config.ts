export const config = {
  port: Number(process.env.PORT ?? 8080),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgres://postgres:postgres@localhost:5432/logs",
  retentionDays: Number(process.env.RETENTION_DAYS ?? 30),
};
