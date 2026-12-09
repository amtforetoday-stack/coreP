import postgres from "postgres";

declare global {
  var __ft_sql__: ReturnType<typeof postgres> | undefined;
}

/**
 * Supabase pooler in session mode allows 15 database connections in total, and every open client
 * connection holds one. On 2026-12-09 all 15 sat idle and the site stopped ("max clients reached in
 * session mode"), so each server instance keeps few connections and lets idle ones go quickly.
 * (Transaction mode on 6543 was tried the same day and hung queries — stay on session mode.)
 */
export function getSql() {
  if (!globalThis.__ft_sql__) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL not set");
    globalThis.__ft_sql__ = postgres(url, {
      ssl: "require",
      max: 3,
      idle_timeout: 5,
      max_lifetime: 60 * 5,
      connect_timeout: 10,
    });
  }
  return globalThis.__ft_sql__;
}
