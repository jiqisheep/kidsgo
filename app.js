const $ = id => document.getElementById(id);
const paths = {
 heart:'M20.8 5.8a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 6 6',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
 grid:'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
 refresh:'M21 10a9 9 0 0 0-15-5L3 8m0-5v5h5m-5 6a9 9 0 0 0 15 5l3-3m0 5v-5h-5',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2'
};
function icon(name){
 return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon));
const decode = text => new DOMParser().parseFromString(String(text).replaceAll('<','&lt;'),'text/html').body.textContent.trim();
const escapeHTML = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const categories=['Music & shows','Food & drink','Animals & nature','Museums & play','Festivals & more'];
categories.forEach(c=>$('type').add(new Option(c)));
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
const format = t => new Date(day(t)+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
function hours(e){
 const [h,m]=e.start.slice(11,16).split(':');
 return e.all||h==='00'&&m==='00'?'See schedule':(h%12||12)+':'+m+(h>=12?' PM':' AM');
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
function matchesDate(e,today){
 const date=new Date(today+'T12:00:00Z');
 const plus=n=>day(new Date(+date+n*86400000).toISOString());
 const sat=(6-date.getUTCDay())%7;
 const range={'Today':[0,0],'Tomorrow':[1,1],'Next 7 days':[0,6],'This weekend':date.getUTCDay()===0?[0,0]:[sat,sat+1]}[$('when').value];
 return !range||day(e.start)<=plus(range[1])&&day(e.end)>=plus(range[0]);
}
let events=[],savedOnly=false,saved=[];
let loading=false, lastRequest=0, requestDay='';
try{saved=upcoming(JSON.parse(localStorage.getItem('kidsgo-saved')||'[]'))}catch{}
function fillCard(container,e,detail=false){
 const [month,num]=format(e.start).split(' ');
 const range=day(e.start)===day(e.end)?'':' – '+format(e.end);
 const title=escapeHTML(e.title), selected=saved.some(s=>s.id===e.id);
 container.innerHTML=`<div class="photo"><span class="category">${categories[e.category]}</span><div class="date"><small>${month.toUpperCase()}</small>${num}</div></div>
 <div class="body">
 ${detail?'<h2 id="event-title">'+title+'</h2>':'<h3><a aria-haspopup="dialog" href="'+escapeHTML(e.url)+'">'+title+'</a></h3>'}
 <div class="event-meta">
  <div class="meta"><i>${icon('clock')}</i>${format(e.start)+range} · ${hours(e)}</div>
  <div class="meta"><i>${icon('pin')}</i>${escapeHTML(e.venue)}</div>
 </div>
 ${detail?'<p>'+escapeHTML(decode(e.description))+'</p><div class="sources"><a target="_blank" rel="noopener" href="'+escapeHTML(e.url)+'">View on Atlanta Parent</a><a class="credit" target="_blank" rel="noopener" hidden>Image source</a></div>':'<button aria-pressed="'+selected+'" aria-label="Save '+title+'">'+icon('heart')+'</button>'}</div>`;
 showEventImage(container,e,detail);
 if(detail){
  container.querySelector('.event-meta').after(createRatingPanel(e));
 }else{
  const badge=document.createElement('span');
  badge.className='rating-badge';
  badge.dataset.ratingKey=ratingKey(e);
  container.querySelector('.photo').append(badge);
  updateRatingBadge(badge);
 }
}
window.addEventListener('pageshow',()=>document.querySelectorAll('.rating-badge').forEach(updateRatingBadge));
function render(){
 $('heading').textContent=savedOnly?'Saved events':'Upcoming events';
 $('saved').setAttribute('aria-pressed',savedOnly);
 $('count').textContent=saved.length;
 const query=$('query').value.trim().toLowerCase();
 const time=now();
 const visible=(savedOnly?saved:events).filter(e=>
  isCurrent(e,time)&&matchesDate(e,day(time))&&
  (e.title+' '+e.venue).toLowerCase().includes(query)&&
  (!$('type').value||categories[e.category]===$('type').value)
 );
 $('total').textContent=loading&&!savedOnly&&!events.length?'':visible.length;
 const grid=$('events');
 grid.replaceChildren();
 if(!savedOnly&&!events.length)return;
 for(const e of visible){
  const el=document.createElement('article');
  fillCard(el,e);
  el.onclick=ev=>{
   if(ev.target.closest('button')){
    saved=saved.some(s=>s.id===e.id)?saved.filter(s=>s.id!==e.id):[...saved,e];
    try{localStorage.setItem('kidsgo-saved',JSON.stringify(saved))}catch{}
    render();
    return;
   }
   if(ev.metaKey||ev.ctrlKey)return;
   ev.preventDefault();
   fillCard($('details'),e,true);
   const dialog=document.querySelector('dialog');
   dialog.showModal();
   dialog.scrollTop=0;
  };
  grid.append(el);
 }
 if(!visible.length){
  grid.innerHTML='<div class="empty">'+(savedOnly&&!saved.length?'Tap a heart to save an event.':'No events match those filters.')+'<button>Show all events</button></div>';
  grid.querySelector('button').onclick=()=>reset(false);
 }
}
function reset(mode){
 savedOnly=mode;
 for(const id of ['when','type','query'])$(id).value='';
 render();
}
$('saved').onclick=()=>reset(!savedOnly);
for(const id of ['when','type','query'])$(id).oninput=render;
async function refresh(){
 if(loading)return;
 const time=now();
 loading=true;
 lastRequest=Date.now();
 requestDay=day(time);
 // Only the user's bookmarks are restored, never a previous calendar.
 saved=saved.filter(e=>isCurrent(e,time));
 events=events.filter(e=>isCurrent(e,time));
 $('refresh').disabled=true;
 $('events').setAttribute('aria-busy','true');
 $('status').textContent=events.length?'Refreshing events…':'Fetching live events in Atlanta…';
 render();
 const records=[];
 try{
  for(let page=1; ;page++){
   const result=await fetchEventPage(requestDay,page);
   records.push(...result.records);
   const fresh=upcoming(records);
   if(fresh.length>=eventLimit||!result.hasMore||requestDay!==day(now())){
    events=fresh;
    const byId=new Map(events.map(e=>[e.id,e]));
    saved=saved.map(e=>byId.get(e.id)||e);
    break;
   }
   if(fresh.length>events.length){
    events=fresh;
    render();
   }
  }
  $('status').textContent=events.length?'':'No upcoming Atlanta events found. Try refreshing later.';
 }catch{
  $('status').textContent=events.length?'Could not finish refreshing events. Try again.':'Could not load live events. Try refreshing or visit Atlanta Parent below.';
 }finally{
  loading=false;
  $('refresh').disabled=false;
  $('events').setAttribute('aria-busy','false');
  render();
  if(requestDay!==day(now()))refresh();
 }
}
$('refresh').onclick=refresh;

// Refill the list as events expire, including when a tab wakes up on a new day.
function refreshIfDue(){
 if(document.hidden||loading)return;
 const time=now();
 if(day(time)!==requestDay||Date.now()-lastRequest>=10*60*1000||
    events.some(e=>!isCurrent(e,time))||saved.some(e=>!isCurrent(e,time)))refresh();
}
document.addEventListener('visibilitychange',refreshIfDue);
window.addEventListener('pageshow',refreshIfDue);
// Align the check with the minute boundary so an open page rolls over at midnight.
function scheduleCheck(){
 setTimeout(()=>{
  refreshIfDue();
  scheduleCheck();
 },60000-Date.now()%60000);
}
scheduleCheck();
refresh();
