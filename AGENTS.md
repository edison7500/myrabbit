# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

# MyRabbit

MyRabbit is a lightweight mobile client for Rybbit with first-class support for self-hosted instances. It communicates directly with the configured Rybbit server. Do not introduce a MyRabbit backend or proxy.

## Stack and development

- Expo SDK 57, React Native, React 19, TypeScript with strict mode, and Expo Router.
- Use Node.js 24 LTS (`.nvmrc`) and npm. Keep `package-lock.json` in sync with dependency changes.
- Use `npx expo install` for Expo/native dependencies to select compatible versions. Do not upgrade the SDK as part of unrelated work.
- Consult relevant skills in `.agents/skills/` for Expo routing, native UI, data fetching, animation, and native modules. Preserve the existing project structure; do not reorganize it solely to match a new-project example.

## Project structure

- `src/app/`: Expo Router layouts and thin route files. Keep feature implementation outside the route directory.
- `src/features/`: Connection setup, site selection, Dashboard, metric details, Realtime, Explore, Settings and widgets.
- `src/components/`: Shared screen and UI components.
- `src/constants/theme.ts`: Shared visual tokens.
- `src/api/rybbit/`: Rybbit requests, API types, and runtime response validation.
- `src/storage/`: Connection configuration and platform-specific persistence.
- `src/stores/session.tsx`: Startup restoration, connection status, and selected site metadata.
- `src/storage/connection-config.ts` defines the runtime connection profiles. `src/types/instance.ts` contains separate metadata types.
- Use the `@/` alias for imports from `src/`.

## UI style

- Use iOS 26 as the current visual and interaction design baseline for the app.
- Keep layouts, navigation, controls, typography, spacing, and visual effects consistent with that baseline while preserving the Lucide icon preference below.
- Do not adopt iOS 27 beta or preview design changes. After its official release, verify Apple's released guidance and reassess the UI before making a deliberate update.
- This is a design baseline, not a minimum deployment target. Do not change supported OS versions or dependencies solely to enforce the visual style.

## Icons

- Use Lucide for application UI icons. In React Native screens, including their Expo Web rendering, use `lucide-react-native` with the Expo-compatible `react-native-svg` dependency. Reserve `lucide-react` for DOM-only React code.
- Import named icons explicitly. Keep icon sizes, stroke widths, and colors consistent with the surrounding UI and shared theme.
- Do not introduce another UI icon library or use emoji/text glyphs as substitutes for UI icons. This preference takes precedence over icon-library recommendations in skills.
- Give icon-only controls accessible labels; decorative icons should not duplicate the control's accessible name.

## Current behavior

- Multiple Cloud and self-hosted connections are supported. Adding or editing a connection requires a successful test of the current draft.
- Native builds store a separate credential per connection in SecureStore, connection profiles in AsyncStorage, and site catalogs and selections in SQLite. Web previews keep connections and sites in memory only.
- Startup restores the active connection and selected site before opening Dashboard. Without a selection it checks the cached catalog or discovers sites. The main tabs require a connection and a selected site.
- Dashboard and Explore share a saved date range and temporary traffic filters. Realtime has a separate 30-minute session list and visitor profiles.
- Optional AI reports use the seven complete days ending yesterday. iOS widgets show unfiltered metrics for up to seven days. See docs/PRIVACY.md for data sent to AI providers and the favicon service.
- Check current code before making changes; do not assume every acceptance criterion from the original issue is implemented.

## Authentication and data boundaries

- Use a manually created Rybbit API key. Do not implement username/password login or depend on Rybbit browser sessions.
- Authenticate with `Authorization: Bearer <api_key>` and omit browser cookies. Never put keys in URLs or query parameters.
- Keep API keys out of shared application state, route parameters, normal local storage, logs, analytics, and error reports. Transient input and request memory are necessary; native credential persistence belongs in SecureStore.
- Preserve the web memory-only credential behavior. Do not silently substitute browser localStorage for SecureStore.
- Support configurable server URLs. Keep URL normalization centralized and do not disable TLS verification to accommodate self-hosted installations.
- For saved connections, store only non-sensitive metadata and credential references in ordinary storage, with an independent secure credential per instance.

