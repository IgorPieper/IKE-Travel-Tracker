const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Exercise the production rendering and notification functions with a small DOM
// and a controlled clock, without touching the user's saved progress.
class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.events = {};
    this.style = { setProperty: (key, value) => { this.style[key] = value; } };
    this.classes = new Set();
    this.classList = { add: name => this.classes.add(name), toggle: (name, value) => value ? this.classes.add(name) : this.classes.delete(name) };
  }
  get childElementCount() { return this.children.length; }
  append(...children) {
    for (const child of children) {
      if (child.tagName === 'fragment') { this.append(...child.children); child.children = []; }
      else { this.children.push(child); child.parent = this; }
    }
  }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  setAttribute(key, value) { this.attributes[key] = value; }
  addEventListener(name, callback) { this.events[name] = callback; }
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); }
}

function setup() {
  const source = fs.readFileSync(path.join(__dirname, '../web/js/wyzwania.js'), 'utf8');
  const production = source.slice(source.indexOf('  function achievementState('), source.indexOf('  async function showAchievements('));
  const elements = Object.fromEntries(['achievement-cards', 'achievement-summary', 'achievement-notifications'].map(id => [id, new Element('div')]));
  const timers = new Map();
  let timerId = 0;
  const context = vm.createContext({
    document: { createElement: tag => new Element(tag), createDocumentFragment: () => new Element('fragment') },
    byId: id => elements[id], tr: (pl, en) => en,
    picker: {querySelector:()=>({textContent:'Polish National Parks'})},
    setTimeout: (callback, delay) => { timers.set(++timerId, { callback, delay }); return timerId; },
    clearTimeout: id => timers.delete(id),
    achievementDefinitions: [
      { id: 'countries', rule: 'countries', title: ['Paszport', 'Passport'], icon: '🌍', levels: [10, 25].map(target => ({ target, label: [String(target), String(target)], goal: ['Cel ' + target, 'Visit ' + target], description: ['', ''] })) },
      { id: 'castle', rule: 'castle', title: ['Zamek', 'Castle'], icon: '🏰', levels: [{ target: 1, label: ['', ''], goal: ['Zamek', 'Visit a castle'], description: ['', ''] }] },
      { id: 'secret', rule: 'secret', secret: true, title: ['Sekret', 'Secret'], icon: '★', levels: [{ target: 1, label: ['', ''], goal: ['Sekret', 'Secret goal'], description: ['', ''] }] },
    ],
    developerAllAchievements: false, notificationsEnabled:true,
    metrics: { countries: { count: 10 }, castle: { count: 0 }, secret: { count: 0 } },
    achievementMetric: (rule, metrics) => metrics[rule] || {},
    achievementTiersSeen: new Map(), collapsedAchievementGroups: new Set(), expandedAchievementLists: new Set(),
    achievementToastQueue: [], achievementToastDuration: 6000,
    achievementsView: { hidden: false },
  });
  context.achievementNotificationsEnabled = () => context.notificationsEnabled;
  context.achievementProgress = () => context.metrics;
  vm.runInContext(production, context);
  return { context, elements, timers };
}

test('long achievement lists are collapsed, toggle their labels and remain open after progress refresh', () => {
  const {context:c,elements}=setup();
  c.achievementDefinitions.push({id:'biblical-countries',rule:'biblical-countries',title:['Ziemia','Land'],levels:[{
    target:2,goal:['Odwiedź 2 kraje: Egipt i Izrael.','Visit 2 countries: Egypt and Israel.'],description:['Morze','Sea']} ]});
  c.metrics['biblical-countries']={count:1};
  const card=()=>elements['achievement-cards'].children[0].children[2].children[1].children.find(e=>e.dataset.achievement==='biblical-countries');
  const disclosure=()=>card().children.find(e=>e.className==='achievement-place-list');
  c.renderAchievements();
  assert.equal(card().children[1].textContent,'Visit 2 countries.');
  assert.equal(disclosure().open,false);
  assert.equal(disclosure().children[0].textContent,'Show countries');
  assert.equal(disclosure().children[1].textContent,'Egypt and Israel.');
  disclosure().open=true;disclosure().events.toggle();
  assert.equal(disclosure().children[0].textContent,'Hide countries');
  c.renderAchievements();assert.equal(disclosure().open,true);
  c.tr=(pl,en)=>pl;c.renderAchievements();
  assert.equal(disclosure().children[0].textContent,'Ukryj kraje');
  assert.equal(disclosure().children[1].textContent,'Egipt i Izrael.');
  disclosure().open=false;disclosure().events.toggle();c.renderAchievements();
  assert.equal(disclosure().open,false);
});

