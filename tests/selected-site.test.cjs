const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

const legacySelectionKey = 'myrabbit.selected-site.v1';
const baseUrl = 'https://analytics.test';
const firstId = 'a'.repeat(32);
const secondId = 'b'.repeat(32);
const retiredId = 'c'.repeat(32);
const thirdId = 'd'.repeat(32);
const firstProfile = { connectionId: firstId, mode: 'self-host', baseUrl };
const secondProfile = { ...firstProfile, connectionId: secondId };
const thirdProfile = { ...firstProfile, connectionId: thirdId };
const site = { id: 'site-1', name: 'Site 1', domain: 'example.test', organization: 'Org' };
const otherSite = { ...site, id: 'site-2', name: "Other's site" };
const secondConnectionSite = { ...site, organization: 'Other organization' };
const syncedAtMs = 1_796_400_000_000;

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'myrabbit-sites-'));
  const path = join(directory, 'sites.db');
  const handles = [];
  const legacy = new Map();
  const hooks = {};
  const inspect = new DatabaseSync(path);
  handles.push(inspect);
  t.after(() => {
    for (const handle of handles) handle.close();
    rmSync(directory, { force: true, recursive: true });
  });
  const load = () => createLoader({
    '@react-native-async-storage/async-storage': {
      getAllKeys: async () => [...legacy.keys()],
      multiGet: async keys => keys.map(key => [key, legacy.get(key) ?? null]),
      async multiRemove(keys) {
        await hooks.beforeLegacyCleanup?.();
        keys.forEach(key => legacy.delete(key));
      },
    },
    'expo-sqlite': { async openDatabaseAsync(name, options) {
      assert.equal(name, 'myrabbit.sites.db');
      assert.equal(options.useNewConnection, true);
      const database = new DatabaseSync(path, { enableForeignKeyConstraints: false });
      handles.push(database);
      return {
        async execAsync(sql) {
          database.exec(sql);
          await hooks.afterExec?.(sql);
        },
        async runAsync(sql, ...values) {
          await hooks.beforeRun?.(sql, values);
          return database.prepare(sql).run(...values);
        },
        async getAllAsync(sql, ...values) { return database.prepare(sql).all(...values).map(row => ({ ...row })); },
        async getFirstAsync(sql, ...values) {
          const row = database.prepare(sql).get(...values);
          return row ? { ...row } : null;
        },
        async withTransactionAsync(action) {
          database.exec('BEGIN');
          try {
            await action();
            database.exec('COMMIT');
          } catch (error) {
            database.exec('ROLLBACK');
            throw error;
          }
        },
        async closeAsync() {
          handles.splice(handles.indexOf(database), 1);
          database.close();
        },
      };
    } },
  })('src/storage/selected-site.ts');

  return { api: load(), load, inspect, legacy, hooks };
}

function seedVersion1(database, earlyLayout) {
  const catalogId = earlyLayout ? 'id' : 'connection_id';
  const organization = earlyLayout ? 'organization' : 'organization_name';
  database.exec(`
    CREATE TABLE site_catalogs (
      ${catalogId} TEXT PRIMARY KEY NOT NULL,
      last_synced_at_ms INTEGER
    );
    CREATE TABLE sites (
      connection_id TEXT NOT NULL REFERENCES site_catalogs(${catalogId}) ON DELETE CASCADE,
      site_id TEXT NOT NULL,
      name TEXT NOT NULL,
      domain TEXT NOT NULL,
      ${organization} TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      PRIMARY KEY (connection_id, site_id)
    );
    CREATE TABLE selected_sites (
      connection_id TEXT PRIMARY KEY NOT NULL,
      site_id TEXT NOT NULL,
      FOREIGN KEY (connection_id, site_id) REFERENCES sites(connection_id, site_id) ON DELETE CASCADE
    );
    PRAGMA user_version = 1;
  `);
  const addCatalog = database.prepare(`INSERT INTO site_catalogs (${catalogId}, last_synced_at_ms) VALUES (?, ?)`);
  addCatalog.run(firstId, syncedAtMs);
  addCatalog.run(secondId, null);
  const addSite = database.prepare(`
    INSERT INTO sites (connection_id, site_id, name, domain, ${organization}, sort_order) VALUES (?, ?, ?, ?, ?, ?)
  `);
  addSite.run(firstId, site.id, site.name, site.domain, site.organization, 1);
  addSite.run(firstId, otherSite.id, otherSite.name, otherSite.domain, otherSite.organization, 0);
  addSite.run(secondId, secondConnectionSite.id, secondConnectionSite.name, secondConnectionSite.domain, secondConnectionSite.organization, 0);
  const select = database.prepare('INSERT INTO selected_sites (connection_id, site_id) VALUES (?, ?)');
  select.run(firstId, otherSite.id);
  select.run(secondId, secondConnectionSite.id);
}

