# MyRabbit Development

[Back to MyRabbit](../README.md)

## Environment Setup

Use Node.js 24 LTS and npm. Dependency versions are pinned by `package-lock.json`.

Read the [Expo SDK 57 documentation](https://docs.expo.dev/versions/v57.0.0/) before changing Expo configuration or native code. Install Expo/native dependencies with `npx expo install` and commit the resulting `package-lock.json` changes.

## Development Commands

```sh
npm ci
npm start
```

- `npm start` — start Metro. On macOS, press `i` to open iPhone 18 Pro. Set `IOS_SIMULATOR` in `.env` to an exact simulator name or UDID to select a different device.
- `npm start -- --ios` — start Metro and open the simulator immediately.
- `npm run ios` — open with an iOS simulator (requires macOS and Xcode).
- `npm run ios:release` — select an iOS device and build/install Release with the JS bundle embedded; Metro is not started.
- `npm run android` — open with an Android emulator (requires Android SDK).
- `npm run android:release` — build/install a signed Android Release with embedded JavaScript (requires Android SDK and release signing environment variables; see [Android releases](ANDROID_RELEASE.md)).
- `npm run android:apk:debug` / `android:apk:unsigned` / `android:apk:release` — build debug, unsigned packaging, or signed release APKs without Android Studio.
- `npm run web` — browser preview.
- `npm test` — run the focused test suite.
- `npm run typecheck` — TypeScript checks.
- `npm run lint` — ESLint checks.
- `npm run export` — bundle iOS, Android and static web assets.

Use an Expo Go version compatible with the installed Expo SDK, or a development build.

## Connections and startup

Use **Add connection** for the first Cloud or self-hosted server. For additional servers, open **Settings → Connection setup**. Each connection has an independent local ID, API key, site list and selected site. Two connections can use the same server URL.

1. **Test Connection** checks the current draft against Rybbit. Changing the draft invalidates the result. Failed tests leave saved profiles untouched.
2. **Save & Continue** makes the verified connection active and returns to startup. Adding a connection keeps existing profiles. Editing replaces only the chosen profile and gives it a new ID.
3. Startup restores the active connection and its selected site from local storage. Without a selection, it uses the first cached site or discovers sites on the first load. An empty result is cached too. Use **Refresh sites** after changing access in Rybbit.
4. **Switch site** shows sites from all saved connections. Selecting a site activates its connection. **Switch** in Connection setup restores that connection’s previous selection. If a refresh fails, the app retains the previous catalog and reports the error for that connection.

To remove a connection, swipe left on the native row or use the web remove button, then confirm. Removing the active connection leaves the others available for explicit selection. See [storage and cleanup](../src/storage/README.md) for what happens to credentials, site lists and report history.

Rybbit requests use Bearer authentication and omit cookies. Browser previews require server CORS support and keep connections in memory only. Test with a key that can discover organizations and sites and read analytics. Event names and properties can require `events:read`.

## Analytics screens

Dashboard, Explore and their analytics details share the current connection, site, analytics timezone, date range and traffic filters. The date range survives restarts and connection changes. Switching connections or sites clears filters.

| View | Date range and filters |
| --- | --- |
| Dashboard and Explore | Shared preset or inclusive custom dates with the active filters |
| Realtime list | Latest 100 sessions in the past 30 minutes, independent of Dashboard filters |
| Visitor profile | Starts on Today with its own filters. The activity calendar queries counts independently of the profile date range. |
| AI report | Seven complete days ending yesterday, with the active filters applied to both comparison periods |
| iOS widget | Unfiltered totals covering up to seven days. Opening the widget clears filters and keeps the app’s date range. |

### Dashboard and metric trends

Each of the six cards opens **Metric Trends** at the selected chart. A failed comparison leaves current metrics visible. Short landscape windows show one chart at a time. Taller windows show the scrollable list. The fullscreen button expands a chart within the current window.

Today spans 00:00–24:00 in the analytics timezone. The current interval is dashed, future intervals stay empty and Yesterday provides a full-day comparison when available. Tap a metric or Traffic detail chart to inspect a bucket. Screen readers can increment or decrement the selection, and the web preview supports arrow keys.

Reports are generated on demand using the active Ollama, OpenRouter or Custom provider. Opening a saved report reads local history. See [provider setup](../README.md#ai-reports) and [report inputs (简体中文)](ai-reports/README.md).

### Explore

- Open Traffic for Visitors and Pageviews. Under Referrers, switch between Referrers, Channels and the five UTM dimensions. The full list keeps the selected dimension and loads more pages on demand.
- Tap a source or browser name to filter server queries. Selecting a different value replaces that dimension. Selecting it again removes it. Different dimensions combine.
- Content, Technology, Locations and Events preview up to five rows. Open a section for the full ranking. Expand a browser or operating system for up to ten versions, or a custom event for property values and counts.
- Weekly Trends shows a weekday-by-hour heatmap for six metrics. Each cell averages the available buckets for that weekday and hour. Missing values remain unavailable.

The site switcher, site list, Settings, referrer rankings and iOS widget use [DuckDuckGo favicons](PRIVACY.md#network-access). The app fetches the widget image and shares a small PNG with the extension. Browser artwork is [bundled with the app](../assets/icons/browser-logos/README.md).

### Realtime

The list refreshes every 30 seconds while focused and active. Pull down or use the navigation bar button to refresh manually. Failed refreshes retain the last successful result. Green dots indicate activity within five minutes. Timezone-less session timestamps are treated as UTC.

Tap a session to open its visitor profile. The profile shows available stats, acquisition, device details, Top Pages, Events, an activity calendar and journeys. Tap a calendar day to select that date within the profile. If the session has no visitor ID, the screen shows session details only.

## Project Structure

- `src/app/` contains Expo Router layouts and thin route files.
- `src/features/` implements connection setup, site selection, analytics screens, Settings and widgets.
- `src/api/rybbit/` handles Rybbit requests and runtime response validation.
- `src/api/ai/` shares report logic across the Ollama, OpenRouter and Custom clients.
- `src/storage/` manages credentials, site catalogs, preferences and report history.
- `src/stores/` restores the session, language and appearance.

See also the focused [API documentation](../src/api/rybbit/README.md), [storage documentation](../src/storage/README.md), and [session documentation](../src/stores/README.md).

## iOS / Android Builds

`npm run ios` and `npm run android` generate native projects as needed and build locally. iOS requires macOS and Xcode; Android requires a configured Android SDK and an emulator or connected device. The generated `ios/` and `android/` directories are ignored by Git. Keep native configuration in `app.json` and config plugins, then apply it through Expo prebuild.

For an iPhone build that launches without Metro, run `npm run ios:release`. It uses Expo's device picker, builds Release with the JS bundle embedded, and does not start Metro. Debug builds require the development server (`npm start -- --metro-only`) to remain reachable from the phone. The local `with-ios-script-sandboxing` config plugin disables Xcode User Script Sandboxing for the app project so Metro can read project files and write the embedded Release JS bundle. After adding or changing this plugin, run `npx expo prebuild --platform ios --no-install` to apply it before building from Xcode.

The current source retains the initial release values of app/package version `0.1.0`, iOS `buildNumber: "1"`, and Android `versionCode: 1`, following the [Expo SDK 57 app configuration](https://docs.expo.dev/versions/v57.0.0/config/app/). See the [release record](RELEASE_STATUS.md) to identify the published APK and its source tag. After changing native version or branding configuration, run `npx expo prebuild` for the target platform and rebuild to apply it to an existing generated project. Android Expo modules are configured to build from source. The release signing plugin produces unsigned release APKs unless all release signing variables are supplied; it does not reuse the template's debug key. See [Android build, signing and F-Droid preparation](ANDROID_RELEASE.md).

## Troubleshooting

### Xcode, Metro, and native toolchains

For **Xcode Debug on a physical iPhone**, start Metro with `npm start -- --metro-only --lan --port 8081` before pressing Run, keep it running, and connect the phone and Mac to the same reachable local network. A USB connection alone does not supply the JS bundle. If launch reports `No script URL provided` / `unsanitizedScriptURLString = (null)`, open `http://<Mac-LAN-IP>:8081/status` in Safari on the phone; it should show `packager-status:running`. If it cannot connect, check MyRabbit's Local Network permission in iOS Settings and any VPN/firewall blocking the connection. If the Mac's IP or Metro port has changed, rebuild the Debug app so its embedded `ip.txt` / `RCTMetroPort` match, then stop and relaunch it. For simulator-only development, Metro can use `npm start -- --localhost --port 8081`. Use a Release build when the app must launch with Metro stopped; switching Xcode's Run configuration to Release embeds the JS bundle during the build.

Xcode 27 requires the UIKit scene lifecycle at launch. This SDK 57 project uses Expo 57.0.23 or newer with `expo-build-properties` and `ios.enableSceneSupport: true`, as described in the [versioned Expo documentation](https://docs.expo.dev/versions/v57.0.0/sdk/build-properties/#pluginconfigtypeios). After updating dependencies, run `npx expo prebuild --platform ios`, then rebuild the app from `ios/MyRabbit.xcworkspace` (or use `npm run ios`). Prebuild updates the generated AppDelegate and scene manifest; rebuilding an older generated project can succeed but crash immediately with “UIScene life cycle is required”.

For Xcode 27.1 / Swift 6.4, `expo-build-properties` sets `ios.usePrecompiledModules: false` so Expo modules compile with the active toolchain. The SDK 57 precompiled Swift 6.3.1 modules can fail to import with `cannot find type '__ObjC::expo' in scope` followed by an `ExpoModulesCore` compiler/SDK mismatch. Apply this setting with `npx expo prebuild --platform ios` before rebuilding Release. The first native build takes longer because Expo modules are built from source; React Native's prebuilt core remains enabled.

Xcode 27.2's **Update to recommended settings** can set the Expo pod's deployment target to `$(RECOMMENDED_IPHONEOS_DEPLOYMENT_TARGET)`, which resolves to iOS 17.0. MyRabbit still targets iOS 16.4, so Swift fails to import Expo. From the repository root, run `(cd ios && pod install --deployment --no-repo-update)` to regenerate the Pods project from `Podfile.lock`. Reopen `ios/MyRabbit.xcworkspace`, choose **Product → Clean Build Folder**, and rebuild. Skip recommended-settings updates for the generated Pods project to preserve the targets selected by CocoaPods.

After switching Xcode/SDK versions, ExpoModulesJSI may also reuse an incompatible cached framework even when the Swift version is unchanged ([upstream issue](https://github.com/expo/expo/issues/50365)). After prebuild/Pod installation, rebuild its device slice with Expo's own script before building the app:

```sh
PODS_ROOT="$PWD/ios/Pods" PLATFORM_NAME=iphoneos bash node_modules/expo-modules-jsi/apple/scripts/build-xcframework.sh --clean
```

Use `PLATFORM_NAME=iphonesimulator` instead when targeting a simulator. This regenerates JSI build artifacts without editing generated interfaces or dependency source files.

### Expo Go tools button

The blue floating gear in Expo Go is the development menu's **Tools button**, not a MyRabbit settings control. Hide it in the Expo developer menu by turning off **Tools button**. MyRabbit's settings entry is the bottom Settings tab; no floating settings control is rendered by the app.

## UI Baseline and Branding

The app icon and web favicon use [myrabbit-logo.png](../assets/images/myrabbit-logo.png). The native launch screen uses [myrabbit-splash.png](../assets/images/myrabbit-splash.png). The native launch screen keeps the centered rabbit logo visible while the saved appearance, connection and site restore, then opens the app. Native icon and launch-screen changes require rebuilding the app; Expo Go does not preview the final native branding. Verify launch branding with a Release build (`npx expo run:ios --configuration Release`), since development builds can show Expo loading UI.

Selected tab bar icons and labels use violet; inactive tabs use gray. Navigation, native pickers, sheets, keyboards, charts and the status bar follow the selected appearance.

Initial analytics, chart, realtime, referrer, and site-list loads show pulsing skeletons shaped like their content. With reduced motion enabled, the placeholders stay still. Pull-to-refresh keeps loaded content visible while updating.

In **Settings → Appearance → Theme**, choose **Auto**, **Light**, or **Dark**. Auto is the default and follows system appearance changes, including after returning from a fixed mode. Your choice is stored separately in AsyncStorage on native and web and restored before revealing the app. Changing appearance preserves the active site, date range, loaded data and chart inspection. Storage failures retain the active mode and show a retryable error in Settings; they do not affect credentials. Light uses pale gray backgrounds, white cards and a darker violet accent. Dark retains the Soft Dark `#212121` background, `#2C2C2E` opaque cards, subtly elevated gray controls, and restrained `#A78BFA` violet accent. The native launch screen follows the system until JavaScript restores a saved override; native appearance/launch configuration changes require rebuilding. Colors, spacing, typography, corner radii and layout dimensions live in `src/constants/theme.ts`; shared surfaces, metric cards and section headings live in `src/components/analytics-ui.tsx`. Dashboard metrics use a compact two-column grid with tabular numbers and explicit previous-period comparisons when available. At larger system text sizes, metrics and inline date controls stack vertically. The floating tab bar retains the existing iOS 26 navigation baseline and uses native Liquid Glass when supported. Reduce Transparency and unavailable glass APIs use an opaque fallback matching the active theme. UI icons use `lucide-react-native` with Expo-compatible `react-native-svg`; native hosting controls and Settings rows use `@expo/ui`. On iOS, Settings action rows size to their content and scroll with the page and privacy note. This design baseline does not change the minimum supported OS version.

On iOS, the bottom tabs use a floating glass surface when supported; Web uses a matching translucent surface, while Android keeps its standard bottom bar. Tab content stays clear of the floating bar and safe areas; standalone connection screens retain their own safe-area padding.

## Testing

Run `npm test` for focused tests covering connections, storage, analytics, AI reports and widgets, plus `npm run typecheck`, `npm run lint` and `npm run export` for project validation. Tests use synthetic credentials and mocked network/platform boundaries; they do not contact your server or access your real Keychain.

Connection testing makes one authenticated `GET /api/organizations` request with a 10-second timeout. It distinguishes invalid URLs, network failures, timeouts, 401/403, unexpected payloads and server errors. Successful validation confirms this endpoint is accessible, not every analytics permission. Web networking may require server CORS configuration.

An export verifies bundling for iOS, Android, and static web; it does not verify native launch, icon rendering, device behavior, or a live Rybbit connection. For connection or navigation changes, exercise the affected flow on the relevant platform and record what was actually tested.
