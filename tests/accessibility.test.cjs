const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/dostepnosc.js'),'utf8');
function context(){
 const handlers={},pan=[],pins=[],status={textContent:''},main={id:'map-view',hidden:false,focus(){this.focused=true;},querySelector(){return null;}};
 const skip={href:'#map-view',addEventListener:(name,fn)=>handlers['skip:'+name]=fn,getAttribute:()=>skip.href};
 const document={body:{},activeElement:null,documentElement:{classList:{toggle(){}}},querySelector:s=>s==='.skip-link'?skip:s==='#map-view'?main:null,
  querySelectorAll:s=>s==='main'?[main]:[],getElementById:id=>id==='a11y-announcement'?status:main,addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const c=vm.createContext({document,requestAnimationFrame:fn=>fn(),setTimeout:fn=>{fn();return 1;},clearTimeout(){},MutationObserver:class{observe(){}},
  matchMedia:()=>({matches:false,addEventListener(){}}),getComputedStyle:()=>({visibility:'visible'}),hasInteractiveMap:()=>true,pinPlacement:true,
  cityMap:{panBy:(...args)=>pan.push(args),getCenter:()=>({toArray:()=>[18,54]})},placePinAt:(...args)=>pins.push(args)});
 vm.runInContext(source,c);
 const key=(value,target,extra={})=>{const event={key:value,target,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...extra};for(const fn of handlers.keydown)fn(event);return event;};
 const canvas={classList:{contains:s=>s==='maplibregl-canvas'},closest:s=>s==='#city-map'?{}:null};
 return {c,document,handlers,pan,pins,status,main,skip,key,canvas};
}
test('keyboard map controls pan once and ignore modified keys and text fields',()=>{
 const s=context();assert.equal(s.key('ArrowRight',s.canvas).prevented,true);assert.equal(JSON.stringify(s.pan[0]),JSON.stringify([[100,0],{duration:0}]));
 s.key('ArrowRight',s.canvas,{ctrlKey:true});s.key('ArrowDown',{classList:{contains:()=>false},closest:()=>null});assert.equal(s.pan.length,1);
});
test('Enter adds a pin at map centre only while pin mode is active',()=>{
 const s=context();s.key('Enter',s.canvas);assert.equal(JSON.stringify(s.pins[0]),JSON.stringify([{altKey:true},[18,54]]));
 s.key('Enter',s.canvas,{repeat:true});s.c.pinPlacement=false;s.key('Enter',s.canvas);assert.equal(s.pins.length,1);
});
test('skip link and section navigation focus real main content without a positive tab order',()=>{
 const s=context();s.handlers['skip:click']({preventDefault(){}});assert.equal(s.main.focused,true);assert.equal(s.main.tabIndex,-1);
 s.handlers['atlas-section-change'][0]({detail:{id:'map-view'}});assert.equal(s.skip.href,'#map-view');assert.equal(s.main.focused,true);
});
test('dialog Tab wraps between available controls without focusing disabled controls',()=>{
 const s=context();const control=disabled=>({tabIndex:0,matches:()=>disabled,getClientRects:()=>[{}],focus(){s.document.activeElement=this;}});
 const first=control(false),disabled=control(true),last=control(false);const dialog={querySelectorAll:()=>[first,disabled,last]};
 first.closest=last.closest=selector=>selector==='dialog[open]'?dialog:null;
 s.document.activeElement=last;assert.equal(s.key('Tab',last).prevented,true);assert.equal(s.document.activeElement,first);
 s.key('Tab',first,{shiftKey:true});assert.equal(s.document.activeElement,last);
});
test('screen-reader feedback is announced without adding visible map messages',()=>{
 const s=context();s.c.announceAccessibility('Place saved');assert.equal(s.status.textContent,'Place saved');
});
