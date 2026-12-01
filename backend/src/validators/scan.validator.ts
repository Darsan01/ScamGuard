import { z } from 'zod';
import { parseHttpUrl } from '../utils/url';

export const analyseScanSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(5000, 'Message must be 5000 characters or fewer.'),
  contentType: z.enum(['message', 'url']).default('message'),
  modelId: z.enum(['rule_based', 'logistic_regression', 'random_forest']).default('rule_based'),
}).strict().superRefine((value, context) => {
  if (value.contentType === 'url' && value.modelId !== 'rule_based') {
    context.addIssue({
      code: 'custom',
      path: ['modelId'],
      message: 'Trained models are scoped to SMS text; use the rule-based detector for URL scans.',
    });
    return;
  }
  if (value.contentType !== 'url') return;

  if (!parseHttpUrl(value.message)) {
    context.addIssue({
      code: 'custom',
      path: ['message'],
      message: 'A valid HTTP or HTTPS URL is required for URL analysis.',
    });
  }
});

export type AnalyseScanInput = z.infer<typeof analyseScanSchema>;
