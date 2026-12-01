import { Model, Schema, model, models } from 'mongoose';
import {
  ModelExplanation,
  ModelExplanationFeature,
  ModelPrediction,
  RiskClassification,
  ScanMetadata,
  WarningSign,
} from '../types/analysis';

const warningSignSchema = new Schema<WarningSign>(
  {
    code: { type: String, required: true },
    label: { type: String, required: true },
    explanation: { type: String, required: true },
  },
  { _id: false, strict: 'throw' }
);

const modelExplanationFeatureSchema = new Schema<ModelExplanationFeature>(
  {
    term: { type: String, required: true },
    contribution: { type: Number },
    importance: { type: Number },
  },
  { _id: false, strict: 'throw' }
);

const modelExplanationSchema = new Schema<ModelExplanation>(
  {
    type: { type: String, required: true },
    scope: { type: String, required: true },
    description: { type: String, required: true },
    features: { type: [modelExplanationFeatureSchema], required: true },
  },
  { _id: false, strict: 'throw' }
);

const modelPredictionSchema = new Schema<ModelPrediction>(
  {
    modelId: { type: String, enum: ['logistic_regression', 'random_forest'], required: true },
    predictedClass: { type: String, enum: ['ham', 'smishing'], required: true },
    modelVersion: { type: String, required: true },
    smishingScore: { type: Number, min: 0, max: 1, required: true },
    scoreNote: { type: String, required: true },
    explanation: { type: modelExplanationSchema, required: true },
    latencyMs: { type: Number, min: 0, required: true },
  },
  { _id: false, strict: 'throw' }
);

const scanAnalysisSchema = new Schema<ScanMetadata>(
  {
    scanId: { type: String, required: true, unique: true, immutable: true },
    contentType: { type: String, enum: ['message', 'url'], required: true },
    risk: { type: String, enum: ['Low', 'Medium', 'High', 'Uncertain'] satisfies RiskClassification[], required: true },
    warningSigns: { type: [warningSignSchema], required: true },
    evidence: { type: [String], required: true },
    recommendations: { type: [String], required: true },
    analysedAt: { type: String, required: true },
    detectionMethod: {
      type: String,
      enum: ['rule-based demonstration', 'machine learning'],
      required: true,
    },
    modelPrediction: { type: modelPredictionSchema },
  },
  {
    timestamps: true,
    strict: 'throw',
    versionKey: false,
  }
);

const existingScanAnalysisModel = models.ScanAnalysis as Model<ScanMetadata> | undefined;

export const ScanAnalysisModel: Model<ScanMetadata> = existingScanAnalysisModel
  ?? model<ScanMetadata>('ScanAnalysis', scanAnalysisSchema);
