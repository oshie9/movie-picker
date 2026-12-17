import { DMSerifDisplay_400Regular, useFonts } from '@expo-google-fonts/dm-serif-display';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors } from '@/constants/theme';
import { AccountProvider } from '@/lib/account';
import { LogProvider } from '@/lib/store';
import { AddToListHost } from '@/modules/lists';
import { CloudBackup } from '@/modules/sync';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.background, card: colors.background, primary: colors.accent, text: colors.text },
};

const pageHeader = {
  headerStyle: { backgroundColor: colors.background },
  headerTintColor: colors.text,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
} as const;

export default function RootLayout() {
  const [loaded, error] = useFonts({ DMSerifDisplay_400Regular });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <ThemeProvider value={theme}>
      <LogProvider>
        <AccountProvider>
        <CloudBackup />
        <StatusBar style="light" />
        <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="film/[id]"
            options={{
              headerTransparent: true,
              headerTitle: '',
              headerTintColor: colors.text,
              headerBackButtonDisplayMode: 'minimal',
              // iOS 26 dims content under a transparent header; the film banner should run to the top edge.
              scrollEdgeEffects: { top: 'hidden' },
            }}
          />
          <Stack.Screen name="friend/[id]" options={pageHeader} />
          <Stack.Screen name="person/[id]" options={{ headerTransparent: true, headerTitle: '', headerTintColor: colors.text, headerBackButtonDisplayMode: 'minimal', scrollEdgeEffects: { top: 'hidden' } }} />
          <Stack.Screen name="room/[id]" options={pageHeader} />
          <Stack.Screen name="list/[id]" options={{ headerTransparent: true, headerTitle: '', headerTintColor: colors.text, headerBackButtonDisplayMode: 'minimal', scrollEdgeEffects: { top: 'hidden' } }} />
          <Stack.Screen name="profile" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="review/[id]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        </Stack>
        <AddToListHost />
        </AccountProvider>
      </LogProvider>
    </ThemeProvider>
  );
}
