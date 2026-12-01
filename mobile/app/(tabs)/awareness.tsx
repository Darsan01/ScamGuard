import React from 'react';
import { Linking, ScrollView, Text, useColorScheme } from 'react-native';
import { Card, Screen } from '../../src/components';
import { resolveTheme } from '../../src/theme';
import { useAppStore } from '../../src/store';

export default function AwarenessScreen() {
  const systemScheme = useColorScheme();
  const mode = useAppStore((state) => state.themeMode);
  const theme = resolveTheme(mode, systemScheme);

  const openOfficialSource = (url: string) => Linking.openURL(url);

  return (
    <Screen theme={theme}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', marginBottom: 14 }}>Scam awareness</Text>
        {[
          ['Unexpected payment requests', 'Verify any request through an independently sourced official contact method.'],
          ['Delivery or account alerts', 'Do not use links in unsolicited messages. Open the official website yourself.'],
          ['Urgency and secrecy', 'Scammers create pressure. Pause and involve a trusted person before acting.'],
        ].map(([title, body]) => (
          <Card key={title} theme={theme} style={{ marginBottom: 10 }}>
            <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 6 }}>{title}</Text>
            <Text style={{ color: theme.muted, lineHeight: 21 }}>{body}</Text>
          </Card>
        ))}
        <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800', marginTop: 10, marginBottom: 10 }}>Report and verify</Text>
        <Card theme={theme} style={{ marginBottom: 10 }}>
          <Text
            accessibilityRole="link"
            onPress={() => openOfficialSource('https://www.ncsc.gov.uk/report-suspicious-emails')}
            style={{ color: theme.primary, fontWeight: '700', marginBottom: 12 }}
          >
            NCSC — Report suspicious emails
          </Text>
          <Text
            accessibilityRole="link"
            onPress={() => openOfficialSource('https://www.gov.uk/report-scam')}
            style={{ color: theme.primary, fontWeight: '700' }}
          >
            GOV.UK — Report a scam
          </Text>
        </Card>
        <Text style={{ color: theme.muted, fontSize: 12 }}>Source links checked for this phase: 1 December 2026.</Text>
      </ScrollView>
    </Screen>
  );
}
