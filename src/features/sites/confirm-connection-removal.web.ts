import { confirmRemoval } from '@/components/confirm-removal';
import type { Translate } from '@/stores/language';

export function confirmConnectionRemoval(serverUrl: string, text: Translate): Promise<boolean> {
  return confirmRemoval({
    title: text('Remove saved connection?', '移除已保存的连接？'),
    message: text(
      `Remove the saved API URL and API key for ${serverUrl} from MyRabbit in this browser session? Your Rybbit sites and analytics data will be kept.`,
      `要从此浏览器会话的 MyRabbit 中移除 ${serverUrl} 的 API 地址和密钥吗？你的 Rybbit 站点和分析数据会保留。`,
    ),
    cancelLabel: text('Cancel', '取消'),
    removeLabel: text('Remove connection', '移除连接'),
  });
}
