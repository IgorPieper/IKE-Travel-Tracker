const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');
test('detailed maps are allowed only for domestic underground and city challenges',()=>{
 const c=vm.createContext({current:'castles',undergroundExtent:'poland',cityChallenges:new Set(['boars'])});
 vm.runInContext(source.split('\n').find(line=>line.startsWith('  const detailSupported =')),c);
 assert.equal(vm.runInContext('detailSupported()',c),false);
 c.current='underground';c.undergroundExtent='world';assert.equal(vm.runInContext('detailSupported()',c),false);
 c.undergroundExtent='poland';assert.equal(vm.runInContext('detailSupported()',c),true);
 c.current='boars';assert.equal(vm.runInContext('detailSupported()',c),true);
});
test('domestic underground camera stops at Poland while keeping the same centre',()=>{
 const calls=[],frame=[[12,48],[26,56]],poland=[[14,49],[24,55]];
 const c=vm.createContext({current:'underground',undergroundExtent:'poland',isCityChallenge:()=>false,detailVisible:()=>true,polandBounds:poland,
 map:{setRenderWorldCopies(){},setMinZoom:z=>calls.push(['min',z]),setMaxBounds:b=>calls.push(['max',b]),fitBounds:b=>calls.push(['fit',b]),getZoom:()=>6,getBounds:()=>({toArray:()=>frame})}});
 vm.runInContext(source.slice(source.indexOf('  function resetMap()'),source.indexOf('  function updateChallengeSea()')),c);c.resetMap();
 assert.deepEqual(calls.find(x=>x[0]==='fit'),['fit',poland]);assert.deepEqual(calls.at(-1),['max',frame]);assert.deepEqual(calls.at(-2),['min',6]);
});
test('world markers share one castle symbol while fortresses keep their own symbol',()=>{
 assert.match(source,/castleExtent==='world'\?"world":\["get","tier"\]/);
 assert.match(source,/\["==",\["get","tier"\],"fortress"\],"fortress"/);
 const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/polskie-zamki.json'),'utf8'));
 assert.equal(new Set(data.features.map(f=>f.properties.id)).size,data.features.length);
 const world=data.features.filter(f=>f.properties.scope==='world'||f.properties.world_visible);
 assert.equal(world.length,223);assert.ok(world.some(f=>f.properties.id==='malbork'));
 assert.ok(data.features.filter(f=>f.properties.tier==='outstanding').every(f=>world.includes(f)));
 assert.equal(data.features.filter(f=>f.properties.tier==='fortress').length,71);
});
test('challenge legends contain no source loops and settings contain a dedicated sources card',()=>{
 const legends=source.slice(source.indexOf('  castleLegendButton.addEventListener'),source.indexOf('  for (const [panel, button] of toolbarPanels)'));
 assert.ok(!legends.includes('data.sources'));
 const settings=fs.readFileSync(path.join(__dirname,'../web/js/mapa.js'),'utf8');
 assert.ok(settings.includes('renderDataSources(category("sources"'));
 const sources=settings.slice(settings.indexOf('function renderDataSources('),settings.indexOf('function renderAdditionalDataRemoval('));
 assert.ok(!sources.includes('/api/mapy-specjalne'));
});
