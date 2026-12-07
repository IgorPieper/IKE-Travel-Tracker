const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/mapa.js'),'utf8');
const block=source.slice(source.indexOf('function worldOutlineLevel('),source.indexOf('const mapColors ='));

test('normal outlines use zoom-appropriate detail while optional simple outlines stay simple',()=>{
  const c=vm.createContext({});vm.runInContext(block,c);
  assert.equal(c.worldOutlineLevel(0,false),'overview');
  assert.equal(c.worldOutlineLevel(4.9,false),'overview');
  assert.equal(c.worldOutlineLevel(5,false),'detail');
  assert.equal(c.worldOutlineLevel(19,true),'simple');
});

test('late outline responses cannot undo a newer zoom or option; unchanged levels never retile',async()=>{
  const requests=[],updates=[];
  const c=vm.createContext({console,territoryProfilePending:false,worldOutlineRequests:new Map(),worldOutlineApplied:'overview',fallbackOutlineApplied:undefined,
    layout:{map_simple:'off'},basemapReady:true,hasInteractiveMap:()=>true,
    cityMap:{getZoom:()=>8,getSource:id=>({setData:data=>updates.push({id,data})})},
    request:url=>new Promise(resolve=>requests.push({url,resolve})),
  });vm.runInContext(block,c);
  const detail=c.syncWorldOutlines();assert.equal(requests.length,2);
  c.layout.map_simple='on';const simple=c.syncWorldOutlines();assert.equal(requests.length,4);
  requests[0].resolve({features:['old-country']});requests[1].resolve({features:['old-continent']});await detail;
  assert.equal(updates.length,0);
  requests[2].resolve({features:['simple-country']});requests[3].resolve({features:['simple-continent']});await simple;
  assert.equal(updates.length,2);assert.equal(updates[0].data.features[0],'simple-country');
  await c.syncWorldOutlines();assert.equal(updates.length,2);assert.equal(requests.length,4);
  c.layout.map_simple='off';await c.syncWorldOutlines();assert.equal(updates[2].data.features[0],'old-country');
  assert.equal(requests.length,4);
});

test('hiding Antarctica removes only its display geometry and restores it without refetching',async()=>{
 const updates=[],countries={type:'FeatureCollection',features:[{properties:{country_id:'AQ-id'}},{properties:{country_id:'PL-id'}}]},continents={features:[{properties:{id:'antarctica'}},{properties:{id:'europe'}}]};let reads=0;
 const c=vm.createContext({console,territoryProfilePending:false,worldOutlineRequests:new Map(),worldOutlineApplied:'overview',fallbackOutlineApplied:undefined,
 layout:{map_simple:'off',hide_antarctica:'on'},places:{panstwo:[{id:'AQ-id',code:'AQ'},{id:'PL-id',code:'PL'}]},basemapReady:true,hasInteractiveMap:()=>true,
 cityMap:{getZoom:()=>8,getSource:id=>({setData:data=>updates.push({id,data})})},request:async url=>{reads++;return url.includes('kontynenty')?continents:countries;}});
 vm.runInContext(block,c);await c.syncWorldOutlines();
 assert.equal(updates[0].data.features.length,1);assert.equal(updates[1].data.features.length,1);assert.equal(countries.features.length,2);
 assert.equal(c.worldPlaceVisible({code:'AQ'}),false);assert.equal(c.worldPlaceVisible({id:'antarctica'}),false);
 c.layout.hide_antarctica='off';await c.syncWorldOutlines();
 assert.equal(updates[2].data.features.length,2);assert.equal(updates[3].data.features.length,2);assert.equal(reads,2);
});

test('country profiles never reuse old geography or apply it while settings are saving',async()=>{
 const updates=[],c=vm.createContext({console,territoryProfilePending:false,worldOutlineRequests:new Map(),worldOutlineApplied:undefined,fallbackOutlineApplied:undefined,
 layout:{territory_united_romania:'off'},basemapReady:true,hasInteractiveMap:()=>true,
 cityMap:{getZoom:()=>2,getSource:id=>({setData:data=>updates.push(data)})},
 request:async url=>({features:[url.includes('kontynenty')?'continent':c.layout.territory_united_romania]})});
 vm.runInContext(block,c);await c.syncWorldOutlines();assert.equal(updates[0].features[0],'off');
 c.layout.territory_united_romania='on';c.territoryProfilePending=true;await c.syncWorldOutlines();assert.equal(updates.length,2);
 await c.syncWorldOutlines(true);assert.equal(updates[2].features[0],'on');
});
