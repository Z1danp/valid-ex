import { serve } from '@hono/node-server';
import { createDb } from '@valid-ex/db';
import { createApp } from './app';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { loadEnvFile } from 'node:process';

for (const envPath of [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
]) {
  if (existsSync(envPath)) {
    loadEnvFile(envPath);
    break;
  }
}
const port = Number(process.env.PORT ?? 3001);
const databaseUrl = process.env.DATABASE_URL ?? '';
const jwtSecret = process.env.JWT_SECRET;
const excelServiceUrl = process.env.EXCEL_SERVICE_URL;
const excelServiceSecret = process.env.EXCEL_SERVICE_SECRET;

const db = databaseUrl ? createDb(databaseUrl) : undefined;
const app = createApp({ db, jwtSecret, excelServiceUrl, excelServiceSecret });

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Valid-Ex Gateway listening on http://localhost:${info.port}/api/v1`);
});
