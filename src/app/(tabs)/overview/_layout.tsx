import { TabStack } from '@/components/tab-stack';
import { useLanguage } from '@/stores/language';

export default function Layout() {
  const { text } = useLanguage();
  return <TabStack title={text('Dashboard', '概览')} />;
}
