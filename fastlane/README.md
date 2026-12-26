# Android listing metadata

F-Droid can read `metadata/android/en-US/` from this directory without installing Fastlane. The v0.1.2 release changes Android packaging and retains the [v0.1.1 screenshots](https://github.com/edison7500/myrabbit/releases/tag/v0.1.1). The [local F-Droid build](../docs/RELEASE_STATUS.md#f-droid-validation) passed. Official inclusion remains pending.

- `title.txt`: application title.
- `short_description.txt`: fewer than 80 characters, without a trailing full stop.
- `full_description.txt`: features and prerequisites; keep it consistent with the tested APK.
- `changelogs/1.txt`, `changelogs/2.txt` and `changelogs/3.txt`: release notes by version code, at most 500 characters each.
- `images/icon.png`: 512 × 512 PNG derived from the app's existing `assets/images/myrabbit-logo.png`. Confirm artwork redistribution rights before publication.

## Phone screenshots

The [Android gallery](../README.md#android) uses the original PNGs in [phoneScreenshots](metadata/android/en-US/images/phoneScreenshots/). Keep the numbered files in display order when refreshing the [F-Droid listing assets](https://f-droid.org/docs/All_About_Descriptions_Graphics_and_Screenshots/).

| Files | Screens | Theme |
| --- | --- | --- |
| 1–3 | Dashboard, Explore, Realtime | Light |
| 4–6 | Metric Trends, Locations map, Technology | Dark |

We captured these 1080 × 2340 PNGs on Redroid running Android 13. A separate 0.1.1 Release build used the app’s Android UI with local sample responses for `paper.example`, its own package ID and a test signature. Keep API keys, real site names and visitor data out of captures. Physical-device testing is tracked separately.

The F-Droid build recipe is separate: [`fdroid/`](../fdroid/README.md). Privacy information is in [`docs/PRIVACY.md`](../docs/PRIVACY.md).
