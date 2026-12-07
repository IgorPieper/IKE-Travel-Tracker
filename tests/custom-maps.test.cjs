const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/mapy-specjalne.js'),'utf8');
test('special-map pin state handles every allowed ID and only shows pins assigned to the selected view',()=>{
  const progress={},active={views:[{id:'city'},{id:'world'}],pins:[
    {id:'constructor',views:['world']},{id:'city-only',views:['city']},
  ]};
  const context=vm.createContext({progress,active,viewId:'world'});
  vm.runInContext(source.slice(source.indexOf('  const stateOf'),source.indexOf('  function renderCards')),context);
  const evaluate=code=>vm.runInContext(code,context);
  assert.equal(evaluate(`stateOf('constructor').completed`),false);
  assert.equal(evaluate(`stateOf('constructor').checks.length`),0);
  assert.equal(evaluate(`viewPins().map(pin=>pin.id).join(',')`),'constructor');
  assert.equal(evaluate(`currentView().id`),'world');
  progress.constructor={completed:true,checks:[]};
  assert.equal(evaluate(`stateOf('constructor').completed`),true);
  assert.equal(evaluate(`requiredChecks({})`),0);
  assert.equal(evaluate(`requiredChecks({requirements:[{id:'one'},{id:'two'}]})`),1);
  assert.equal(evaluate(`requiredChecks({requirements:[{id:'one'},{id:'two'}],requiredChecks:2})`),2);
});
test('a late special-map save never overwrites progress of a subsequently opened map',async()=>{
  let resolve;const calls=[];
  const context=vm.createContext({active:{id:'first'},saving:false,changingLanguage:false,progress:{},stateOf:()=>({completed:false,checks:[]}),
    element:()=>({textContent:'',contains:()=>false}),document:{},renderSelection:()=>{},renderPins:()=>{},updateSource:()=>{},
    api:(path,data)=>{calls.push({path,data});return new Promise(r=>resolve=r);},tr:(_,en)=>en});
  vm.runInContext(source.slice(source.indexOf('  async function savePin'),source.indexOf('  function renderLegend')),context);
  const pending=context.savePin({id:'point'},{completed:true,checks:[]});
  assert.equal(calls[0].path,'/postep');assert.equal(calls[0].data.map,'first');
  context.active={id:'second'};context.progress={other:{completed:false,checks:[]}};
  resolve({point:{completed:true,checks:[]}});await pending;
  assert.equal(Object.hasOwn(context.progress,'point'),false);
  assert.equal(context.progress.other.completed,false);assert.equal(context.saving,false);
});
const specialMapNode = () => ({children:[],attributes:{},textContent:'',hidden:false,
  append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];},
  setAttribute(name,value){this.attributes[name]=value;},addEventListener(){}});
test('special-map list retains every pin without a search control',()=>{
  const elements=new Map(),element=id=>{if(!elements.has(id))elements.set(id,specialMapNode());return elements.get(id);};
  element('special-map-search').value='';
  const pins=Array.from({length:320},(_,i)=>({id:'pin-'+i,name:'Place '+i}));
  const context=vm.createContext({active:{pins},element,viewPins:()=>pins,stateOf:()=>({completed:false}),
    document:{createElement:specialMapNode},selected:undefined,selectPin(){},tr:(_,en)=>en});
  vm.runInContext(source.slice(source.indexOf('  function renderPins()'),source.indexOf('  function selectPin')),context);
  context.renderPins();assert.equal(element('special-map-pins').children.length,320);
  assert.ok(!source.includes('special-map-search'));
});
test('special map sources stay in the active map and never carry over to another map',()=>{
  const elements=new Map();const element=id=>{if(!elements.has(id))elements.set(id,{...specialMapNode(),dataset:{}});return elements.get(id);};
  const context=vm.createContext({element,active:{id:'first',sources:[{name:'Map one',url:'https://example.com/one'}]},document:{createElement:specialMapNode},dataSourceKey:s=>s.url});
  vm.runInContext(source.slice(source.indexOf('  function renderSources()'),source.indexOf('  function renderMapText')),context);
  context.renderSources();assert.equal(element('special-map-toggle-sources').hidden,false);
  assert.equal(element('special-map-sources').hidden,true);
  assert.equal(element('special-map-sources').children[0].children[0].href,'https://example.com/one');
  element('special-map-sources').hidden=false;context.renderSources();assert.equal(element('special-map-sources').hidden,false);
  context.active={id:'second',sources:[]};context.renderSources();
  assert.equal(element('special-map-toggle-sources').hidden,true);assert.equal(element('special-map-sources').hidden,true);
  assert.equal(element('special-map-sources').children[0].children.length,0);
  const legend=source.slice(source.indexOf('  function renderLegend('),source.indexOf('  function renderSources()'));
  assert.ok(!legend.includes('Natural Earth'));
});
