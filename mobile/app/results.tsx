import React from 'react';
import { ScrollView, Text, useColorScheme } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton, Card, Screen } from '../src/components';
import { resolveTheme } from '../src/theme';
import { useAppStore } from '../src/store';

export default function ResultsScreen() {
  const systemScheme = useColorScheme();
  const mode = useAppStore((state) => state.themeMode);
  const result = useAppStore((state) => state.latestAnalysis);
  const theme = resolveTheme(mode, systemScheme);
  const router = useRouter();

  if (!result) {
    return (
      <Screen theme={theme}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', marginBottom: 10 }}>No analysis to show</Text>
        <Text style={{ color: theme.muted, lineHeight: 21, marginBottom: 16 }}>
          Start a scan to receive a backend analysis. Scan history is not available until secure sign-in is implemented.
        </Text>
        <AppButton theme={theme} title="Go to scanner" onPress={() => router.replace('/(tabs)/scan')} />
      </Screen>
    );
  }

  const riskColor = result.risk === 'High'
    ? theme.danger
    : result.risk === 'Medium'
      ? theme.warning
      : result.risk === 'Low'
        ? theme.primary
        : theme.muted;

  return (
    <Screen theme={theme}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>
          {result.modelPrediction
            ? `MACHINE LEARNING • ${result.modelPrediction.modelId === 'logistic_regression' ? 'LOGISTIC REGRESSION' : 'RANDOM FOREST'}`
            : 'BACKEND ANALYSIS • RULE-BASED DEMONSTRATION'}
        </Text>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', marginBottom: 14 }}>Analysis overview</Text>
        {result.modelPrediction ? (
          <Card theme={theme} style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.muted, marginBottom: 4 }}>Trained model prediction</Text>
            <Text style={{
              color: result.modelPrediction.predictedClass === 'smishing' ? theme.danger : theme.primary,
              fontSize: 26,
              fontWeight: '900',
            }}>
              {result.modelPrediction.predictedClass.toUpperCase()}
            </Text>
            <Text style={{ color: theme.muted, marginTop: 6, lineHeight: 20 }}>
              Uncalibrated SMISHING model score: {result.modelPrediction.smishingScore.toFixed(4)}
              {'\n'}{result.modelPrediction.scoreNote}
            </Text>
          </Card>
        ) : (
          <Card theme={theme} style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.muted, marginBottom: 4 }}>Risk classification</Text>
            <Text style={{ color: riskColor, fontSize: 26, fontWeight: '900' }}>{result.risk}</Text>
          </Card>
        )}
        <Card theme={theme} style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 8 }}>Warning signs</Text>
          {result.warningSigns.length > 0
            ? result.warningSigns.map((item) => (
              <Text key={item.code} style={{ color: theme.muted, lineHeight: 21, marginBottom: 8 }}>
                • {item.label}: {item.explanation}
              </Text>
            ))
            : <Text style={{ color: theme.muted }}>
              {result.modelPrediction
                ? 'This ML result does not generate separate rule-based warning signs.'
                : 'No configured rule-based indicators were detected.'}
            </Text>}
        </Card>
        {result.modelPrediction ? (
          <Card theme={theme} style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 8 }}>
              Model explanation ({result.modelPrediction.explanation.scope})
            </Text>
            <Text style={{ color: theme.muted, lineHeight: 20, marginBottom: 8 }}>
              {result.modelPrediction.explanation.description}
            </Text>
            {result.modelPrediction.explanation.features.length > 0
              ? result.modelPrediction.explanation.features.map((feature, index) => (
                <Text key={`${feature.term}-${index}`} style={{ color: theme.muted, lineHeight: 21, marginBottom: 6 }}>
                  • {feature.term}
                  {typeof feature.contribution === 'number'
                    ? ` — contribution ${feature.contribution.toFixed(4)}`
                    : typeof feature.importance === 'number'
                      ? ` — global importance ${feature.importance.toFixed(4)}`
                      : ''}
                </Text>
              ))
              : <Text style={{ color: theme.muted }}>No feature explanation was available for this message.</Text>}
          </Card>
        ) : (
          <Card theme={theme} style={{ marginBottom: 12 }}>
            <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 8 }}>Evidence</Text>
            {result.evidence.length > 0
              ? result.evidence.map((item, index) => (
                <Text key={`${index}-${item}`} style={{ color: theme.muted, lineHeight: 21, marginBottom: 6 }}>• {item}</Text>
              ))
              : <Text style={{ color: theme.muted }}>No indicator evidence was produced by the demonstration rules.</Text>}
          </Card>
        )}
        <Card theme={theme} style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 8 }}>Recommended safety actions</Text>
          {result.recommendations.map((item, index) => (
            <Text key={`${index}-${item}`} style={{ color: theme.muted, lineHeight: 21, marginBottom: 6 }}>• {item}</Text>
          ))}
        </Card>
        <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 19, marginBottom: 14 }}>
          Analysed: {new Date(result.analysedAt).toLocaleString()} • ID: {result.scanId}
          {'\n'}Detection method: {result.detectionMethod}
          {result.modelPrediction
            ? ` • Model version ${result.modelPrediction.modelVersion} • ${result.modelPrediction.latencyMs.toFixed(2)} ms`
            : '. A low-risk result does not prove a message is safe.'}
        </Text>
        <AppButton theme={theme} title="Back to scan" onPress={() => router.replace('/(tabs)/scan')} />
      </ScrollView>
    </Screen>
  );
}
