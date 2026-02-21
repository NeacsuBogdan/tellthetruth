import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:4173'),
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  ENABLE_SWAGGER: z.enum(['true', 'false']).default('true'),
  ENABLE_HELMET: z.enum(['true', 'false']).default('true'),
  ENABLE_CSP: z.enum(['true', 'false']).default('true'),
  THROTTLE_TTL_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().min(10).max(10_000).default(120),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  VERIFICATION_CHALLENGE_TTL_SECONDS: z.coerce.number().int().min(30).max(900).default(120),
  VERIFICATION_PERMIT_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
  VERIFICATION_MAX_DISTANCE_METERS: z.coerce.number().min(20).max(2000).default(150),
  VERIFICATION_PIN_FALLBACK_MAX_DISTANCE_METERS: z.coerce.number().min(50).max(5000).default(1000),
  MODERATION_AUTO_HIDE_REPORTS_THRESHOLD: z.coerce.number().int().min(2).max(50).default(3),
  ML_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  ML_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(100).max(10_000).default(1200),
  RECOMMENDATIONS_DEFAULT_LIMIT: z.coerce.number().int().min(1).max(50).default(12),
  UPLOADS_CACHE_MAX_AGE_SECONDS: z.coerce.number().int().min(60).max(31_536_000).default(86_400),
  UPLOADS_DIR: z.string().default('apps/api/uploads'),
});

export type AppEnv = z.infer<typeof envSchema>;

export const parseEnvironment = (env: NodeJS.ProcessEnv): AppEnv => {
  const parsed = envSchema.safeParse(env);

  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration: ${issues.join('; ')}`);
  }

  return parsed.data;
};
