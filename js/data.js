export const WM_PATH = 'M 319.992188 153.746094 C 316.554688 153.746094 313.765625 156.523438 313.765625 159.949219 C 313.765625 163.371094 316.554688 166.148438 319.992188 166.148438 C 323.429688 166.148438 326.214844 163.371094 326.214844 159.949219 C 326.214844 156.523438 323.429688 153.746094 319.992188 153.746094 M 319.992188 157.582031 C 321.300781 157.582031 322.363281 158.644531 322.363281 159.949219 C 322.363281 161.25 321.300781 162.3125 319.992188 162.3125 C 318.683594 162.3125 317.617188 161.25 317.617188 159.949219 C 317.617188 158.644531 318.683594 157.582031 319.992188 157.582031 M 162.082031 153.746094 L 154.203125 153.746094 L 154.203125 168.105469 L 146.996094 168.105469 L 146.996094 175.960938 L 154.203125 175.960938 L 154.203125 191.015625 C 154.203125 197.046875 155.519531 200.371094 159.839844 205.234375 L 160.730469 206.242188 L 166.28125 200.847656 L 165.441406 199.933594 C 162.773438 197.027344 162.082031 194.953125 162.082031 189.847656 L 162.082031 175.960938 L 169.289062 175.960938 L 169.289062 168.105469 L 162.082031 168.105469 Z M 205.414062 172.441406 C 202.273438 169.480469 198.027344 167.78125 193.765625 167.78125 C 190.386719 167.78125 187.214844 168.710938 184.511719 170.476562 L 184.511719 153.746094 L 176.628906 153.746094 L 176.628906 206.242188 L 184.511719 206.242188 L 184.511719 184.679688 C 184.511719 179.644531 188.542969 175.546875 193.496094 175.546875 C 199.03125 175.546875 202.75 179.613281 202.75 185.664062 L 202.75 206.242188 L 210.632812 206.242188 L 210.632812 184.679688 C 210.632812 179.957031 208.78125 175.613281 205.414062 172.441406 M 267.289062 171.519531 L 267.289062 168.679688 L 259.40625 168.679688 L 259.40625 206.242188 L 267.289062 206.242188 L 267.289062 186.921875 C 267.289062 181.328125 271.628906 175.546875 278.886719 175.546875 L 280.167969 175.546875 L 280.167969 167.78125 L 278.886719 167.78125 C 276.828125 167.78125 271.800781 168.164062 267.289062 171.519531 M 224.425781 182.859375 C 226.164062 178.449219 230.425781 175.546875 235.289062 175.546875 C 240.011719 175.546875 244.167969 178.449219 245.890625 182.859375 Z M 235.109375 167.78125 C 224.46875 167.78125 215.8125 176.410156 215.8125 187.011719 C 215.8125 197.613281 224.46875 206.242188 235.109375 206.242188 C 239.761719 206.242188 244.179688 204.566406 247.703125 201.507812 L 242.191406 196.015625 C 240.230469 197.609375 237.792969 198.476562 235.199219 198.476562 C 230.113281 198.476562 225.683594 195.289062 224.144531 190.625 L 253.988281 190.625 L 254.128906 189.503906 C 254.226562 188.714844 254.320312 187.871094 254.320312 187.011719 C 254.320312 176.410156 245.703125 167.78125 235.109375 167.78125 M 290.171875 182.859375 C 291.914062 178.449219 296.171875 175.546875 301.039062 175.546875 C 305.757812 175.546875 309.917969 178.449219 311.636719 182.859375 Z M 300.859375 167.78125 C 290.214844 167.78125 281.558594 176.410156 281.558594 187.011719 C 281.558594 197.613281 290.214844 206.242188 300.859375 206.242188 C 305.507812 206.242188 309.925781 204.566406 313.453125 201.507812 L 307.941406 196.015625 C 305.976562 197.609375 303.539062 198.476562 300.949219 198.476562 C 295.863281 198.476562 291.429688 195.289062 289.894531 190.625 L 319.734375 190.625 L 319.875 189.503906 C 319.976562 188.714844 320.066406 187.871094 320.066406 187.011719 C 320.066406 176.410156 311.449219 167.78125 300.859375 167.78125 ';
export const WM_BOX = [146.996094, 153.746094, 179.21875, 52.496094];
// Sample catalogue for design review. Prices, farms and dates are placeholders until there° confirms them.
// bag label colours: deep, printed, close to the sample bags
export const LABEL = { ethiopia: '#741427', kenya: '#4F2233', colombia: '#26402D', 'el salvador': '#6A431D', brazil: '#3F2A21', blend: '#3E454A' };
const OC = { ethiopia: '#7A1E2D', kenya: '#C0392B', colombia: '#C65D2E', 'el salvador': '#D08C45', brazil: '#5A3A2E', rwanda: '#9E2A2B', blend: '#4A5258' };

