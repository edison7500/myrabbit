# MyRabbit on F-Droid

[im.jiaxin.myrabbit.yml](im.jiaxin.myrabbit.yml) packages the [v0.1.2 release](https://github.com/edison7500/myrabbit/tree/v0.1.2) as one unsigned, four-ABI APK (version code 3). Use this file from the current checkout with the release commit pinned inside it. The tag itself contains an older draft. See the [validation record](../docs/RELEASE_STATUS.md#f-droid-validation) for the scope of testing and [Fastlane](../fastlane/README.md) for the store listing.

## Validate on Linux

Run Android builds on `asm201`. Use a fresh [fdroiddata](https://gitlab.com/fdroid/fdroiddata) checkout and install [fdroidserver](https://gitlab.com/fdroid/fdroidserver) in an isolated environment. Put OpenJDK 17 and Gradle 9.3.1 on PATH. Set ANDROID_HOME to an SDK with platform 36, build-tools 36.0.0, NDK 27.1.12297006 and CMake 3.22.1 and 3.30.5. The recipe fetches [Node 24.21.0 with npm 11.19.0](https://nodejs.org/dist/v24.21.0/SHASUMS256.txt) for Linux x86_64 and checks its SHA-256 before extraction. The archive can be cached in `~/.cache/myrabbit-fdroid/`.

From the fdroiddata root, with the current recipe copied to `metadata/im.jiaxin.myrabbit.yml`, run these steps in order. The update check and build both manage a disposable Git checkout under `build/`. Never point them at a working tree with local edits.

```sh
unset MYRABBIT_KEYSTORE_FILE MYRABBIT_KEYSTORE_PASSWORD MYRABBIT_KEY_ALIAS MYRABBIT_KEY_PASSWORD
export serverwebroot="$PWD"
fdroid rewritemeta im.jiaxin.myrabbit
fdroid lint im.jiaxin.myrabbit
fdroid checkupdates --allow-dirty im.jiaxin.myrabbit
fdroid build --test --stop --scan-binary im.jiaxin.myrabbit:3
fdroid scanner --exit-code tmp/im.jiaxin.myrabbit_3.apk
```

Keep the APK, its hash, the R8 mapping, both scan logs and the Gradle release dependency report private. Check the package, version, permissions, ABIs and absence of a signature. Do not use `--force` or `--skip-scan`.

## What happens before the source scan

- `init` starts at the repository root because Expo generates `android/`. npm installs the locked packages without lifecycle scripts. Expo consumes its template before the recipe removes it. The recipe drops the optional signing hook and debug keystore. F-Droid strips the remaining Gradle signing configuration.
- Expo autolinking builds Android modules from source. The recipe removes the redundant npm Maven repositories, Apple prebuilds and language packs, WebAssembly, unused SQLite extensions, DotSlash executables and non-Linux Hermes tools from the disposable tree. It preserves the native source projects.
- Five Android libraries reference legacy local React Native repositories. Two publishing scripts reference local Maven targets. The recipe removes those repository blocks in the pinned dependencies. Check the changes against the installed Gradle files whenever the lockfile changes.
- The only `scanignore` entry is the Linux x86_64 `hermesc` compiler required by the React Native release bundler. The lockfile pins `hermes-compiler@250829098.0.17` with npm integrity and the recipe checks the executable's SHA-256. A changed binary fails the build. See [F-Droid's Hermes provision](https://f-droid.org/docs/Inclusion_Policy/#build-transparency-and-reproducibility). This exception does not cover the runtime libraries in the APK.
- F-Droid removes Gradle wrapper executables and JARs. The build runs `gradle` from `android/` and checks its version before assembling the release.

## Updates and submission

Only stable `vMAJOR.MINOR.PATCH` tags qualify. F-Droid reads the version name and Android version code from `app.json`. For each new build, check the release commit, toolchain, Hermes hash, removal paths, Gradle repositories and scanner results. Keep the previous release tag intact.

Review the [remaining inclusion work](../docs/RELEASE_STATUS.md#remaining-f-droid-work) before opening a [merge request](https://gitlab.com/fdroid/fdroiddata/-/merge_requests). The recipe leaves signing to F-Droid. Switching from a differently signed GitHub installation will require reinstalling. Only configure upstream signature reuse after [reproducible build verification](https://f-droid.org/docs/Reproducible_Builds/).
