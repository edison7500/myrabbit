import { useLocalSearchParams } from 'expo-router';
import AiReportDetailScreen from '@/features/overview/ai-report-detail-screen';

export default function AiReportDetailRoute() {
  const { reportId } = useLocalSearchParams();
  return <AiReportDetailScreen reportId={reportId} />;
}
