<p align="center">
  <img src="assets/images/myrabbit-logo.png" width="160" alt="MyRabbit logo" />
</p>

<h1 align="center">MyRabbit</h1>

<p align="center">A lightweight Rybbit analytics client for iOS and Android.<br />Connect directly to Rybbit Cloud or your self-hosted instance.</p>

<p align="center">
  <a href="https://github.com/edison7500/myrabbit/releases/tag/v0.1.2"><img src="https://img.shields.io/badge/version-v0.1.2-8B5CF6" alt="Version: v0.1.2" /></a>
  <a href="https://docs.expo.dev/versions/v57.0.0/"><img src="https://img.shields.io/badge/Expo-SDK_57-000020" alt="Expo SDK 57" /></a>
  <a href="https://reactnative.dev/"><img src="https://img.shields.io/badge/React_Native-0.86.3-61DAFB" alt="React Native 0.86.3" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-6.0-3178C6" alt="TypeScript 6.0" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" /></a>
</p>

## Overview

MyRabbit brings your [Rybbit](https://rybbit.com/) website analytics to your phone: check key metrics, explore traffic, and see recent visitor activity. It communicates directly with your configured Rybbit server, with no MyRabbit backend or proxy.

**[MyRabbit v0.1.2 for Android](https://github.com/edison7500/myrabbit/releases/tag/v0.1.2)** requires Android 7.0 or later. Download the [ARM64 APK](https://github.com/edison7500/myrabbit/releases/download/v0.1.2/MyRabbit-0.1.2-3-release-arm64-v8a.apk) ([SHA-256](https://github.com/edison7500/myrabbit/releases/download/v0.1.2/MyRabbit-0.1.2-3-release-arm64-v8a.apk.sha256)) for most recent phones. If you’re unsure about your device, choose the [universal APK](https://github.com/edison7500/myrabbit/releases/download/v0.1.2/MyRabbit-0.1.2-3-release.apk) ([SHA-256](https://github.com/edison7500/myrabbit/releases/download/v0.1.2/MyRabbit-0.1.2-3-release.apk.sha256)). See the [download page](https://myrabbit.pages.dev/) for installation instructions. F-Droid packaging is still in progress.

## Features

- **Dashboard:** unique users, sessions, pageviews, pages per session, bounce rate, and session duration, with previous-period comparisons when available and selectable date ranges. Each card opens Metric Trends and takes you to its chart. All six charts are on the same scrollable page in Dashboard order.
- **AI reports** use Ollama, OpenRouter, or a custom OpenAI-compatible provider to analyze the seven complete days ending yesterday. Generate a report on demand below the metrics. [AI report data (简体中文)](docs/ai-reports/README.md)
- **Interactive trends** use ECharts with local SVG rendering. Tap or drag horizontally on a metric or traffic detail chart to see values. In fullscreen Metric Trends, pinch to zoom or use the controls to zoom, move through time and reset the range. Zoom affects only the chart.
- **Metric chart layout:** In a short landscape window, the chart opened from the Dashboard fills the screen. Taller windows, including the unfolded iPhone Duo display, show the chart list. Each chart's fullscreen button opens it in the current window size with a native fade.
- **iOS Home Screen widgets:** Small shows unique users; Medium shows users, pageviews, and bounce rate; Large shows all six metrics, the site, and the last successful update. Widgets follow the app’s reporting period up to seven days and show unfiltered totals for the selected site and analytics timezone.
- **Traffic exploration:** visitor/pageview charts, referrers, content, technology, locations, events, and a weekly trends heatmap, with detailed rankings. Browser and operating system rows show bundled brand artwork where available, including HeyTap, Mi Browser, QQ Browser, Quark, Huawei Browser, Sogou Explorer, and Vivo Browser. See the [browser artwork sources](assets/icons/browser-logos/README.md) and [Devicon license](assets/icons/devicon/LICENSE).
- **Explore → Locations → Map** shows sessions by country for the selected dates and filters. Tap a shaded area or dot to see its count and share. Open Locations details to pinch to zoom up to 6× and drag the enlarged map. At the original size, a vertical swipe scrolls the list. Map appears only when Countries returns traffic with recognizable country codes. The app draws the map locally using bundled [Natural Earth boundaries](https://www.naturalearthdata.com/about/terms-of-use/).
- **Technology versions:** Expand browser and operating system rows in Explore or the full Technology list to see up to 10 versions and their session counts for the selected dates and filters. On browser rows, tap the arrow to expand or the name to filter traffic.
- **Custom event properties:** Tap a custom event in Explore or the full events list to see its property values, occurrence counts, and shares within each property for the selected date range and filters.
- **Traffic sources:** Switch between Referrers, Channels, and UTM in Explore. Choose UTM source, medium, campaign, term, or content to see session counts. The full list opens on the currently selected breakdown and supports refresh and pagination.
- **Click filters:** Tap a referrer, channel, UTM value, or browser row in Explore or its full list to filter analytics on the server. Filters from different dimensions combine. Another value replaces the same dimension, and tapping the selected value removes it. Active chips on Dashboard, Explore, and details let you remove individual filters or clear all. Filters are session-only and reset when switching sites or connections.
- **Traffic time axis:** Explore and Traffic details show the full Today (00:00–24:00), This Week (Monday–Sunday), or This Month (first–last day) in the analytics timezone. The current bucket is marked as in progress; future time stays blank.
- **Saved date range:** Dashboard, Explore, and analytics details share the last selected preset or custom dates, restored after restarting the app. Relative presets such as Last 7 Days stay relative to the current date. The preference is kept when switching sites or replacing/removing a connection.
- **Realtime activity:** the latest 100 sessions from the last 30 minutes, refreshed every 30 seconds while the list is visible and active. When available, the count at the right of the site header shows unique visitors active in the last 5 minutes. A green ring pulses around the dot unless Reduce Motion is enabled. Tap a session to open the visitor profile with its own date and traffic filters, stats, acquisition, device details, Top Pages, Events, an activity calendar, and journeys. Older servers can still show the selected session when visitor profiles are unavailable.
- **Session details:** Tap the **Sessions** card on a visitor profile to open a new screen for the selected dates and filters. A single matching session opens directly. When several match, choose one from the list to see its timeline of pageviews and events, duration, acquisition, location, and device details.
- **Cloud and self-hosted connections:** save multiple Rybbit connections, each with its own API key and last selected site. Test each connection before saving. Use **Connection setup** to add, switch, edit, or remove connections. **Switch site** opens the saved site list. Use **Refresh sites** to fetch updates after the first successful load.
- **Website icons:** The site switcher, site list, Settings, referrer rankings, and iOS widgets use DuckDuckGo’s favicon service. The request uses the website hostname. The app shows bundled artwork or a Lucide icon while an icon loads or if the request fails.
- **Appearance:** Open the Theme row in Settings to choose Light, Dark, or Auto to follow your device.
- **Language:** Open Settings → Language to switch between English (the default) and Simplified Chinese (简体中文). MyRabbit applies the language immediately and remembers it across app launches and browser refreshes.
- **iOS navigation:** system-native tabs stay expanded while scrolling. Health-style large navigation titles collapse into compact titles as content scrolls, with native scroll-edge materials and system accessibility support. Back buttons display the system arrow. Tap the active tab to return to the top. Lucide icons are preserved. Android keeps its existing navigation.
- **Local credential storage:** API keys stay in SecureStore on iOS and Android. Browser previews keep credentials in memory only and require reconnecting after refresh.

## Screenshots

Both galleries use sample data. Select a screenshot to view it at full size.

### Android

Captured on Android 13 in Redroid with a [demo build of MyRabbit 0.1.1](fastlane/README.md#phone-screenshots).

| Dashboard | Explore | Realtime |
| :---: | :---: | :---: |
| [![Dashboard comparing six metrics with the previous 30 days](fastlane/metadata/android/en-US/images/phoneScreenshots/1.png)](fastlane/metadata/android/en-US/images/phoneScreenshots/1.png) | [![Explore showing traffic trends and top referrers](fastlane/metadata/android/en-US/images/phoneScreenshots/2.png)](fastlane/metadata/android/en-US/images/phoneScreenshots/2.png) | [![Realtime showing active visitors and recent sessions](fastlane/metadata/android/en-US/images/phoneScreenshots/3.png)](fastlane/metadata/android/en-US/images/phoneScreenshots/3.png) |

| Metric Trends | Locations | Technology |
| :---: | :---: | :---: |
| [![Daily unique users and sessions in dark mode](fastlane/metadata/android/en-US/images/phoneScreenshots/4.png)](fastlane/metadata/android/en-US/images/phoneScreenshots/4.png) | [![World map and countries ranked by sessions in dark mode](fastlane/metadata/android/en-US/images/phoneScreenshots/5.png)](fastlane/metadata/android/en-US/images/phoneScreenshots/5.png) | [![Browser usage ranked by sessions in dark mode](fastlane/metadata/android/en-US/images/phoneScreenshots/6.png)](fastlane/metadata/android/en-US/images/phoneScreenshots/6.png) |

### iOS

Captured in the iPhone 18 Pro simulator.

| Dashboard | Explore | Realtime |
| :---: | :---: | :---: |
| [![Dashboard showing six metrics and changes from the previous 30 days](docs/screenshots/ios/dashboard.png)](docs/screenshots/ios/dashboard.png) | [![Explore showing visitor and pageview trends and top referrers](docs/screenshots/ios/explore.png)](docs/screenshots/ios/explore.png) | [![Realtime showing active visitors and recent sessions](docs/screenshots/ios/realtime.png)](docs/screenshots/ios/realtime.png) |

| Metric Trends | Locations | Technology |
| :---: | :---: | :---: |
| [![Daily unique users and sessions in dark mode](docs/screenshots/ios/metric-trends.png)](docs/screenshots/ios/metric-trends.png) | [![World map and country rankings by session count in dark mode](docs/screenshots/ios/locations.png)](docs/screenshots/ios/locations.png) | [![Browsers ranked by session count in dark mode](docs/screenshots/ios/technology.png)](docs/screenshots/ios/technology.png) |

## Getting Started

1. Open your Rybbit web interface (Cloud or self-hosted) and create an API key in its settings. See Rybbit’s [API key guide](https://rybbit.com/docs/api/getting-started). The key needs access to organization/site discovery and analytics reads. For event names and properties on servers with scoped keys, include `events:read`.
2. Open the [Android release](https://github.com/edison7500/myrabbit/releases/tag/v0.1.2) or your [local build](#development). Tap **Add connection** on the startup screen. Choose **Cloud** or enter your self-hosted server URL, then paste the API key.
3. Tap **Test Connection**, then **Save & Continue**. The test checks organization access. MyRabbit then looks up accessible sites and opens the first one. If the list is empty, check site access in Rybbit and tap **Refresh sites**.

You need an existing Rybbit site to view analytics. Self-hosted API availability varies by server version. Browser previews also require server CORS support and lose saved connections on refresh.

### Managing connections and sites

- **Settings → Connection setup** lets you add a connection or tap **Switch** to return to a saved connection and its last selected site. Tap a connection to edit it. Saving an edit requires another test and starts a fresh site list for that connection.
- **Switch site** lists sites across saved connections. Selecting a site also activates its connection. Use **Refresh sites** after adding a site or changing permissions in Rybbit. If a server is unreachable, its saved list stays available.
- To remove a connection, swipe left on its row and confirm **Remove**. In the web preview, use the remove button. Other connections keep their sites. Removing a connection leaves the server’s sites, analytics, and API key intact. See [what stays on the device](docs/PRIVACY.md#removing-access).

### AI reports

Open **Settings → AI Provider** and select **Ollama**, **OpenRouter**, or **Custom**. On the Ollama and OpenRouter pages, test the connection and choose a model before saving. On the Custom page, enter the URL, model, and any required API key, then test and save. Saving makes the provider active for reports. To reactivate a previously saved provider, open its page and tap **Use Saved … Settings**.

Each provider's settings page has an **Output Token Limit** for new reports. It defaults to 1,024. Enter a positive whole number and save, or leave the field blank to use the default. The model provider can enforce its own limit and may count reasoning toward it.

**Thinking Mode** is off by default. Change it on the provider's settings page and save to apply it to future reports. Support depends on the model and its endpoint. Some models always use reasoning.

To delete a provider's saved configuration, open its page, tap **Remove … Settings**, and confirm.

- **OpenRouter** uses an [OpenRouter API key](https://openrouter.ai/settings/keys). Select `openrouter/free` or another free model when it is available in the model list. Free routes are subject to [OpenRouter rate limits](https://openrouter.ai/docs/api-reference/limits). OpenRouter and its model provider receive the report prompt when you generate a report. See the [OpenRouter privacy policy](https://openrouter.ai/privacy).
- **Ollama** uses a server address reachable from your device, such as `http://192.168.1.20:11434`, with a chat model installed. Ollama listens on loopback by default. Use its [local network settings](https://docs.ollama.com/faq#how-can-i-expose-ollama-on-my-network) for same-network access. Use a protected HTTPS endpoint with a trusted certificate for Android release builds. Enter a Bearer token if your HTTPS endpoint requires one. On iOS, allow local network access when prompted. In a web preview, the endpoint must allow the preview's origin in `OLLAMA_ORIGINS` or its CORS settings.
- **Ollama Cloud** uses the native app, `https://ollama.com`, and an Ollama API key. The connection test checks the key before loading models. Cloud generation uses your account's usage credits. If a report shows HTTP 402, check [Ollama usage settings](https://ollama.com/settings).
- **Custom** supports OpenAI-compatible chat completions. Enter the API base URL with any required path prefix (such as `https://ai.example.com/v1`), or enter the full `/chat/completions` URL. Enter the exact model ID. If the endpoint requires an API key, use HTTPS and paste the key by itself. **Test Connection** sends a short chat request using the chosen model and may use provider credits. Browser previews require CORS support from the endpoint.

In **Dashboard**, tap **Generate report** below the metrics. Reports use the seven complete calendar days ending yesterday in the analytics timezone, regardless of the Dashboard date range. MyRabbit applies active traffic filters to both comparison periods and sends the provider aggregate metrics and available evidence about peak traffic, referrers, pages, technology, and countries or regions.

The prompt asks the model to explain how traffic volume and engagement relate, then recommend one or two actions in priority order. Each action should identify what to check or change, which metric to compare, and when to reassess. When evidence is limited, the model is asked to suggest a measurement check first. To find an anonymous page or referrer by rank in **Explore**, match the report dates and filters.

New reports follow the app language selected in **Settings → Language**. Traditional Chinese text in a Simplified Chinese report is converted on the device. Existing historical reports keep their saved language.

Tap the model name beside the report button to see its provider and where the aggregate data is sent in a floating tip. Tap outside the tip to close it.

Each site keeps its three most recent successful reports per connection, across dates, filters, and models. Editing or removing a connection hides its previous reports. They may remain in [local storage](docs/PRIVACY.md#removing-access).

**Recent reports** appears below the AI Report card as soon as history is available. Tap a row to open the saved report on its own page without using a model. Custom-period report titles show the dates directly. Current and saved reports render Markdown formatting. iOS and Android persist the history in SQLite. Web keeps it for the current preview session. The latest report matching the current analysis period, filters, and model appears with its generation time. **Generate again** fetches fresh metrics for the report period and adds a report when generation succeeds.

For an existing local iOS build, run `npx expo prebuild --platform ios` and rebuild to apply the local network permission description.

## Tech Stack

Versions below match the dependency declarations in [package.json](package.json); exact resolutions are recorded in [package-lock.json](package-lock.json).

| Component | Library / version |
| --- | --- |
| App framework | Expo SDK 57 (`~57.0.23`) |
| UI runtime | React Native `0.86.3` · React `19.2.3` |
| Language | TypeScript `~6.0.3` (strict mode) |
| Navigation | Expo Router `~57.0.19` |
| Icons | Lucide React Native `^1.41.0` · React Native SVG `15.15.4` |
| Native UI | `@expo/ui` `~57.0.16` · Expo Glass Effect `~57.0.1` |
| Motion | React Native Reanimated `4.5.1` · Gesture Handler `~2.32.0` |
| Storage | Expo SecureStore `~57.0.3` (credentials) · Expo SQLite `~57.0.7` (native site catalogs and report history) · AsyncStorage `2.2.0` (preferences and connection metadata) |

## Development

Use Node.js 24 LTS and npm:

```sh
npm ci
npm start
```

`npm start` starts Metro. On macOS, press `i` in the terminal to open the project on the **iPhone 18 Pro** simulator. To change the target, add `IOS_SIMULATOR="iPhone 17"` to your local `.env`, or set it to a UDID from `xcrun simctl list devices available`.

```sh
npm run ios        # Local iOS build (macOS + Xcode)
npm run ios:release # iOS Release build with embedded JS bundle; select a device
npm run android    # Local Android build (Android SDK)
npm run android:apk:debug # Debug APK (requires Metro to run)
npm run android:apk:unsigned # Unsigned release APK for packaging
npm run android:apk:release # Signed release APK; requires private signing variables
npm run android:apk:release -- --abi arm64-v8a # Smaller signed APK for ARM64 devices
npm run android:release # Build/install signed Release; select via ANDROID_SERIAL if needed
npm run web        # Browser preview
npm test           # Focused tests
npm run typecheck
npm run lint
npm run export     # Bundle iOS, Android, and static web
```

Android release builds use Hermes, R8, resource shrinking and native library compression. The default APK supports all four ABIs. See [Android APK sizes and device compatibility](docs/ANDROID_RELEASE.md#apk-size-and-device-compatibility) to build for one architecture.

The Explore map ships with [precomputed SVG paths](src/features/explore/country-paths.ts). To regenerate them, run `npm run generate:map`. The [generator](scripts/generate-country-map.mjs) checks the SHA-256 digest of the pinned Natural Earth map units, projects them with d3-geo (Web Mercator), and simplifies shared borders with TopoJSON. For offline regeneration, pass the matching file with `npm run generate:map -- /path/to/ne_50m_admin_0_map_units.geojson`. Normal builds use the checked-in paths.

Native builds are required to verify the final app icon and launch screen. For environment setup, Expo prebuild, Release builds, Metro, and Xcode troubleshooting, see the [development guide](docs/DEVELOPMENT.md).

After changing the iOS supported-orientation configuration, run `npx expo prebuild --platform ios`, then rebuild with `npm run ios`. Native navigation enables rotation for metric details and restores the portrait policy when leaving.

For edge-to-edge iPhone Duo support, build with Xcode 27.1 or later. Select iPhone Duo as the run destination in Xcode and use Device Hub to switch between the outer and inner displays while testing analytics and navigation. [Apple's iPhone Duo development guide](https://developer.apple.com/iphone-duo/prepare/)

The launch screen uses `assets/images/myrabbit-splash.png`, a separate transparent asset with continuous rounded corners inspired by the iOS 27 icon silhouette (a visual approximation, not an exported Apple mask). Its rabbit artwork is preserved from the original logo. The app icon keeps the square `myrabbit-logo.png` source so the OS can apply its own mask. After changing the launch asset, run Expo prebuild and rebuild the native app; Metro reloads and Expo Go do not verify the final launch screen.

Android Studio and EAS Build are optional. For Android SDK command-line setup, local APK builds, signing, installation and the release checklist, see [Android releases and F-Droid](docs/ANDROID_RELEASE.md). To validate the published source on a separate Linux machine, follow [Linux x86_64 build validation](docs/LINUX_BUILD.md). An upstream GitHub release does not establish F-Droid acceptance.

### iOS widgets

Run `npx expo prebuild --platform ios --no-clean` after installing or updating the widget integration, then rebuild with `npm run ios`. The config plugin generates the WidgetKit extension and App Group entitlements. The extension runs in a native build of MyRabbit.

For signed device or EAS builds, enable App Groups and Keychain Sharing for the app identifier `im.jiaxin.myrabbit` and extension identifier `im.jiaxin.myrabbit.widgets`. The plugin configures their shared App Group `group.im.jiaxin.myrabbit.widgets` and Keychain group `$(AppIdentifierPrefix)im.jiaxin.myrabbit.widget-refresh`. Provisioning profiles must allow the configured groups. If you change the bundle identifier, use the plugin's derived identifiers.

Open a Dashboard successfully after installing or updating the app, then long-press the iOS Home Screen, choose **Edit → Add Widget**, and select **MyRabbit**. All sizes show the current site's domain and favicon when available, with the update time and reporting period along the bottom. On iOS 17 and later, the refresh button requests new metrics on the Home Screen. The widget shows the last successful metrics while WidgetKit fetches the update. Tapping the rest of the widget opens the Dashboard and clears active traffic filters. Changing the active connection, site, or analytics timezone invalidates the old snapshot.

Select **Last 7 Days** in the app to show today and the preceding six calendar days in the widget, compared with the preceding seven days. The widget uses **Last 7 Days** for **Last 30 Days**, **This Month**, **This Year**, and **All Time**. A longer custom range shows its final seven days. The refresh button keeps the widget’s reporting period, and tapping the widget keeps the app’s date selection.

The shared App Group container stores normalized metrics, site ID and domain, a small PNG favicon, reporting period, date and timezone, update time, and opaque context identifiers. The refresh credential is stored separately using Expo SecureStore in the dedicated Keychain group. Both the app and extension request unfiltered analytics from the configured Rybbit server. Network failures retain the last successful snapshot. Missing metrics on older servers display a dash, and missing comparisons are omitted.

WidgetKit rereads the cache on a system-managed schedule of about 30 minutes. The footer shows the reporting period and the last successful update time. A manual refresh, a successful Dashboard load, or a changed reporting period can update the cached analytics.

## Documentation

- [Development, architecture, builds, troubleshooting, and testing](docs/DEVELOPMENT.md)
- [Android release workflow and F-Droid preparation](docs/ANDROID_RELEASE.md)
- [Linux x86_64 build validation and evidence checklist](docs/LINUX_BUILD.md)
- [Android release status and outstanding F-Droid requirements](docs/RELEASE_STATUS.md)
- [Privacy and API key handling](docs/PRIVACY.md)
- [Rybbit API client and response contracts](src/api/rybbit/README.md)
- [Local storage boundaries](src/storage/README.md)
- [Session restoration and site selection](src/stores/README.md)

## License

[MIT](LICENSE). Existing copyright and license notices are preserved.

## Disclaimer

MyRabbit is an independent, unofficial Rybbit client. It is not affiliated with or endorsed by Rybbit. Rybbit names and marks belong to their respective owners.
