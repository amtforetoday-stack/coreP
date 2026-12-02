import postgres from "postgres";

declare global {
  var __ft_sql__: ReturnType<typeof postgres> | undefined;
}

export function getSql() {
  if (!globalThis.__ft_sql__) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL not set");
    globalThis.__ft_sql__ = postgres(url, {
      ssl: "require",
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return globalThis.__ft_sql__;
}
