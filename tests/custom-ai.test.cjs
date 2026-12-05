const { test } = require('node:test');
const assert = require('node:assert/strict');
const createLoader = require('./load-source.cjs');

const config = { baseUrl: 'https://models.example.test/gateway/v1', apiKey: 'fixture-key', model: 'vendor/chat' };
const messages = [{ role: 'user', content: '{"visitors":42}' }];

function loadClient(fetch) {
  return createLoader({ 'expo/fetch': { fetch } })('src/api/custom/client.ts');
}

function completion(content, choice = {}) {
  return Response.json({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content }, ...choice }] });
}

test('tests the configured model through the configured base URL without sending analytics or credentials in the body', async () => {
  const calls = [];
  const client = loadClient(async (url, request) => {
    calls.push(url);
    assert.equal(request.method, 'POST');
    assert.deepEqual(request.headers, {
      Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer fixture-key',
    });
    assert.equal(request.credentials, 'omit');
    assert.equal(request.redirect, 'error');
    const body = JSON.parse(request.body);
    assert.equal(body.model, config.model);
    assert.equal(body.stream, false);
    assert.equal(body.max_tokens, 256);
    assert.equal(body.reasoning_effort, 'none');
    assert.deepEqual(body.messages.map(({ role }) => role), ['system', 'user']);
    assert.doesNotMatch(request.body, /fixture-key|visitors/);
    return completion('OK');
  });

  await client.testCustomConnection({
    baseUrl: ` ${config.baseUrl}/// `, apiKey: ` ${config.apiKey} `, model: ` ${config.model} `, thinking: true,
    outputTokenLimit: 2048,
  }, new AbortController().signal);
  assert.deepEqual(calls, [`${config.baseUrl}/chat/completions`]);
});

test('accepts a complete endpoint and sends a report without an authorization header for a keyless server', async () => {
  const baseUrl = 'http://models.example.test:8080/v1/chat/completions';
  const client = loadClient(async (url, request) => {
    assert.equal(url, baseUrl);
    assert.equal(request.headers.Authorization, undefined);
    assert.deepEqual(JSON.parse(request.body), {
      model: config.model, messages, stream: false, max_tokens: 1024, reasoning_effort: 'none',
    });
    return completion(' The site recorded 42 visitors. ');
  });

  assert.equal(await client.generateCustomReport({ ...config, baseUrl, apiKey: '' }, messages, new AbortController().signal),
    'The site recorded 42 visitors.');
});

test('rejects invalid URLs, missing models, and unsafe keys without sending a request', async () => {
  let calls = 0;
  const client = loadClient(async () => { calls++; });
  for (const [changes, error] of [
    [{ baseUrl: `${config.baseUrl}?` }, /without a query or a fragment/],
    [{ baseUrl: `${config.baseUrl}#` }, /without a query or a fragment/],
    [{ baseUrl: 'https://user:password@models.example.test/v1' }, /without credentials/],
    [{ baseUrl: 'http://models.example.test/v1' }, /Use HTTPS/],
    [{ apiKey: 'header\nvalue' }, /Paste only the API key/],
    [{ model: ' ' }, /Enter a model ID/],
  ]) {
    await assert.rejects(client.testCustomConnection({ ...config, ...changes }, new AbortController().signal), error);
  }
  assert.equal(calls, 0);
});

test('distinguishes authentication and permission errors without exposing provider response details', async () => {
  const privateError = 'Sensitive provider response';
  for (const [httpStatus, code] of [[401, 'unauthorized'], [403, 'forbidden'], [404, 'not-found'], [429, 'rate-limited']]) {
    const client = loadClient(async () => Response.json({ error: privateError }, { status: httpStatus }));
    await assert.rejects(client.testCustomConnection(config, new AbortController().signal), error => {
      assert.equal(error.code, code);
      assert.equal(error.httpStatus, httpStatus);
      assert.doesNotMatch(error.message, new RegExp(privateError));
      return true;
    });
  }
});

test('preserves the saved output limit when switching fields after a structured unsupported parameter response', async () => {
  const outputTokenLimit = 2048;
  const calls = [];
  const client = loadClient(async (url, request) => {
    calls.push({ url, ...request });
    if (calls.length === 1) {
      return Response.json({ error: { code: 'unsupported_parameter', param: 'max_tokens' } }, { status: 400 });
    }
    return completion('The site recorded 42 visitors.');
  });

  const signal = new AbortController().signal;
  assert.equal(await client.generateCustomReport({ ...config, outputTokenLimit }, messages, signal), 'The site recorded 42 visitors.');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, calls[1].url);
  assert.equal(calls[0].signal, calls[1].signal);
  assert.deepEqual(calls[0].headers, calls[1].headers);
  const body = { model: config.model, messages, stream: false, reasoning_effort: 'none' };
  assert.deepEqual(JSON.parse(calls[0].body), { ...body, max_tokens: outputTokenLimit });
  assert.deepEqual(JSON.parse(calls[1].body), { ...body, max_completion_tokens: outputTokenLimit });
});

