import React from 'react';
import { ScrollView, Text, useColorScheme } from 'react-native';
import { useRouter } from 'expo-router';
import { AppButton, Card, Screen } from '../../src/components';
import { resolveTheme } from '../../src/theme';
import { useAppStore } from '../../src/store';

export default function HomeScreen() {
  const systemScheme = useColorScheme();
  const mode = useAppStore((state) => state.themeMode);
  const theme = resolveTheme(mode, systemScheme);
  const router = useRouter();

  return (
    <Screen theme={theme}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        <Text style={{ color: theme.muted, marginTop: 8, fontSize: 14 }}>Good day</Text>
        <Text style={{ color: theme.text, fontSize: 28, fontWeight: '800', marginBottom: 18 }}>ScamGuard AI</Text>
        <Card theme={theme} style={{ marginBottom: 16 }}>
          <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800', marginBottom: 8 }}>Check something suspicious</Text>
          <Text style={{ color: theme.muted, lineHeight: 21, marginBottom: 16 }}>
            Analyse message text or a URL using the backend's rule-based demonstration service. Screenshot OCR and AI features are not enabled.
          </Text>
          <AppButton theme={theme} title="Start quick scan" onPress={() => router.push('/(tabs)/scan')} />
        </Card>

        <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800', marginBottom: 10 }}>Recent activity</Text>
        <Card theme={theme}>
          <Text style={{ color: theme.muted, lineHeight: 21 }}>
            Scan history is disabled until secure sign-in and ownership controls are available. Results are shown only immediately after analysis.
          </Text>
        </Card>

        <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800', marginTop: 16, marginBottom: 10 }}>Awareness tip</Text>
        <Card theme={theme}>
          <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 6 }}>Pause before you act</Text>
          <Text style={{ color: theme.muted, lineHeight: 21 }}>Urgency, secrecy and unexpected payment requests are common scam warning signs.</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}
