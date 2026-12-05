const { test } = require('node:test');
const assert = require('node:assert/strict');
const createLoader = require('./load-source.cjs');

const apiUrl = 'https://openrouter.ai/api/v1';
const config = { model: 'openrouter/free', apiKey: 'openrouter-test-key' };
const messages = [
  { role: 'system', content: 'Write an analytics report using these aggregate metrics.' },
  { role: 'user', content: '{"pageviews":42}' },
];

function loadClient(fetch) {
  return createLoader({ 'expo/fetch': { fetch } })('src/api/openrouter/client.ts');
}

function signal() {
  return new AbortController().signal;
}

function model(id, inputs = ['text'], outputs = ['text']) {
  return { id, architecture: { input_modalities: inputs, output_modalities: outputs } };
}

function completion(content, choice = {}) {
  return Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content }, ...choice }] });
}

test('validates the supplied key before listing compatible text models and orders free options first', async () => {
  const calls = [];
  const client = loadClient(async (url, request) => {
    calls.push(url);
    assert.equal(request.method, 'GET');
    assert.equal(request.headers.Authorization, `Bearer ${config.apiKey}`);
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    assert.equal(request.body, undefined);

    if (url.endsWith('/key')) return Response.json({ data: { label: 'Test key', is_management_key: false } });
    return Response.json({ data: [
      model('demo/paid'),
      model('demo/z-text:free'),
      model('demo/image:free', ['text'], ['image']),
      model('demo/a-text:free', ['text', 'image']),
      model('openrouter/free'),
      model('demo/caption', ['image']),
      { ...model('demo/responses-only'), endpoints: ['/api/v1/responses'] },
      model('demo/paid'),
      { id: 'demo/malformed' },
    ] });
  });

  assert.deepEqual(await client.listOpenRouterModels(` ${config.apiKey} `, signal()), [
    'openrouter/free', 'demo/a-text:free', 'demo/z-text:free', 'demo/paid',
  ]);
  assert.deepEqual(calls, [`${apiUrl}/key`, `${apiUrl}/models`]);
});

test('rejects blank or header-unsafe keys before a network request', async () => {
  let calls = 0;
  const client = loadClient(async () => { calls++; });
  await assert.rejects(client.listOpenRouterModels('  ', signal()), /Enter an OpenRouter API key/);
  await assert.rejects(client.generateOpenRouterReport({ ...config, apiKey: 'token\nvalue' }, messages, signal()), /Paste only/);
  assert.equal(calls, 0);
});

test('skips model discovery when key validation fails', async () => {
  for (const [result, code, httpStatus] of [
    [Response.json({ error: 'Provider echoed secret' }, { status: 401 }), 'unauthorized', 401],
    [Response.json({ data: { label: 'Admin', is_management_key: true } }), 'management-key', 200],
    [Response.json({ data: {} }), 'unexpected', 200],
  ]) {
    const calls = [];
    const client = loadClient(async url => { calls.push(url); return result; });
    await assert.rejects(client.listOpenRouterModels(config.apiKey, signal()), { code, httpStatus });
    assert.deepEqual(calls, [`${apiUrl}/key`]);
  }
});

test('distinguishes an empty model catalog from an invalid catalog', async () => {
  const client = loadClient(async url => Response.json(url.endsWith('/key') ? { data: { label: 'Test key' } } : { data: [] }));
  assert.deepEqual(await client.listOpenRouterModels(config.apiKey, signal()), []);

  const malformed = loadClient(async url => Response.json(url.endsWith('/key') ? { data: { label: 'Test key' } } : { data: {} }));
  await assert.rejects(malformed.listOpenRouterModels(config.apiKey, signal()), { code: 'unexpected', httpStatus: 200 });
});

test('sends one bounded non-streaming completion to the selected OpenRouter model', async () => {
  const calls = [];
  const client = loadClient(async (url, request) => {
    calls.push(url);
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.Authorization, `Bearer ${config.apiKey}`);
    assert.equal(request.headers['Content-Type'], 'application/json');
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    assert.deepEqual(JSON.parse(request.body), {
      model: config.model, messages, stream: false, max_completion_tokens: 1024, reasoning: { enabled: false },
    });
    return completion(' The site recorded 42 pageviews. ');
  });

  assert.equal(await client.generateOpenRouterReport(config, messages, signal()), 'The site recorded 42 pageviews.');
  assert.deepEqual(calls, [`${apiUrl}/chat/completions`]);
});

test('requests the saved OpenRouter thinking preference and output limit, then returns the final answer', async () => {
  const model = 'deepseek/deepseek-v4.1-flash';
  const outputTokenLimit = 2048;
  const client = loadClient(async (_, request) => {
    const body = JSON.parse(request.body);
    assert.deepEqual(body.reasoning, { enabled: true });
    assert.equal(body.max_completion_tokens, outputTokenLimit);
    return completion('Unused fixture', { message: { role: 'assistant', content: 'Report.', reasoning: 'Internal trace' } });
  });

  assert.equal(await client.generateOpenRouterReport({ ...config, model, thinking: true, outputTokenLimit }, messages, signal()), 'Report.');
});

test('classifies HTTP failures without exposing upstream errors, retrying, or selecting another model', async () => {
  const rawError = 'Sensitive provider response';
  for (const [httpStatus, code] of [
    [401, 'unauthorized'], [402, 'payment-required'], [403, 'forbidden'],
    [404, 'model-unavailable'], [429, 'rate-limited'], [503, 'server'], [451, 'unexpected'],
  ]) {
    let calls = 0;
    const client = loadClient(async () => {
      calls++;
      return Response.json({ error: { message: rawError } }, { status: httpStatus });
    });
    await assert.rejects(client.generateOpenRouterReport(config, messages, signal()), error => {
      assert.ok(error instanceof client.OpenRouterError);
      return error.code === code && error.httpStatus === httpStatus && !error.message.includes(rawError);
    });
    assert.equal(calls, 1);
  }
});

test('rejects HTTP 200 error envelopes, partial output, and invalid completions without exposing raw text', async () => {
  const rawError = 'Sensitive provider response';
  for (const [result, code] of [
    [Response.json({ error: { message: rawError } }), 'server'],
    [completion('Partial output', { finish_reason: 'error', error: { message: rawError } }), 'server'],
    [completion('Partial output', { finish_reason: 'length' }), 'incomplete-report'],
    [completion(null, { finish_reason: 'content_filter' }), 'content-filtered'],
    [completion(null), 'empty-report'],
    [completion(' '), 'empty-report'],
    [Response.json({ choices: [] }), 'invalid-report'],
    [completion({ text: rawError }), 'invalid-report'],
    [new Response(`<html>${rawError}</html>`), 'non-json'],
  ]) {
    const client = loadClient(async () => result);
    await assert.rejects(client.generateOpenRouterReport(config, messages, signal()), error => {
      return error.code === code && error.httpStatus === 200 && !error.message.includes(rawError);
    });
  }
});

test('cancels OpenRouter requests before and during fetch', async () => {
  const controller = new AbortController();
  let calls = 0;
  const client = loadClient(async (_, { signal }) => {
    calls++;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
  });

  const pending = client.generateOpenRouterReport(config, messages, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(client.listOpenRouterModels(config.apiKey, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('enforces a timeout during body reading and keeps a known HTTP status', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const client = loadClient(async (_, { signal }) => ({
    ok: true,
    status: 200,
    json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
  }));

  const pending = client.generateOpenRouterReport(config, messages, signal());
  await Promise.resolve();
  t.mock.timers.tick(120_000);
  await assert.rejects(pending, { code: 'timeout', httpStatus: 200 });
});
