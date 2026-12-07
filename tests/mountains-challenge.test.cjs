const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');
const block=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));

test('mountain completion counts actual catalogue IDs and keeps scopes separate',()=>{
  const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/gorskie-szczyty.json'),'utf8'));
  const c=vm.createContext({isCityChallenge:()=>false,isPoints:()=>false,pointChallenges:{},progress:{szczyt:new Set(['rysy','everest','removed'])},tr:(pl,en)=>en});
  vm.runInContext(block('  function mountainProgress(', '  function achievementProgress('),c);
  assert.equal(c.mountainProgress({data}).count,2);
  assert.equal(c.mountainProgress({data},'poland').count,1);
  assert.equal(c.mountainProgress({data},'world').total,45);
});

test('mountain symbols switch to the visited triangle when a summit is reached',()=>{
  const paints={};
  const categories={eight_thousand:{color:'red'},training:{color:'blue'},scenic:{color:'orange'}};
  const c=vm.createContext({isCityChallenge:()=>false,isPoints:()=>false,pointChallenges:{},mapReady:true,activeCatalogue:{},isBuildings:()=>false,isMountains:()=>true,
    progress:{szczyt:new Set(['everest'])},selected:{mountains:'everest'},mountainCategories:categories,visitColor:'purple',
    syncMountainImages:()=>{},map:{setLayoutProperty:(id,key,value)=>paints[key]=value}});
  vm.runInContext(block('  function updateMapState()', '  function resetMap()'),c);
  c.updateMapState();
  const image=paints['icon-image'];
  const evaluate=(value,properties)=>{
    if(!Array.isArray(value))return value;
    const [op,...a]=value,run=v=>evaluate(v,properties);
    if(op==='literal')return a[0];if(op==='get')return properties[a[0]];
    if(op==='in')return run(a[1]).includes(run(a[0]));if(op==='==')return run(a[0])===run(a[1]);
    if(op==='concat')return a.map(run).join('');if(op==='case')return run(a[0])?run(a[1]):run(a[2]);
    throw Error(op);
  };
  assert.equal(evaluate(image,{id:'everest',group:'eight_thousand',continental_top:true}),'mountain-visited-continental');
  assert.equal(evaluate(image,{id:'fuji',group:'scenic',continental_top:false}),'mountain-scenic');
  c.progress.szczyt.clear();c.updateMapState();
  assert.equal(evaluate(paints['icon-image'],{id:'everest',group:'eight_thousand',continental_top:true}),'mountain-eight_thousand-continental');
});

test('mountain images use gold, blue and red plus the shared visited shade',()=>{
  const images=new Map();
  const c=vm.createContext({isCityChallenge:()=>false,isPoints:()=>false,pointChallenges:{},mountainVisitImageColour:undefined,mountainPaletteSignature:undefined,document:{documentElement:{dataset:{}}},themeMapColour:value=>value,visitColor:'#b695e5',mountainMarkerImage:colour=>colour,
    map:{hasImage:id=>images.has(id),addImage:(id,image)=>images.set(id,image),updateImage:(id,image)=>images.set(id,image)}});
  vm.runInContext(block('  const mountainCategories =','  const cyprusCountryIds =')+block('  function syncMountainImages()', '  function updateMapState()'),c);
  c.syncMountainImages();
  assert.equal(images.get('mountain-eight_thousand'),'#d8ad38');
  assert.equal(images.get('mountain-training'),'#287bb7');
  assert.equal(images.get('mountain-scenic'),'#c34452');
  assert.equal(images.get('mountain-polish_peak'),'#287bb7');
  assert.equal(images.get('mountain-visited'),'#b695e5');
  c.visitColor='#aabbcc';c.syncMountainImages();assert.equal(images.get('mountain-visited'),'#aabbcc');
});

test('summit scope hides points from the other map and hidden selections cannot be edited',()=>{
  const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/gorskie-szczyty.json'),'utf8'));
  const c=vm.createContext({isCityChallenge:()=>false,isPoints:()=>false,pointChallenges:{},current:'mountains',mountainExtent:'poland',selected:{mountains:'everest'},
    activeCatalogue:{entries:new Map(data.features.map(f=>[f.properties.id,f]))},isBliza:()=>false,isCastles:()=>false});
  vm.runInContext(block('  const isMountains =','  const normalize =')+block('  function selectedInScope()', '  function lighthouseVisible('),c);
  assert.equal(c.selectedInScope(),null);c.mountainExtent='world';assert.equal(c.selectedInScope().properties.id,'everest');
});

test('world camera frames every world summit including Hawaii and New Zealand',()=>{
  const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/gorskie-szczyty.json'),'utf8'));
  let framed;
  class Bounds {constructor(){this.points=[];}extend(point){this.points.push(point);}}
  const c=vm.createContext({isCityChallenge:()=>false,isPoints:()=>false,pointChallenges:{},activeCatalogue:{data},current:'mountains',mountainExtent:'world',detailVisible:()=>true,
    isHewelion:()=>false,isIslands:()=>false,isMountains:()=>true,mountainVisible:f=>f.properties.scope==='world',
    maplibregl:{LngLatBounds:Bounds},map:{setRenderWorldCopies:()=>{},fitBounds:(bounds)=>{framed=bounds.points;}}});
  vm.runInContext(block('  function resetMap()', '  function updateChallengeSea()'),c);c.resetMap();
  assert.equal(framed.length,45);
  for(const id of ['roys-peak','haleakala','everest','vinson','denali','puncak-jaya'])assert.ok(framed.includes(data.features.find(f=>f.properties.id===id).geometry.coordinates));
});

test('mountain completion requires sufficient progress in each separate category',()=>{
  const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/gorskie-szczyty.json'),'utf8'));
  const c=vm.createContext({isCityChallenge:()=>false,isPoints:()=>false,pointChallenges:{},progress:{szczyt:new Set()},tr:(pl,en)=>en});
  vm.runInContext(block('  function mountainProgress(', '  function achievementProgress('),c);
  for(const group of new Set(data.features.map(f=>f.properties.group))) {
    const entries=data.features.filter(f=>f.properties.group===group);
    for(const entry of entries.slice(0,Math.ceil(entries.length*.9)))c.progress.szczyt.add(entry.properties.id);
  }
  const state=c.mountainProgress({data});assert.equal(state.complete,true);
  assert.equal(state.required,78);assert.equal(state.credited,78);
  assert.equal(state.tiers.eight_thousand.target,12);assert.equal(state.tiers.scenic.target,23);
  c.progress.szczyt.delete('everest');assert.equal(c.mountainProgress({data}).complete,false);
  assert.equal(c.mountainProgress({data}).credited,77);
});
