# Application state

`session.tsx` restores saved connection metadata and the active site from local storage before startup is ready. It coordinates catalog synchronization and per-connection site selection with `src/storage/selected-site.ts`. Dashboard, Explore, and analytics detail screens share the active connection, site, and date range. The date preference is kept across site and connection changes. Widget links still explicitly select Today.

API keys must never enter the shared application store. Native credentials remain in SecureStore, while web credentials remain memory-only.
