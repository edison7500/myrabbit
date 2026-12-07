# Storage

On iOS and Android, AsyncStorage stores the connection list and active connection ID. Each connection has an independent Expo SecureStore entry for its API credentials. An existing single connection is imported into the list with its SecureStore entry and identity. Web previews keep the connection list, credentials, site lists, and site selections in memory and clear them on refresh. New and edited connections require a successful connection test before saving.

On native, `myrabbit.sites.db` stores site catalogs under the connection ID and sites under the pair of connection ID and site ID. Each connection can select one site. Existing selections are imported with their site metadata. Successful discovery updates a catalog atomically. A failed refresh preserves the previous catalog and selection, and a successful empty response is cached.

Removing a connection clears its local catalog, selection, and connection entry. SecureStore removals that fail are queued for retry on subsequent storage access. Remaining connections keep their credentials and selections. Removal performs no server request.

Appearance is non-sensitive and uses its own AsyncStorage key, `myrabbit.appearance.v1`, on native and web. Only `auto`, `light`, or `dark` is accepted; missing or invalid values default to `auto`. This preference survives connection removal. Browser credential storage remains memory-only.

The shared analytics date range is another non-sensitive preference stored in AsyncStorage on native and web, under `myrabbit.date-range.v1`. It contains only a supported preset or validated inclusive custom dates. Relative presets are resolved when requesting analytics, rather than storing fixed dates. Missing, invalid, or unreadable preferences fall back to Today without blocking connection restoration. Writes are serialized so the latest selection wins; failed saves leave the active range usable for the current session. This preference survives site switches and connection replacement/removal.
