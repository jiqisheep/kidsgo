const el = id => document.getElementById(id);
const picker = el('activity');
const colors = ['#f67579', '#fc9b42', '#f8c32c', '#21bf95', '#9065ec'];
let reports = new Map();
let calendar = [];
let preferred = '';
let loading = false;
let signedIn = false;

// A static site can read only this browser's one current vote per event.
// Never present that one response as the aggregate from the private server.
function deviceReport(event) {
  if (!event) return;
  const {stars} = ratingRecord(ratingKey(event));
  if (!stars) return;
  return {
    total: 1, counts: [1, 2, 3, 4, 5].map(score => Number(score === stars)),
    mean: stars, modes: [stars], min: stars, max: stars, range: 0, variance: 0
  };
}

function showReport() {
  const selected = picker.value;
  const listing = calendar.find(event => activityId(event) === selected);
  const item = deviceOnly ? deviceReport(listing) : reports.get(selected);
  const total = item?.total || 0;
  const counts = item?.counts || [0, 0, 0, 0, 0];
  el('venue').textContent = listing?.venue || item?.venue || '';
  const thumbnail = el('thumbnail');
  thumbnail.replaceChildren();
  if (listing) {
    const photo = document.createElement('div');
    photo.className = 'photo';
    thumbnail.append(photo);
    showEventImage(thumbnail, listing, true);
  }

  el('mean').textContent = total ? item.mean.toFixed(2) : '—';
  el('variance').textContent = total ? item.variance.toFixed(2) : '—';
  el('range').textContent = total ? item.range : '—';
  el('range-note').textContent = total ? 'High ' + item.max + ' − low ' + item.min : 'Highest minus lowest';
  const tied = item?.modes.length > 1;
  el('mode').textContent = total ? item.modes.join(', ') : '—';
  el('mode').classList.toggle('long', item?.modes.length > 2);
  el('mode-note').textContent = tied ? 'Tied for most common' : 'Most common score';
  el('sample-size').textContent = total + (total === 1 ? ' rating' : ' ratings');
  el('empty').hidden = !!total;
  el('bars').replaceChildren();
  for (let stars = 5; stars >= 1; stars--) {
    const count = counts[stars - 1];
    const percent = total ? count / total * 100 : 0;
    const row = document.createElement('li');
    row.style.setProperty('--color', colors[stars - 1]);
    row.innerHTML = '<span></span><div class="track" aria-hidden="true"><span></span></div>' +
      '<strong></strong><span class="percent"></span>';
    row.firstElementChild.textContent = stars + (stars === 1 ? ' star' : ' stars');
    row.querySelector('.track span').style.width = percent + '%';
    row.querySelector('strong').textContent = count.toLocaleString();
    row.lastElementChild.textContent = Math.round(percent * 10) / 10 + '%';
    el('bars').append(row);
  }
}

function updatePicker() {
  const options = new Map(reports);
  if (deviceOnly) {
    for (const event of calendar) {
      if (deviceReport(event)) options.set(activityId(event), event);
    }
  }
  for (const event of calendar) options.set(activityId(event), event);
  const titles = [...options.values()].map(event => event.title);
  const previous = preferred || picker.value;
  picker.replaceChildren();
  for (const [key, event] of options) {
    const duplicate = titles.indexOf(event.title) !== titles.lastIndexOf(event.title);
    picker.add(new Option(duplicate ? event.title + ' · ' + event.venue : event.title, key));
  }
  if (options.has(previous)) picker.value = previous;
  picker.disabled = !options.size;
  if (!options.size) picker.add(new Option('No events available', ''));
  showReport();
}

async function loadCalendar() {
  const date = day(now());
  const records = [];
  for (let page = 1; ; page++) {
    const result = await fetchEventPage(date, page);
    if (!signedIn) return [];
    records.push(...result.records);
    const list = upcoming(records);
    if (!result.hasMore || list.length >= eventLimit) return list;
    if (list.length) {
      calendar = list;
      updatePicker();
      el('report').hidden = false;
    }
  }
}

function lock() {
  signedIn = false;
  reports.clear();
  calendar = [];
  preferred = '';
  el('dashboard').hidden = el('logout').hidden = true;
  el('login').hidden = false;
  el('notice').textContent = '';
  updatePicker();
}

async function refreshReports(updateCalendar = false) {
  if (loading) return;
  loading = true;
  el('refresh').disabled = true;
  el('retry').hidden = true;
  try {
    if (deviceOnly) {
      el('scope').textContent = 'One rating per event on this browser. Changing your rating replaces your previous score.';
      el('empty').textContent = 'You haven’t rated this event on this browser yet.';
    } else {
      const response = await fetch('/api/admin/ratings', {cache: 'no-store', signal: AbortSignal.timeout(10000)});
      if (response.status === 401) return lock();
      if (response.status === 403) {
        lock();
        el('login').hidden = true;
        el('notice').textContent = 'Sign in with the site administrator account to view ratings.';
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      reports = new Map(data.map(item => [item.activity, item]));
    }
    signedIn = true;
    el('login').hidden = true;
    el('logout').hidden = !['localhost', '127.0.0.1'].includes(location.hostname);
    el('dashboard').hidden = false;
    el('notice').textContent = deviceOnly ? 'This browser only. Shared totals require the private ratings server.' : '';
    if (reports.size || calendar.length) updatePicker();
    if (updateCalendar || !calendar.length) {
      if (!reports.size && !calendar.length) {
        picker.replaceChildren(new Option('Loading events…', ''));
        picker.disabled = true;
        el('report').hidden = true;
      }
      try {
        const list = await loadCalendar();
        if (signedIn) calendar = list;
      } catch {
        if (deviceOnly) el('notice').textContent = 'This browser only. The live calendar could not finish loading. Try refreshing.';
        else if (signedIn) el('notice').textContent = calendar.length
          ? 'Some calendar events could not be loaded. All saved ratings are included.'
          : 'The live calendar is unavailable. Only rated events are listed.';
      }
      if (!signedIn) return;
      updatePicker();
    }
    el('report').hidden = false;
  } catch {
    el('notice').textContent = 'Could not refresh ratings. Check that the KidsGo ratings server is running.';
    el('retry').hidden = false;
  } finally {
    loading = false;
    el('refresh').disabled = false;
  }
}

el('login').addEventListener('submit', async event => {
  event.preventDefault();
  const input = el('access-key');
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  try {
    const response = await fetch('/api/admin/session', {method: 'POST', body: input.value.trim()});
    input.value = '';
    if (!response.ok) {
      el('notice').textContent = 'That admin key did not work. Please try again.';
      input.focus();
      return;
    }
    await refreshReports(true);
  } catch {
    el('notice').textContent = 'Unable to reach the ratings server.';
  } finally {
    button.disabled = false;
  }
});
el('logout').onclick = async () => {
  try {
    const response = await fetch('/api/admin/session', {method: 'DELETE'});
    if (!response.ok) throw new Error();
    lock();
  } catch {
    el('notice').textContent = 'Could not sign out. Please try again.';
  }
};
picker.onchange = () => { preferred = picker.value; showReport(); };
el('refresh').onclick = el('retry').onclick = () => refreshReports(true);
window.addEventListener('pageshow', () => refreshReports(true));
document.addEventListener('visibilitychange', () => {
  if (signedIn && !document.hidden) refreshReports();
});
