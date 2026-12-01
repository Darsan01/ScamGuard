export type WarningSign = {
  code: string;
  label: string;
  explanation: string;
};

export type AnalysisResult = {
  scanId: string;
  risk: 'Low' | 'Medium' | 'High' | 'Uncertain';
  warningSigns: WarningSign[];
  evidence: string[];
  recommendations: string[];
  analysedAt: string;
  detectionMethod: 'rule-based demonstration' | 'machine learning';
  modelPrediction?: ModelPrediction;
};

export type ScanContentType = 'message' | 'url';
export type DetectionModelId = 'rule_based' | 'logistic_regression' | 'random_forest';
export type ModelPrediction = {
  modelId: 'logistic_regression' | 'random_forest';
  predictedClass: 'ham' | 'smishing';
  modelVersion: string;
  smishingScore: number;
  scoreNote: string;
  explanation: {
    type: string;
    scope: string;
    description: string;
    features: Array<{
      term: string;
      contribution?: number;
      importance?: number;
    }>;
  };
  latencyMs: number;
};

export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
const apiBaseUrl = configuredApiUrl ? normalizeApiBaseUrl(configuredApiUrl) : null;

export async function analyseMessage(
  message: string,
  contentType: ScanContentType,
  modelId: DetectionModelId = 'rule_based'
): Promise<AnalysisResult> {
  if (!apiBaseUrl) {
    const message = configuredApiUrl
      ? 'Backend address is invalid. Use an HTTP(S) origin, optionally ending in /api/v1.'
      : 'Backend address is not configured. Set EXPO_PUBLIC_API_URL and restart Expo.';
    throw new ApiError(configuredApiUrl ? 'API_URL_INVALID' : 'API_NOT_CONFIGURED', message);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${apiBaseUrl}/scans/analyse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ message, contentType, modelId }),
      signal: controller.signal,
    });

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = readApiError(body);
      throw new ApiError(error.code, error.message);
    }

    return parseAnalysisResponse(body);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) {
      throw new ApiError('REQUEST_TIMEOUT', 'The backend did not respond within 20 seconds. Check its host binding, firewall, Wi-Fi network and API URL.');
    }
    throw new ApiError('NETWORK_ERROR', 'Could not reach the backend. Check the API address, network connection and backend CORS settings.');
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeApiBaseUrl(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (
      !['http:', 'https:'].includes(parsed.protocol)
      || parsed.username
      || parsed.password
      || parsed.search
      || parsed.hash
    ) {
      return null;
    }

    const path = parsed.pathname.replace(/\/+$/, '').replace(/(?:\/api\/v1)+$/i, '');
    parsed.pathname = `${path}/api/v1`;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function readApiError(body: unknown): { code: string; message: string } {
  if (isRecord(body) && isRecord(body.error)) {
    return {
      code: typeof body.error.code === 'string' ? body.error.code : 'API_ERROR',
      message: typeof body.error.message === 'string' ? body.error.message : 'The backend rejected the request.',
    };
  }
  return { code: 'API_ERROR', message: 'The backend returned an unexpected response.' };
}

function parseAnalysisResponse(body: unknown): AnalysisResult {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data)) {
    throw new ApiError('INVALID_RESPONSE', 'The backend response could not be understood.');
  }

  const data = body.data;
  if (
    typeof data.scanId !== 'string'
    || !isRisk(data.risk)
    || !Array.isArray(data.warningSigns)
    || !Array.isArray(data.evidence)
    || !Array.isArray(data.recommendations)
    || typeof data.analysedAt !== 'string'
    || !isDetectionMethod(data.detectionMethod)
  ) {
    throw new ApiError('INVALID_RESPONSE', 'The backend response did not contain a valid analysis.');
  }

  const modelPrediction = data.modelPrediction === undefined
    ? undefined
    : parseModelPrediction(data.modelPrediction);
  if (
    (data.modelPrediction !== undefined && !modelPrediction)
    || (data.detectionMethod === 'machine learning' && !modelPrediction)
    || (data.detectionMethod === 'rule-based demonstration' && modelPrediction)
  ) {
    throw new ApiError('INVALID_RESPONSE', 'The backend response contains inconsistent model data.');
  }

  const warningSigns = data.warningSigns.filter((item): item is WarningSign =>
    isRecord(item)
    && typeof item.code === 'string'
    && typeof item.label === 'string'
    && typeof item.explanation === 'string'
  );
  const evidence = data.evidence.filter((item): item is string => typeof item === 'string');
  const recommendations = data.recommendations.filter((item): item is string => typeof item === 'string');

  if (
    warningSigns.length !== data.warningSigns.length
    || evidence.length !== data.evidence.length
    || recommendations.length !== data.recommendations.length
  ) {
    throw new ApiError('INVALID_RESPONSE', 'The backend response contains invalid analysis fields.');
  }

  return {
    scanId: data.scanId,
    risk: data.risk,
    warningSigns,
    evidence,
    recommendations,
    analysedAt: data.analysedAt,
    detectionMethod: data.detectionMethod,
    ...(modelPrediction ? { modelPrediction } : {}),
  };
}

function parseModelPrediction(value: unknown): ModelPrediction | null {
  if (
    !isRecord(value)
    || (value.modelId !== 'logistic_regression' && value.modelId !== 'random_forest')
    || (value.predictedClass !== 'ham' && value.predictedClass !== 'smishing')
    || typeof value.modelVersion !== 'string'
    || typeof value.smishingScore !== 'number'
    || !Number.isFinite(value.smishingScore)
    || value.smishingScore < 0
    || value.smishingScore > 1
    || typeof value.scoreNote !== 'string'
    || typeof value.latencyMs !== 'number'
    || !Number.isFinite(value.latencyMs)
    || value.latencyMs < 0
    || !isRecord(value.explanation)
    || typeof value.explanation.type !== 'string'
    || typeof value.explanation.scope !== 'string'
    || typeof value.explanation.description !== 'string'
    || !Array.isArray(value.explanation.features)
  ) {
    return null;
  }

  const features: ModelPrediction['explanation']['features'] = [];
  for (const feature of value.explanation.features) {
    if (
      !isRecord(feature)
      || typeof feature.term !== 'string'
      || (feature.contribution !== undefined
        && (typeof feature.contribution !== 'number' || !Number.isFinite(feature.contribution)))
      || (feature.importance !== undefined
        && (typeof feature.importance !== 'number' || !Number.isFinite(feature.importance)))
    ) {
      return null;
    }
    features.push({
      term: feature.term,
      ...(typeof feature.contribution === 'number'
        ? { contribution: feature.contribution }
        : {}),
      ...(typeof feature.importance === 'number'
        ? { importance: feature.importance }
        : {}),
    });
  }

  return {
    modelId: value.modelId,
    predictedClass: value.predictedClass,
    modelVersion: value.modelVersion,
    smishingScore: value.smishingScore,
    scoreNote: value.scoreNote,
    latencyMs: value.latencyMs,
    explanation: {
      type: value.explanation.type,
      scope: value.explanation.scope,
      description: value.explanation.description,
      features,
    },
  };
}

function isDetectionMethod(value: unknown): value is AnalysisResult['detectionMethod'] {
  return value === 'rule-based demonstration' || value === 'machine learning';
}

function isRisk(value: unknown): value is AnalysisResult['risk'] {
  return value === 'Low' || value === 'Medium' || value === 'High' || value === 'Uncertain';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
