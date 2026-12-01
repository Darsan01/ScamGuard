import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env';

describe('backend environment configuration', () => {
  it('uses safe local defaults and the required development port', () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      CORS_ORIGINS: 'http://localhost:8081, http://127.0.0.1:8081',
    });

    expect(config.port).toBe(5000);
    expect(config.mlServiceUrl).toBe('http://127.0.0.1:8000');
    expect(config.host).toBe('127.0.0.1');
    expect(config.corsOrigins).toEqual([
      'http://localhost:8081',
      'http://127.0.0.1:8081',
    ]);
  });

  it('requires MongoDB rather than falling back to memory in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' }))
      .toThrow('MONGODB_URI is required in production.');
  });

  it('requires explicit development opt-in before binding beyond loopback', () => {
    expect(() => loadConfig({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
    })).toThrow('Non-loopback HOST requires ENABLE_LAN_ACCESS=true.');

    const lanConfig = loadConfig({
      NODE_ENV: 'development',
      HOST: '192.168.0.135',
      ENABLE_LAN_ACCESS: 'true',
    });
    expect(lanConfig.host).toBe('192.168.0.135');
    expect(lanConfig.enableLanAccess).toBe(true);

    const wildcardConfig = loadConfig({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      ENABLE_LAN_ACCESS: 'true',
    });
    expect(wildcardConfig.host).toBe('0.0.0.0');
  });

  it('does not allow LAN access mode outside development', () => {
    expect(() => loadConfig({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/scamguard',
      HOST: '0.0.0.0',
      ENABLE_LAN_ACCESS: 'true',
    })).toThrow('ENABLE_LAN_ACCESS is only allowed in development.');
  });

  it('rejects a public address for development LAN binding', () => {
    expect(() => loadConfig({
      NODE_ENV: 'development',
      HOST: '8.8.8.8',
      ENABLE_LAN_ACCESS: 'true',
    })).toThrow('LAN HOST must be a private IPv4 address or 0.0.0.0.');
  });

  it('rejects an invalid or credential-bearing ML service URL', () => {
    expect(() => loadConfig({
      NODE_ENV: 'development',
      ML_SERVICE_URL: 'javascript:alert(1)',
    })).toThrow();
    expect(() => loadConfig({
      NODE_ENV: 'development',
      ML_SERVICE_URL: 'http://user:password@127.0.0.1:8000',
    })).toThrow('ML_SERVICE_URL must be an HTTP(S) service URL without credentials or query parameters.');
  });
});
