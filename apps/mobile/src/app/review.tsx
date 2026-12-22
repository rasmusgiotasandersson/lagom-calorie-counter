import { useLocalSearchParams } from 'expo-router';
import { MealScreen } from '../components/MealScreen';

/** Logging a meal. */
export default function Review() {
  const { day, scan } = useLocalSearchParams<{ day?: string; scan?: string }>();
  return <MealScreen day={day} scan={scan === '1'} />;
}
