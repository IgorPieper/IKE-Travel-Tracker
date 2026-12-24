const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/mapa.js'),'utf8');
const block=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end));

test('visit palette keeps existing defaults and updates legend colours and pin shades',()=>{
  const styles={};
  const c=vm.createContext({appearanceColour:(_role,value)=>value,layout:{},document:{documentElement:{style:{setProperty:(key,value)=>styles[key]=value}}}});
  vm.runInContext(block('const defaultVisitColours =','let category =')
    +block('function syncVisitColours(', 'function paintVisits('),c);
  c.syncVisitColours();
  assert.equal(styles['--visited-colour'],'#b695e5');assert.equal(styles['--planned-colour'],'#f5c689');
  assert.equal(c.visitPinColour(),'#8057b6');assert.equal(c.visitPinColour(true),'#ba7428');
  c.layout.visited_color='#4080c0';c.layout.planned_color='#80c040';c.syncVisitColours();
  assert.equal(styles['--visited-colour'],'#4080c0');assert.equal(styles['--planned-colour'],'#80c040');
  assert.equal(c.visitPinColour(),'#306090');assert.equal(c.visitPinColour(true),'#609030');
});

test('mixed visits use the selected display priority without changing visit statuses',()=>{
  const rows=[
    {kategoria:'miasto',id:'mixed',tryb:'',kolejne_wizyty:[{tryb:'plan'}]},
    {kategoria:'miasto',id:'visited',tryb:'',kolejne_wizyty:[{}]},
    {kategoria:'miasto',id:'planned',tryb:'plan'},
    {kategoria:'miasto',id:'reverse',tryb:'plan',kolejne_wizyty:[{tryb:''}]},
  ];
  const c=vm.createContext({layout:{mixed_visits_planned_color:'off'},savedRows:rows,markingsHidden:false,
    areaFocusActive:()=>false,isSavedPreset:()=>false,visitColor:'purple',planColor:'orange'});
  vm.runInContext(block('function statusColor(', 'function paintVisits('),c);
  const before=JSON.stringify(rows);
  assert.deepEqual(rows.map(c.usesPlannedColour),[false,false,true,false]);
  c.layout.mixed_visits_planned_color='on';
  assert.deepEqual(rows.map(c.usesPlannedColour),[true,false,true,true]);
  const fill=c.statusColor('miasto','id','white');
  assert.deepEqual(Array.from(fill[1][2][1]),['visited']);
  assert.deepEqual(Array.from(fill[3][2][1]),['mixed','planned','reverse']);
  assert.equal(JSON.stringify(rows),before);
});

test('custom outline colours update existing lines, point borders and the canvas fallback',()=>{
  const personal=fs.readFileSync(path.join(__dirname,'../web/js/osobiste.js'),'utf8');
  const layers=[],paints={},strokes=[],visibility={};let data;
  const feature={type:'Feature',geometry:{type:'Point',coordinates:[1,2]},properties:{role:'birth',category:'miasto',offset:0,color:'#d5a522'}};
  const c=vm.createContext({appearanceColour:(_role,value)=>value,layout:{},markingsHidden:false,basemapReady:true,activePreset:'countries',
    personalPlaceState:{data:{features:{type:'FeatureCollection',features:[feature]}},revision:1,drawn:-1},
    areaFocusActive:()=>false,isSavedPreset:()=>c.activePreset==='visited',project:(...p)=>p,
    cityMap:{getStyle:()=>({layers}),getSource:()=>data,addSource:()=>{data={setData:()=>{}}},
      addLayer:layer=>layers.push(layer),setLayoutProperty:(id,key,value)=>visibility[id]=value,setFilter:()=>{},setPaintProperty:(id,key,value)=>paints[id+':'+key]=value}});
  vm.runInContext(block('function mapBorderColor(', 'function refreshMapColours(')
    +personal.slice(personal.indexOf('function personalRoleVisible('),personal.indexOf('function renderBirthplaceSettings(')),c);
  assert.equal(c.mapBorderColor('birth'),'#d5a522');
  c.syncPersonalBorders();assert.equal(visibility['personal-place-borders-birth-false'],'none');
  c.activePreset='visited';
  c.syncPersonalBorders();c.layout.birth_border_color='#123456';c.syncPersonalBorders();
  assert.equal(visibility['personal-place-borders-birth-false'],'visible');
  assert.equal(paints['personal-place-borders-birth-false:line-color'],'#123456');
  assert.equal(paints['personal-place-borders-birth-true:line-color'],'#123456');
  assert.equal(paints['personal-place-borders-points:circle-stroke-color'][3],'#123456');
  const pen={save:()=>{},restore:()=>{},setLineDash:()=>{},beginPath:()=>{},arc:()=>{},stroke(){strokes.push(this.strokeStyle);}};
  c.drawPersonalFallback(pen,1);assert.deepEqual(strokes,['#123456']);
  c.layout.birthplace_border='off';c.drawPersonalFallback(pen,1);assert.equal(strokes.length,1);
});