for (const earlyLayout of [true, false]) {
  const layout = earlyLayout ? 'early' : 'current';
  test(`SQLite upgrades the ${layout} version-1 layout and preserves catalogs, selections, and cascade behavior`, async t => {
    const { api, load, inspect } = fixture(t);
    seedVersion1(inspect, earlyLayout);

    await api.restoreSiteStorage([firstProfile, secondProfile], null);
    assert.equal(inspect.prepare('PRAGMA user_version').get().user_version, 2);
    assert.deepEqual(await api.loadSiteCatalog(firstId), { sites: [otherSite, site], lastSyncedAtMs: syncedAtMs });
    assert.deepEqual(await api.loadSelectedSite(firstId), otherSite);
    assert.deepEqual(await api.loadSiteCatalog(secondId), { sites: [secondConnectionSite], lastSyncedAtMs: null });

    const restarted = load();
    assert.deepEqual(await restarted.loadSelectedSite(secondId), secondConnectionSite);
    assert.deepEqual(await restarted.loadSiteCatalog(firstId), { sites: [otherSite, site], lastSyncedAtMs: syncedAtMs });
    await restarted.removeSiteCatalog(firstId);
    assert.equal(inspect.prepare('SELECT COUNT(*) AS count FROM sites WHERE connection_id = ?').get(firstId).count, 0);
    assert.equal(inspect.prepare('SELECT COUNT(*) AS count FROM selected_sites WHERE connection_id = ?').get(firstId).count, 0);
    assert.deepEqual(await restarted.loadSelectedSite(secondId), secondConnectionSite);
    assert.deepEqual(inspect.prepare('PRAGMA foreign_key_check').all(), []);
  });
}

test('SQLite rolls back schema changes after a failed version-1 migration and can retry', async t => {
  const { api, inspect, hooks } = fixture(t);
  seedVersion1(inspect, true);
  hooks.afterExec = sql => {
    if (/ALTER TABLE\s+\S+\s+RENAME COLUMN/i.test(sql)) throw new Error('Migration interrupted.');
  };

  await assert.rejects(api.loadSiteCatalog(firstId), /Migration interrupted/);
  assert.equal(inspect.prepare('PRAGMA user_version').get().user_version, 1);
  assert.equal(inspect.prepare('SELECT id FROM site_catalogs WHERE id = ?').get(firstId).id, firstId);
  assert.equal(inspect.prepare('SELECT organization FROM sites WHERE connection_id = ? AND site_id = ?')
    .get(firstId, otherSite.id).organization, otherSite.organization);
  assert.deepEqual(inspect.prepare('PRAGMA foreign_key_check').all(), []);

  delete hooks.afterExec;
  assert.deepEqual(await api.loadSelectedSite(firstId), otherSite);
  assert.equal(inspect.prepare('PRAGMA user_version').get().user_version, 2);
});

test('SQLite keeps catalog order, strips extra fields, updates the selected row, and persists across a restart', async t => {
  const { api, load } = fixture(t);
  assert.deepEqual(await api.loadSiteCatalog(firstId), { sites: [], lastSyncedAtMs: null });
  await api.replaceSiteCatalog(firstId, [otherSite, { ...site, apiKey: 'never stored' }]);
  await api.saveSelectedSite(firstId, site);
  const first = await api.loadSiteCatalog(firstId);
  assert.deepEqual(first.sites, [otherSite, site]);
  assert.equal(typeof first.lastSyncedAtMs, 'number');

  const edited = { ...site, name: 'Edited site metadata' };
  await api.replaceSiteCatalog(firstId, [edited, otherSite]);
  const restarted = load();
  assert.deepEqual((await restarted.loadSiteCatalog(firstId)).sites, [edited, otherSite]);
  assert.deepEqual(await restarted.loadSelectedSite(firstId), edited);

  await restarted.replaceSiteCatalog(firstId, []);
  assert.equal(typeof (await restarted.loadSiteCatalog(firstId)).lastSyncedAtMs, 'number');
  assert.deepEqual((await restarted.loadSiteCatalog(firstId)).sites, []);
  assert.equal(await restarted.loadSelectedSite(firstId), null);
});

