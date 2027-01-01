import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { MealScreen } from '../components/MealScreen';

/** Logging a meal; or, opened from the library, adding to it without logging. */
export default function Review() {
  const { t } = useTranslation();
  const { day, scan, keep } = useLocalSearchParams<{ day?: string; scan?: string; keep?: string }>();
  return (
    <>
      {keep === '1' ? <Stack.Screen options={{ title: t('library.add.title') }} /> : null}
      <MealScreen day={day} scan={scan === '1'} keepOnly={keep === '1'} />
    </>
  );
}
