# Application state

[`SessionProvider`](session.tsx) exposes connection profiles, the active connection ID and server URL, the selected site and a credential-free analytics context. API keys stay in [platform storage](../storage/README.md) and transient form or request memory.

## Startup and selection

1. Load profiles and the saved date range, migrate legacy site selections and check that the active credential can be read locally. A missing credential leaves the saved profiles available without activating one.
2. Restore the selected site and widget context before marking the session ready. The [startup screen](../features/onboarding/startup-screen.tsx) can open a restored Dashboard without fetching the site list again.
3. Without a selected site, startup tries the first cached site. It discovers sites if there is no usable catalog. A successful empty sync counts as a cached result. **Refresh sites** requests a new list.

The [site switcher](../features/sites/site-selection-screen.tsx) loads each connection independently. A successful sync updates selected-site metadata or clears the selection if the site disappeared. A failed sync preserves the previous catalog. Session mutations run in order, and a late response cannot replace a newer committed sync for the same connection.

Choosing a site saves it before activating its connection. Switching connections restores the destination’s selection. Removing the active connection leaves no connection active. Removing another connection keeps the current selection and filters.

## Dates and filters

Dashboard, Explore and their analytics details share a saved date range and in-memory filters. Changing sites or connections resets filters. The analytics timezone starts from the device timezone. Realtime visitor profiles keep their own range and filters.

[Widget links](../features/widgets/widget-entry-screen.tsx) wait for readiness, clear filters and keep the saved date selection. They open Dashboard when a connection and site are available, otherwise they return to startup.
