import { useLocalSearchParams } from 'expo-router';
import { MealScreen } from '../../components/MealScreen';

/** A saved meal. */
export default function MealDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MealScreen id={id} />;
}
