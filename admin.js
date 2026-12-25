const el = id => document.getElementById(id);
const picker = el('activity');
const colors = ['#f67579', '#fc9b42', '#f8c32c', '#21bf95', '#9065ec'];
let reports = new Map();
let calendar = [];
let preferred = '';
let loading = false;
let signedIn = false;

function showReport() {
  const selected = picker.value;
  const listing = calendar.find(event => activityId(event) === selected);
  const item = reports.get(selected);
  el('venue').textContent = listing?.venue || item?.venue || '';
  const thumbnail = el('thumbnail');
  if (thumbnail.dataset.activity !== selected || !thumbnail.firstChild) {
    thumbnail.dataset.activity = selected;
    thumbnail.replaceChildren();
    if (listing) {
      const photo = document.createElement('div');
      photo.className = 'photo';
      thumbnail.append(photo);
      showEventImage(thumbnail, listing, true);
    }
  }
  const total = item?.total || 0;
  const counts = item?.counts || [0, 0, 0, 0, 0];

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
  const options = ratingsOrigin ? new Map() : new Map(reports);
  // Start with events that have votes. Keep the current selection on refresh.
  for (const event of calendar) {
    const id = activityId(event);
    if (reports.get(id)?.total) options.set(id, event);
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
  let list = [];
  for (let page = 1; ; page++) {
    try {
      const result = await fetchEventPage(date, page);
      records.push(...result.records);
      list = upcoming(records);
      if (!result.hasMore || list.length >= eventLimit) return list;
    } catch (error) {
      if (!list.length) throw error;
      el('notice').textContent = 'Some events could not be loaded. Try refreshing.';
      return list;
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
  el('notice').textContent = '';
  const previous = reports;
  try {
    if (!ratingsOrigin) {
      const response = await fetch('/api/admin/ratings', {cache:'no-store', signal:AbortSignal.timeout(10000)});
      if (response.status === 401) return lock();
      if (!response.ok) throw new Error();
      const data = await response.json();
      reports = new Map(data.map(item => [item.activity, item]));
      signedIn = true;
    }
    el('login').hidden = true;
    el('logout').hidden = !signedIn;
    el('dashboard').hidden = false;
    el('shared').hidden = !ratingsOrigin;
    if (!calendar.length && !reports.size) {
      picker.replaceChildren(new Option('Loading events…', ''));
      picker.disabled = true;
      el('report').hidden = true;
    }
    if (updateCalendar || !calendar.length) {
      try {
        const events = await loadCalendar();
        if (!signedIn && !ratingsOrigin) return;
        calendar = events;
      } catch {
        if (!calendar.length && !reports.size) {
          el('notice').textContent = 'Could not load events. Please try again.';
          picker.replaceChildren(new Option('Calendar unavailable', ''));
          el('retry').hidden = false;
          return;
        }
        el('notice').textContent = 'The live calendar is unavailable. Showing the last event list.';
      }
    }
    if (ratingsOrigin) {
      const data = calendar.length ? await sharedReports(calendar.map(activityId)) : [];
      reports = new Map(data.map(item => [item.activity, item]));
    }
    // Background updates leave the open menu and screen reader focus alone.
    if (updateCalendar || picker.disabled || !picker.value || !ratingsOrigin) updatePicker();
    else if (JSON.stringify(previous.get(picker.value)) !== JSON.stringify(reports.get(picker.value))) showReport();
    el('report').hidden = !picker.value;
  } catch {
    el('notice').textContent = reports.size ? 'Ratings could not refresh. Showing the last totals.' :
      'Could not load ratings. Please try again.';
    if (!reports.size) {
      picker.replaceChildren(new Option('Ratings unavailable', ''));
      picker.disabled = true;
      el('report').hidden = true;
    }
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
  if ((signedIn || ratingsOrigin) && !document.hidden) refreshReports();
});
if (ratingsOrigin) {
  setInterval(() => {
    if (!document.hidden && calendar.length) refreshReports();
  }, ratingRefreshMs);
}
