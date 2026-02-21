import { mkdirSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { parseEnvironment } from '../config/env.schema';

export const resolveUploadsDirectory = (): string => {
  const env = parseEnvironment(process.env);
  const directoryPath = isAbsolute(env.UPLOADS_DIR) ? env.UPLOADS_DIR : resolve(process.cwd(), env.UPLOADS_DIR);

  mkdirSync(directoryPath, { recursive: true });
  return directoryPath;
};