test('SQLite scopes duplicate site IDs, cascades connection removal, and rejects selection of an unknown site', async t => {
  const { api, inspect } = fixture(t);
  await api.replaceSiteCatalog(firstId, [site]);
  await api.replaceSiteCatalog(secondId, [{ ...site, name: 'Same ID on another server' }, otherSite]);
  await api.saveSelectedSite(firstId, site);
  await api.saveSelectedSite(secondId, site);
  await assert.rejects(api.saveSelectedSite(firstId, otherSite), /FOREIGN KEY/);
  assert.deepEqual(await api.loadSelectedSite(firstId), site);
  await api.removeSiteCatalog(firstId);
  assert.deepEqual(await api.loadSiteCatalog(firstId), { sites: [], lastSyncedAtMs: null });
  assert.equal(await api.loadSelectedSite(firstId), null);
  assert.equal((await api.loadSelectedSite(secondId)).name, 'Same ID on another server');
  assert.equal(inspect.prepare('SELECT COUNT(*) AS count FROM sites WHERE connection_id = ?').get(firstId).count, 0);
  assert.equal(inspect.prepare('SELECT COUNT(*) AS count FROM selected_sites WHERE connection_id = ?').get(firstId).count, 0);
  assert.deepEqual(inspect.prepare('PRAGMA foreign_key_check').all(), []);
});

test('SQLite rolls back a failed refresh and delays reads until the whole transaction settles', async t => {
  const { api, hooks } = fixture(t);
  await api.replaceSiteCatalog(firstId, [site]);
  await api.saveSelectedSite(firstId, site);
  const before = await api.loadSiteCatalog(firstId);

  const entered = Promise.withResolvers();
  const resumed = Promise.withResolvers();
  hooks.beforeRun = async sql => {
    if (!sql.startsWith('UPDATE site_catalogs SET last_synced_at_ms')) return;
    entered.resolve();
    await resumed.promise;
    throw new Error('Write failed before timestamp update.');
  };
  const failedRefresh = assert.rejects(api.replaceSiteCatalog(firstId, [otherSite]), /Write failed/);
  await entered.promise;
  let readFinished = false;
  const reading = api.loadSiteCatalog(firstId).then(catalog => { readFinished = true; return catalog; });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(readFinished, false);
  } finally {
    resumed.resolve();
  }
  await failedRefresh;
  assert.deepEqual(await reading, before);
  assert.deepEqual(await api.loadSelectedSite(firstId), site);

  delete hooks.beforeRun;
  const retry = api.replaceSiteCatalog(firstId, [otherSite]);
  const staleSelection = assert.rejects(api.saveSelectedSite(firstId, site), /FOREIGN KEY/);
  await Promise.all([retry, staleSelection]);
  assert.deepEqual((await api.loadSiteCatalog(firstId)).sites, [otherSite]);
  assert.equal(await api.loadSelectedSite(firstId), null);
});

test('SQLite migrates scoped and global snapshots only to matching profiles and prunes retired catalogs', async t => {
  const { api, legacy } = fixture(t);
  await api.replaceSiteCatalog(retiredId, [site]);
  await api.saveSelectedSite(retiredId, site);
  legacy.set(legacySelectionKey, JSON.stringify({ ...site, serverUrl: baseUrl }));
  legacy.set(`${legacySelectionKey}.${secondId}`, JSON.stringify({ ...otherSite, serverUrl: baseUrl, apiKey: 'never stored' }));
  legacy.set(`${legacySelectionKey}.${thirdId}`, JSON.stringify({ ...site, serverUrl: 'https://other.test' }));
  legacy.set(`${legacySelectionKey}.${retiredId}`, JSON.stringify({ ...site, serverUrl: baseUrl }));
  legacy.set('myrabbit.unrelated', 'preserved');

  await api.restoreSiteStorage([firstProfile, secondProfile, thirdProfile], firstId);
  assert.deepEqual(await api.loadSiteCatalog(firstId), { sites: [site], lastSyncedAtMs: null });
  assert.deepEqual(await api.loadSelectedSite(firstId), site);
  assert.deepEqual(await api.loadSelectedSite(secondId), otherSite);
  assert.equal(await api.loadSelectedSite(thirdId), null);
  assert.deepEqual(await api.loadSiteCatalog(retiredId), { sites: [], lastSyncedAtMs: null });
  assert.equal(await api.loadSelectedSite(retiredId), null);
  assert.deepEqual([...legacy], [['myrabbit.unrelated', 'preserved']]);
});

