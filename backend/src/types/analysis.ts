export type RiskClassification = 'Low' | 'Medium' | 'High' | 'Uncertain';
export type ContentType = 'message' | 'url';
export type DetectionModelId = 'rule_based' | 'logistic_regression' | 'random_forest';
export type ModelClass = 'ham' | 'smishing';

export type WarningSign = {
  code: string;
  label: string;
  explanation: string;
};

export type ModelExplanationFeature = {
  term: string;
  contribution?: number;
  importance?: number;
};

export type ModelExplanation = {
  type: string;
  scope: string;
  description: string;
  features: ModelExplanationFeature[];
};

export type ModelPrediction = {
  modelId: Exclude<DetectionModelId, 'rule_based'>;
  predictedClass: ModelClass;
  modelVersion: string;
  smishingScore: number;
  scoreNote: string;
  explanation: ModelExplanation;
  latencyMs: number;
};

export type AnalysisResult = {
  scanId: string;
  risk: RiskClassification;
  warningSigns: WarningSign[];
  evidence: string[];
  recommendations: string[];
  analysedAt: string;
  detectionMethod: 'rule-based demonstration' | 'machine learning';
  modelPrediction?: ModelPrediction;
};

export type ScanMetadata = AnalysisResult & {
  contentType: ContentType;
};
