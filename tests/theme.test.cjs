const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/theme.js'),'utf8');

test('customize theme synchronization does not repeatedly mutate observed button attributes',()=>{
  const main=fs.readFileSync(require('node:path').join(__dirname,'../web/js/mapa.js'),'utf8');
  let disabled=false,writes=0;const attributes={};
  const button={get disabled(){return disabled;},set disabled(value){writes++;disabled=value;},
    getAttribute:key=>attributes[key],setAttribute:(key,value)=>{writes++;attributes[key]=value;}};
  const c=vm.createContext({byId:()=>button,ready:false,layout:{dark_mode:'on'}});
  vm.runInContext(main.slice(main.indexOf('function syncCustomizeTheme()'),main.indexOf("byId('customize-dark-mode').addEventListener")),c);
  for(let i=0;i<20;i++)c.syncCustomizeTheme();assert.equal(writes,2);
  c.ready=true;c.layout.dark_mode='off';
  for(let i=0;i<20;i++)c.syncCustomizeTheme();assert.equal(writes,4);
  assert.equal(disabled,false);assert.equal(attributes['aria-pressed'],'false');
});
function setup(){
  const frames=[],stored={},events=[];
  const document={documentElement:{dataset:{theme:'light'}},dispatchEvent:event=>events.push(event.type)};
  const c=vm.createContext({document,localStorage:{setItem:(key,value)=>stored[key]=value},Event:class{constructor(type){this.type=type;}},requestAnimationFrame:fn=>frames.push(fn)});
  vm.runInContext(source,c);
  function flush(){let count=0;while(frames.length){assert.ok(++count<10,'theme updates must settle');frames.shift()();}}
  return {c,document,stored,events,frames,flush};
}

test('vision profiles override semantic colours without overwriting custom preferences',()=>{
  const {c,document,stored}=setup();
  const settings={dark_mode:'on',high_contrast:'off',colorblind_mode:'on',colorblind_type:'deuteranopia',visited_color:'#123456'};
  const original=JSON.stringify(settings);
  const pairs=[];
  for(const type of ['deuteranopia','protanopia','tritanopia','achromatopsia']) {
    c.applyAppearance({...settings,colorblind_type:type});
    const visit=c.appearanceColour('visited',settings.visited_color),plan=c.appearanceColour('planned','#654321');
    assert.notEqual(visit,plan);assert.notEqual(visit,settings.visited_color);pairs.push(visit+plan);
    assert.equal(document.documentElement.dataset.colorblind,type);
    assert.equal(stored['ike-colorblind'],type);
  }
  assert.equal(new Set(pairs).size,4);assert.equal(JSON.stringify(settings),original);
  c.applyAppearance({...settings,colorblind_mode:'off'});
  assert.equal(c.appearanceColour('visited',settings.visited_color),'#123456');
  c.applyAppearance({...settings,colorblind_type:'invalid'});assert.equal(document.documentElement.dataset.colorblind,'off');
});

test('contrast and vision profiles restore original map paint after repeated changes',()=>{
  const {c,flush}=setup(),handlers={},layer={id:'marks',type:'fill',paint:{'fill-color':['case',true,'#b695e5','#fff']}};
  const original=JSON.stringify(layer.paint);
  const map={on:(name,fn)=>handlers[name]=fn,getStyle:()=>({layers:[layer]}),setPaintProperty:(id,key,value)=>{layer.paint[key]=value;handlers.styledata();}};
  c.registerThemedMap(map);flush();
  for(let i=0;i<3;i++) {
    for(const type of ['deuteranopia','protanopia','tritanopia','achromatopsia']) {
      c.applyAppearance({dark_mode:'on',high_contrast:'on',colorblind_mode:'on',colorblind_type:type});flush();
      assert.equal(layer.paint['fill-color'][2],c.appearanceColour('visited','unused'));
      assert.equal(layer.paint['fill-color'].at(-1),'#050505');
    }
    c.applyAppearance({dark_mode:'off',high_contrast:'off',colorblind_mode:'off'});flush();
    assert.equal(JSON.stringify(layer.paint),original);
  }
});

