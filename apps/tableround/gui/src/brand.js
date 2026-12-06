// Lantern Table brand content for the pages. The shop, its address and its people are fictional.

export const VENUE = {
  name: 'Lantern Table',
  street: '2219 SE Alder Street',
  city: 'Portland, OR 97214',
  room: 'Back room, six tables',
  hours: 'Doors open 30 minutes before each round'
};

export const DESK = 'Lantern Table desk';
export const GAME = 'Lantern Table house rules · best of three games';

// Photographs (Wikimedia Commons, credits in /media/photos/credits.json) rotate by month, so neighbouring editions
// show different rooms and tables.
const BANNERS = ['table-camel-up', 'hall-besancon', 'cards-dominion', 'card-and-game-day', 'table-carcassonne', 'hall-cordoba', 'tiles-players', 'hall-catan-giant'];

function monthOf(iso) {
  return new Date(new Date(iso).toLocaleString('en-US', {timeZone: 'America/Los_Angeles'})).getMonth() + 1;
}
// Square monthly badge drawn for TableRound (one per calendar month).
export function badgeFor(editionId, firstRoundIso) {
  return '/media/badges/m' + String(monthOf(firstRoundIso)).padStart(2, '0') + '.svg';
}
export function bannerFor(editionId, firstRoundIso) {
  const d = new Date(new Date(firstRoundIso).toLocaleString('en-US', {timeZone: 'America/Los_Angeles'}));
  return '/media/photos/' + BANNERS[(d.getFullYear() * 12 + d.getMonth()) % BANNERS.length] + '.jpg';
}
export const VENUE_PHOTO = '/media/photos/venue-club.jpg';
export const EVENT_ART = '/media/brand/doubles.svg';
