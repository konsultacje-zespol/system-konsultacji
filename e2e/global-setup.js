import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BACKEND_DIR = fileURLToPath(new URL('../backend', import.meta.url));
const API_HEALTH_URL = 'http://localhost:3000/api/v1/health';
const FRONTEND_URL = 'http://localhost:5173';
const MAILPIT_MESSAGES_URL = 'http://localhost:8025/api/v1/messages';

// fetch() throws when nothing listens on the port, so we turn that into a clear message
async function expectRunning(url, whatToStart) {
  try {
    await fetch(url);
  } catch {
    throw new Error(`Nie działa ${url}. Uruchom najpierw: ${whatToStart}`);
  }
}

// Runs once before all tests: fresh demo data and an empty Mailpit inbox.
export default async function globalSetup() {
  await expectRunning(MAILPIT_MESSAGES_URL, 'docker compose up -d (w głównym folderze)');
  await expectRunning(API_HEALTH_URL, 'npm run dev (w folderze backend/)');
  await expectRunning(FRONTEND_URL, 'npm run dev (w folderze frontend/)');

  // creates missing tables (e.g. after `docker compose down -v`); it never deletes data
  execSync('npx prisma migrate deploy', { cwd: BACKEND_DIR, stdio: 'inherit' });
  // the seed wipes the development database and loads the demo data with dates counted from now
  execSync('npx prisma db seed', { cwd: BACKEND_DIR, stdio: 'inherit' });

  await fetch(MAILPIT_MESSAGES_URL, { method: 'DELETE' });
}