test('new layers and paint updates retain their raw colours while a vision profile is active',()=>{
  const {c,flush}=setup(),handlers={},layers=[];
  const map={on:(name,fn)=>handlers[name]=fn,getStyle:()=>({layers}),addLayer:layer=>layers.push(layer),
    setPaintProperty:(id,key,value)=>layers.find(l=>l.id===id).paint[key]=value};
  c.registerThemedMap(map);flush();c.applyAppearance({dark_mode:'off',colorblind_mode:'on',colorblind_type:'tritanopia'});
  map.addLayer({id:'cave',type:'circle',paint:{'circle-color':'#4380a2'}});flush();
  assert.equal(layers[0].paint['circle-color'],c.appearanceColour('residence',''));
  map.setPaintProperty('cave','circle-color','#bc5b4b');
  assert.equal(layers[0].paint['circle-color'],c.appearanceColour('capital',''));
  c.applyAppearance({dark_mode:'off',colorblind_mode:'off'});flush();
  assert.equal(layers[0].paint['circle-color'],'#bc5b4b');
});
test('theme changes only map defaults and preserves chosen visited and planned colours',()=>{
  const {c}=setup();
  const value=['case',['get','visited'],'#fff',['get','planned'],'#f5c689','#fff'];
  c.applyTheme(true);
  const dark=c.themeMapFallback(value);
  assert.equal(dark[2],'#fff');assert.equal(dark[4],'#f5c689');assert.equal(dark.at(-1),'#1b2230');
  assert.equal(c.themeMapColour('#deefdf'),'#253e34');
  c.applyTheme(false);assert.equal(JSON.stringify(c.themeMapFallback(dark)),JSON.stringify(value));
});
test('theme persists and batches map updates without a style-event redraw loop',()=>{
  const {c,stored,events,frames,flush}=setup();
  const handlers={},layers=[{id:'paper',paint:{'background-color':'#fff'}},{id:'visited',paint:{'fill-color':['case',['get','visited'],'#b695e5','#fff']}}];
  let writes=0;
  const map={on:(name,fn)=>handlers[name]=fn,isStyleLoaded:()=>true,getStyle:()=>({layers}),
    setPaintProperty:(id,key,value)=>{writes++;layers.find(layer=>layer.id===id).paint[key]=value;handlers.styledata();}};
  c.registerThemedMap(map);c.applyTheme(true);c.applyTheme(true);
  assert.equal(frames.length,1);flush();assert.equal(writes,2);
  assert.equal(layers[0].paint['background-color'],'#1b2230');
  assert.equal(stored['ike-theme'],'dark');assert.ok(events.includes('atlas-theme-change'));
  c.applyTheme(false);flush();assert.equal(layers[0].paint['background-color'],'#fff');
  const before=writes;handlers.remove();c.applyTheme(true);flush();assert.equal(writes,before);
});
test('disabled storage does not prevent changing the theme',()=>{
  const {c,document}=setup();c.localStorage.setItem=()=>{throw Error('Storage disabled');};
  c.applyTheme(true);assert.equal(document.documentElement.dataset.theme,'dark');
});

test('layer refreshes never write light water colours in dark mode',()=>{
  const {c,flush}=setup(),writes=[],handlers={};
  const map={on:(name,fn)=>handlers[name]=fn,isStyleLoaded:()=>true,getStyle:()=>({layers:[]}),
    setPaintProperty:function(...args){writes.push(args);return this;}};
  c.applyTheme(true);c.registerThemedMap(map);c.registerThemedMap(map);flush();
  for(let i=0;i<5;i++) {
    assert.equal(map.setPaintProperty('sea','background-color','#dceef8'),map);
    map.setPaintProperty('lake','fill-color','#dceef8');
  }
  assert.ok(writes.every(args=>args[2]==='#173247'));
  map.setPaintProperty('mark','fill-color',['case',true,'#fff','#fff']);
  assert.equal(writes.at(-1)[2][2],'#fff');
  assert.equal(writes.at(-1)[2].at(-1),'#1b2230');
  c.applyTheme(false);map.setPaintProperty('sea','background-color','#dceef8');
  assert.equal(writes.at(-1)[2],'#dceef8');
});

test('detailed challenge tiles become dark and restore their original paint in light mode',()=>{
  const {c,flush}=setup(),handlers={};
  const layer={id:'challenge-castle-streets',source:'streets',type:'raster',paint:{'raster-saturation':-.7}};
  // Online tiles can still be loading while the style is ready for painting.
  const map={on:(name,fn)=>handlers[name]=fn,isStyleLoaded:()=>false,getStyle:()=>({layers:[layer]}),
    setPaintProperty:(id,key,value)=>{if(value===null)delete layer.paint[key];else layer.paint[key]=value;handlers.styledata();}};
  c.registerThemedMap(map);c.applyTheme(true);flush();
  assert.ok(layer.paint['raster-brightness-max']<layer.paint['raster-brightness-min']);
  c.applyTheme(false);flush();
  assert.deepEqual(layer.paint,{'raster-saturation':-.7});
  c.applyTheme(true);flush();assert.equal(layer.paint['raster-brightness-max'],.08);
});

