const { test } = require('node:test');
const assert = require('node:assert/strict');
const createLoader = require('./load-source.cjs');

const localConfig = { baseUrl: 'http://ollama.local:11434', model: 'qwen3:8b', apiKey: '' };
const httpsConfig = { ...localConfig, baseUrl: 'https://example.test/ollama', apiKey: 'test-token' };
const cloudConfig = { baseUrl: 'https://ollama.com', model: 'inkling-2-small', apiKey: 'cloud-test-token' };
const reportMessages = [
  { role: 'system', content: 'Write a short analytics report.' },
  { role: 'user', content: '{"pageviews":42}' },
];

function loadClient(fetch) {
  return createLoader({ 'expo/fetch': { fetch } })('src/api/ollama/client.ts');
}

function signal() {
  return new AbortController().signal;
}

function chatResponse(content, options = {}) {
  return Response.json({ done: true, message: { role: 'assistant', content }, ...options });
}

test('normalizes connection settings before testing or saving', () => {
  const { normalizeOllamaConfig, normalizeOllamaConnection } = createLoader()('src/storage/ollama-config.ts');
  assert.deepEqual(normalizeOllamaConfig({
    baseUrl: ' https://example.test/ollama/// ', model: ' qwen3:8b ', apiKey: ' test-token ',
  }), httpsConfig);
  assert.deepEqual(normalizeOllamaConnection(localConfig), { baseUrl: localConfig.baseUrl, apiKey: '' });

  for (const baseUrl of ['example.test', 'ftp://example.test', 'https://user:pass@example.test', 'https://example.test?', 'https://example.test#']) {
    assert.throws(() => normalizeOllamaConnection({ baseUrl, apiKey: '' }));
  }
  assert.throws(() => normalizeOllamaConnection({ ...localConfig, apiKey: 'token' }), /Use HTTPS/);
  assert.throws(() => normalizeOllamaConnection({ ...httpsConfig, apiKey: 'split\nheader' }), /unsupported characters/);
  assert.throws(() => normalizeOllamaConfig({ ...localConfig, model: '  ' }), /Select an Ollama model/);
});

test('recognizes the exact HTTPS Ollama Cloud origin', () => {
  const { isOllamaCloudUrl } = createLoader()('src/storage/ollama-config.ts');
  for (const url of [' https://ollama.com/ ', 'https://OLLAMA.COM:443']) assert.equal(isOllamaCloudUrl(url), true);
  for (const url of ['', 'ollama.com', 'http://ollama.com', 'https://ollama.com:8443',
    'https://ollama.com.example.test', 'https://ollama.com@example.test', 'https://user:pass@ollama.com']) {
    assert.equal(isOllamaCloudUrl(url), false);
  }
});

test('keeps legacy blank Cloud credentials editable but rejects them before fetching', async () => {
  const { normalizeOllamaConfig } = createLoader()('src/storage/ollama-config.ts');
  const blank = { ...cloudConfig, apiKey: '' };
  const client = loadClient(() => assert.fail('must not fetch'));

  assert.deepEqual(normalizeOllamaConfig(blank), blank);
  await assert.rejects(client.listOllamaModels(blank, signal()), { code: 'cloud-key-required' });
  await assert.rejects(client.generateOllamaReport(blank, reportMessages, signal()), { code: 'cloud-key-required' });
});

test('checks the Cloud key through the authenticated balance endpoint before listing models', async () => {
  const calls = [];
  const client = loadClient(async (url, request) => {
    calls.push(url);
    assert.equal(request.method, 'GET');
    assert.equal(request.body, undefined);
    assert.equal(request.headers.Authorization, 'Bearer cloud-test-token');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');

    if (url.endsWith('/api/balance')) {
      return Response.json({ included: { balance_usd: 24 }, purchased: { balance_usd: 3 } });
    }
    return Response.json({ models: [{ model: 'inkling-2-small' }] });
  });

  assert.deepEqual(await client.listOllamaModels(cloudConfig, signal()), ['inkling-2-small']);
  assert.deepEqual(calls, ['https://ollama.com/api/balance', 'https://ollama.com/api/tags']);
});

