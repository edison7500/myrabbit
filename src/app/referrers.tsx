import { useLocalSearchParams } from 'expo-router';
import { acquisitionDimensions } from '@/api/rybbit/breakdown';
import ReferrersScreen from '@/features/referrers/referrers-screen';

export default function ReferrersRoute() {
  const { dimension } = useLocalSearchParams<{ dimension?: string }>();
  const initialDimension = acquisitionDimensions.find(value => value === dimension) ?? 'referrer';
  return <ReferrersScreen key={initialDimension} initialDimension={initialDimension} />;
}