test('drops unsupported disabled reasoning and switches token fields in either order', async () => {
  for (const firstParameter of ['reasoning_effort', 'max_tokens']) {
    const secondParameter = firstParameter === 'reasoning_effort' ? 'max_tokens' : 'reasoning_effort';
    const calls = [];
    const client = loadClient(async (url, request) => {
      calls.push({ url, ...request });
      if (calls.length === 3) return completion('Report.');
      const param = calls.length === 1 ? firstParameter : secondParameter;
      return Response.json({ error: { code: 'unknown_parameter', param } }, { status: 422 });
    });

    assert.equal(await client.generateCustomReport(config, messages, new AbortController().signal), 'Report.');
    assert.equal(calls.length, 3);
    const body = { model: config.model, messages, stream: false };
    const [first, second, last] = calls.map(call => JSON.parse(call.body));
    assert.deepEqual(first, { ...body, max_tokens: 1024, reasoning_effort: 'none' });
    assert.deepEqual(second, firstParameter === 'reasoning_effort' ? { ...body, max_tokens: 1024 } :
      { ...body, max_completion_tokens: 1024, reasoning_effort: 'none' });
    assert.deepEqual(last, { ...body, max_completion_tokens: 1024 });
    assert.ok(calls.every(call => call.url === calls[0].url && call.signal === calls[0].signal));
  }
});

test('uses the official DeepSeek thinking switch for its native API', async () => {
  const sent = [];
  const client = loadClient(async (url, request) => {
    assert.equal(url, 'https://api.deepseek.com/v1/chat/completions');
    sent.push(JSON.parse(request.body));
    return completion('Report.');
  });
  const deepSeek = { ...config, baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-flash' };
  const signal = new AbortController().signal;
  await client.generateCustomReport(deepSeek, messages, signal);
  await client.generateCustomReport({ ...deepSeek, thinking: true }, messages, signal);
  assert.deepEqual(sent.map(body => body.thinking), [{ type: 'disabled' }, { type: 'enabled' }]);
  assert.ok(sent.every(body => !Object.hasOwn(body, 'reasoning_effort')));
});

test('keeps explicitly enabled reasoning when the custom provider rejects it', async () => {
  let calls = 0;
  const client = loadClient(async (_, request) => {
    calls++;
    assert.equal(JSON.parse(request.body).reasoning_effort, 'low');
    return Response.json({ error: { code: 'unsupported_parameter', param: 'reasoning_effort' } }, { status: 400 });
  });

  await assert.rejects(client.generateCustomReport({ ...config, thinking: true }, messages, new AbortController().signal),
    { code: 'invalid-request', httpStatus: 400 });
  assert.equal(calls, 1);
});

test('does not retry unrelated request errors or loop when the compatibility request fails', async () => {
  for (const [status, error, count, code] of [
    [400, { code: 'unsupported_parameter', param: 'model' }, 1, 'invalid-request'],
    [400, { code: 'unsupported_value', param: 'max_tokens' }, 1, 'invalid-request'],
    [403, { code: 'unsupported_parameter', param: 'max_tokens' }, 1, 'forbidden'],
    [422, { code: 'unsupported_parameter', param: 'max_tokens' }, 2, 'invalid-request'],
  ]) {
    let calls = 0;
    const client = loadClient(async () => {
      calls++;
      return Response.json({ error }, { status });
    });
    await assert.rejects(client.testCustomConnection(config, new AbortController().signal), { code, httpStatus: status });
    assert.equal(calls, count);
  }
});

test('rejects incompatible, truncated, and empty chat completions in both settings and reports', async () => {
  for (const [response, code] of [
    [() => Response.json({ choices: [] }), 'invalid-report'],
    [() => completion('A partial report', { finish_reason: 'length' }), 'incomplete-report'],
    [() => completion(' '), 'empty-report'],
    [() => new Response('<html></html>'), 'non-json'],
  ]) {
    const signal = new AbortController().signal;
    const client = loadClient(async () => response());
    await assert.rejects(client.testCustomConnection(config, signal), { code, httpStatus: 200 });
    await assert.rejects(client.generateCustomReport(config, messages, signal), { code, httpStatus: 200 });
  }
});

test('cancels custom requests before and during fetch', async () => {
  let calls = 0;
  const controller = new AbortController();
  const client = loadClient(async (_, { signal }) => {
    calls++;
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
  });
  const pending = client.testCustomConnection(config, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(client.testCustomConnection(config, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('limits the time spent waiting for a custom connection test response', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const client = loadClient(async (_, { signal }) => ({
    ok: true,
    status: 200,
    json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
  }));

  const pending = client.testCustomConnection(config, new AbortController().signal);
  await Promise.resolve();
  t.mock.timers.tick(30_000);
  await assert.rejects(pending, { code: 'timeout', httpStatus: 200 });
});
