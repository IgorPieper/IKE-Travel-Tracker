const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/ikony-architektury.json'),'utf8'));
test('architectural icons count only their own catalogue and complete at all 66 visits',()=>{
  const c=vm.createContext({progress:{budowla:new Set(['giza','not-a-building'])},tr:(pl,en)=>en});
  vm.runInContext(source.slice(source.indexOf('  function buildingProgress('),source.indexOf('  function achievementProgress(')),c);
  assert.equal(c.buildingProgress({data}).label,'1 / 66 buildings visited');
  c.progress.budowla=new Set(data.features.map(f=>f.properties.id));assert.equal(c.buildingProgress({data}).complete,true);
});
test('challenge sidebar constructs counters without generating place lists',()=>{
  const elements=Object.fromEntries(['challenge-list','challenge-list-note','challenge-progress'].map(id=>[id,{replaceChildren:()=>{},classList:{remove:()=>{}}}]));
  const c=vm.createContext({byId:id=>elements[id],activeCatalogue:{data},isBuildings:()=>true,
    buildingProgress:()=>({label:'0 / 66 buildings visited'}),renderAccessibleChallengePicker:()=>{}});
  vm.runInContext(source.slice(source.indexOf('  function renderList('),source.indexOf('  let mountainVisitImageColour;')),c);
  c.renderList();assert.equal(elements['challenge-progress'].textContent,'0 / 66 buildings visited');
  assert.ok(!source.slice(source.indexOf('  function renderList('),source.indexOf('  let mountainVisitImageColour;')).includes('createElement'));
});
test('building markers use the shared visited colour and retain period colours as the fallback',()=>{
  const paint={},c=vm.createContext({mapReady:true,activeCatalogue:{data},isBuildings:()=>true,
    progress:{budowla:new Set(['giza'])},selected:{buildings:'giza'},visitColor:'#aabbcc',
    buildingCategories:{ancient:{color:'gold'},historic:{color:'blue'},modern:{color:'pink'}},
    map:{setPaintProperty:(id,key,value)=>paint[key]=value}});
  vm.runInContext(source.slice(source.indexOf('  function updateMapState('),source.indexOf('  function resetMap(')),c);c.updateMapState();
  assert.equal(paint['circle-color'][2],'#aabbcc');assert.equal(paint['circle-color'][3][3],'gold');
});

test('challenge categories prioritize favorites, then completed, and preserve collapsed sections',()=>{
  const card=(id,name,complete=false)=>({id,complete,parent:null,querySelector(selector){return selector==='.challenge-choice'
    ?{dataset:{challenge:id},classList:{contains:()=>this.complete}}:{textContent:name};}});
  const cards=[card('b','Beta'),card('z','Zulu'),card('a','Alpha'),card('done','Done',true),card('hewelion','Hewelion'),card('islands','Greek Islands')];
  const containers=['favorites','long','medium','short','completed'].map(group=>({dataset:{challengeGroup:group},children:[],
    section:{hidden:false,open:false},closest(){return this.section;},contains:()=>false,
    append(...next){for(const card of next){if(card.parent)card.parent.children=card.parent.children.filter(c=>c!==card);this.children.push(card);card.parent=this;}}}));
  const pinned=new Set(['z']),c=vm.createContext({mediumChallenges:new Set(['islands','parks','bliza']),challengeCards:cards,pinnedChallenges:pinned,miniChallenges:new Set(['hewelion']),
    picker:{querySelectorAll:()=>containers,hidden:false},document:{documentElement:{lang:'en'},activeElement:null}});
  vm.runInContext(source.slice(source.indexOf('  function orderChallengeCards('),source.indexOf('  function renderChallengePins(')),c);
  const ids=key=>containers.find(x=>x.dataset.challengeGroup===key).children.map(card=>card.id);
  c.orderChallengeCards();
  assert.deepEqual(ids('favorites'),['z']);assert.deepEqual(ids('long'),['a','b']);assert.deepEqual(ids('completed'),['done']);
  assert.deepEqual(ids('short'),['hewelion']);assert.deepEqual(ids('medium'),['islands']);
  cards.find(card=>card.id==='z').complete=true;c.orderChallengeCards();assert.deepEqual(ids('favorites'),['z']);
  pinned.clear();cards.find(card=>card.id==='hewelion').complete=true;cards.find(card=>card.id==='islands').complete=true;
  c.orderChallengeCards();assert.deepEqual(ids('favorites'),[]);assert.equal(containers[0].section.hidden,true);
  assert.deepEqual(ids('completed'),['done','islands','hewelion','z']);
  cards.forEach(card=>card.complete=false);c.orderChallengeCards();
  assert.deepEqual(ids('completed'),[]);assert.equal(containers[4].section.hidden,true);
  assert.ok(containers.every(container=>container.section.open===false));
});

test('challenge groups are collapsible and displayed in the requested order',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../web/index.html'),'utf8');
  const groups=[...html.matchAll(/data-challenge-group="([^"\n]+)"/g)].map(match=>match[1]);
  assert.deepEqual(groups,['favorites','long','medium','short','completed']);
  assert.equal((html.match(/<details class="challenge-group"/g)||[]).length,5);
});