Connection removal is local to the chosen profile, credential, site catalog and selection. It does not purge AI report history. Never delete Rybbit server sites or analytics data when removing a connection.

## API and navigation changes

- Verify endpoint paths, authentication requirements, and response shapes against current official Rybbit documentation or source. Account for self-hosted version differences.
- Validate external JSON at runtime; TypeScript assertions alone do not validate responses.
- Preserve loading, empty, failure, and retry states. Requests should have cancellation and bounded timeouts.
- Distinguish authentication failure from insufficient permissions where the response allows it. A network failure must not clear stored credentials.
- Changes to connection validation should validate before committing credentials and handle partial storage failures. Do not treat a successful local save as proof of API authentication.
- Preserve startup readiness and route guards. Do not reintroduce scaffold preview links that bypass connection/site requirements.
- Browser API access requires the Rybbit server's CORS support; do not add a proxy to work around it.

## Verification

- `npm ci`: install locked dependencies.
- `npm start` starts Expo. Use `npm run ios` and `npm run web` on the Mac. Run `npm run android` on `asm201`.
- Run `npm run typecheck` and `npm run lint` for code changes.
- Run `npm run export` for routing, dependency, app configuration, or cross-platform changes. It bundles iOS, Android, and static web output; it does not prove native runtime behavior.
- For navigation or connection changes, exercise the affected flow on the relevant platform. Report which platforms were actually tested and any checks that could not run.
- Add focused tests for substantial logic when appropriate. Documentation-only changes do not require application builds.

## Shared Android and iOS versions

- Keep both platforms in sync in the same commit, even when releasing only one platform. Use `app.json`'s `expo.version` for Android `versionName` and iOS `CFBundleShortVersionString`. Match it in `package.json` and the root package entries in `package-lock.json`.
- Whenever Android `expo.android.versionCode` changes, set `expo.ios.buildNumber` to its decimal string (e.g. `3` and `"3"`). Update the version references in `docs/DEVELOPMENT.md`. Check both values before committing. Do not bump iOS independently or increment either platform just to repeat an audit.
- Apply iOS changes through Expo prebuild. Both MyRabbit and MyRabbitWidgets must carry the shared version and build number. Keep generated Xcode files out of Git.

## Android builds and releases

Run **all native Android builds on `asm201`** over SSH, including debug, QA and release builds. Source sync to `asm201` is authorized for these builds. **Sign release APKs only on the Mac** with the existing MyRabbit key. Never copy the keystore, signing configuration, passwords, API keys or `.env` files to the build host. If the host or key is unavailable, report the blocker. Do not switch build hosts or generate a replacement key.

For an Android release request, complete the following steps in order. A build-only request stops before publication.

