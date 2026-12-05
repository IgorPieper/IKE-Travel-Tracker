const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/wyzwania.js'),'utf8');
const cities=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../data/challenges/miasta-wyzwan.json'),'utf8')).cities;
test('each city challenge frames its municipal boundary and cannot zoom farther out',()=>{
 for(const city of Object.values(cities)) {
  const calls=[],frame=[[10,20],[30,40]],map={setRenderWorldCopies(){},setMinZoom:z=>calls.push(['min',z]),
   setMaxBounds:b=>calls.push(['max',b]),fitBounds:b=>calls.push(['fit',b]),getZoom:()=>11,getBounds:()=>({toArray:()=>frame})};
  const c=vm.createContext({map,detailVisible:()=>true,isCityChallenge:()=>true,currentCity:()=>city});
  vm.runInContext(source.slice(source.indexOf('  function resetMap()'),source.indexOf('  function updateChallengeSea()')),c);
  c.resetMap();const [w,s,e,n]=city.bounds;
  assert.deepEqual(JSON.parse(JSON.stringify(calls.find(x=>x[0]==='fit')[1])),[[w,s],[e,n]]);
  assert.deepEqual(calls.at(-2),['min',11]);assert.deepEqual(calls.at(-1),['max',frame]);
 }
});
test('city detailed tiles follow the view toggle, keep city bounds and sit below the outside mask',()=>{
 const layers=new Map(),sources=new Map(),calls=[];let detailed=false;
 const map={getLayer:id=>layers.get(id),getSource:id=>sources.get(id),addSource:(id,value)=>sources.set(id,value),
  removeSource:id=>sources.delete(id),addLayer:(value,before)=>{layers.set(value.id,value);calls.push(before);},
  removeLayer:id=>layers.delete(id),setLayoutProperty:(id,key,value)=>layers.get(id).layout={visibility:value}};
 const c=vm.createContext({map,mapReady:true,visibility:{forests:false},parkForestLayer:'forests',rasterScope:undefined,current:'boars',
  isCityChallenge:()=>true,currentCity:()=>cities.boars,isPoints:()=>true,isHewelion:()=>false,isCastles:()=>false,
  onlineEnabled:()=>true,challengeDetailed:()=>detailed,detailVisible:()=>true,gdanskMapBounds:[[0,0],[1,1]],castleExtent:'poland'});
 vm.runInContext(source.slice(source.indexOf('  function syncChallengeOnlineLayers()'),source.indexOf('  function updateChallengeLayers()')),c);
 c.syncChallengeOnlineLayers();assert.equal(sources.size,0);
 detailed=true;c.syncChallengeOnlineLayers();assert.deepEqual(sources.get('challenge-point-streets').bounds,cities.boars.bounds);
 assert.equal(calls[0],'challenge-city-mask');
 detailed=false;c.syncChallengeOnlineLayers();assert.equal(layers.get('challenge-point-streets').layout.visibility,'none');
 c.current='calvary';c.currentCity=()=>cities.calvary;detailed=true;c.syncChallengeOnlineLayers();
 assert.deepEqual(sources.get('challenge-point-streets').bounds,cities.calvary.bounds);
});

test('city district outlines switch immediately with the detailed-map checkbox',()=>{
 let detailed=false;const visibility=new Map();
 const c=vm.createContext({detailVisible:()=>true,isCityChallenge:()=>true,currentCity:()=>({districts:{}}),challengeDetailed:()=>detailed,
 map:{setLayoutProperty:(id,key,value)=>visibility.set(id,value)}});
 const start=source.indexOf('    const showCityDistricts=');const end=source.indexOf('    const showGdanskBoundary',start);
 vm.runInContext('function refresh(){'+source.slice(start,end)+'}',c);
 c.refresh();assert.equal(visibility.get('challenge-city-district-lines'),'visible');
 detailed=true;c.refresh();assert.equal(visibility.get('challenge-city-district-lines'),'none');
 detailed=false;c.refresh();assert.equal(visibility.get('challenge-city-district-hover'),'visible');
});
