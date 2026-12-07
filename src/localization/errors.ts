import { aiErrorTranslations } from './ai-errors';
import type { Language } from './language';

const translations: Readonly<Record<string, string>> = {
  ...aiErrorTranslations,
  'Invalid server URL. Enter an HTTP or HTTPS URL without credentials, a query, or a fragment.': '服务器地址无效。请输入不含凭据、查询参数或片段的 HTTP 或 HTTPS 地址。',
  'Invalid API key or unauthorized. Check your API key.': 'API 密钥无效或未获授权。请检查 API 密钥。',
  'Your API key does not have permission to access this resource.': '此 API 密钥无权访问该资源。',
  'Unable to reach server. Check your network and server URL.': '无法连接服务器。请检查网络和服务器地址。',
  'Connection timed out. Please try again.': '连接超时，请重试。',
  'Unexpected server response. Check that the URL points to Rybbit.': '服务器响应异常。请确认该地址指向 Rybbit。',
  'The server could not complete the request. Please try again.': '服务器未能完成请求，请重试。',
  'Unknown connection error. Please try again.': '发生未知连接错误，请重试。',
  'Enter a valid URL, including https:// or http://.': '请输入有效的地址，以 https:// 或 http:// 开头。',
  'Use an HTTP or HTTPS server URL without credentials, a query, or a fragment.': '请输入不含凭据、查询参数或片段的 HTTP 或 HTTPS 服务器地址。',
  'Test this connection successfully before saving.': '请先通过连接测试，再保存设置。',
  'Could not load your saved configuration. Please enter it again.': '无法加载已保存的配置，请重新输入。',
  'Could not save your configuration. Please try again.': '无法保存配置，请重试。',
  'Could not remove the saved connection from this device. Please try again.': '无法从此设备移除已保存的连接，请重试。',
  'Could not switch connections. Please try again.': '无法切换连接，请重试。',
  'This saved connection is no longer available.': '此连接已不可用。',
  'Configure your Rybbit connection first.': '请先配置 Rybbit 连接。',
  'The connection changed. Try again.': '连接已更改，请重试。',
  'The analytics connection changed. Try again.': '分析服务连接已更改，请重试。',
  'Could not load sites.': '无法加载站点。',
  'Could not load sites. Please try again.': '无法加载站点，请重试。',
  'Could not remember this site. Please try again.': '无法保存此站点选择，请重试。',
  'Could not load analytics.': '无法加载分析数据。',
  'Could not refresh analytics.': '无法刷新分析数据。',
  'Could not load referrers.': '无法加载引荐来源。',
  'Could not refresh referrers.': '无法刷新引荐来源。',
  'Could not load more referrers.': '无法加载更多引荐来源。',
  'Could not load traffic.': '无法加载流量数据。',
  'Could not refresh traffic.': '无法刷新流量数据。',
  'Could not load this chart.': '无法加载此图表。',
  'Could not load metric trends.': '无法加载指标趋势。',
  'Could not refresh metric trends.': '无法刷新指标趋势。',
  'Could not load sessions.': '无法加载会话。',
  'Yesterday comparison unavailable.': '暂无与昨日同期的对比数据。',
  'Choose a valid analytics timezone.': '请选择有效的分析时区。',
  'Choose a valid analytics date range.': '请选择有效的分析日期范围。',
  'Choose a valid start and end date.': '请选择有效的开始和结束日期。',
  'This analytics range has no previous period.': '此日期范围没有可供比较的上一时段。',
  'This analytics range has no elapsed day comparison.': '此日期范围没有可供比较的昨日同期。',
  'The previous day is shorter than this elapsed period.': '昨日的总时长短于今天已过去的时长。',
  'This analytics period has not started yet.': '此分析时段尚未开始。',
  'Unexpected session data. Check your Rybbit server version.': '会话数据格式异常。请检查 Rybbit 服务器版本。',
  'Choose a provider in Settings to generate reports.': '请在设置中选择 AI 提供方以生成报告。',
  'This report could not be saved to history.': '无法将此报告保存到历史记录。',
  'Could not generate a report. Try again.': '无法生成报告，请重试。',
  'No analytics were recorded in the last 7 complete days.': '最近 7 个完整自然日暂无分析数据。',
  'The model replied in a different language. Try again or choose another model.': '模型返回的语言与所选语言不符。请重试或更换模型。',
  'Could not load appearance. Using Auto.': '无法加载外观设置，已使用自动模式。',
  'Could not save appearance. Please try again.': '无法保存外观设置，请重试。',
};

export function localizeError(message: string, language: Language): string {
  if (language === 'en') return message;
  if (Object.hasOwn(translations, message)) return translations[message];
  if (/^Unexpected .* from Rybbit\.$/.test(message)) return 'Rybbit 返回的数据格式异常。';
  return message;
}
