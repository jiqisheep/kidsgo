// Use the calendar's activity slug so repeat dates share one rating.
function ratingKey(event) {
  const slug = new URL(event.url).pathname.match(/^\/event\/([^/]+)/)?.[1];
  // Keep ratings saved by the original Petting Zoo Painters page.
  const activity = slug === 'wild-encounter-goat-painting-experience-3' ? 'petting-zoo-painters' : slug;
  return 'kidsgo-rating:' + (activity || event.id);
}

// If browser storage is blocked, keep choices until the tab is reloaded.
const temporaryRatings = new Map();
function readRating(key) {
  if (temporaryRatings.has(key)) return temporaryRatings.get(key);
  try {
    const value = localStorage.getItem(key);
    if (/^[1-5]$/.test(value)) return Number(value);
  } catch { /* Storage is unavailable. */ }
  return null;
}

function updateRatingBadge(badge) {
  const value = readRating(badge.dataset.ratingKey);
  badge.textContent = value ? 'Your rating: ' + value + '/5' : '';
}

function createRatingPanel(event) {
  const key = ratingKey(event);
  const panel = document.querySelector('#rating-template').content.firstElementChild.cloneNode(true);
  const choices = panel.querySelectorAll('input[name="stars"]');
  const message = panel.querySelector('#rating-message');
  const clear = panel.querySelector('#clear-rating');
  const prompt = message.textContent;

  function show(value) {
    for (const choice of choices) choice.checked = Number(choice.value) === value;
    clear.hidden = !value;
    message.textContent = !value ? prompt : value + ' out of 5' +
      (temporaryRatings.has(key) ? ' (this visit only)' : ' saved!');
  }

  function rate(value) {
    try {
      if (value) localStorage.setItem(key, String(value));
      else localStorage.removeItem(key);
      temporaryRatings.delete(key);
    } catch {
      temporaryRatings.set(key, value);
    }
    show(value);
    // The list may have refreshed while this dialog was open.
    for (const badge of document.querySelectorAll('.rating-badge')) {
      if (badge.dataset.ratingKey === key) updateRatingBadge(badge);
    }
  }

  panel.addEventListener('change', e => rate(Number(e.target.value)));
  clear.addEventListener('click', () => {
    rate(null);
    choices[0].focus({preventScroll: true});
  });
  show(readRating(key));
  return panel;
}
