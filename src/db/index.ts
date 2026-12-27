import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ssl: true,
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err) => {
      const msg = err?.message ?? String(err);
      // Cloud SQL / proxy may close idle connections during scale-to-zero or maintenance;
      // pg.Pool automatically evicts the dead client and opens a fresh one on the next query.
      if (
        msg.includes('Connection terminated unexpectedly') ||
        msg.includes('terminating connection') ||
        msg.includes('ECONNRESET') ||
        msg.includes('EPIPE')
      ) {
        console.warn(`Idle SQL client closed (${msg}); pool will reconnect on next request.`);
        return;
      }
      console.error('Unexpected SQL pool client error:', msg);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
