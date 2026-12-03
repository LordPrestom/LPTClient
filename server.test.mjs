import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { makeServer, role, ban, participant, admin, owner } from './server.mjs';

test('Ban overrides every launcher role', () => {
  assert.equal(ban, '1577873727381839942');
  for (const roles of [[], [participant], [admin], [owner], [participant, admin, owner]]) {
    assert.equal(role({roles: [...roles, ban]}), null);
  }
});

async function startLoginServer(t, discordRequest) {
  const host = '127.0.0.1:47839';
  const server = makeServer({origin: 'http://' + host, secret: 'test', storage: '.', request: discordRequest});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  // Use node:http so tests can preserve the origin host while binding to a free port.
  const { request } = await import('node:http');
  function read(path, {cookie, bearer, method = 'GET'} = {}) {
    const headers = {host};
    if (cookie) headers.cookie = cookie;
    if (bearer) headers.authorization = 'Bearer ' + bearer;
    return new Promise((resolve, reject) => {
      const req = request(base + path, {method, headers}, async res => {
        try {
          let body = '';
          for await (const chunk of res) body += chunk;
          resolve({status: res.statusCode, headers: res.headers, body});
        } catch (err) { reject(err); }
      });
      req.on('error', reject);
      req.end();
    });
  }
  async function login() {
    const pair = JSON.parse((await read('/device', {method: 'POST'})).body);
    const start = await read('/login?key=' + pair.key);
    const cookie = start.headers['set-cookie'][0].split(';')[0];
    const callback = await read('/callback?state=' + pair.key + '&code=test', {cookie});
    return {callback, poll: () => read('/device?key=' + pair.key, {bearer: pair.proof})};
  }

  return {login, read};
}

test('Ban blocks fresh sign-in and existing desktop and browser sessions', async t => {
  let roles = [owner];
  const {login,read} = await startLoginServer(t, async url => url.endsWith('/token')
    ? Response.json({access_token: 'mock', expires_in: 900})
    : Response.json({roles, user: {username: 'test'}}));
  const active = await login();
  assert.equal(active.callback.status, 303);
  const cookie = active.callback.headers['set-cookie'][0].split(';')[0];
  const bearer = JSON.parse((await active.poll()).body).downloadKey;
  const other = await login();
  const secondKey = JSON.parse((await other.poll()).body).downloadKey;
  const pending = await login();
  roles = [owner, ban];
  function denied(response, status = 403) {
    assert.equal(response.status, status);
    assert.equal(response.headers['x-lpt-reason'], 'banned');
    assert.match(response.body, /«Бан»/);
  }
  const fresh = await login();
  denied(fresh.callback);
  denied(await fresh.poll());
  denied(await pending.poll());
  denied(await read('/desktop/latest', {bearer}), 401);
  denied(await read('/desktop/download?hash=test', {bearer: secondKey}));
  for (const path of ['/', '/download', '/publish.js']) denied(await read(path, {cookie}));
  denied(await read('/release?v=1.0.0', {cookie, method: 'POST'}));

  roles = [participant];
  assert.equal((await read('/desktop/latest', {bearer})).status, 401);
  const restored = await login();
  assert.equal(JSON.parse((await restored.poll()).body).rank, 'Игрок');
});

for (const status of [429, 503]) {
  test('Discord ' + status + ' during login keeps the flow pending and retries the role check', async t => {
    let roleChecks = 0, tokens = 0;
    const {login, read} = await startLoginServer(t, async url => {
      if (url.endsWith('/token')) {
        tokens++;
        return Response.json({access_token: 'mock', expires_in: 900});
      }
      if (++roleChecks === 1) {
        return status === 429
          ? Response.json({retry_after: 0.8}, {status, headers: {'Retry-After': '1'}})
          : new Response(null, {status});
      }
      return Response.json({roles: [participant]});
    });
    const flow = await login();
    assert.equal(flow.callback.status, 303);
    const cookie = flow.callback.headers['set-cookie'][0].split(';')[0];
    const page = await read('/', {cookie});
    assert.match(page.body, /Проверяем роли/);
    assert.doesNotMatch(page.body, /Опубликовать|Скачать LPT/);
    assert.deepEqual(JSON.parse((await flow.poll()).body), {waiting: true});
    const blockedDownload = await read('/download', {cookie});
    assert.equal(blockedDownload.status, 503);
    assert.ok(Number(blockedDownload.headers['retry-after']) >= 1);
    assert.equal(roleChecks, 1);
    await new Promise(resolve => setTimeout(resolve, (status === 429 ? 1000 : 5000) + 60));
    const identity = JSON.parse((await flow.poll()).body);
    assert.equal(identity.rank, 'Игрок');
    assert.ok(identity.downloadKey);
    assert.equal(tokens, 1);
    assert.equal(roleChecks, 2);
  });
}

test('Recovering Discord still denies a banned player after a temporary failure', async t => {
  let attempts = 0;
  const {login} = await startLoginServer(t, async url => {
    if (url.endsWith('/token')) return Response.json({access_token:'mock', expires_in:900});
    if (++attempts === 1) return Response.json({retry_after:0.1}, {status:429});
    return Response.json({roles:[ban, owner]});
  });
  const flow = await login();
  assert.equal(flow.callback.status, 303);
  await new Promise(resolve => setTimeout(resolve, 150));
  const result = await flow.poll();
  assert.equal(result.status, 403);
  assert.equal(result.headers['x-lpt-reason'], 'banned');
});