test('SQLite retries legacy imports safely after a failed transaction or legacy cleanup', async t => {
  const { api, legacy, hooks, load } = fixture(t);
  legacy.set(legacySelectionKey, JSON.stringify({ ...site, serverUrl: baseUrl }));
  hooks.beforeRun = sql => {
    if (sql.includes('INSERT INTO selected_sites')) throw new Error('Selection write failed.');
  };
  await assert.rejects(api.restoreSiteStorage([firstProfile], firstId), /Selection write failed/);
  assert.deepEqual(await api.loadSiteCatalog(firstId), { sites: [], lastSyncedAtMs: null });
  assert.equal(legacy.has(legacySelectionKey), true);

  delete hooks.beforeRun;
  hooks.beforeLegacyCleanup = () => { throw new Error('Legacy cleanup failed.'); };
  await api.restoreSiteStorage([firstProfile], firstId);
  assert.deepEqual(await api.loadSelectedSite(firstId), site);
  assert.equal(legacy.has(legacySelectionKey), true);
  await api.replaceSiteCatalog(firstId, [otherSite]);

  delete hooks.beforeLegacyCleanup;
  const restarted = load();
  await restarted.restoreSiteStorage([firstProfile], firstId);
  assert.equal(legacy.has(legacySelectionKey), false);
  assert.deepEqual((await restarted.loadSiteCatalog(firstId)).sites, [otherSite]);
  assert.equal(await restarted.loadSelectedSite(firstId), null);
});

test('Web keeps catalog and selection in memory, isolated by connection', async () => {
  const load = () => createLoader()('src/storage/selected-site.web.ts');
  const api = load();
  await api.replaceSiteCatalog(firstId, [site, otherSite]);
  await api.saveSelectedSite(firstId, site);
  await api.replaceSiteCatalog(secondId, [site]);
  await api.saveSelectedSite(secondId, site);
  await api.replaceSiteCatalog(firstId, [otherSite]);
  await assert.rejects(api.saveSelectedSite(firstId, site), /no longer available/);
  assert.equal(await api.loadSelectedSite(firstId), null);
  assert.deepEqual(await api.loadSelectedSite(secondId), site);
  await api.restoreSiteStorage([secondProfile]);
  assert.deepEqual(await api.loadSiteCatalog(firstId), { sites: [], lastSyncedAtMs: null });
  assert.deepEqual(await load().loadSiteCatalog(secondId), { sites: [], lastSyncedAtMs: null });
  await api.removeSiteCatalog(secondId);
  assert.equal(await api.loadSelectedSite(secondId), null);
});

test('SessionProvider loads the local selected site before startup is ready', async () => {
  let observed;
  const events = [];
  const load = createLoader({
    '@/storage/date-range': { loadDateRange: async () => ({ preset: 'today' }), saveDateRange: async () => {} },
    '@/api/rybbit/client': { getSitesForConnection: () => assert.fail('startup must not wait for an API call') },
    '@/storage/connection': {
      loadConnection: async () => ({ ...firstProfile, apiKey: 'test-credential' }),
      loadConnections: async () => ({
        connections: [firstProfile], activeConnectionId: firstId, legacyConnectionId: firstId,
      }),
    },
    '@/storage/selected-site': {
      async restoreSiteStorage(connections, legacyConnectionId) {
        assert.deepEqual(connections, [firstProfile]);
        assert.equal(legacyConnectionId, firstId);
        events.push('migrate');
      },
      async loadSelectedSite(connectionId) {
        assert.equal(connectionId, firstId);
        assert.equal(observed.ready, false);
        events.push('load');
        return site;
      },
    },
  });
  const { SessionProvider, useSession } = load('src/stores/session.tsx');
  function Probe() { observed = useSession(); return null; }
  let tree;
  await act(async () => { tree = create(React.createElement(SessionProvider, null, React.createElement(Probe))); });
  assert.deepEqual(events, ['migrate', 'load']);
  assert.equal(observed.ready, true);
  assert.equal(observed.serverUrl, baseUrl);
  assert.deepEqual(observed.site, site);
  assert.deepEqual(observed.analyticsContext, {
    connectionId: firstId,
    serverUrl: baseUrl,
    siteId: site.id,
    dateRange: { preset: 'today' },
    timeZone: observed.timeZone,
    filters: [],
  });
  await act(async () => {
    observed.selectTimeZone('UTC');
    observed.selectFilters([{ parameter: 'country', type: 'equals', value: ['US'] }]);
  });
  assert.equal(observed.analyticsContext.timeZone, 'UTC');
  assert.deepEqual(observed.analyticsContext.filters, [{ parameter: 'country', type: 'equals', value: ['US'] }]);
  assert.throws(() => observed.selectTimeZone('Not/A_Zone'), /valid analytics timezone/);
  await act(async () => tree.unmount());
});
