# Privacy and API keys

This page describes the current source tree. For the published Android APK, see the [v0.1.0 privacy notes](https://github.com/edison7500/myrabbit/blob/v0.1.0/docs/PRIVACY.md).

MyRabbit is an independent client that connects directly to the Rybbit Cloud or self-hosted server you configure. There is no MyRabbit backend or proxy. You need an existing Rybbit account/site and a manually created API key; MyRabbit does not implement password login.

## Stored information

| Data | iOS and Android | Browser preview |
| --- | --- | --- |
| Rybbit connections | AsyncStorage holds server URLs, hosting modes and local connection IDs, including the active ID. SecureStore keeps each API key with its server URL and hosting mode. | Memory only |
| Site lists and selections | SQLite stores site IDs, names, domains, organizations, list order, last sync time and the selected site for each connection. | Memory only |
| AI provider settings | SecureStore holds provider credentials, model settings, configured endpoints and the active provider separately from Rybbit connections. | Memory only |
| AI report history | SQLite keeps up to three successful reports per connection and site. Upgraded installations may also have older reports in AsyncStorage. | Memory only |
| Appearance, language and analytics date range | AsyncStorage | AsyncStorage |

Refreshing the browser preview clears the in-memory data. Traffic filters are temporary on all platforms.

Saved reports contain generated text, period, timezone, provider, model, timestamps, local connection and site IDs, and a hash of the report settings. MyRabbit excludes API keys, prompts, raw analytics responses and raw filter values from these records.

The app holds analytics responses in memory while in use. Realtime and visitor profiles can show visitor IDs, IP addresses, locations, visited pages and events supplied by Rybbit. Opening a visitor profile in a browser preview can put visitor and session IDs in the URL and browser history. **Copy visitor ID** writes the ID to the system clipboard. Treat profile links, screenshots and copied IDs as sensitive.

### iOS widgets

- On iOS, Home Screen widgets store a summary covering up to seven days of analytics in the App Group shared by MyRabbit and its extension. This includes six displayed metrics and comparisons, the site ID, domain and a small PNG favicon, the reporting period, date and timezone, the last successful update time, and a hashed context identifier. This cache contains no API key, server URL, raw analytics response, or visitor/session records. It remains readable offline after the device's first unlock and until refreshed or the active connection/site/timezone changes. Home Screen widgets can expose these summary metrics wherever iOS displays them.
- For manual widget refresh on iOS 17 and later, the app provisions the configured server URL and current API key in a separate, device-only Keychain item using Expo SecureStore. Only the app and its widget extension have access to that item. The widget uses it for the current site's selected and previous-period summaries when the refresh button is tapped. A context change invalidates the provisioned credential. Removing or replacing the active connection clears it from the widget's Keychain group.

## Network access

Authenticated API requests go directly to the configured server using `Authorization: Bearer <api_key>`, with browser cookies omitted. Keys are not placed in request URLs. Your Rybbit provider controls how its server processes its requests and analytics data. Consult its privacy policy or your self-hosted deployment configuration.

MyRabbit requests website icons from DuckDuckGo’s favicon service for the site switcher, site list, Settings, referrer rankings, and iOS widgets. The image URL contains the site or referrer hostname, even when you use a self-hosted server. The app skips IP addresses, single-label names and certain suffixes such as `.local`, `.internal` and `.lan`. The app omits Rybbit API keys, analytics counts, and the original page path and query from the favicon URL. Images can be cached in memory and on disk.

Only use a server you trust. Prefer HTTPS, particularly for remote self-hosted deployments. MyRabbit does not bypass TLS certificate verification. API availability and permissions depend on your Rybbit version and key; browser previews also require server CORS support.

Testing an Ollama or OpenRouter connection requests the provider's model list. Direct Ollama Cloud uses the account balance endpoint to verify its key and discards the returned balance. OpenRouter checks the supplied key at `https://openrouter.ai/api/v1/key` before listing models. Testing a Custom connection sends a short prompt and the selected model ID to the configured endpoint, with no analytics data. When supplied, its API key is sent in the Bearer authorization header over HTTPS.

Tapping **Generate report** sends the active provider aggregate metrics for the seven complete calendar days ending yesterday, the date range, analytics timezone, whether filters are applied, and the report language. The prompt can include comparable prior-period metrics, the peak day for pageviews, ranked statistics for anonymous referrers and pages, recognized technology categories, and country or region codes. Site identifiers, domain names, page paths, filter values, visitor records, and Rybbit credentials stay out of the prompt. Ollama and its model determine where inference runs. Use a local Ollama model to keep analytics in your environment. OpenRouter transmits the prompt to its selected model provider. For Custom, the service at the configured API URL receives the prompt and determines how it is processed. [AI report data (简体中文)](ai-reports/README.md) · [OpenRouter privacy policy](https://openrouter.ai/privacy)

## Removing access

Removing a connection clears its local profile, credential, site list and selection. If secure deletion fails, MyRabbit retries on later access. Removing the active connection also invalidates the widget cache. Other saved connections and app preferences remain available. To revoke the key, use Rybbit itself. Removing a connection leaves server sites and analytics intact.

**AI report history can remain on the device.** Editing a connection assigns a new local ID. Removing it retires the old ID. Both actions make the previous reports unavailable through that connection, but neither deletes those report records. Reconnecting to the same server creates a separate history.

Open the provider’s page under **Settings → AI Provider** to remove its saved settings and credential. Removing the active provider turns off report generation until you select a saved provider or configure a new one.

Do not include real API keys, signing secrets or visitor data in bug reports. Android release dependency/permission and network review is tracked in [the release checklist](ANDROID_RELEASE.md); this document is not a completed independent privacy audit.
