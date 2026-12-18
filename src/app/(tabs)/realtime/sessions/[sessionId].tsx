import { Redirect, useLocalSearchParams } from 'expo-router';
import SessionDetailScreen from '@/features/realtime/session-detail-screen';

export default function SessionDetailRoute() {
  const { sessionId } = useLocalSearchParams();
  if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId === '.' || sessionId === '..') {
    return <Redirect href="/(tabs)/realtime" />;
  }
  return <SessionDetailScreen sessionId={sessionId} />;
}