test('marking places never serializes the full style again, including dynamically added layers',()=>{
  const {c,flush}=setup(),handlers={},layers=[{id:'land',type:'fill',paint:{'fill-color':'#fff'}}];
  let serializations=0;
  const map={on:(name,fn)=>handlers[name]=fn,getStyle:()=>{serializations++;return {layers};},
    setPaintProperty:(id,key,value)=>{layers.find(l=>l.id===id).paint[key]=value;handlers.styledata();},
    addLayer:layer=>layers.push(layer),removeLayer:id=>layers.splice(layers.findIndex(l=>l.id===id),1)};
  c.registerThemedMap(map);c.applyTheme(true);flush();
  const before=serializations;
  for(let i=0;i<50;i++) {
    map.setPaintProperty('land','fill-color',['case',true,'#b695e5','#fff']);flush();
  }
  map.addLayer({id:'lake',type:'fill',paint:{'fill-color':'#dceef8'}});flush();
  assert.equal(layers[1].paint['fill-color'],'#173247');
  map.removeLayer('lake');c.applyTheme(false);flush();
  assert.equal(serializations,before,'paint updates and theme switches must use the layer cache');
});

test('repeated pan and selection style events cause no theme work or redundant paint writes',()=>{
  const {c,frames,flush}=setup(),handlers={},layer={id:'land',type:'fill',paint:{'fill-color':'#fff'}};
  let writes=0,reads=0;
  const map={on:(name,fn)=>handlers[name]=fn,getStyle:()=>{reads++;return {layers:[layer]};},
    setPaintProperty:(id,key,value)=>{writes++;layer.paint[key]=value;handlers.styledata();}};
  c.applyTheme(true);c.registerThemedMap(map);flush();const before=writes,serialized=reads;
  for(let i=0;i<1000;i++) {map.setPaintProperty('land','fill-color','#fff');handlers.styledata();}
  assert.equal(writes,before);assert.equal(frames.length,0);assert.equal(reads,serialized);
  map.setPaintProperty('land','fill-color',['case',true,'#b695e5','#fff']);const after=writes;
  for(let i=0;i<50;i++)map.setPaintProperty('land','fill-color',['case',true,'#b695e5','#fff']);
  assert.equal(writes,after);
});

test('dark sea borders keep both visited and unvisited outlines visible and restore light colours',()=>{
 const {c,flush}=setup(),handlers={},layer={id:'sea-border',type:'line',paint:{'line-color':['case',true,'#8057b6','#477a9d']}};
 const map={on:(name,fn)=>handlers[name]=fn,getStyle:()=>({layers:[layer]}),setPaintProperty:(id,key,value)=>{layer.paint[key]=value;handlers.styledata();}};
 c.registerThemedMap(map);c.applyTheme(true);flush();
 assert.deepEqual(Array.from(layer.paint['line-color']),['case',true,'#c5a1f0','#8ebdd9']);
 c.applyTheme(false);flush();assert.deepEqual(Array.from(layer.paint['line-color']),['case',true,'#8057b6','#477a9d']);
});
const mainMapSource=fs.readFileSync(require('node:path').join(__dirname,'../web/js/mapa.js'),'utf8');
test('saved markings use stronger dark fills and larger pins, and restore their light settings',()=>{
 const paint={},icons={},images={},document={documentElement:{dataset:{theme:'dark'}}};
 const layers=new Set(['country','region','cities','saved']);
 const c=vm.createContext({document,visitedCountryLayer:'country',visitedRegionLayer:'region',visitedPinLayer:'saved',pinZoom:{cities:5},
  visitPinColour:planned=>planned?'planned-colour':'visited-colour',pinImage:colour=>colour,
  cityMap:{getLayer:id=>layers.has(id),setPaintProperty:(id,key,value)=>paint[id]=value,
   hasImage:()=>true,updateImage:(id,value)=>images[id]=value,setLayoutProperty:(id,key,value)=>icons[id]=value}});
 vm.runInContext(mainMapSource.slice(mainMapSource.indexOf('function syncSavedMarkerTheme()'),mainMapSource.indexOf('function outlineCenter(')),c);
 c.syncSavedMarkerTheme();assert.deepEqual(paint,{country:.8,region:.9});assert.deepEqual(icons,{cities:1.3,saved:1.3});
 assert.deepEqual(images,{'visited-pin':'visited-colour','planned-pin':'planned-colour'});
 document.documentElement.dataset.theme='light';c.syncSavedMarkerTheme();
 assert.deepEqual(paint,{country:.45,region:.7});assert.deepEqual(icons,{cities:1,saved:1});
 layers.delete('region');c.syncSavedMarkerTheme();
 c.cityMap=null;assert.doesNotThrow(()=>c.syncSavedMarkerTheme());
});