test('hiding markings removes saved-only overlays and status colours without changing progress',()=>{
  const visibility={}, rows=[{kategoria:'miasto',id:'1',tryb:'plan'}];
  const c=vm.createContext({markingsHidden:false,savedRows:rows,activePreset:'countries',
    areaFocusActive:()=>false,isSavedPreset:()=>false,visitColor:'purple',planColor:'orange',
    visitedPlaceLayer:'places',visitedCountryLayer:'countries-saved',visitedRegionLayer:'regions-saved',visitedPinLayer:'pins',
    cityMap:{getLayer:()=>true,getLayoutProperty:id=>visibility[id],setLayoutProperty:(id,key,value)=>visibility[id]=value}});
  vm.runInContext(block('function statusColor(', 'function paintVisits(')+block('function setLayerVisible(', 'function addOverview('),c);
  const before=JSON.stringify(rows),original=JSON.stringify(c.statusColor('miasto','id','white'));
  c.markingsHidden=true;
  assert.equal(c.statusColor('miasto','id','white'),'white');
  assert.equal(c.statusColor('rejon','id','transparent'),'transparent');
  for(const id of ['places','countries-saved','regions-saved','pins']) {c.setLayerVisible(id,true);assert.equal(visibility[id],'none');}
  c.setLayerVisible('base-boundaries',true);assert.equal(visibility['base-boundaries']||'visible','visible');
  c.markingsHidden=false;c.setLayerVisible('pins',true);
  assert.equal(visibility.pins,'visible');
  assert.equal(JSON.stringify(c.statusColor('miasto','id','white')),original);
  assert.equal(JSON.stringify(rows),before);
});

test('eye toggles presentation only and repaints all map representations',()=>{
  const calls=[],button={addEventListener:()=>{}};
  const c=vm.createContext({markingsHidden:false,isSavedPreset:()=>false,byId:()=>button,showHover:()=>{},syncMarkingsButton:()=>{},
    hasInteractiveMap:()=>true});
  for(const name of ['paintVisits','syncVisitedCountries','paintRegions','syncPresetLayers','positionCustomPins','scheduleDraw']) c[name]=()=>calls.push(name);
  vm.runInContext(block('function toggleMapMarkings(', '// Handle the view shortcut'),c);
  c.toggleMapMarkings();assert.equal(c.markingsHidden,true);assert.equal(calls.length,6);
  c.toggleMapMarkings();assert.equal(c.markingsHidden,false);assert.equal(calls.length,12);
});

test('saved presets hide the eye, restore markings and cannot toggle them with H',()=>{
  const button={setAttribute:()=>{},getAttribute:()=>'',addEventListener:()=>{}};
  const c=vm.createContext({activePreset:'countries',markingsHidden:true,byId:()=>button,tr:(pl,en)=>en,
    shortcutActive:()=>true,shortcutKeyLabel:action=>({marks:'H',pin:'P',focus:'F'}[action]),shortcutKey:action=>({marks:'h',pin:'p',focus:'f'}[action]),
    isSavedPreset:()=>['visited','visited-only','planned-only'].includes(c.activePreset)});
  vm.runInContext(block('function syncMarkingsButton(', '// Handle the view shortcut'),c);
  for (const preset of ['visited','visited-only','planned-only']) {
    c.activePreset=preset;c.markingsHidden=true;c.syncMarkingsButton();
    assert.equal(button.hidden,true);assert.equal(c.markingsHidden,false);
    c.toggleMapMarkings();assert.equal(c.markingsHidden,false);
  }
  c.activePreset='countries';c.syncMarkingsButton();assert.equal(button.hidden,false);
});
