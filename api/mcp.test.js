import { test, describe } from 'node:test';
import assert from 'node:assert';
import handler from './mcp.js';

describe('mcp handler', () => {
  const createMockRes = () => {
    const res = {
      headers: {},
      statusCode: 200,
      ended: false,
      writtenData: '',
      jsonData: null
    };
    res.setHeader = (name, value) => { res.headers[name.toLowerCase()] = value; };
    res.status = (code) => { res.statusCode = code; return res; };
    res.end = () => { res.ended = true; };
    res.write = (data) => { res.writtenData += data; };
    res.json = (data) => { res.jsonData = data; };
    return res;
  };

  const createMockReq = (method, body = null, headers = {}) => {
    return {
      method,
      headers,
      body
    };
  };

  test('OPTIONS request', async () => {
    const req = createMockReq('OPTIONS');
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.ended, true);
    assert.strictEqual(res.headers['access-control-allow-origin'], '*');
    assert.strictEqual(res.headers['access-control-allow-methods'], 'GET, POST, OPTIONS');
  });

  test('GET request discovery', async () => {
    const req = createMockReq('GET');
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.headers['content-type'], 'text/event-stream');
    assert.strictEqual(res.headers['cache-control'], 'no-cache');
    assert.strictEqual(res.headers['connection'], 'keep-alive');
    assert.strictEqual(res.writtenData, 'event: endpoint\ndata: /api/mcp\n\n');
    assert.strictEqual(res.ended, true);
  });

  test('POST request - initialize', async () => {
    const req = createMockReq('POST', { method: 'initialize', id: 1 });
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(res.jsonData, {
      jsonrpc: "2.0",
      id: 1,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "spark-github-mcp", version: "1.0.0" }
      }
    });
  });

  test('POST request - notifications', async () => {
    const req = createMockReq('POST', { method: 'notifications/initialized' });
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.ended, true);
  });

  test('POST request - tools/list', async () => {
    const req = createMockReq('POST', { method: 'tools/list', id: 2 });
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.strictEqual(res.jsonData.jsonrpc, "2.0");
    assert.strictEqual(res.jsonData.id, 2);
    assert.ok(res.jsonData.result.tools.length > 0);
  });

  test('POST request - unknown method', async () => {
    const req = createMockReq('POST', { method: 'unknown/method', id: 3 });
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 200);
    assert.deepStrictEqual(res.jsonData, { jsonrpc: "2.0", id: 3, result: {} });
  });

  test('POST request - invalid JSON body', async () => {
    const req = createMockReq('POST', "invalid json");
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 500);
    assert.strictEqual(res.jsonData.error.code, -32603);
  });

  test('Invalid method', async () => {
    const req = createMockReq('PUT');
    const res = createMockRes();
    await handler(req, res);

    assert.strictEqual(res.statusCode, 405);
    assert.deepStrictEqual(res.jsonData, { error: "Method not allowed" });
  });
});
