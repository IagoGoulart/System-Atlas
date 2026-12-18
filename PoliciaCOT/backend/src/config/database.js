import pg from "pg";
import { env } from "./env.js";
// Pool único para toda a aplicação. Todas as consultas usam parâmetros ($1, $2...), nunca texto concatenado.
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  statement_timeout: 15000,
  idle_in_transaction_session_timeout: 15000,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: env.DB_SSL === "true" ? { rejectUnauthorized: true } : false,
});
pool.on("error", (e) => console.error("Erro no pool do banco:", e.message));
export const q = async (text, params) => (await pool.query(text, params)).rows;
export async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
