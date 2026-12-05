const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/mapa.js'),'utf8');
test('source rendering deduplicates all groups and never requests imported maps',async()=>{
 const element=tag=>({tag,children:[],isConnected:true,append(...nodes){this.children.push(...nodes);}});
 const section=element('section'),requests=[];
 const c=vm.createContext({URL,document:{createElement:element},tr:(_,en)=>en,request:async url=>{
  requests.push(url);assert.equal(url,'/zrodla-wyzwan.json');
  return [{name:'One',english:'One',sources:[{name:'OSM',url:'https://www.openstreetmap.org/copyright/'}]},
   {name:'Two',english:'Two',sources:[{name:'Same OSM',url:'http://openstreetmap.org/copyright#section'},{name:'Map data',url:'https://example.com/data'}]}];
 }});
 vm.runInContext(source.slice(source.indexOf('function dataSourceKey('),source.indexOf('function renderAdditionalDataRemoval(')),c);
 c.renderDataSources(section);await new Promise(setImmediate);
 const links=[];const walk=node=>{if(node.tag==='a')links.push(node.href);for(const child of node.children)walk(child);};walk(section);
 assert.deepEqual(links,['https://www.openstreetmap.org/copyright/','https://example.com/data']);
 assert.deepEqual(requests,['/zrodla-wyzwan.json']);
});
test('global credits contain datasets and libraries, without per-landmark research or architectural icons',()=>{
 const groups=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/zrodla-wyzwan.json'),'utf8'));
 assert.deepEqual(groups.map(g=>g.id),['libraries','map-data','challenge-data']);
 const urls=groups.flatMap(g=>g.sources).filter(s=>s.url).map(s=>s.url);
 assert.equal(new Set(urls).size,urls.length);assert.ok(urls.length<35);
 for(const forbidden of ['neuschwanstein','mont-saint-michel','nps.gov/dena','7summits','building-photo','ikony-architektury'])assert.ok(!urls.some(url=>url.includes(forbidden)));
 assert.ok(urls.includes('https://www.openstreetmap.org/copyright'));
 assert.ok(urls.includes('https://www.naturalearthdata.com/'));
});
