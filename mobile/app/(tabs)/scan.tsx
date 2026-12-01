import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useColorScheme, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton, Card, Field, Screen } from '../../src/components';
import { resolveTheme } from '../../src/theme';
import { useAppStore } from '../../src/store';
import { analyseMessage, ApiError, DetectionModelId } from '../../src/api';

type ScanMode = 'Message' | 'Screenshot' | 'URL';

const detectionOptions: { id: DetectionModelId; label: string }[] = [
  { id: 'rule_based', label: 'Rule-based demo' },
  { id: 'logistic_regression', label: 'Logistic Regression' },
  { id: 'random_forest', label: 'Random Forest' },
];

export default function ScanScreen() {
  const systemScheme = useColorScheme();
  const mode = useAppStore((state) => state.themeMode);
  const setLatestAnalysis = useAppStore((state) => state.setLatestAnalysis);
  const theme = resolveTheme(mode, systemScheme);
  const router = useRouter();
  const [scanMode, setScanMode] = useState<ScanMode>('Message');
  const [modelId, setModelId] = useState<DetectionModelId>('rule_based');
  const [content, setContent] = useState('');
  const [disclosureAccepted, setDisclosureAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const placeholders: Record<ScanMode, string> = {
    Message: 'Paste the suspicious message here...',
    Screenshot: 'Screenshot OCR is not available in Phase 1.',
    URL: 'https://example.com',
  };

  return (
    <Screen theme={theme}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', marginBottom: 14 }}>New scan</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
          {(['Message', 'Screenshot', 'URL'] as ScanMode[]).map((item) => (
            <AppButton
              key={item}
              theme={theme}
              title={item}
              secondary={scanMode !== item}
              onPress={() => {
                setScanMode(item);
                if (item === 'URL') setModelId('rule_based');
                setContent('');
                setDisclosureAccepted(false);
                setErrorMessage(null);
              }}
            />
          ))}
        </View>

        <Text style={{ color: theme.text, fontSize: 14, fontWeight: '700', marginBottom: 8 }}>
          Detection method
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          {detectionOptions.map((option) => (
            <AppButton
              key={option.id}
              theme={theme}
              title={option.label}
              secondary={modelId !== option.id}
              disabled={scanMode !== 'Message' && option.id !== 'rule_based'}
              onPress={() => setModelId(option.id)}
            />
          ))}
        </View>
        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 18, marginBottom: 16 }}>
          {scanMode === 'Message'
            ? modelId === 'rule_based'
              ? 'Rule-based demonstration only; this is not a trained AI model.'
              : 'Traditional ML trained on historical SMS data. Scores are uncalibrated and not probabilities of fraud.'
            : 'The ML classifiers are trained for SMS text; URL scans use the rule-based demonstration.'}
        </Text>

        {scanMode === 'Screenshot' ? (
          <Card theme={theme} style={{ marginBottom: 16 }}>
            <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 6 }}>Screenshot upload</Text>
            <Text style={{ color: theme.muted, lineHeight: 21 }}>
              Mock-only control: device image selection and OCR will be added in a later phase.
            </Text>
          </Card>
        ) : (
          <View style={{ marginBottom: 16 }}>
            <Field
              theme={theme}
              label={scanMode === 'URL' ? 'Suspicious URL' : 'Message text'}
              value={content}
              onChangeText={setContent}
              placeholder={placeholders[scanMode]}
              multiline={scanMode === 'Message'}
            />
          </View>
        )}

        {scanMode !== 'Screenshot' && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: disclosureAccepted }}
            onPress={() => setDisclosureAccepted((accepted) => !accepted)}
            style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16, gap: 10 }}
          >
            <Text style={{ color: theme.primary, fontSize: 20 }}>{disclosureAccepted ? '☑' : '☐'}</Text>
            <Text style={{ color: theme.muted, flex: 1, lineHeight: 20 }}>
              I understand this text will be sent to the configured backend for {modelId === 'rule_based' ? 'rule-based demonstration' : 'machine-learning'} analysis. It is not stored as scan history.
            </Text>
          </Pressable>
        )}

        {errorMessage && (
          <Card theme={theme} style={{ marginBottom: 12 }}>
            <Text accessibilityRole="alert" style={{ color: theme.danger, lineHeight: 20 }}>{errorMessage}</Text>
          </Card>
        )}

        <AppButton
          theme={theme}
          title={isSubmitting ? 'Analysing…' : scanMode === 'Screenshot' ? 'Screenshot scan unavailable' : 'Analyse text'}
          disabled={scanMode === 'Screenshot' || !content.trim() || !disclosureAccepted || isSubmitting}
          onPress={() => {
            setErrorMessage(null);
            setIsSubmitting(true);
            void analyseMessage(
              content,
              scanMode === 'URL' ? 'url' : 'message',
              modelId
            )
              .then((result) => {
                setLatestAnalysis(result);
                router.push('/results');
              })
              .catch((error: unknown) => {
                setErrorMessage(error instanceof ApiError
                  ? error.message
                  : 'Analysis failed. Please try again.');
              })
              .finally(() => setIsSubmitting(false));
          }}
        />
        {isSubmitting && (
          <ActivityIndicator accessibilityLabel="Analysis in progress" color={theme.primary} style={{ marginTop: 12 }} />
        )}
        <Text style={{ color: theme.muted, textAlign: 'center', fontSize: 12, marginTop: 12 }}>
          {modelId === 'rule_based'
            ? 'Rule-based demonstration only. Submitted text is processed by your configured backend and is not retained.'
            : 'Model predictions are experimental and based on historical SMS data. Submitted text is processed by your configured services and is not retained.'}
        </Text>
      </ScrollView>
    </Screen>
  );
}