test('partial tiers stay in progress; completed group appears only with a full completion', () => {
  const { context: c, elements } = setup();
  c.renderAchievements();
  let groups = elements['achievement-cards'].children;
  assert.equal(groups.length, 1);
  assert.equal(groups[0].dataset.achievementGroup, 'in-progress');
  assert.equal(groups[0].children[2].children[1].children.length, 2); // Secret is still hidden.
  c.metrics.castle.count = 1;
  c.renderAchievements();
  groups = elements['achievement-cards'].children;
  assert.deepEqual(groups.map(group => group.dataset.achievementGroup), ['in-progress', 'completed']);
  assert.equal(groups[0].children[2].children[1].children[0].dataset.achievement, 'countries');
  assert.equal(groups[1].children[2].children[1].children[0].dataset.achievement, 'castle');
  groups[1].open = false;
  groups[1].events.toggle();
  c.renderAchievements();
  assert.equal(elements['achievement-cards'].children[1].open, false);
  c.metrics.castle.count = 0;
  c.renderAchievements();
  assert.equal(elements['achievement-cards'].children.length, 1);
});

test('new tiers notify outside achievements, with a countdown and automatic dismissal', () => {
  const { context: c, elements, timers } = setup();
  c.achievementsView.hidden = true;
  c.renderAchievements();
  assert.equal(elements['achievement-notifications'].children.length, 0); // No startup flood.
  c.metrics.countries.count = 25;
  c.renderAchievements();
  const toast = elements['achievement-notifications'].children[0];
  assert.equal(toast.children[1].children[1].textContent, 'Passport');
  assert.match(toast.children[1].children[2].textContent, /Visit 25/);
  assert.equal(toast.children[3].className, 'achievement-toast-countdown');
  assert.equal(toast.style['--toast-duration'], '6000ms');
  c.renderAchievements();
  assert.equal(elements['achievement-notifications'].children.length, 1);
  const timer = [...timers.values()][0];
  assert.equal(timer.delay, 6000);
  timer.callback();
  assert.equal(elements['achievement-notifications'].children.length, 0);
});

test('unknown metrics never replay old unlocks; secret achievements notify on unlock', () => {
  const { context: c, elements } = setup();
  c.renderAchievements();
  c.metrics.countries.count = undefined;
  c.renderAchievements();
  c.metrics.countries.count = 10;
  c.renderAchievements();
  assert.equal(elements['achievement-notifications'].children.length, 0);
  c.metrics.secret.count = 1;
  c.renderAchievements();
  assert.equal(elements['achievement-notifications'].children.length, 1);
  assert.equal(elements['achievement-cards'].children[1].children[4].children[1].children[0].dataset.achievement, 'secret');
  elements['achievement-notifications'].children[0].children[2].events.click();
  assert.equal(elements['achievement-notifications'].children.length, 0);
});


test('notification preference suppresses toasts without hiding unlocks or replaying them later', () => {
  const {context:c,elements}=setup();
  c.renderAchievements();
  c.notificationsEnabled=false;
  c.metrics.countries.count=25;
  c.metrics.secret.count=1;
  c.renderAchievements();
  assert.equal(elements['achievement-notifications'].children.length,0);
  assert.ok(elements['achievement-cards'].children[1].children[4].children[1].children.some(card=>card.dataset.achievement==='secret'));
  c.notificationsEnabled=true;
  c.renderAchievements();
  assert.equal(elements['achievement-notifications'].children.length,0);
  c.metrics.castle.count=1;
  c.renderAchievements();
  assert.equal(elements['achievement-notifications'].children.length,1);
  c.notificationsEnabled=false;
  c.showAchievementToasts();
  assert.equal(elements['achievement-notifications'].children.length,0);
  assert.equal(c.achievementToastQueue.length,0);
});

