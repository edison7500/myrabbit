# Privacy and API keys

MyRabbit is an independent client that connects directly to the Rybbit Cloud or self-hosted server you configure. There is no MyRabbit backend or proxy. You need an existing Rybbit account/site and a manually created API key; MyRabbit does not implement password login.

## Stored information

- On Android and iOS, the configured connection (server URL, hosting mode and API key) is stored using Expo SecureStore. The app must read the key into request memory to authenticate.
- Browser previews keep the connection and key in memory only. Refreshing requires reconnecting; credentials are not persisted in browser localStorage.
- On Android and iOS, SecureStore holds the optional AI report settings separately from the Rybbit connection. This includes the active provider, the selected model and credentials for each saved provider, and the configured URLs for Ollama and Custom. The web preview keeps AI settings and credentials in memory.
- AI report history uses SQLite on Android and iOS and session memory on web. Each site keeps up to three generated report texts with their period, model, timestamps, local connection and site identifiers, and hashed report scope. Older AsyncStorage reports may still be read under their original selection on an upgraded connection. Replacing or removing a Rybbit connection clears its report history. The stored history excludes API keys, prompts, raw analytics and raw filter values.
- Selected-site display metadata, appearance and language preferences, and the selected analytics date preset or custom dates are stored separately using AsyncStorage. API keys are not part of those ordinary storage records.
- Analytics responses are displayed in the app and held in memory while in use. They can contain visitor/session information supplied by your server; treat screenshots and device logs accordingly.
- On iOS, Home Screen widgets persist a normalized analytics summary for up to seven days in the App Group shared by MyRabbit and its extension. This includes six displayed metrics and comparisons, the site ID, domain and a small PNG favicon, the reporting period, date and timezone, the last successful update time, and a hashed context identifier. This cache contains no API key, server URL, raw analytics response, or visitor/session records. It remains readable offline after the device's first unlock and until refreshed or the active connection/site/timezone changes. Home Screen widgets can expose these summary metrics wherever iOS displays them.
- For manual widget refresh on iOS 17 and later, the app provisions the configured server URL and current API key in a separate, device-only Keychain item using Expo SecureStore. Only the app and its widget extension have access to that item. The widget uses it for the current site's selected and previous-period summaries when the refresh button is tapped. A context change invalidates the provisioned credential. Removing or replacing a connection clears it from the widget's Keychain group.

## Network access

Authenticated API requests go directly to the configured server using `Authorization: Bearer <api_key>`, with browser cookies omitted. Keys are not placed in request URLs. Your Rybbit provider controls how its server processes its requests and analytics data. Consult its privacy policy or your self-hosted deployment configuration.

MyRabbit requests website icons from DuckDuckGo’s favicon service for the site switcher, site list, Settings, referrer rankings, and iOS widgets. The image URL contains the website hostname. Rybbit API keys, analytics counts, and URL paths or query parameters are excluded from the image request.

Only use a server you trust. Prefer HTTPS, particularly for remote self-hosted deployments. MyRabbit does not bypass TLS certificate verification. API availability and permissions depend on your Rybbit version and key; browser previews also require server CORS support.

Testing an Ollama or OpenRouter connection requests the provider's model list. Direct Ollama Cloud uses the account balance endpoint to verify its key and discards the returned balance. OpenRouter checks the supplied key at `https://openrouter.ai/api/v1/key` before listing models. Testing a Custom connection sends a short prompt and the selected model ID to the configured endpoint, with no analytics data. When supplied, its API key is sent in the Bearer authorization header over HTTPS.

Tapping **Generate report** sends the active provider aggregate metrics for the seven complete calendar days ending yesterday, the date range, analytics timezone, whether filters are applied, and the report language. The prompt can include comparable prior-period metrics, the peak day for pageviews, ranked statistics for anonymous referrers and pages, recognized technology categories, and country or region codes. Site identifiers, domain names, page paths, filter values, visitor records, and Rybbit credentials stay out of the prompt. Ollama and its model determine where inference runs. Use a local Ollama model to keep analytics in your environment. OpenRouter transmits the prompt to its selected model provider. For Custom, the service at the configured API URL receives the prompt and determines how it is processed. [AI report data (简体中文)](ai-reports/README.md) · [OpenRouter privacy policy](https://openrouter.ai/privacy)

## Removing access

Removing a connection deletes the connection credentials and selected-site record saved by MyRabbit on that device (or in that browser session), and invalidates the local iOS widget cache. It does not delete Rybbit sites or analytics, and it does not revoke the API key on the server. Revoke an exposed or no-longer-needed key through Rybbit itself. Appearance preferences can remain after connection removal.

Open the provider’s page under **Settings → AI Provider** to remove its saved settings and credential. Removing the active provider turns off report generation until you select a saved provider or configure a new one.

Do not include real API keys, signing secrets or visitor data in bug reports. Android release dependency/permission and network review is tracked in [the release checklist](ANDROID_RELEASE.md); this document is not a completed independent privacy audit.