test('rejects an unauthorized Cloud key and skips the public model list', async () => {
  const calls = [];
  const client = loadClient(async (url) => {
    calls.push(url);
    return Response.json({ error: cloudConfig.apiKey }, { status: 401 });
  });

  await assert.rejects(client.listOllamaModels(cloudConfig, signal()), error => {
    return error.code === 'cloud-unauthorized' && !error.message.includes(cloudConfig.apiKey);
  });
  assert.deepEqual(calls, ['https://ollama.com/api/balance']);

  calls.length = 0;
  await assert.rejects(client.generateOllamaReport(cloudConfig, reportMessages, signal()), { code: 'cloud-unauthorized' });
  assert.deepEqual(calls, ['https://ollama.com/api/chat']);
});

test('rejects invalid Cloud balance responses without falling back to public tags', async () => {
  for (const result of [Response.json({ included: [] }), new Response('not JSON'), new Response(null, { status: 404 })]) {
    const calls = [];
    const client = loadClient(async url => { calls.push(url); return result; });
    await assert.rejects(client.listOllamaModels(cloudConfig, signal()), { code: 'cloud-verification' });
    assert.deepEqual(calls, ['https://ollama.com/api/balance']);
  }
});

test('blocks direct Cloud requests on Web without blocking self-hosted requests', async t => {
  const previousPlatform = process.env.EXPO_OS;
  t.after(() => {
    if (previousPlatform === undefined) delete process.env.EXPO_OS;
    else process.env.EXPO_OS = previousPlatform;
  });
  process.env.EXPO_OS = 'web';

  const calls = [];
  const client = loadClient(async url => {
    calls.push(url);
    return Response.json({ models: [{ model: 'qwen3:8b' }] });
  });
  await assert.rejects(client.listOllamaModels(cloudConfig, signal()), { code: 'cloud-web-unavailable' });
  await assert.rejects(client.generateOllamaReport(cloudConfig, reportMessages, signal()), { code: 'cloud-web-unavailable' });
  assert.deepEqual(await client.listOllamaModels(httpsConfig, signal()), ['qwen3:8b']);
  assert.deepEqual(calls, ['https://example.test/ollama/api/tags']);
});

test('lists installed models through the native tags endpoint without cookies or redirects', async () => {
  const client = loadClient(async (url, request) => {
    assert.equal(url, 'http://ollama.local:11434/api/tags');
    assert.equal(request.method, 'GET');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    assert.equal(request.headers.Authorization, undefined);
    return Response.json({ models: [
      { model: 'qwen3:8b', name: 'qwen3:8b', size: 8 },
      { name: 'llama3.2:latest' },
      { model: 'qwen3:8b' },
    ] });
  });
  assert.deepEqual(await client.listOllamaModels(localConfig, signal()), ['qwen3:8b', 'llama3.2:latest']);
});

test('distinguishes an empty model list from an invalid response', async () => {
  const empty = loadClient(async () => Response.json({ models: [] }));
  const malformed = loadClient(async () => Response.json({ models: [{ name: '' }] }));
  const html = loadClient(async () => new Response('<html>bad response</html>'));

  assert.deepEqual(await empty.listOllamaModels(localConfig, signal()), []);
  await assert.rejects(malformed.listOllamaModels(localConfig, signal()), { code: 'unexpected', httpStatus: 200 });
  await assert.rejects(html.listOllamaModels(localConfig, signal()), { code: 'non-json', httpStatus: 200 });
});

test('generates one bounded non-streaming report using only the supplied messages', async () => {
  const client = loadClient(async (url, request) => {
    assert.equal(url, 'https://example.test/ollama/api/chat');
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.Authorization, 'Bearer test-token');
    assert.equal(request.headers['Content-Type'], 'application/json');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    assert.deepEqual(JSON.parse(request.body), {
      model: 'qwen3:8b', messages: reportMessages, stream: false, think: false, options: { num_predict: 1024 },
    });
    return chatResponse(' Pageviews totalled 42. ');
  });
  assert.equal(await client.generateOllamaReport(httpsConfig, reportMessages, signal()), 'Pageviews totalled 42.');
});

