import { describe, expect, it } from 'vitest';
import type { DetectionInput } from '../src/services/detection.service';
import { MlDetectionService } from '../src/services/ml-detection.service';

const input: DetectionInput = {
  message: 'Please verify your account immediately.',
  contentType: 'message',
  modelId: 'logistic_regression',
};

const predictionBody = {
  predicted_class: 'smishing',
  model_id: 'logistic_regression',
  model_version: '1.0.0',
  smishing_score: 0.81,
  score_note: 'Uncalibrated model score; not a probability of fraud.',
  explanation: {
    type: 'local_linear_contributions',
    scope: 'This message',
    description: 'Signed feature contributions.',
    features: [{ term: 'verify', contribution: 0.23 }],
  },
  latency_ms: 1.5,
  limitations: ['Historical SMS training data.'],
};

describe('ML detection service client', () => {
  it('forwards a selected model and maps its real prediction', async () => {
    const fetcher: typeof fetch = async (url, init) => {
      expect(String(url)).toBe('http://127.0.0.1:8000/predict');
      expect(JSON.parse(String(init?.body))).toEqual({
        message: input.message,
        model_id: input.modelId,
      });
      return new Response(JSON.stringify(predictionBody), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const result = await new MlDetectionService(undefined, fetcher).analyse(input);

    expect(result.detectionMethod).toBe('machine learning');
    expect(result.modelPrediction).toMatchObject({
      modelId: 'logistic_regression',
      predictedClass: 'smishing',
      smishingScore: 0.81,
    });
    expect(result.risk).toBe('Uncertain');
    expect(result.warningSigns).toEqual([]);
  });

  it('returns an explicit unavailable error without substituting rule-based output', async () => {
    const fetcher: typeof fetch = async () => new Response(
      JSON.stringify({ detail: { code: 'MODEL_UNAVAILABLE' } }),
      { status: 503, headers: { 'Content-Type': 'application/json' } },
    );

    await expect(new MlDetectionService(undefined, fetcher).analyse(input))
      .rejects.toMatchObject({
        statusCode: 503,
        code: 'ML_MODEL_UNAVAILABLE',
      });
  });

  it('rejects malformed service responses', async () => {
    const fetcher: typeof fetch = async () => new Response(
      JSON.stringify({ predicted_class: 'unknown' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );

    await expect(new MlDetectionService(undefined, fetcher).analyse(input))
      .rejects.toMatchObject({
        statusCode: 502,
        code: 'ML_SERVICE_INVALID_RESPONSE',
      });
  });
});
