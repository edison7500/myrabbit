# Android releases and F-Droid status

## v0.1.2 for Android

The [v0.1.2 release](https://github.com/edison7500/myrabbit/releases/tag/v0.1.2) uses version code 3 and Android 7.0 or later. Both APKs were built on Linux from [`d7d7462`](https://github.com/edison7500/myrabbit/commit/d7d74624117737e72c5e2da054ad69da16685ca7) and signed on macOS. R8, resource shrinking and native library compression reduce the download size. The universal APK retains all four ABIs.

| Signed APK | Bytes | SHA-256 |
| --- | ---: | --- |
| `MyRabbit-0.1.2-3-release-arm64-v8a.apk` | 23,888,370 | `87876737c61385fff9a14bf682b0325231b565365c1d4634d3858c1ea164a994` |
| `MyRabbit-0.1.2-3-release.apk` | 49,576,058 | `6d8de9544ae7c92ec9ec91875aebcc38ed19313f554fef3db91554a17799eb3c` |

Both GitHub APKs and their checksum files matched the local originals after download. APK Signature Schemes v2 and v3 verified with the same certificate as v0.1.1, SHA-256 `82e57d1ffb7b36872ef5e60c9aed49436997a79d6dda8dfd9677dd99ade07ea6`.

On Android 13 in Redroid, the ARM64 APK updated the published v0.1.1 in place using ARM translation. The universal APK then ran on x86_64. Both passed cold starts, restarts and form validation. The previous installation had no saved connection. A separate test build with synthetic responses exercised saving, site switching, restart restoration, charts, Explore and Realtime. Physical devices and live Rybbit accounts were not tested.

## v0.1.1 for Android

The [v0.1.1 release](https://github.com/edison7500/myrabbit/releases/tag/v0.1.1) uses version code 2 and the same application ID, signing certificate, SDK levels and ABIs as v0.1.0.

- `MyRabbit-0.1.1-2-release.apk` and `MyRabbit-0.1.1-2-release.apk.sha256`
- APK SHA-256 `3463c68f0452392356db691c8b759d924499bb6404908c134493060885a8f921`
- Signing certificate SHA-256 `82e57d1ffb7b36872ef5e60c9aed49436997a79d6dda8dfd9677dd99ade07ea6`

The unsigned APK was built on Debian 13 x86_64 from a source snapshot based on `76adbaa` with the version and TypeScript configuration changes applied before commit. The snapshot SHA-256 is `8d8502e5b2e89e94f558bb366d76d85dd38a52155d016dc663913148c01c44b8`. Signing on macOS passed APK Signature Scheme v2 and v3 verification. On Android 13 in Redroid, the signed APK launched and opened the connection setup screen. Physical-device testing, a clean rebuild from the tag and F-Droid validation remain pending.

## v0.1.0 archive

Updated on **2026-10-26** after reviewing the public repository, GitHub release and matching local APK. Linux x86_64 validation is the next planned step and has not been run. This record does not establish F-Droid acceptance or physical-device behavior.

### Published Android release

- Public source: [edison7500/myrabbit](https://github.com/edison7500/myrabbit), under MIT with retained Expo notices.
- [v0.1.0](https://github.com/edison7500/myrabbit/releases/tag/v0.1.0) was published on **2026-10-23**. Its tag resolves to `7e13d3c3abd287514d2eca803416922ad0fec069`.
- Release assets: `MyRabbit-0.1.0-1-release.apk` and `MyRabbit-0.1.0-1-release.apk.sha256`.
- APK SHA-256: `42c2e5bbc353264d4842c92e65174a0a0457e28bff02dd12f9cf91387ccfa123`.
- Signing certificate SHA-256: `82e57d1ffb7b36872ef5e60c9aed49436997a79d6dda8dfd9677dd99ade07ea6`.

The local release APK's computed hash matches the published GitHub asset digest. Android build tools verified its APK Signature Scheme v2 signature, certificate name `CN=MyRabbit Release` and RSA 4096-bit key. This review did not download the remote APK again or verify keystore backup/recovery.

| APK property | Verified value |
| --- | --- |
| Application ID | `im.jiaxin.myrabbit` |
| Version name / code | `0.1.0` / `1` |
| Minimum / target SDK | `24` / `36` |
| Included ABIs | `armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64` |
| Permissions | Internet, vibration, network state, biometric/fingerprint and the app's generated non-exported receiver permission |
| Blocked template permissions | External-storage read/write and system overlay are absent from the inspected APK |

### Source provenance to resolve

The matching local APK's ignored `.build-info.json` records `sourceCommit: 0acfd636643841081cb5c71eb114f1d60a8293d6`, `workingTreeDirty: true` and `platform: darwin`. The published tag points to the later `7e13d3c…` commit. This does not prove the source contents differ, but a clean build of the tagged source has not been demonstrated.

Follow [Linux x86_64 build validation](LINUX_BUILD.md), retain the clean source commit and logs, and investigate differences before claiming reproducibility or upstream signature reuse. An unsigned rebuild will have a different whole-file hash from a signed APK. Keep the existing release/tag intact; source fixes should receive a new release and increased version code.

### Prepared

- App/package version `0.1.0`, Android version code `1`, stable application ID `im.jiaxin.myrabbit`.
- Local command-line debug, unsigned release and explicitly signed release build commands, artifact checksums and source/dirty-state sidecars.
- Config plugin overriding Expo's debug signing for release; missing/partial signing configuration and the default debug alias are rejected for signed builds.
- Android Expo modules configured to build from source; OTA updates explicitly disabled.
- Unused template external-storage/overlay permissions blocked; SecureStore backup/transfer exclusion rules configured.
- MIT app notice alongside the retained Expo notice, Android listing text, 512 px icon derived from the existing logo, initial changelog, privacy documentation and signing/update guidance.
- Disabled F-Droid build metadata draft, with missing toolchain/scanner/release prerequisites documented.

## Earlier preparation checks

The following results were recorded on **2026-10-21**, before publication. They have not been rerun on Linux or against the final release tag as part of this documentation update:

| Check | Result / limit |
| --- | --- |
| Node / npm / JDK | Node 24.21.0, npm 11.19.0, Homebrew OpenJDK 17.0.20.1 on macOS |
| `npm ci --offline --no-audit --no-fund` | Passed using the existing local npm cache; registry/network installation was not tested |
| `npm test` | 151 tests passed, including mocked build/signature-failure handling, signing-environment isolation and configuration checks; mock build tests do not produce APKs |
| `npm run typecheck` / `npm run lint` | Passed |
| `npm run export` | iOS, Android and static web bundles passed; this does not build/install an APK |
| Android Expo prebuild | Passed; generated `versionName` is `0.1.0`, signing override and SecureStore backup references are present, blocked permissions use manifest removal directives |
| Android autolinking resolution | 17 modules resolved; `configuration.buildFromSource` is `[".*"]`; this check did not verify actual Gradle dependency selection |
| npm license metadata | All 886 lockfile package entries have recorded license expressions; no missing license field or proprietary expression was identified in that metadata review. This is not a source/license or native dependency audit |
| Selected dependency checks | `expo-updates`, `expo-dev-client` and `@react-native-firebase/app` were absent in the installed dependency tree; this is not a complete tracking-SDK/APK scan |
| npm software bill of materials | Generated CycloneDX 1.5 inventory at `artifacts/release-audit/npm-sbom.cdx.json` with 792 components from this installed macOS npm tree; Android/Maven dependencies are not included |

## F-Droid validation

On **2026-12-26**, the [packaging recipe](../fdroid/im.jiaxin.myrabbit.yml) was tested on Debian 13 x86_64 with fdroidserver 2.4.6 and [fdroiddata at bb1aeea](https://gitlab.com/fdroid/fdroiddata/-/tree/bb1aeeaf49008f7824d4e39ca4464f2295d405cc). The source was the unmodified v0.1.2 tag (`d7d74624117737e72c5e2da054ad69da16685ca7`). The packaging steps ran in a disposable checkout on `asm201`. The test used a fresh Git clone with `--no-refresh`, existing npm and Gradle caches, and the SUSS rules downloaded that day. It used Node 24.21.0, npm 11.19.0, JDK 17, Gradle 9.3.1, SDK 36 and NDK 27.1.12297006.

**Passed** `fdroid build --test --stop --no-refresh --scan-binary im.jiaxin.myrabbit:3`. The first Gradle run exhausted the default 512 MiB metaspace during `lintVitalAnalyzeRelease`. With a 3 GiB heap and 1.5 GiB metaspace, a clean retry passed including Android lint, R8 and APK scanning. Gradle took 18 minutes 52 seconds. The test used the local F-Droid toolchain. Official build-server validation and publication remain pending.

- `fdroid rewritemeta` and `fdroid lint` passed. After GitHub refreshes on Linux failed with TLS errors, `fdroid checkupdates` ran against the freshly cloned Git history on Linux and directly against GitHub on macOS. Both found 0.1.0 (1), 0.1.1 (2) and 0.1.2 (3), excluding the snapshot tag.
- After npm installation and Expo prebuild, the baseline scan reported 134 errors and nine warnings. The standalone `fdroid scanner` downloaded and verified Node in an empty Node cache and reported zero problems. A scan of the F-Droid source archive with the recipe confirmed zero errors and zero warnings. Without the single exception it flagged only the checksum-pinned Linux Hermes compiler. See the [cleanup rationale](../fdroid/README.md#what-happens-before-the-source-scan).
- The unsigned universal APK was 49,470,811 bytes with SHA-256 `4850f0ac09797d30f56fb5005fcd8f10fe5f6bcaee0222a5e91b5d9cf96dbbdb`. Independent APK scanning, ZIP integrity and alignment checks passed. Package, version, minimum and target SDKs (24 and 36), permissions and four ABIs matched the GitHub release. The release runtime dependency report resolved Expo source projects, React Native 0.86.3 and Hermes 250829098.0.17.
- Comparing uncompressed entries with the upstream unsigned universal APK showed 40 different native libraries across the four ABIs. The other 1,167 entries matched. Upstream signature reuse has not been verified.
- A separate checkout of the same tag passed typecheck, lint and all three Expo exports. Linux passed 410 tests and skipped one iOS test because Ruby was unavailable. Both tests in that file passed on macOS.

## Remaining F-Droid work

- **Device and screenshots:** the [0.1.1 phone screenshots](../fastlane/README.md#phone-screenshots) were captured on Android 13 in Redroid with sample data. The [physical-device acceptance record](ANDROID_RELEASE.md#device-acceptance-record) is still pending.
- **Signing:** the recipe uses independent F-Droid signing. Update the GitHub-specific upgrade instructions in the store changelog before submission. Verify reproducibility before considering upstream signature reuse.
- **Dependencies and network:** review the licenses and provenance of the resolved Maven dependencies and native build tools. Document the optional AI providers and default favicon requests when evaluating anti-features. Scanner results alone cannot establish license compliance.
- **Artwork/attribution:** the existing logo has been reused; its origin and redistribution rights need maintainer confirmation. Complete third-party attribution against the actual Android dependency graph.
- **Public history:** source and tag availability are confirmed. A complete tracked-file/Git-history secret audit remains unrecorded.
- **Policy:** the [inclusion policy](https://f-droid.org/docs/Inclusion_Policy/#quality-control) normally requires six months of active public development. The initial scaffold predates the public repository. Reassess in April 2027 using the public history and evidence of ongoing maintenance, or document an applicable exception.
- **Submission:** no RFP/MR URL or official listing is recorded in this repository. External submission status was not conclusively verified; check existing submissions before creating one. Check the [RFP instructions](https://gitlab.com/fdroid/rfp) before requesting packaging assistance.

Continue with the [release and packaging gates](ANDROID_RELEASE.md#release-and-packaging-gates) and [packaging instructions](../fdroid/README.md). Record the F-Droid review, official build and public listing independently.
