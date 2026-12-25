const eventLimit = 20;
// Only the published KidsGo site uses the shared service. The development
// server keeps its own database and admin session on the local origin.
const ratingsOrigin = location.origin === 'https://jiqisheep.github.io'
  ? 'https://kidsgo-ratings.avidcypress64.chatgpt.site' : '';
const ratingRefreshMs = 15000;

async function sharedReports(activities) {
  const url = new URL('/api/summary', ratingsOrigin);
  for (const id of new Set(activities)) url.searchParams.append('event', id);
  const response = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'origin', cache: 'no-store',
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Ratings unavailable');
  return response.json();
}
const decode = text => new DOMParser().parseFromString(String(text).replaceAll('<','&lt;'),'text/html').body.textContent.trim();

// The calendar uses the same slug for repeat dates of one activity.
function activityId(event) {
  const slug = new URL(event.url).pathname.match(/^\/event\/([^/]+)/)?.[1];
  return slug === 'wild-encounter-goat-painting-experience-3' ? 'petting-zoo-painters' : slug || String(event.id);
}

function categoryFor(e){
 const s=e.title+' '+e.venue;
 if(/tea\b|brunch|breakfast|cookie|food/i.test(s))return 1;
 if(/storytime|santa/i.test(s))return 3;
 if(/zoo|animal|garden|nature/i.test(s))return 2;
 if(/choir|ballet|nutcracker|dance/i.test(s))return 0;
 if(/museum|lego|craft|play|science/i.test(s))return 3;
 if(/orchestra|symphony|music|theat|concert|carol|jazz/i.test(s))return 0;
 return 4;
}

function upcoming(data){
 const time=now(), seen=new Set(), list=[];
 for(const record of data){
  if(!/^atlanta$/i.test(record.city?.trim())||!isCurrent(record,time)||!/^https:\/\/www\.atlantaparent\.com\//.test(record.url))continue;
  const e={...record,title:decode(record.title),venue:decode(record.venue)};
  const key=e.title+'|'+e.venue;
  if(seen.has(key)||/adults only|ages 18\+|21\+ only/i.test(e.description))continue;
  seen.add(key);
  e.category=categoryFor(e);
  list.push(e);
 }
 return list.slice(0,eventLimit);
}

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
