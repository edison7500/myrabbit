import { Redirect, useLocalSearchParams } from 'expo-router';
import VisitorDetailScreen from '@/features/realtime/visitor-detail-screen';

export default function VisitorDetailRoute() {
  const { visitorId, sessionId, sessionOnly } = useLocalSearchParams();
  if (typeof visitorId !== 'string' || !visitorId.trim() ||
    (sessionId !== undefined && (typeof sessionId !== 'string' || !sessionId.trim())) ||
    (sessionOnly !== undefined && (sessionOnly !== '1' || sessionId !== visitorId))) {
    return <Redirect href="/(tabs)/realtime" />;
  }
  return <VisitorDetailScreen visitorId={visitorId} sessionId={sessionId} sessionOnly={sessionOnly === '1'} />;
}
