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

test('Ban blocks fresh sign-in and existing desktop and browser sessions', async t => {
  let roles = [owner];
  // The incoming host is fixed so the real server can enforce its configured origin.
  const host = '127.0.0.1:47839';
  const server = makeServer({origin: 'http://' + host, secret: 'test', storage: '.',
    request: async url => url.endsWith('/token')
      ? Response.json({access_token: 'mock', expires_in: 900})
      : Response.json({roles, user: {username: 'test'}})
  });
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
