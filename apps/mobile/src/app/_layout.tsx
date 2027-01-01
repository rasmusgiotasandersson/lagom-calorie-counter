import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useTranslation } from 'react-i18next';
import { DataProvider, useData } from '../data';
import { setLanguage, supportedLocales } from '../i18n';
import { useTheme } from '../components/theme';
import { applyBrandFonts, fontFiles } from '../components/fonts';
import { ToastProvider } from '../components/Toast';
import { purgeSources } from '../features/photo-cache';
import { purgeRecent } from '../features/recent-photos';
import { purgeSharedPhotos } from '../features/share-photos';

/** Applies the saved language (if any) before the first screen shows. */
function LocaleGate({ children }: { children: ReactNode }) {
  const data = useData();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void purgeSources();
    void purgeRecent();
    purgeSharedPhotos();
    data
      .getSetting('locale')
      .then((saved) => (saved && supportedLocales.includes(saved) ? setLanguage(saved) : undefined))
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [data]);
  if (!ready) return <Loading />;
  return <>{children}</>;
}

function Loading() {
  const c = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

/** Shown when the databases fail to open, instead of a blank screen; the error also goes to the dev server's log. */
function StartupError({ error }: { error: Error }) {
  const { t } = useTranslation();
  const c = useTheme();
  useEffect(() => {
    console.error('Startup failed:', error);
  }, [error]);
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: c.bg }}>
      <Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{t('app.startupFailed')}</Text>
      <Text selectable style={{ color: c.muted, fontSize: 14 }}>{error.message}</Text>
    </View>
  );
}

function Screens() {
  const { t } = useTranslation();
  const c = useTheme();
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.card },
          headerTintColor: c.text,
          headerTitleStyle: { fontFamily: 'Fraunces_600SemiBold', fontSize: 20 },
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: t('app.title'),
            headerRight: () => (
              <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} hitSlop={12}>
                <Text style={{ color: c.primary, fontSize: 16, fontWeight: '600' }}>{t('settings.title')}</Text>
              </Pressable>
            ),
          }}
        />
        <Stack.Screen name="review" options={{ title: t('review.title') }} />
        <Stack.Screen name="meal/[id]" options={{ title: t('meal.title') }} />
        <Stack.Screen name="library/index" options={{ title: t('library.title') }} />
        <Stack.Screen name="library/edit" options={{ title: t('library.edit.title') }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
        <Stack.Screen name="feedback" options={{ title: t('feedback.title') }} />
        <Stack.Screen name="leftovers" options={{ title: t('leftovers.title') }} />
        <Stack.Screen name="profile" options={{ title: t('profile.title') }} />
        <Stack.Screen name="history" options={{ title: t('history.title') }} />
        <Stack.Screen name="weight" options={{ title: t('weight.title') }} />
        <Stack.Screen name="week/[start]" options={{ title: t('week.title') }} />
      </Stack>
    </>
  );
}

applyBrandFonts();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  if (!fontsLoaded && !fontError) return <Loading />;
  return (
    <DataProvider fallback={<Loading />} renderError={(e) => <StartupError error={e} />}>
      <LocaleGate>
        <ToastProvider>
          <Screens />
        </ToastProvider>
      </LocaleGate>
    </DataProvider>
  );
}
