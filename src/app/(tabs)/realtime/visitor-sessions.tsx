import { Redirect } from 'expo-router';
import { useVisitorSessions } from '@/features/realtime/visitor-sessions-context';
import VisitorSessionsScreen from '@/features/realtime/visitor-sessions-screen';
import { useSession } from '@/stores/session';

export default function VisitorSessionsRoute() {
  const { query } = useVisitorSessions();
  const { connectionId, serverUrl, site } = useSession();
  if (!query || query.target.connectionId !== connectionId || query.target.serverUrl !== serverUrl ||
    query.target.siteId !== site?.id) return <Redirect href="/(tabs)/realtime" />;
  return <VisitorSessionsScreen query={query} />;
}
