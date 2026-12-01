import { Alert } from 'react-native';
import type { Translate } from '@/stores/language';

export function confirmConnectionRemoval(serverUrl: string, text: Translate): Promise<boolean> {
  return new Promise(resolve => {
    Alert.alert(text('Remove saved connection?', '移除已保存的连接？'),
      text(
        `Remove the saved API URL and API key for ${serverUrl} from MyRabbit on this device? Your Rybbit sites and analytics data will be kept.`,
        `要从此设备上的 MyRabbit 中移除 ${serverUrl} 的 API 地址和密钥吗？你的 Rybbit 站点和分析数据会保留。`,
      ),
      [
        { text: text('Cancel', '取消'), style: 'cancel', onPress: () => resolve(false) },
        { text: text('Remove connection', '移除连接'), style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) });
  });
}
