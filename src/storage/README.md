# Storage

## Connections and sites

On iOS and Android, [connection.ts](connection.ts) stores profiles and the active ID in AsyncStorage under `myrabbit.connections.v2`. A profile contains the local connection ID, hosting mode and normalized server URL. Each credential has a separate SecureStore entry. Reads check that its mode and URL match the profile before returning the API key.

On upgrade, the previous single connection keeps its SecureStore entry until edited or removed. Saving a tested draft stages a fresh credential before committing the profile index. Editing replaces only the chosen profile and assigns a new ID, even for the same server URL. The [web implementation](connection.web.ts) keeps profiles, credentials, site lists and selections in memory until refresh.

On native, [selected-site.ts](selected-site.ts) uses SQLite. `myrabbit.sites.db` stores site catalogs under the connection ID and sites under the pair of connection ID and site ID. Each connection can select one site. Existing selections are imported with their site metadata. Successful discovery updates a catalog atomically. A failed refresh preserves the previous catalog and selection, and a successful empty response is cached.

Removing a connection clears its local catalog, selection, and connection entry. SecureStore removals that fail are queued for retry on subsequent storage access. Remaining connections keep their credentials and selections. Removal performs no server request. Startup removes any leftover site catalogs whose connection IDs are no longer in the index.

## AI reports

Provider settings and credentials use SecureStore on native and memory on web. They are shared across Rybbit connections. [Native report history](ai-report-history.ts) uses a separate SQLite database, `myrabbit.ai-report-history.v1.db`. [Web history](ai-report-history.web.ts) lives in memory. Both retain the latest three successful reports per connection ID and site ID.

Editing or removing a connection does not delete its report records. Reports under the old ID are outside the new connection’s history. See [privacy and retention](../../docs/PRIVACY.md#removing-access).

## Preferences

Language uses `myrabbit.language.v1` in AsyncStorage on native and web. The default is English.

Appearance is non-sensitive and uses its own AsyncStorage key, `myrabbit.appearance.v1`, on native and web. Only `auto`, `light`, or `dark` is accepted; missing or invalid values default to `auto`. This preference survives connection removal. Browser credential storage remains memory-only.

The shared analytics date range is another non-sensitive preference stored in AsyncStorage on native and web, under `myrabbit.date-range.v1`. It contains only a supported preset or validated inclusive custom dates. Relative presets are resolved when requesting analytics, rather than storing fixed dates. Missing, invalid, or unreadable preferences fall back to Today without blocking connection restoration. Writes are serialized so the latest selection wins; failed saves leave the active range usable for the current session. This preference survives site switches and connection replacement/removal.
