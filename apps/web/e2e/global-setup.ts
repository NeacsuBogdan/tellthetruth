import { execSync } from 'node:child_process';
import path from 'node:path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const defaultDatabaseUrl =
  process.env.DATABASE_URL ??
  'postgresql://tellthetruth:tellthetruth@localhost:5432/tellthetruth?schema=public';

const runCommand = (command: string): void => {
  execSync(command, {
    cwd: repoRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: defaultDatabaseUrl,
    },
  });
};

const waitForHttp = async (url: string, label: string): Promise<void> => {
  const timeoutMs = 120_000;
  const intervalMs = 2_000;
  const start = Date.now();

  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // Keep retrying until timeout.
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Timeout waiting for ${label} at ${url}`);
};

export default async (): Promise<void> => {
  runCommand('docker compose down --remove-orphans');
  runCommand('docker compose up -d postgres ml api web');
  runCommand('pnpm --filter @tellthetruth/api prisma:db:push');
  runCommand('pnpm seed');

  await waitForHttp('http://localhost:8000/health', 'ml service');
  await waitForHttp('http://localhost:3000/api/health', 'api service');
  await waitForHttp('http://localhost:5173', 'web app');
};