test('requests the saved Ollama thinking preference and output limit, then returns the final answer', async () => {
  const outputTokenLimit = 2048;
  const client = loadClient(async (_, request) => {
    const body = JSON.parse(request.body);
    assert.equal(body.think, true);
    assert.equal(body.options.num_predict, outputTokenLimit);
    return Response.json({ done: true, message: { role: 'assistant', content: 'Report.', thinking: 'Internal trace' } });
  });

  assert.equal(await client.generateOllamaReport({ ...httpsConfig, thinking: true, outputTokenLimit }, reportMessages, signal()), 'Report.');
});

test('ignores upstream error text and distinguishes actionable failures', async () => {
  for (const [status, code] of [[401, 'unauthorized'], [403, 'forbidden'], [404, 'model-not-found'], [429, 'rate-limited'], [503, 'server']]) {
    const client = loadClient(async () => Response.json({ error: httpsConfig.apiKey }, { status }));
    await assert.rejects(client.generateOllamaReport(httpsConfig, reportMessages, signal()), error => {
      assert.ok(error instanceof client.OllamaError);
      return error.code === code && error.httpStatus === status && !error.message.includes(httpsConfig.apiKey);
    });
  }
  const unknownEndpoint = loadClient(async () => new Response(null, { status: 404 }));
  await assert.rejects(unknownEndpoint.listOllamaModels(localConfig, signal()), { code: 'endpoint-not-found' });
  const networkError = loadClient(async () => { throw new Error(httpsConfig.apiKey); });
  await assert.rejects(networkError.listOllamaModels(httpsConfig, signal()), error => {
    return error.code === 'unreachable' && error.httpStatus === undefined && !error.message.includes(httpsConfig.apiKey);
  });
});

test('reports Cloud HTTP 402 as a payment failure and keeps other HTTP statuses for diagnosis', async () => {
  const rawError = 'private provider error';
  for (const [config, status, code] of [
    [cloudConfig, 402, 'cloud-payment-required'],
    [httpsConfig, 402, 'unexpected'],
    [cloudConfig, 422, 'unexpected'],
  ]) {
    const client = loadClient(async () => new Response(rawError, { status }));
    await assert.rejects(client.generateOllamaReport(config, reportMessages, signal()), error => {
      assert.ok(error instanceof client.OllamaError);
      assert.equal(error.code, code);
      assert.equal(error.httpStatus, status);
      assert.ok(!error.message.includes(rawError));
      if (code === 'cloud-payment-required') assert.match(error.message, /usage credits/i);
      return true;
    });
  }
});

test('rejects partial, malformed or empty report responses', async () => {
  const rawError = 'Sensitive upstream error';
  for (const [response, code] of [
    [chatResponse('Half a sentence', { done_reason: 'length' }), 'incomplete-report'],
    [chatResponse('  '), 'empty-report'],
    [chatResponse('Partial content', { done: false }), 'unfinished-report'],
    [chatResponse({ report: 'Wrong content' }), 'invalid-report'],
    [Response.json({ error: rawError }), 'invalid-report'],
    [new Response(`<html>${rawError}</html>`), 'non-json'],
  ]) {
    const client = loadClient(async () => response);
    await assert.rejects(client.generateOllamaReport(httpsConfig, reportMessages, signal()), error => {
      return error.code === code && error.httpStatus === 200 && !error.message.includes(rawError);
    });
  }
});

test('cancels in-flight requests and skips fetch when the caller already cancelled', async () => {
  const controller = new AbortController();
  let calls = 0;
  const client = loadClient(async (_, { signal }) => {
    calls++;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
  });

  const pending = client.listOllamaModels(localConfig, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(client.listOllamaModels(localConfig, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('classifies timeout while reading a response distinctly from cancellation or bad JSON', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const client = loadClient(async (_, { signal }) => ({
    ok: true,
    status: 200,
    json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
  }));

  const pending = client.generateOllamaReport(httpsConfig, reportMessages, signal());
  await Promise.resolve();
  t.mock.timers.tick(120_000);
  await assert.rejects(pending, { code: 'timeout', httpStatus: 200 });
});
