import { z } from 'zod';
import { isIP } from 'node:net';

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  ML_SERVICE_URL: z.string().url().default('http://127.0.0.1:8000'),
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  ENABLE_LAN_ACCESS: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  MONGODB_URI: z.string().trim().optional().transform((value) => value || undefined),
  CORS_ORIGINS: z.string().default(
    'http://localhost:8081,http://localhost:19006,http://127.0.0.1:8081'
  ),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(86400000).default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(10000).default(60),
  MAX_REQUEST_BYTES: z.string().regex(/^\d+(b|kb|mb)?$/i).default('16kb'),
});

export type AppConfig = {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  mlServiceUrl: string;
  host: string;
  enableLanAccess: boolean;
  mongodbUri?: string;
  corsOrigins: string[];
  rateLimitWindowMs: number;
  rateLimitMax: number;
  maxRequestBytes: string;
};

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = environmentSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new Error(`Invalid backend environment configuration: ${JSON.stringify(fields)}`);
  }

  const value = parsed.data;
  if (value.NODE_ENV === 'production' && !value.MONGODB_URI) {
    throw new Error('MONGODB_URI is required in production.');
  }
  const isLoopbackHost = ['127.0.0.1', '::1', 'localhost'].includes(value.HOST);
  if (!isLoopbackHost && !value.ENABLE_LAN_ACCESS) {
    throw new Error('Non-loopback HOST requires ENABLE_LAN_ACCESS=true.');
  }
  if (value.ENABLE_LAN_ACCESS && value.NODE_ENV !== 'development') {
    throw new Error('ENABLE_LAN_ACCESS is only allowed in development.');
  }
  if (
    value.ENABLE_LAN_ACCESS
    && value.HOST !== '0.0.0.0'
    && !isPrivateIpv4Address(value.HOST)
  ) {
    throw new Error('LAN HOST must be a private IPv4 address or 0.0.0.0.');
  }
  const mlServiceUrl = new URL(value.ML_SERVICE_URL);
  if (
    !['http:', 'https:'].includes(mlServiceUrl.protocol)
    || mlServiceUrl.username
    || mlServiceUrl.password
    || mlServiceUrl.search
    || mlServiceUrl.hash
  ) {
    throw new Error('ML_SERVICE_URL must be an HTTP(S) service URL without credentials or query parameters.');
  }

  return {
    nodeEnv: value.NODE_ENV,
    port: value.PORT,
    mlServiceUrl: mlServiceUrl.toString().replace(/\/+$/, ''),
    host: value.HOST,
    enableLanAccess: value.ENABLE_LAN_ACCESS,
    mongodbUri: value.MONGODB_URI,
    corsOrigins: value.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
    rateLimitWindowMs: value.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: value.RATE_LIMIT_MAX,
    maxRequestBytes: value.MAX_REQUEST_BYTES,
  };
}

function isPrivateIpv4Address(host: string): boolean {
  if (isIP(host) !== 4) return false;
  const [first = 0, second = 0] = host.split('.').map(Number);
  return first === 10
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
}