test('challenge achievements have collapsible subgroups below regular cards in both statuses',()=>{
  const {context:c,elements}=setup();
  c.achievementDefinitions.push({id:'parks',rule:'parks',title:['Parki','Parks'],levels:[{target:23,goal:['Cel','Goal'],description:['Opis','Story']}]});
  c.metrics.parks={count:1};c.renderAchievements();
  let progress=elements['achievement-cards'].children[0];
  let subgroup=progress.children[3];
  assert.equal(subgroup.dataset.achievementGroup,'challenges-in-progress');
  assert.equal(subgroup.children[1].children[0].dataset.achievement,'parks');
  assert.equal(progress.children[2].children[1].children.some(card=>card.dataset.achievement==='parks'),false);
  subgroup.open=false;subgroup.events.toggle();c.renderAchievements();
  assert.equal(elements['achievement-cards'].children[0].children[3].open,false);
  c.metrics.parks.count=23;c.renderAchievements();
  const complete=elements['achievement-cards'].children[1];
  assert.equal(complete.dataset.achievementGroup,'completed');
  assert.equal(complete.children[3].dataset.achievementGroup,'challenges-completed');
  assert.equal(complete.children[3].children[1].children[0].dataset.achievement,'parks');
});

test('parent statuses contain named subcategories and secret unlocks appear only under completed Hidden',()=>{
  const {context:c,elements}=setup();
  c.renderAchievements();
  let progress=elements['achievement-cards'].children[0];
  assert.deepEqual(progress.children.slice(2).map(group=>group.dataset.achievementGroup),['main-in-progress','challenges-in-progress']);
  assert.equal(progress.children[0].children[0].tagName,'h3');
  assert.equal(progress.children[2].children[0].children[0].tagName,'h4');
  assert.equal(elements['achievement-cards'].children.length,1);
  c.metrics.secret.count=1;c.renderAchievements();
  const completed=elements['achievement-cards'].children[1];
  assert.deepEqual(completed.children.slice(2).map(group=>group.dataset.achievementGroup),['main-completed','challenges-completed','hidden-completed']);
  assert.equal(completed.children[4].children[1].children[0].dataset.achievement,'secret');
  assert.equal(completed.children[2].dataset.cardCount,'0');
  assert.equal(completed.dataset.cardCount,'1');
  completed.children[4].open=false;completed.children[4].events.toggle();c.renderAchievements();
  assert.equal(elements['achievement-cards'].children[1].children[4].open,false);
});

test('the two-city secret stays invisible at one city and appears in Hidden only after both',()=>{
 const {context:c,elements}=setup();
 c.achievementDefinitions.push({id:'hiroshima-nagasaki',rule:'hiroshima-nagasaki',secret:true,title:['Bombowy Człowiek','Bombastic Man'],levels:[{target:2,goal:['Cel','Goal'],description:['Opis','Story']}]});
 const find=node=>node.dataset?.achievement==='hiroshima-nagasaki' || node.children.some(find);
 c.metrics['hiroshima-nagasaki']={count:1};c.renderAchievements();assert.equal(find(elements['achievement-cards']),false);
 c.metrics['hiroshima-nagasaki'].count=2;c.renderAchievements();
 const hidden=elements['achievement-cards'].children[1].children[4];assert.equal(hidden.dataset.achievementGroup,'hidden-completed');assert.equal(find(hidden),true);
 c.metrics['hiroshima-nagasaki'].count=1;c.renderAchievements();assert.equal(find(elements['achievement-cards']),false);
});
