import { randomUUID } from 'node:crypto';
import {
  AnalysisResult,
  ContentType,
  DetectionModelId,
  WarningSign,
} from '../types/analysis';
import { MlDetectionService } from './ml-detection.service';
import { parseHttpUrl } from '../utils/url';

export type DetectionInput = {
  message: string;
  contentType: ContentType;
  modelId: DetectionModelId;
};

export interface DetectionService {
  analyse(input: DetectionInput): Promise<AnalysisResult>;
}

type Rule = {
  code: string;
  label: string;
  explanation: string;
  weight: number;
  matches: (text: string) => boolean;
};

const rules: Rule[] = [
  {
    code: 'urgent-payment',
    label: 'Urgent payment request',
    explanation: 'The text appears to pressure the recipient to make a payment quickly.',
    weight: 2,
    matches: (text) => /\b(pay(?:ment)?|transfer|send money|fee|fine|overdue)\b.{0,80}\b(now|immediately|urgent|today|within \d+ hours?)\b|\b(urgent|immediately|today)\b.{0,80}\b(pay(?:ment)?|transfer|fee|fine)\b/i.test(text),
  },
  {
    code: 'credential-request',
    label: 'Password or one-time code request',
    explanation: 'The text appears to request a password, passcode or one-time verification code.',
    weight: 3,
    matches: (text) => /\b(password|passcode|one[- ]time (?:password|code)|otp|verification code|security code)\b/i.test(text),
  },
  {
    code: 'suspicious-url',
    label: 'Potentially suspicious URL',
    explanation: 'A URL has characteristics that warrant independent verification; it was not opened or contacted.',
    weight: 2,
    matches: (text) => findUrls(text).some(isSuspiciousUrl),
  },
  {
    code: 'impersonation',
    label: 'Possible organisation impersonation',
    explanation: 'The text invokes an organisation or authority while asking the recipient to take an account or payment action.',
    weight: 1,
    matches: (text) => /\b(hmrc|royal mail|dvla|your bank|bank of|police|government|tax office|delivery service)\b/i.test(text)
      && /\b(verify|confirm|account|payment|pay|suspended|blocked|delivery)\b/i.test(text),
  },
  {
    code: 'prize-claim',
    label: 'Unexpected prize or reward claim',
    explanation: 'The text appears to claim an unexpected prize, reward or giveaway.',
    weight: 1,
    matches: (text) => /\b(you(?:'ve| have) won|winner|prize|reward|giveaway|claim your (?:gift|reward|prize))\b/i.test(text),
  },
  {
    code: 'sensitive-information',
    label: 'Sensitive information request',
    explanation: 'The text appears to request financial, identity or other sensitive personal information.',
    weight: 2,
    matches: (text) => /\b(bank details|card number|security number|cvv|national insurance|social security|date of birth|passport number|personal information|personal details)\b/i.test(text),
  },
];

function findUrls(text: string): string[] {
  return text.match(/\b(?:https?:\/\/|www\.)[^\s<>"']{1,2048}/gi) ?? [];
}

function isSuspiciousUrl(value: string): boolean {
  const parsed = parseHttpUrl(value);
  if (!parsed) return true;
  const hostname = parsed.hostname.toLowerCase();
  const isIpAddress = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname);
  const hasUserInfo = parsed.username.length > 0 || parsed.password.length > 0;
  const usesUnencryptedHttp = parsed.protocol === 'http:';
  const punycodeHostname = hostname.startsWith('xn--') || hostname.includes('.xn--');
  const knownShortener = /(^|\.)?(bit\.ly|tinyurl\.com|t\.co|rb\.gy|is\.gd)$/i.test(hostname);
  return isIpAddress || hasUserInfo || usesUnencryptedHttp || punycodeHostname || knownShortener;
}

function riskFromWeight(weight: number): AnalysisResult['risk'] {
  if (weight >= 4) return 'High';
  if (weight >= 2) return 'Medium';
  return 'Low';
}

export class RuleBasedDetectionService implements DetectionService {
  async analyse(input: DetectionInput): Promise<AnalysisResult> {
    const matched = rules.filter((rule) => rule.matches(input.message));
    const warningSigns: WarningSign[] = matched.map(({ code, label, explanation }) => ({
      code,
      label,
      explanation,
    }));
    const totalWeight = matched.reduce((sum, rule) => sum + rule.weight, 0);

    return {
      scanId: randomUUID(),
      risk: riskFromWeight(totalWeight),
      warningSigns,
      evidence: warningSigns.map((warning) => warning.explanation),
      recommendations: warningSigns.length > 0
        ? [
          'Do not use links or contact details in the message; verify independently using an official source.',
          'Never share passwords, one-time codes or payment details in response to an unsolicited message.',
          'Pause before paying or sharing information and ask a trusted person if unsure.',
        ]
        : [
          'No listed rule-based indicators were detected, but this does not prove the message is safe.',
          'Verify unexpected requests independently and do not share passwords or one-time codes.',
        ],
      analysedAt: new Date().toISOString(),
      detectionMethod: 'rule-based demonstration',
    };
  }
}

export class ModelSelectionDetectionService implements DetectionService {
  constructor(
    private readonly ruleBased: RuleBasedDetectionService,
    private readonly machineLearning: MlDetectionService,
  ) {}

  analyse(input: DetectionInput): Promise<AnalysisResult> {
    if (input.modelId === 'rule_based') {
      return this.ruleBased.analyse(input);
    }
    return this.machineLearning.analyse(input);
  }
}
