const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const main=fs.readFileSync(path.join(__dirname,'../web/js/mapa.js'),'utf8'),focus=fs.readFileSync(path.join(__dirname,'../web/js/obszar.js'),'utf8');
const square=(id,category,x0,x1)=>({type:'Feature',properties:{id,category,name:id},geometry:{type:'Polygon',coordinates:[[[x0,0],[x1,0],[x1,10],[x0,10],[x0,0]]]}});

test('Antarctica preference constrains panning only outside area focus and restores normal bounds',()=>{
  const calls=[],layout={hide_antarctica:'on'};let active=false;
  const c=vm.createContext({layout,cityMap:{setMaxBounds:value=>calls.push(value),getMaxBounds:()=>true},areaFocusActive:()=>active});
  vm.runInContext(main.slice(main.indexOf('function syncWorldCameraBounds()'),main.indexOf('\n}',main.indexOf('function syncWorldCameraBounds()'))+2),c);
  c.syncWorldCameraBounds();assert.equal(calls[0][0][1],-60);
  assert.ok(calls[0][1][0]-calls[0][0][0]<360);
  active=true;c.syncWorldCameraBounds();assert.equal(calls.length,1);
  active=false;layout.hide_antarctica='off';c.syncWorldCameraBounds();assert.equal(calls.at(-1),null);
});

test('neighbor navigation prefers a neighboring region over its country and respects the optimization toggle',()=>{
  const c=vm.createContext({layout:{limit_neighbors:'off'}});
  vm.runInContext(focus.slice(focus.indexOf('const areaFocus ='),focus.indexOf('function focusPlaceAllowed(')),c);
  c.area=square('selected','rejon',0,10);c.country=square('country','panstwo',-20,30);c.neighbor=square('neighbor','rejon',10,20);
  vm.runInContext('areaFocus.area={feature:area,outerContext:[country,neighbor]};',c);
  assert.equal(c.focusNeighborAt([15,5]).id,'neighbor');assert.equal(c.focusNeighborAt([5,5]),null);
  c.layout.limit_neighbors='on';assert.equal(c.focusNeighborAt([15,5]),null);
});

test('neighbor click navigates before visit selection, including in detailed mode',()=>{
  let selected=0;const c=vm.createContext({placePinAt:()=>false,selectFocusArea:()=>selected++,focusDetailedActive:()=>true});
  vm.runInContext(main.slice(main.indexOf('function selectMapPlace('),main.indexOf('// MapLibre handles left-button')),c);
  c.selectMapPlace({button:0},{focusNeighbor:true},[15,5]);assert.equal(selected,1);
  c.selectMapPlace({button:2},{focusNeighbor:true},[15,5]);assert.equal(selected,1);
});