const roastDate = (daysAgo) => { const d = new Date(Date.now() - daysAgo * 864e5); return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.'); };

export const COFFEES = [
  { id: 'ethiopia-guji', name: 'ethiopia, guji', short: 'ethiopia, guji', origin: 'ethiopia', region: 'guji, oromia', farm: 'hambela washing station', process: 'washed', variety: 'heirloom', altitude: '1,950–2,100 masl',
    roast: 'light', roastKey: 'light', degree: 1, notes: ['jasmine', 'peach', 'bergamot'], brew: ['filter'], price: 6.5, days: 3,
    story: 'smallholders around hambela deliver cherry to one washing station. it is fermented for 36 hours, washed and dried on raised beds for two weeks. we roast it light to keep the florals.' },
  { id: 'kenya-nyeri', name: 'kenya, nyeri', short: 'kenya, nyeri', origin: 'kenya', region: 'nyeri county', farm: 'gatomboya factory', process: 'washed', variety: 'sl28, sl34', altitude: '1,800 masl',
    roast: 'light', roastKey: 'light', degree: 1, notes: ['blackcurrant', 'grapefruit', 'cane sugar'], brew: ['filter', 'cold brew'], price: 7.5, days: 4,
    story: 'a cooperative factory on the slopes of mount kenya. bright, juicy and sweet, best as a pour over or a slow cold brew.' },
  { id: 'colombia-huila', name: 'colombia, huila', short: 'colombia, huila', origin: 'colombia', region: 'pitalito, huila', farm: 'finca la esperanza', process: 'washed', variety: 'caturra, castillo', altitude: '1,700 masl',
    roast: 'medium', roastKey: 'medium', degree: 3, notes: ['cocoa', 'red apple', 'panela'], brew: ['espresso', 'filter'], price: 6.0, days: 2,
    story: 'a family farm in pitalito, picked in two harvests a year. balanced enough for both espresso and filter.' },
  { id: 'el-salvador-los-pirineos', name: 'el salvador, los pirineos', short: 'los pirineos', origin: 'el salvador', region: 'usulután', farm: 'finca los pirineos', process: 'honey', variety: 'bourbon', altitude: '1,450 masl',
    roast: 'medium', roastKey: 'medium', degree: 3, notes: ['brown sugar', 'cherry', 'almond'], brew: ['espresso', 'filter'], price: 7.0, days: 1, isNew: true,
    story: 'new on the bar. the cherry skin is removed but the sticky honey is left on while the beans dry, which gives it a deep, syrupy sweetness.' },
  { id: 'brazil-mogiana', name: 'brazil, mogiana', short: 'brazil, mogiana', origin: 'brazil', region: 'alta mogiana, são paulo', farm: 'fazenda santa alina', process: 'natural', variety: 'yellow bourbon', altitude: '1,100 masl',
    roast: 'medium-dark', roastKey: 'dark', degree: 4, notes: ['milk chocolate', 'hazelnut', 'caramel'], brew: ['espresso', 'cold brew'], price: 5.5, days: 5,
    story: 'dried in the whole cherry on patios. round, nutty and low in acidity, it carries milk well.' },
  { id: 'harbour-row-blend', name: 'harbour row blend', short: 'harbour row', origin: 'blend', region: 'brazil + colombia', farm: 'two farms', process: 'natural + washed', variety: 'bourbon, caturra', altitude: '1,100–1,700 masl',
    roast: 'medium-dark', roastKey: 'dark', degree: 4, notes: ['chocolate', 'toffee', 'orange peel'], brew: ['espresso'], price: 5.5, days: 2, house: true,
    story: 'the coffee in every flat white we pour at the bar. built for milk, steady from shot to shot.' },
].map(c => ({
  ...c, type: 'coffee', originColor: LABEL[c.origin], roasted: roastDate(c.days), bestFrom: roastDate(c.days - 4), weight: '250 g',
  label: [['origin', c.region], ['process', c.process], ['notes', c.notes.join(', ')], ['roasted', roastDate(c.days)]],
}));

export const MERCH = [
  { id: 'tote', type: 'merch', name: 'there° tote', price: 6.0, kind: 'tote', color: '#E9E2D2', desc: 'natural heavy canvas. wordmark on the front, coordinates on the back.' },
  { id: 'ceramic-cup', type: 'merch', name: 'there° cup, 240 ml', price: 7.0, kind: 'cup', color: '#FBFAF7', desc: 'the same cup we serve in. matte glaze, made to stack.' },
  { id: 'tumbler', type: 'merch', name: 'travel tumbler, 350 ml', price: 9.5, kind: 'tumbler', color: '#4A5258', desc: 'double wall steel in ink grey. keeps a flat white warm on the walk to the office.' },
  { id: 'drip-bags', type: 'merch', name: 'drip bags, 10 pack', price: 5.0, kind: 'drip', desc: 'harbour row blend in single-cup filters. hot water, three minutes, done.' },
];

export const ALL = [...COFFEES, ...MERCH];
export const byId = (id) => ALL.find(p => p.id === id);

export const BREW = {
  filter: { title: 'filter', recipe: [['coffee', '15 g'], ['water', '250 g at 93°'], ['grind', 'medium fine'], ['time', '2 min 45 s']], prop: 'v60', text: 'rinse the paper, bloom with 40 g of water for 30 seconds, then pour slowly in circles.' },
  espresso: { title: 'espresso', recipe: [['dose', '18 g'], ['yield', '40 g'], ['time', '27–30 s'], ['temp', '93°']], prop: 'portafilter', text: 'distribute, tamp level, and pull. taste and adjust the grind before the dose.' },
  'cold brew': { title: 'cold brew', recipe: [['coffee', '100 g'], ['water', '1 L, cold'], ['grind', 'coarse'], ['time', '14 hours, fridge']], prop: 'coldbrew', text: 'stir once, cover, wait. strain through a paper filter and keep it cold for up to a week.' },
};

// the café drinks menu, as printed (drinks menu a5 v5.6). prices in BHD, VAT included
// [number, name, price, iced, house favourite]
export const DRINKS = [
  { group: 'coffee', photo: 'pour-over', items: [['001', 'espresso / americano', '1.75', 1, 0], ['002', 'v60', '2.5', 1, 1]] },
  { group: 'with milk', photo: 'latte', items: [['003', 'cortado / piccolo', '2.25', 0, 0], ['004', 'flat white / latte', '2.25', 1, 1], ['005', 'spanish latte', '2.5', 1, 0]] },
  { group: 'not coffee', photo: 'cookies', items: [['006', 'tea', '2.0', 0, 0], ['007', 'hibiscus', '2.0', 1, 0], ['008', 'hot chocolate', '2.25', 0, 0]] },
  { group: 'matcha & hojicha', photo: 'latte-2', items: [['009', 'matcha / matcha latte', '3.0', 1, 1], ['010', 'hojicha latte', '3.0', 1, 0]] },
  { group: 'affogato', photo: 'french-toast', items: [['011', 'affogato', '2.5', 0, 0], ['012', 'matcha affogato', '2.75', 0, 0]] },
];
export const ADDONS = [['lactose-free', '', '+0.0'], ['oat milk', '', '+0.5'], ['coconut milk', 'matcha & hojicha only', '+0.5']];
// brunch and desserts, as printed (brunch menu with acai a5 v5.5). tags: d dairy, n nuts, v vegetarian
export const BRUNCH = [
  ['101', 'avo toast', '3.25', 'dv', 'sourdough, avocado, feta, chili flakes, sesame', [['+ 2 eggs, poached or scrambled', '0.75', 'v']], 'avocado-toast'],
  ['102', 'peanut butter apple crunch', '3.5', 'dnv', 'greek yogurt, cinnamon apple, granola crunch, peanut butter', [], ''],
  ['103', 'açaí bowl', '4.0', 'dnv', 'açaí, greek yogurt, granola, strawberry, blueberry, peanut butter', [], ''],
  ['104', 'eggs benedict', '4.25', 'd', 'poached eggs, hollandaise, english muffin, and your choice of', [['– beef bacon', '', ''], ['– avocado', '', 'v']], 'eggs-benedict'],
  ['105', 'crème brûlée french toast', '4.5', 'dv', 'need we say more?', [], 'french-toast'],
];
export const DESSERTS = [
  ['106', 'peanut butter banana pudding', '3.0', 'dnv', '', [], ''],
  ['107', 'tiramisu', '3.0', 'dv', '', [], ''],
  ['108', 'crumbs × cream', '3.0', 'dv', 'cookie dough crumble, vanilla soft serve', [], 'cookies'],
];

export const HOURS = [['saturday – wednesday', '7 am – 11 pm'], ['thursday – friday', '7 am – 12 am']];
