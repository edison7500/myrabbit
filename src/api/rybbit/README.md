# Rybbit API

## Requests and site discovery

`request.ts` provides Bearer-authenticated JSON requests, cancellation, bounded timeouts and typed errors. Browser cookies are omitted. `client.ts` loads credentials from platform storage for site discovery, Dashboard overview requests and bucketed traffic trends. Date ranges are serialized with Rybbit Web’s inclusive calendar, relative-minute, all-time, adaptive-bucket and IANA-timezone semantics. External payloads are validated before reaching the UI.

[Connection testing](../../features/onboarding/connection-test.ts) makes one `GET /api/organizations` request with a 10-second timeout. It validates the unsaved draft and organization IDs. A successful result allows saving but does not establish site or analytics access.

Site discovery loads the requested connection by local ID and fetches each organization’s sites. This lets the site switcher refresh multiple catalogs without changing the active connection. Analytics requests check the active server URL and, when supplied, the connection ID before using its credentials. Removing a connection is a [local storage operation](../../storage/README.md).

Reference endpoints include [organizations](https://rybbit.com/docs/api/organizations/list), [sites](https://rybbit.com/docs/api/organizations/sites), [overview](https://rybbit.com/docs/api/overview/overview) and [time series](https://rybbit.com/docs/api/overview/time-series).

## Dashboard and widgets

[`analytics-context.ts`](analytics-context.ts) builds credential-free query identities and serializes date, timezone and filter parameters. Dashboard and Explore share these parameters. AI reports reuse the filters for [two fixed seven-day periods](../../../docs/ai-reports/README.md).

iOS widgets reuse the overview requests, Dashboard number formatting, and `metricChange` calculations. The [widget sync code](../../features/widgets/widget-sync.ts) reuses unfiltered Dashboard results when the range matches and the request is still for the current reporting day. Otherwise it requests unfiltered metrics and a comparison for the widget period. Longer presets use Last 7 Days and longer custom ranges use their final seven days. No credentials or raw responses enter the widget cache. Nullable no-session overview ratios/duration are normalized to unavailable fields while zero counts remain data, matching the [official metrics definitions](https://github.com/rybbit-io/rybbit/blob/9cee0e9007ecb574533a4a2f28623b78f84b18a1/server/src/services/siteMetrics/siteMetrics.ts); older versions may omit optional metrics.

Dashboard metric details reuse `/overview` and `/overview/time-series` for all six KPIs. The traffic parser preserves and validates optional `sessions`, `pages_per_session`, `bounce_rate` (0–100) and `session_duration` fields alongside Users/Pageviews. Details read the selected field directly; they do not derive ratios or durations from other totals. A missing selected series on an older self-hosted server produces a retryable compatibility message; unavailable Yesterday metrics leave the current series visible. Verified against the [official time-series reference](https://rybbit.com/docs/api/overview/time-series) and [bucketed query](https://github.com/rybbit-io/rybbit/blob/master/server/src/api/analytics/getOverviewBucketed.ts) on 2026-10-20; this does not establish a minimum server version.

## Realtime and visitor profiles

`realtime.ts` validates `GET /api/sites/:site/sessions` with `past_minutes_start=30`, `past_minutes_end=0`, `page=1`, and `limit=100`. It uses the selected server/site independently of the Dashboard date range, loads credentials only for each request, and sorts by latest session activity. Nullable metrics display as unknown rather than zero. Missing or duplicate session IDs and malformed timestamps reject the payload with a server-version message. The Realtime table polls every 30 seconds only while focused and active, cancels outstanding requests when paused, and retains the last successful response on errors. This bounded table is the latest 100 sessions, not an exhaustive visitor count. Green dots use a five-minute activity window. Anonymous names are generated locally, not supplied by the API.

The site header gets the [unique visitor count](https://rybbit.com/docs/api/overview/live-visitors) from `GET /api/sites/:site/live-user-count?minutes=5` alongside each session refresh. Zero is a valid count. If the request fails or returns invalid data, the header hides the indicator and the session list continues to refresh.

See [Sessions](https://rybbit.com/docs/api/sessions/list), [common relative-time parameters](https://rybbit.com/docs/api/getting-started), and [polling guidance](https://rybbit.com/docs/api/live-feed). Live compatibility with older self-hosted versions still requires verification against the configured server.

`session-timestamp.ts` normalizes timezone-less SQL timestamps as UTC, matching [Rybbit SessionCard](https://github.com/rybbit-io/rybbit/blob/master/client/src/components/Sessions/SessionCard.tsx). Explicit ISO offsets remain authoritative. Both start-time display and the five-minute activity indicator use the normalized instant; the activity clock advances on polling attempts even if the last successful data is retained.

[`realtime-visitor.ts`](realtime-visitor.ts) loads a visitor profile, the activity calendar, Top Pages, Events and journeys. The [profile screen](../../features/realtime/visitor-detail-screen.tsx) starts on Today with independent filters. Its calendar uses the visitor ID, timezone and filters independently of the selected dates. Rankings and journeys add a `user_id` filter. The selected session can supply fallback details for an unfiltered Today view. Rows without a visitor ID open a session-only view.

The [visitor session list](https://rybbit.com/docs/api/sessions/list) sends the profile dates, timezone and filters with `user_id` and pages of 10. Each row must match the selected identity. List event counts combine custom events and automatic interactions following [Rybbit’s session cards](https://github.com/rybbit-io/rybbit/blob/master/client/src/components/Sessions/sessionEventCount.ts). The [session detail](https://rybbit.com/docs/api/sessions/get) request uses `/sites/:site/sessions/:sessionId` with `limit` and `offset` for the entire session. Its recorded event total includes pageviews, and [timeline pagination excludes performance events](https://github.com/rybbit-io/rybbit/blob/master/server/src/api/analytics/sessions/getSession.ts).

## Explore

[`breakdown.ts`](breakdown.ts) validates `/metric` pages and preserves server order. Explore previews up to five rows per ranking. Referrers, Channels and UTM details paginate on demand. Content, Technology and Locations details follow all available pages and deduplicate raw values. See the [Explore dimension contract (简体中文)](explore-contract.md) for attribution, sorting and pending live comparisons.

- Source and browser selections add an `equals` filter per dimension. Selecting a second value replaces the first for that dimension.
- [Technology details](technology-details.ts) query `browser_version` or `operating_system_version` with the parent row’s exact value and a limit of ten.
- [Custom event properties](explore-charts.ts) request `/events/properties` with `event_name`. The client validates each key, value and count. The UI calculates shares within each property key.

Event rankings use `/events/names` (`eventName`, `count`), `/events/outbound` (`url`, `count`) and `/events/autocapture?type=button_click|form_submit|copy` (`value`, `count`). All preserve the selected context and use the shared authenticated request boundary. Each card isolates errors and cancels superseded requests. Older servers that lack autocapture endpoints show a retryable error instead of fabricated zeroes.

Weekly Trends requests `/overview/time-series` with `bucket=hour` independently of the Traffic chart’s adaptive bucket. Time-series SQL timestamps represent wall-clock buckets in `time_zone`; explicitly zoned ISO timestamps are converted to that timezone. Monday–Sunday × 24-hour cells average all returned buckets for that weekday/hour, matching Rybbit Web. Missing metrics/buckets remain distinct from real zeroes.

The October 15, 2026 source review covered the [metric query](https://github.com/rybbit-io/rybbit/blob/master/server/src/api/analytics/getMetric.ts), [event names](https://github.com/rybbit-io/rybbit/blob/master/server/src/api/analytics/events/getEventNames.ts), [outbound](https://github.com/rybbit-io/rybbit/blob/master/server/src/api/analytics/events/getOutboundLinks.ts), [autocapture](https://github.com/rybbit-io/rybbit/blob/master/server/src/api/analytics/events/getAutocaptureEvents.ts), [hourly query](https://github.com/rybbit-io/rybbit/blob/master/server/src/api/analytics/getOverviewBucketed.ts), [Weekly Trends UI](https://github.com/rybbit-io/rybbit/blob/master/client/src/app/%5Bsite%5D/main/components/sections/Weekdays.tsx). These source checks do not establish a minimum compatible self-hosted version.
