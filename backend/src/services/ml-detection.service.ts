import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AppError } from '../middleware/app-error';
import { AnalysisResult, ModelPrediction } from '../types/analysis';
import type { DetectionInput } from './detection.service';

const mlPredictionSchema = z.object({
  predicted_class: z.enum(['ham', 'smishing']),
  model_id: z.enum(['logistic_regression', 'random_forest']),
  model_version: z.string().min(1),
  smishing_score: z.number().min(0).max(1),
  score_note: z.string().min(1),
  explanation: z.object({
    type: z.string().min(1),
    scope: z.string().min(1),
    description: z.string().min(1),
    features: z.array(z.object({
      term: z.string(),
      contribution: z.number().optional(),
      importance: z.number().optional(),
    }).strict()),
  }).strict(),
  latency_ms: z.number().nonnegative(),
  limitations: z.array(z.string()),
}).strict();

export class MlDetectionService {
  private readonly predictUrl: string;

  constructor(
    serviceUrl = 'http://127.0.0.1:8000',
    private readonly fetcher: typeof fetch = fetch,
  ) {
    this.predictUrl = new URL('/predict', `${serviceUrl.replace(/\/+$/, '')}/`).toString();
  }

  async analyse(input: DetectionInput): Promise<AnalysisResult> {
    if (input.modelId === 'rule_based') {
      throw new AppError(400, 'INVALID_MODEL_SELECTION', 'A trained model must be selected.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await this.fetcher(this.predictUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ message: input.message, model_id: input.modelId }),
        signal: controller.signal,
      });

      if (response.status === 503) {
        throw new AppError(
          503,
          'ML_MODEL_UNAVAILABLE',
          'The selected trained model is not currently available.',
        );
      }
      if (!response.ok) {
        throw new AppError(
          502,
          'ML_SERVICE_ERROR',
          'The machine-learning service could not complete this prediction.',
        );
      }

      const body: unknown = await response.json().catch(() => null);
      const parsed = mlPredictionSchema.safeParse(body);
      if (!parsed.success || parsed.data.model_id !== input.modelId) {
        throw new AppError(
          502,
          'ML_SERVICE_INVALID_RESPONSE',
          'The machine-learning service returned an invalid prediction.',
        );
      }
      return this.toAnalysisResult(parsed.data);
    } catch (error: unknown) {
      if (error instanceof AppError) throw error;
      if (controller.signal.aborted) {
        throw new AppError(
          503,
          'ML_SERVICE_TIMEOUT',
          'The machine-learning service did not respond in time.',
        );
      }
      if (error instanceof Error) {
        throw new AppError(
          503,
          'ML_SERVICE_UNAVAILABLE',
          'The machine-learning service could not be reached.',
        );
      }
      throw new AppError(
        503,
        'ML_SERVICE_UNAVAILABLE',
        'The machine-learning service could not be reached.',
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private toAnalysisResult(
    prediction: z.infer<typeof mlPredictionSchema>,
  ): AnalysisResult {
    const modelPrediction: ModelPrediction = {
      modelId: prediction.model_id,
      predictedClass: prediction.predicted_class,
      modelVersion: prediction.model_version,
      smishingScore: prediction.smishing_score,
      scoreNote: prediction.score_note,
      explanation: prediction.explanation,
      latencyMs: prediction.latency_ms,
    };
    const recommendations = prediction.predicted_class === 'smishing'
      ? [
        'Treat this model result as a warning, not proof. Verify the sender through an independently sourced official channel.',
        'Do not open links or share passwords, one-time codes, or payment details from an unsolicited message.',
      ]
      : [
        'The model predicted HAM, but this does not prove the message is safe.',
        'Verify unexpected requests independently and do not share passwords or one-time codes.',
      ];

    return {
      scanId: randomUUID(),
      risk: 'Uncertain',
      warningSigns: [],
      evidence: [],
      recommendations,
      analysedAt: new Date().toISOString(),
      detectionMethod: 'machine learning',
      modelPrediction,
    };
  }
}