1. **Prepare the source.** Check the latest GitHub release. Update the shared version, increment Android `versionCode` and synchronize iOS `buildNumber` following [Shared Android and iOS versions](#shared-android-and-ios-versions). Keep `im.jiaxin.myrabbit`. Update the README and Fastlane changelog. Commit the release changes, record the commit SHA and sync only the required source from that commit to a fresh directory on `asm201`. Verify the source archive SHA-256 there.
2. **Build unsigned APKs.** On `asm201`, use Node 24, JDK 17 and the Android SDK. Run `npm ci`, then `npm run android:apk:unsigned -- --abi arm64-v8a` and `npm run android:apk:unsigned` for the four-ABI universal APK. Save each R8 mapping before the next build. Return the APKs, checksums, build records and mappings to the Mac. Keep audit files private under `artifacts/release-audit/<version>/`.
3. **Sign on the Mac.** Verify both unsigned hashes, package ID, version, ABIs, SDK levels, permissions and alignment. Use `apksigner sign` on the transferred APKs. The npm signed-release scripts rebuild the app, so skip them for this workflow. Verify v2/v3 signatures and the previous release's certificate fingerprint with `apksigner verify --verbose --print-certs`. Generate a fresh `.sha256` for each final signed filename.
4. **Test before publishing.** Require passing `npm test`, `npm run typecheck`, `npm run lint` and `npm run export`. Test both signed APKs on Redroid on `asm201`, including an in-place upgrade from the previous GitHub release, cold starts, restarts and connection validation. Exercise saved-site restoration, charts, Explore, Realtime and changed flows. Isolate synthetic data in a separate QA package. Report emulation, ARM translation, mock data and untested scenarios explicitly. Resolve failures and retest before publishing.
5. **Publish to GitHub.** Push the tested commit and tag it as `v<version>` in `edison7500/myrabbit`. Preserve previous tags and releases. Publish as Latest with release notes, both tested signed APKs and both checksum files. Re-download all four assets, compare them with the local originals and recheck signatures before switching the website.
6. **Update the website.** Follow `../myrabbit-pages/README.md`. Update both languages, versioned links, signed sizes, hashes, verification commands and release QR code. Make ARM64 the primary download and keep the universal option visible. Preview on mobile and desktop, commit and push the site changes. Verify production deployment. If the push does not publish the update, run `wrangler pages deploy public --project-name myrabbit --branch master` from `../myrabbit-pages`. Verify both download links, checksums and QR code on `myrabbit.jiaxin.im` and `myrabbit.pages.dev`. Record the release and test results in `docs/RELEASE_STATUS.md`.

## iOS Archive size audits

Run requested audits on the **Mac** with the existing Apple Development signing identity. Keep archives, IPAs, dSYMs, maps, logs and reports private under `artifacts/release-audit/ios-<version>-<buildNumber>/`. Use a fresh output directory for repeat runs. An audit does not authorize uploading to App Store Connect, publishing artifacts or applying optimizations.

1. **Prepare.** Check the shared versions above. Record the commit SHA, local changes, Node and Xcode versions. Use Node 24 and locked dependencies. Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run export`. Run `npx expo prebuild --platform ios --no-install` and then `(cd ios && pod install)`.
2. **Archive.** Set `audit` to the absolute output directory. From the repository root, run `xcodebuild -workspace ios/MyRabbit.xcworkspace -scheme MyRabbit -configuration Release -destination 'generic/platform=iOS' -archivePath "$audit/MyRabbit.xcarchive" archive`.
3. **Export all variants.** Create `$audit/ExportOptions.plist` with `method=debugging`, `signingStyle=automatic`, `teamID` from `expo.ios.appleTeamId`, boolean `stripSwiftSymbols=true` and the literal string `<thin-for-all-variants>` for `thinning`. Run `xcodebuild -exportArchive -archivePath "$audit/MyRabbit.xcarchive" -exportOptionsPlist "$audit/ExportOptions.plist" -exportPath "$audit/export"`. If `ipatool` cannot locate `metal-package`, check `xcodebuild -showComponent MetalToolchain`, install it if missing with `xcodebuild -downloadComponent MetalToolchain`, confirm `xcrun --find metal-package` and retry the export from the same archive.
4. **Verify.** Test each IPA's ZIP integrity and unpack it separately. For the archive and each exported app, run `codesign --verify --deep --strict` on the app and check both the app and Widget Info.plists. Verify bundle IDs, `CFBundleShortVersionString` and `CFBundleVersion` against the shared settings. Check arm64, symbol stripping and matching executable/dSYM UUIDs.
5. **Report.** Use `export/App Thinning Size Report.txt` for estimated download and installed sizes by device variant. Report measured IPA bytes separately. Break down compressed and uncompressed sizes for the executable, React Native, Hermes runtime, JS bundle, assets, Widget and other dependencies. Record checks, limitations and untested scenarios. Only report App Store Connect sizes when available. Keep optimization experiments isolated and distinguish bundle-only savings from verified whole-app changes.

## Working conventions

- Keep changes within the requested scope and preserve unrelated work in the checkout.
- Do not hand-edit generated output such as `dist/`, `.expo/`, `expo-env.d.ts`, or `node_modules/`.
- Update `README.md` when setup instructions or user-visible behavior changes.
- Do not claim placeholders, prepared types, or successful bundles are completed features or device tests.
