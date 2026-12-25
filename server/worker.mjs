// A five-bin histogram is sufficient for the entire report. Don't send
// individual votes or their editing receipts to the dashboard.
export function statistics(counts) {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return {total, counts, mean: null, variance: null, modes: [], min: null, max: null, range: null};
  const mean = counts.reduce((sum, n, i) => sum + n * (i + 1), 0) / total;
  const variance = counts.reduce((sum, n, i) => sum + n * (i + 1 - mean) ** 2, 0) / total;
  const peak = Math.max(...counts);
  const modes = counts.flatMap((n, i) => n === peak ? [i + 1] : []);
  const min = counts.findIndex(Boolean) + 1;
  const max = counts.findLastIndex(Boolean) + 1;
  return {total, counts, mean, variance, modes, min, max, range: max - min};
}

const json = (body, status = 200) => Response.json(body, {
  status, headers: {'Cache-Control': 'private, no-store'}
});

export async function ratingsAPI(request, db, isAdmin) {
  const {pathname, origin} = new URL(request.url);
  if (pathname === '/api/admin/ratings' && request.method === 'GET') {
    if (!isAdmin) return json({error: 'Admin access required'}, 401);
    const {results} = await db.prepare(`
      SELECT activity, MIN(title) AS title, MIN(venue) AS venue,
        SUM(stars = 1) AS one, SUM(stars = 2) AS two, SUM(stars = 3) AS three,
        SUM(stars = 4) AS four, SUM(stars = 5) AS five
      FROM ratings GROUP BY activity ORDER BY COUNT(*) DESC, title
    `).all();
    return json(results.map(({activity, title, venue, one, two, three, four, five}) => ({
      activity, title, venue, ...statistics([one, two, three, four, five])
    })));
  }
  if (pathname !== '/api/ratings') return json({error: 'Not found'}, 404);
  if (!['PUT', 'DELETE'].includes(request.method)) return json({error: 'Method not allowed'}, 405);
  if (request.headers.get('Origin') !== origin) return json({error: 'Wrong origin'}, 403);
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') {
    return json({error: 'Expected JSON'}, 415);
  }
  if (Number(request.headers.get('Content-Length')) > 4096) return json({error: 'Too large'}, 413);
  const data = await request.json().catch(() => null);
  const {activity, receipt, stars, title, venue} = data ?? {};
  if (typeof activity !== 'string' || !/^[a-z0-9][a-z0-9%_-]{0,220}$/i.test(activity) ||
      typeof receipt !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(receipt)) {
    return json({error: 'Invalid event or receipt'}, 400);
  }
  if (request.method === 'DELETE') {
    await db.prepare('DELETE FROM ratings WHERE activity = ? AND receipt = ?').bind(activity, receipt).run();
  } else {
    if (!Number.isInteger(stars) || stars < 1 || stars > 5 ||
        typeof title !== 'string' || !title.trim() || title.length > 300 ||
        typeof venue !== 'string' || venue.length > 300) {
      return json({error: 'Invalid rating'}, 400);
    }
    await db.prepare(`
      INSERT INTO ratings (activity, receipt, stars, title, venue) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (activity, receipt) DO UPDATE SET stars = excluded.stars,
        title = excluded.title, venue = excluded.venue
    `).bind(activity, receipt, stars, title.trim(), venue.trim()).run();
  }
  return json({ok: true});
}

// The hosted service accepts no names, comments or titles. Only the
// requesting calendar's event IDs can appear in a public report.
const allowedOrigin = 'https://jiqisheep.github.io';
const isActivity = value => typeof value === 'string' && /^[a-z0-9][a-z0-9%_-]{0,220}$/i.test(value);

async function summary(url, db) {
  const ids = [...new Set(url.searchParams.getAll('event'))];
  if (!ids.length || ids.length > 25 || !ids.every(isActivity)) return json({error: 'Invalid events'}, 400);
  const placeholders = ids.map(() => '?').join(',');
  const {results} = await db.prepare(`
    SELECT activity, stars, COUNT(*) AS n FROM ratings
    WHERE activity IN (${placeholders}) GROUP BY activity, stars
  `).bind(...ids).all();
  const counts = new Map(ids.map(id => [id, [0, 0, 0, 0, 0]]));
  for (const row of results) counts.get(row.activity)[row.stars - 1] = row.n;
  return json(ids.map(activity => ({activity, ...statistics(counts.get(activity))})));
}

async function vote(request, db) {
  if (!request.headers.get('Content-Type')?.startsWith('text/plain') ||
      Number(request.headers.get('Content-Length')) > 1024) {
    return json({error: 'Invalid request'}, 400);
  }
  const data = await request.json().catch(() => null);
  const {activity, receipt, stars} = data ?? {};
  if (!isActivity(activity) || typeof receipt !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(receipt) ||
      (stars !== null && (!Number.isInteger(stars) || stars < 1 || stars > 5))) {
    return json({error: 'Invalid rating'}, 400);
  }
  // The random per-event editing key never appears in a report or in the database.
  const bytes = new TextEncoder().encode(activity + ':' + receipt);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const id = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (stars === null) {
    await db.prepare('DELETE FROM ratings WHERE activity = ? AND receipt = ?').bind(activity, id).run();
  } else {
    await db.prepare(`
      INSERT INTO ratings (activity, receipt, stars, title, venue) VALUES (?, ?, ?, '', '')
      ON CONFLICT (activity, receipt) DO UPDATE SET stars = excluded.stars
    `).bind(activity, id, stars).run();
  }
  return json({ok: true});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(allowedOrigin + '/kidsgo/', 302);
    const origin = request.headers.get('Origin');
    if (origin !== allowedOrigin) return json({error: 'Wrong origin'}, 403);
    let response;
    try {
      if (url.pathname === '/api/summary' && request.method === 'GET') {
        response = await summary(url, env.DB);
      } else if (url.pathname === '/api/ratings' && request.method === 'POST') {
        response = await vote(request, env.DB);
      } else {
        response = json({error: 'Not found'}, 404);
      }
    } catch {
      response = json({error: 'Ratings temporarily unavailable'}, 503);
    }
    response.headers.set('Access-Control-Allow-Origin', allowedOrigin);
    response.headers.set('Vary', 'Origin');
    return response;
  }
};
