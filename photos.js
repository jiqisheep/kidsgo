// Some calendar entries lack a picture or don't allow third-party embedding.
// These are downloaded organizer images, keyed by event (including repeat dates).
const organizerImages = new Map([
  ['christmas-with-the-georgia-boy-choir', {
    file: 'georgia-boy-choir.webp',
    source: 'https://georgiaboychoir.org/events'
  }],
  ['the-nutcracker-afternoon-tea', {
    file: 'nutcracker-tea.jpg',
    source: 'https://www.fourseasons.com/atlanta/seasonal/christmas/'
  }],
  ['wild-encounter-goat-painting-experience-3', {
    file: 'zoo-painters.jpg',
    source: 'https://zooatlanta.org/activity/petting-zoo-painters/'
  }],
  ['celtic-woman-the-best-of-christmas-with-the-atlanta-symphony-orchestra', {
    file: 'celtic-woman.jpg',
    source: 'https://www.aso.org/events/detail/celtic-woman-bells'
  }],
  ['toys-and-tea-2', {
    file: 'ritz-tea.jpg',
    source: 'https://event.marriott.com/atlrz-the-ritz-carlton-atlanta/events/atlanta/naughty-or-nice-holiday-tea-9214531'
  }],
  ['waldorf-winter-wonderland-childrens-tea', {
    file: 'waldorf-tea.jpg',
    source: 'https://www.hilton.com/en/hotels/atlwawa-waldorf-astoria-atlanta-buckhead/things-to-do/holidays/'
  }],
  ['celebrations-in-light', {
    file: 'kwanzaa.jpg',
    source: 'https://childrensmuseumatlanta.org/events/celebrate-kwanzaa-december-19-2026/'
  }],
  ['invasion-christmas-carol-2', {
    file: 'invasion-christmas-carol.webp',
    source: 'https://www.dadsgarage.com/ixc'
  }],
  ['storytime-with-santa-2', {
    file: 'storytime.jpg',
    source: 'https://www.intercontinentalatlanta.com/things-to-do-buckhead-atlanta'
  }],
  ['santa-brunch-2', {
    file: 'santa-brunch.jpg',
    source: 'https://www.intercontinentalatlanta.com/things-to-do-buckhead-atlanta'
  }],
  ['boones-holiday-brunch-with-santa', {
    file: 'boones-brunch.jpg',
    source: 'https://www.boonesatl.com/'
  }],
  ['leslie-odom-jr-the-christmas-tour', {
    file: 'leslie-odom.jpg',
    source: 'https://www.aso.org/events/detail/leslie-odom-jr-1'
  }],
  ['straight-no-chaser-making-spirits-bright', {
    file: 'straight-no-chaser.jpg',
    source: 'https://www.foxtheatre.org/events/detail/straight-no-chaser-2026'
  }],
  ['nutcracker-magical-christmas-ballet', {
    file: 'christmas-ballet.jpg',
    source: 'https://www.foxtheatre.org/events/detail/nutcracker-magical-christmas-ballet-nut'
  }],
  ['atlanta-hawks-holiday-games', {
    file: 'hawks.jpg',
    source: 'https://www.statefarmarena.com/events/detail/atlanta-hawks-vs-detroit-pistons-tickets-atlanta-georgia-2026-12-23'
  }],
  ['sounds-of-the-season', {
    file: 'sounds-of-the-season.jpg',
    source: 'https://www.aso.org/events/detail/sounds-of-the-season-2'
  }],
  ['hip-hop-nutcracker', {
    file: 'hip-hop-nutcracker.jpg',
    source: 'https://www.foxtheatre.org/events/detail/the-hip-hop-nutcracker-1'
  }],
  ['new-years-bubble-bash', {
    file: 'bubble-bash.jpg',
    source: 'https://childrensmuseumatlanta.org/events/bubble-bash/'
  }],
  ['noon-years-eve-on-the-roof', {
    file: 'noon-on-the-roof.webp',
    source: 'https://poncecityroof.com/holidays-2026'
  }],
  ['noon-years-eve-5', {
    file: 'lego-new-year.webp',
    source: 'https://www.legodiscoverycenter.com/atlanta/whats-inside/events/noon-year-s-eve/'
  }],
  ['zoo-years-eve', {
    file: 'zoo-new-year.jpg',
    source: 'https://zooatlanta.org/event/zoo-years-eve/'
  }],
  ['nye-bash-at-the-battery-atlanta', {
    file: 'battery-new-year.webp',
    source: 'https://batteryatl.com/event/new-years-eve-bash-at-the-battery-atlanta-presented-by-xfinity-2/'
  }],
]);

function showEventImage(container, event, detail) {
  const slug = new URL(event.url).pathname.split('/')[2];
  const local = organizerImages.get(slug);
  const candidates = [];
  if (local) candidates.push({src: 'images/events/' + local.file, source: local.source});

  // New listings can use their own calendar photos without a site update.
  for (const src of new Set([event.photo, event.originalPhoto])) {
    if (/^https:\/\/(www\.)?atlantaparent\.com\/wp-content\/uploads\//i.test(src)) {
      candidates.push({src, source: event.url});
    }
  }

  const panel = container.querySelector('.photo');
  const credit = container.querySelector('.credit');
  const img = new Image();
  img.alt = '';
  img.loading = detail ? 'eager' : 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';

  function loadNext() {
    const candidate = candidates.shift();
    if (!candidate) {
      // Keep the date and category instead of showing a broken or unrelated image.
      img.remove();
      panel.classList.add('no-image');
      return;
    }
    img.onload = () => {
      img.classList.add('loaded');
      if (credit) {
        credit.href = candidate.source;
        credit.hidden = false;
      }
    };
    img.src = candidate.src;
  }

  img.onerror = loadNext;
  panel.prepend(img);
  loadNext();
}
