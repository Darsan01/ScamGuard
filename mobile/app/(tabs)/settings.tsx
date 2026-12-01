import React from 'react';
import { ScrollView, Text, useColorScheme, View } from 'react-native';
import { AppButton, Card, Screen } from '../../src/components';
import { resolveTheme, ThemeMode } from '../../src/theme';
import { useAppStore } from '../../src/store';

export default function SettingsScreen() {
  const systemScheme = useColorScheme();
  const mode = useAppStore((state) => state.themeMode);
  const setThemeMode = useAppStore((state) => state.setThemeMode);
  const theme = resolveTheme(mode, systemScheme);

  return (
    <Screen theme={theme}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', marginBottom: 14 }}>Settings</Text>
        <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 8 }}>Appearance</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
          {(['light', 'dark', 'system'] as ThemeMode[]).map((item) => (
            <AppButton
              key={item}
              theme={theme}
              title={item[0].toUpperCase() + item.slice(1)}
              secondary={mode !== item}
              onPress={() => setThemeMode(item)}
            />
          ))}
        </View>
        <Card theme={theme} style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 6 }}>Privacy</Text>
          <Text style={{ color: theme.muted, lineHeight: 21 }}>Message text is sent to the configured backend only after the scanner disclosure is accepted. Raw text is not retained by the backend; scan history is disabled until secure authentication is available.</Text>
        </Card>
        <Card theme={theme} style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 6 }}>AI limitation</Text>
          <Text style={{ color: theme.muted, lineHeight: 21 }}>The current detector uses demonstration rules, not trained machine learning or Agentic AI. Results may be incomplete or incorrect and do not replace professional security advice.</Text>
        </Card>
        <Card theme={theme} style={{ marginBottom: 12 }}>
          <Text style={{ color: theme.text, fontWeight: '800', marginBottom: 6 }}>About</Text>
          <Text style={{ color: theme.muted }}>ScamGuard AI — MSc dissertation prototype</Text>
          <Text style={{ color: theme.muted, marginTop: 4 }}>Version 0.2.0 • Phase 2 prototype</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}
