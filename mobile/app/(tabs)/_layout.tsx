import React from 'react';
import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';
import { resolveTheme } from '../../src/theme';
import { useAppStore } from '../../src/store';

export default function TabsLayout() {
  const systemScheme = useColorScheme();
  const mode = useAppStore((state) => state.themeMode);
  const theme = resolveTheme(mode, systemScheme);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.surface },
        headerTintColor: theme.text,
        headerTitleStyle: { fontWeight: '700' },
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.border, height: 68, paddingBottom: 8, paddingTop: 8 },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan' }} />
      <Tabs.Screen name="history" options={{ title: 'History' }} />
      <Tabs.Screen name="awareness" options={{ title: 'Awareness' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
