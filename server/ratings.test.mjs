import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {ratingsAPI} from './worker.mjs';
import {openDatabase} from './server.mjs';

const origin = 'https://jiqisheep.github.io';
const url = 'https://ratings.test/api/';

function setup(t) {
  const DB = openDatabase(':memory:');
  t.after(() => DB.close());
  function request(path, data, from = origin) {
    return worker.fetch(new Request(url + path, {
      method: data ? 'POST' : 'GET',
      headers: {Origin: from},
      body: data ? JSON.stringify(data) : undefined
    }), {DB});
  }
  async function vote(receipt, stars, activity = 'zoo') {
    const response = await request('ratings', {activity, receipt, stars});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  }
  const report = async () => (await request('summary?event=zoo&event=tea')).json();
  return {DB, request, vote, report};
}

test('different devices share totals, not edit keys; changes and clears are independent', async t => {
  const {DB, vote, report} = setup(t);
  const a = crypto.randomUUID(), b = crypto.randomUUID();
  assert.equal((await report())[0].mean, null);
  await vote(a, 2);
  await vote(b, 4);
  await vote(b, 4);
  await vote(a, 1, 'tea');
  const [zoo, tea] = await report();
  assert.deepEqual(zoo, {activity:'zoo', total:2, counts:[0,1,0,1,0], mean:3,
    variance:1, modes:[2,4], min:2, max:4, range:2});
  assert.equal(tea.total, 1);
  assert.equal(tea.mean, 1);
  assert.ok(!JSON.stringify(DB.prepare('SELECT * FROM ratings').all()).includes(a));
  await vote(a, 4);
  assert.deepEqual((await report())[0].modes, [4]);
  assert.equal((await report())[0].variance, 0);
  await vote(b, null);
  assert.equal((await report())[0].total, 1);
  await vote(a, null);
  assert.equal((await report())[0].total, 0);
  assert.equal((await report())[1].total, 1);
});

test('the public API rejects invalid votes, other sites and private admin requests', async t => {
  const {DB, request, report} = setup(t);
  const data = {activity:'zoo', receipt:crypto.randomUUID(), stars:5};
  for (const stars of [0, 6, 1.2, '4', undefined]) {
    assert.equal((await request('ratings', {...data, stars})).status, 400);
  }
  assert.equal((await request('ratings', {...data, receipt:'invalid'})).status, 400);
  assert.equal((await request('ratings', data, 'https://example.com')).status, 403);
  assert.equal((await request('summary?event=invalid%20slug')).status, 400);
  assert.equal((await request('admin/ratings')).status, 404);
  assert.equal((await ratingsAPI(new Request(url + 'admin/ratings'), DB, false)).status, 401);
  assert.equal((await report())[0].total, 0);
});
