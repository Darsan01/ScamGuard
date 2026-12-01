import React from 'react';
import { Text, useColorScheme } from 'react-native';
import { Card, Screen } from '../../src/components';
import { resolveTheme } from '../../src/theme';
import { useAppStore } from '../../src/store';

export default function HistoryScreen() {
  const systemScheme = useColorScheme();
  const mode = useAppStore((state) => state.themeMode);
  const theme = resolveTheme(mode, systemScheme);

  return (
    <Screen theme={theme}>
      <Text style={{ color: theme.text, fontSize: 24, fontWeight: '800', marginBottom: 14 }}>Scan history</Text>
      <Card theme={theme}>
        <Text style={{ color: theme.text, fontWeight: '700', marginBottom: 6 }}>History is currently unavailable</Text>
        <Text style={{ color: theme.muted, lineHeight: 21 }}>
          History endpoints are disabled until secure authentication and per-user ownership checks are implemented. The backend does not retain submitted message text.
        </Text>
      </Card>
    </Screen>
  );
}
