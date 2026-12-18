import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors } from '@/constants/theme';
import { AccountProvider } from '@/lib/account';
import { LogProvider } from '@/lib/store';
import { WhereToWatchHost } from '@/modules/film-where-to-watch';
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
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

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
          <Stack.Screen name="discover/seeds" options={{ headerTransparent: true, headerTitle: '', headerTintColor: colors.text, headerBackButtonDisplayMode: 'minimal', scrollEdgeEffects: { top: 'hidden' } }} />
          <Stack.Screen name="list/[id]" options={{ headerTransparent: true, headerTitle: '', headerTintColor: colors.text, headerBackButtonDisplayMode: 'minimal', scrollEdgeEffects: { top: 'hidden' } }} />
          <Stack.Screen name="profile" options={{ presentation: 'modal', headerShown: false }} />
          <Stack.Screen name="review/[id]" options={{ presentation: 'fullScreenModal', headerShown: false }} />
          {/* Find Tonight: rises full screen like a modal and swipes down to close, but stays a pushed
              screen so Details can open the film page on top of it and come back to the picks. */}
          <Stack.Screen name="find" options={{ headerShown: false, animation: 'slide_from_bottom', gestureDirection: 'vertical', animationDuration: 420 }} />
        </Stack>
        <AddToListHost />
        <WhereToWatchHost />
        </AccountProvider>
      </LogProvider>
    </ThemeProvider>
  );
}
