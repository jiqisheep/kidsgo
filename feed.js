const eventLimit = 20;
const atlantaClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit'
});

// Match the calendar's local YYYY-MM-DD HH:mm:ss values, not the visitor's time zone.
function now(date = new Date()) {
  const parts = Object.fromEntries(atlantaClock.formatToParts(date).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

const day = time => time.slice(0, 10);

function isCurrent(event, time) {
  // An ongoing range can end today but still put yesterday on the card.
  return event.start >= day(time) && event.end >= time;
}

function compact(e) {
  return {
    id: e.id,
    title: e.title,
    venue: e.venue.venue,
    city: e.venue.city,
    start: e.start_date,
    end: e.end_date,
    all: e.all_day,
    url: e.url,
    photo: e.image?.sizes?.medium_large?.url || e.image?.url,
    originalPhoto: e.image?.url,
    description: (e.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  };
}

async function fetchEventPage(today, page) {
  const url = new URL('https://www.atlantaparent.com/wp-json/tribe/events/v1/events');
  url.search = new URLSearchParams({per_page: 50, start_date: today, page});
  const response = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error('Calendar returned ' + response.status);
  const data = await response.json();
  return {
    records: data.events.filter(e => e.venue?.city).map(compact),
    hasMore: data.events.length > 0 && page < data.total_pages
  };
}
