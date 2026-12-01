import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { InMemoryScanRepository } from '../src/services/scan.repository';

describe('ScamGuard API', () => {
  let repository: InMemoryScanRepository;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    repository = new InMemoryScanRepository();
    app = createApp({
      nodeEnv: 'test',
      corsOrigins: ['http://localhost:8081', 'http://192.168.0.135:8081'],
      rateLimitWindowMs: 60_000,
      rateLimitMax: 60,
      maxRequestBytes: '16kb',
      repository,
    });
  });

  it('returns a consistent successful health response', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { status: 'ok', service: 'scamguard-backend' },
    });
    expect(response.body.requestId).toBeTruthy();
  });

  it('returns application status and relative documentation URL at the root', async () => {
    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      applicationName: 'ScamGuard AI',
      apiStatus: 'operational',
      documentationUrl: '/api-docs',
    });
  });

  it('analyses a valid message and stores only result metadata', async () => {
    const message = 'Your parcel has an unpaid fee. Pay now at http://192.0.2.4/claim.';
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      risk: 'High',
      detectionMethod: 'rule-based demonstration',
    });
    expect(response.body.data.warningSigns.map((item: { code: string }) => item.code))
      .toEqual(expect.arrayContaining(['urgent-payment', 'suspicious-url']));
    expect(response.body.data.scanId).toBeTruthy();

    const saved = await repository.findById(response.body.data.scanId);
    expect(saved).toBeTruthy();
    expect(saved).not.toHaveProperty('message');
    expect(JSON.stringify(saved)).not.toContain(message);
  });

  it('rejects empty message text', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: '   ' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR' },
    });
  });

  it('rejects messages above the character limit', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: 'x'.repeat(5001) });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects request bodies above the configured byte limit', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: 'x'.repeat(17_000) });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('REQUEST_TOO_LARGE');
  });

  it('rejects invalid request shapes and fields', async () => {
    const invalidType = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: 42 });
    const unknownField = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: 'Hello', extra: 'unexpected' });

    expect(invalidType.status).toBe(400);
    expect(invalidType.body.error.code).toBe('VALIDATION_ERROR');
    expect(unknownField.status).toBe(400);
  });

  it('rejects non-HTTP schemes for URL scans without opening URLs', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: 'javascript:alert(1)', contentType: 'url' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('accepts and analyses a valid URL without fetching it', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: 'http://192.0.2.10/verify', contentType: 'url' });

    expect(response.status).toBe(200);
    expect(response.body.data.risk).toBe('Medium');
    expect(response.body.data.warningSigns.map((item: { code: string }) => item.code))
      .toContain('suspicious-url');
  });

  it('rejects trained SMS models for URL-only scans', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({
        message: 'https://example.com',
        contentType: 'url',
        modelId: 'logistic_regression',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('classifies a benign example as low risk without claiming it is safe', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .send({ message: 'Had a lovely walk. See you tomorrow.' });

    expect(response.status).toBe(200);
    expect(response.body.data.risk).toBe('Low');
    expect(response.body.data.warningSigns).toEqual([]);
    expect(response.body.data.recommendations[0]).toContain('does not prove the message is safe');
  });

  it('uses the standard error shape for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/v1/scans/analyse')
      .set('Content-Type', 'application/json')
      .send('{"message":');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'INVALID_JSON' },
    });
    expect(response.body.requestId).toBeTruthy();
    expect(response.body.error).not.toHaveProperty('stack');
  });

  it('provides awareness and OpenAPI documentation', async () => {
    const awareness = await request(app).get('/api/v1/awareness');
    const docs = await request(app).get('/api-docs/');

    expect(awareness.status).toBe(200);
    expect(awareness.body.data.items.length).toBeGreaterThan(0);
    expect(docs.status).toBe(200);
    expect(docs.text).toContain('swagger');
  });

  it('applies the configured CORS allowlist and Helmet headers', async () => {
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:8081');
    const lanAllowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://192.168.0.135:8081');
    const denied = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted.example');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    expect(allowed.headers['x-content-type-options']).toBe('nosniff');
    expect(lanAllowed.headers['access-control-allow-origin']).toBe('http://192.168.0.135:8081');
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('CORS_ORIGIN_DENIED');
  });

  it('keeps scan history routes disabled without authentication', async () => {
    const responses = await Promise.all([
      request(app).get('/api/v1/scans'),
      request(app).get('/api/v1/scans/example-id'),
      request(app).delete('/api/v1/scans'),
      request(app).delete('/api/v1/scans/example-id'),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(501);
      expect(response.body.error.code).toBe('HISTORY_AUTH_REQUIRED');
    }
  });
});
