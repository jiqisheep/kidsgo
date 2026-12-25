function ratingKey(event) {
  return 'kidsgo-rating:' + activityId(event);
}

// Each event gets its own random editing receipt. It cannot link a child's
// choices across different activities. Old browser-only ratings stay private
// until the visitor chooses to include them or changes the score.
const temporaryRatings = new Map();
const savingRatings = new Map();

function ratingRecord(key) {
  try {
    const record = temporaryRatings.has(key) ? temporaryRatings.get(key) : JSON.parse(localStorage.getItem(key));
    if (Number.isInteger(record) && record >= 1 && record <= 5) return {stars: record};
    if (record?.receipt && (record.stars === null ||
        (Number.isInteger(record.stars) && record.stars >= 1 && record.stars <= 5))) return record;
  } catch { /* Unavailable or invalid local data. */ }
  return {};
}

function updateRatingBadge(badge) {
  const {stars} = ratingRecord(badge.dataset.ratingKey);
  badge.textContent = stars ? 'Your rating: ' + stars + '/5' : '';
}

function displayRating(key) {
  for (const badge of document.querySelectorAll('.rating-badge')) {
    if (badge.dataset.ratingKey === key) updateRatingBadge(badge);
  }
  const panel = document.querySelector('#rating');
  if (panel?.dataset.ratingKey === key) panel.dispatchEvent(new Event('ratingchange'));
}

function storeRating(key, record) {
  try {
    if (record) localStorage.setItem(key, JSON.stringify(record));
    else localStorage.removeItem(key);
    temporaryRatings.delete(key);
  } catch {
    temporaryRatings.set(key, record || {});
  }
  displayRating(key);
}

function submitRating(event, stars) {
  const key = ratingKey(event);
  const previous = ratingRecord(key);
  if (!stars && !previous.receipt) return storeRating(key, null);
  const receipt = previous.receipt || crypto.randomUUID();
  const data = {activity: activityId(event), stars, receipt};
  // Preserve the order of rapid taps, including a clear immediately after a vote.
  const task = (savingRatings.get(key) || Promise.resolve()).then(async () => {
    let synced = false;
    try {
      const request = ratingsOrigin ? {
        method: 'POST', credentials: 'omit', referrerPolicy: 'origin',
        body: JSON.stringify(data)
      } : {
        method: stars ? 'PUT' : 'DELETE', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...data, title: event.title, venue: event.venue})
      };
      const response = await fetch(ratingsOrigin + '/api/ratings', {
        ...request, keepalive: true, signal: AbortSignal.timeout(10000)
      });
      synced = response.ok && (await response.json()).ok;
    } catch { /* Leave a retryable local choice. */ }
    if (savingRatings.get(key) !== task) return;
    savingRatings.delete(key);
    const current = ratingRecord(key);
    if (current.receipt !== receipt || current.stars !== stars) return;
    storeRating(key, !stars && synced ? null : {stars, receipt, synced});
    const panel = document.querySelector('dialog[open] #rating');
    if (synced && panel?.dataset.ratingKey === key) panel.dispatchEvent(new Event('ratingsaved'));
  });
  savingRatings.set(key, task);
  storeRating(key, {stars, receipt, synced: false});
}

function watchCommunityRating(panel, activity) {
  const line = panel.querySelector('.community');
  line.hidden = false;
  let revision = 0;
  async function refresh() {
    const current = ++revision;
    try {
      const [report] = await sharedReports([activity]);
      if (current !== revision) return;
      line.textContent = report.total
        ? '★ ' + report.mean.toFixed(1) + ' / 5 · ' + report.total + (report.total === 1 ? ' rating' : ' ratings') + ' across all devices'
        : 'No shared ratings yet';
    } catch {
      if (current === revision) line.textContent = 'Shared ratings unavailable right now';
    }
  }
  const onVisible = () => { if (!document.hidden) refresh(); };
  const timer = setInterval(onVisible, ratingRefreshMs);
  document.addEventListener('visibilitychange', onVisible);
  document.querySelector('dialog').addEventListener('close', () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  }, {once: true});
  panel.addEventListener('ratingsaved', refresh);
  refresh();
}

function createRatingPanel(event) {
  const key = ratingKey(event);
  const panel = document.querySelector('#rating-template').content.firstElementChild.cloneNode(true);
  panel.dataset.ratingKey = key;
  const choices = panel.querySelectorAll('input[name="stars"]');
  const message = panel.querySelector('#rating-message');
  const clear = panel.querySelector('#clear-rating');
  const sync = panel.querySelector('#sync-rating');
  const prompt = ratingsOrigin ? 'Tap a star to share your rating.' : message.textContent;
  if (ratingsOrigin) watchCommunityRating(panel, activityId(event));

  function show() {
    const {stars, receipt, synced} = ratingRecord(key);
    const busy = savingRatings.has(key);
    for (const choice of choices) choice.checked = Number(choice.value) === stars;
    clear.hidden = !stars;
    sync.hidden = busy || synced || (!stars && !receipt);
    sync.textContent = receipt ? 'Retry' : 'Add to totals';
    if (busy) message.textContent = stars ? 'Saving…' : 'Clearing…';
    else if (!stars) message.textContent = receipt ? 'Could not clear online.' : prompt;
    else if (!synced) message.textContent = 'Only on this device.';
    else message.textContent = stars + (ratingsOrigin ? ' out of 5 shared!' : ' out of 5 saved!');
  }

  panel.addEventListener('ratingchange', show);
  panel.addEventListener('change', e => submitRating(event, Number(e.target.value)));
  sync.addEventListener('click', () => submitRating(event, ratingRecord(key).stars));
  clear.addEventListener('click', () => {
    submitRating(event, null);
    choices[0].focus({preventScroll: true});
  });
  show();
  return panel;
}

window.addEventListener('storage', e => {
  if (e.key?.startsWith('kidsgo-rating:')) displayRating(e.key);
});
