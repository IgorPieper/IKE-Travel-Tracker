const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/wyzwania.js'),'utf8');
test('castle visit counter includes optional categories without changing completion requirements',()=>{
  const c=vm.createContext({castleCategories:{outstanding:{},open:{},closed:{},ruins:{}},
    progress:{zamek:new Set(['a','b','c','d','ruin','stale'])},tr:(pl,en)=>en});
  vm.runInContext(source.slice(source.indexOf('  function castleProgress('),source.indexOf('  function renderChallengeCards(')),c);
  const features=[['a','outstanding'],['b','open'],['c','open'],['d','open'],['e','open'],['closed','closed'],['ruin','ruins']]
    .map(([id,tier])=>({properties:{id,tier}}));
  const state=c.castleProgress({data:{features}});
  assert.equal(state.visitsLabel,'5 / 7 castles visited');
  assert.equal(state.complete,true);
  c.progress.zamek.delete('a');
  const next=c.castleProgress({data:{features}});
  assert.equal(next.visitsLabel,'4 / 7 castles visited');assert.equal(next.complete,false);
});

test('expanded castles include fortified abbeys and distinct Polish forts in both views',()=>{
  const data=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../data/challenges/polskie-zamki.json'),'utf8'));
  const byId=new Map(data.features.map(f=>[f.properties.id,f]));
  for(const id of ['world-mont-saint-michel','world-wartburg','world-tower-london','world-castelgrande','world-krak-des-chevaliers']) {
    assert.equal(byId.get(id)?.properties.scope,'world',id);
  }
  for(const id of ['gora-gradowa','swinoujscie-aniola','swinoujscie-zachodni','swinoujscie-gerharda','torun-iv','torun-i','torun-vii']) {
    const f=byId.get('fortress-'+id);assert.ok(f,id);
    assert.equal(f.properties.country,'PL');assert.equal(f.properties.scope,'poland');
    assert.equal(f.properties.tier,'fortress');assert.equal(f.properties.world_visible,true);
  }
  assert.equal(new Set(data.features.map(f=>f.properties.id)).size,data.features.length);
  const c=vm.createContext({castleCategories:{outstanding:{},open:{},irregular:{},ruins:{}},progress:{zamek:new Set()},tr:(pl,en)=>en});
  vm.runInContext(source.slice(source.indexOf('  function castleProgress('),source.indexOf('  function renderChallengeCards(')),c);
  const state=c.castleProgress({data});assert.equal(state.target,61);
  for(const f of data.features)if(f.properties.scope!=='world'&&f.properties.tier!=='fortress')c.progress.zamek.add(f.properties.id);
  assert.equal(c.castleProgress({data}).complete,true);
  assert.equal(c.castleProgress({data}).visited,197);
});

test('world castles are saved as castles but excluded from Polish completion and tiers',()=>{
  const c=vm.createContext({castleCategories:{outstanding:{},open:{},irregular:{},ruins:{}},
    progress:{zamek:new Set(['world-himeji','malbork'])},tr:(pl,en)=>en});
  vm.runInContext(source.slice(source.indexOf('  function castleProgress('),source.indexOf('  function renderChallengeCards(')),c);
  const data=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../data/challenges/polskie-zamki.json'),'utf8'));
  const state=c.castleProgress({data});
  assert.equal(state.visited,1);assert.equal(state.total,197);assert.equal(state.complete,false);
  const world=data.features.filter(f=>f.properties.scope==='world');
  assert.equal(world.length,175);assert.equal(new Set(world.map(f=>f.properties.id)).size,175);
  assert.ok(world.every(f=>['world','fortress'].includes(f.properties.tier) && f.properties.source.startsWith('https://') && f.geometry.coordinates.every(Number.isFinite)));
  c.castleExtent='world';c.castleVisibility=new Map([['world',false]]);
  vm.runInContext(source.slice(source.indexOf('  function castleVisible('),source.indexOf('  function addCheckbox(')),c);
  assert.equal(c.castleVisible(world[0]),true);assert.equal(c.castleVisible(data.features[0]),data.features[0].properties.world_visible);
  c.castleExtent='poland';assert.equal(c.castleVisible(world[0]),false);assert.equal(c.castleVisible(data.features[0]),true);
});
