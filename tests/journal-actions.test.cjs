const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/mapa.js'),'utf8');
function setup(navigator={}) {
 const nodes=new Map(),downloads=[],revoked=[],requests=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{id,hidden:false,disabled:false,open:false,events:{},append(){},click(){downloads.push(this);},remove(){},removeAttribute(key){delete this[key];},addEventListener(key,fn){this.events[key]=fn;},showModal(){this.open=true;},close(){this.open=false;this.events.close?.();}});return nodes.get(id);};
 const c=vm.createContext({byId:node,document:{querySelectorAll:()=>[],createElement:()=>node('link-'+downloads.length),body:{append(){}}},navigator,
 transferState:{busy:false,journalTitle:'Family journal',journalPlanned:false,journalFormat:'docx'},visitQueue:Promise.resolve(),layoutQueue:Promise.resolve(),exportLanguage:()=> 'en',tr:(pl,en)=>en,
 URL:{createObjectURL:()=> 'blob:preview-'+requests.length,revokeObjectURL:url=>revoked.push(url)},URLSearchParams,File:class extends Blob {constructor(parts,name,options){super(parts,options);this.name=name;}},setTimeout(){},
 fetch:async url=>{requests.push(url);return {ok:true,headers:{get:()=> 'attachment; filename="journal.pdf"'},blob:async()=>new Blob(['%PDF-1.7'],{type:'application/pdf'})};}});
 vm.runInContext(source.slice(source.indexOf('const journalPreviewState='),source.indexOf('async function downloadFile(')),c);
 return {c,node,downloads,revoked,requests};
}
test('PDF preview uses export options and downloading it reuses the exact prepared file',async()=>{
 const {c,node,downloads,requests,revoked}=setup();
 await c.runJournalAction('preview',node('status'));
 assert.equal(node('journal-preview-dialog').open,true);assert.match(node('journal-preview-frame').src,/^blob:/);
 assert.equal(requests.length,1);const params=new URLSearchParams(requests[0].split('?')[1]);
 assert.equal(params.get('format'),'pdf');assert.equal(params.get('title'),'Family journal');assert.equal(params.get('include_planned'),'0');
 node('journal-preview-download').events.click();assert.equal(requests.length,1);assert.equal(downloads[0].download,'journal.pdf');
 node('journal-preview-dialog').close();assert.equal(revoked.length,1);assert.equal(node('journal-preview-frame').src,undefined);
});
test('Share uses the native file share sheet; cancellation is not treated as an export error',async()=>{
 let payload;const {c,node}=setup({canShare:()=>true,share:async value=>{payload=value;}});
 c.transferState.journalPlanned=true;await c.runJournalAction('share',node('status'));
 assert.equal(payload.files[0].name,'journal.pdf');assert.equal(payload.files[0].type,'application/pdf');assert.equal(payload.title,'Family journal');
 assert.equal(node('journal-preview-dialog').open,false);assert.equal(c.transferState.busy,false);
 c.navigator.share=async()=>{const e=new Error();e.name='AbortError';throw e;};
 await c.runJournalAction('share',node('status'));assert.equal(node('status').textContent,'');
});
test('unsupported sharing falls back to a real PDF preview and an available download action',async()=>{
 const {c,node}=setup();await c.runJournalAction('share',node('status'));
 assert.equal(node('journal-preview-dialog').open,true);assert.equal(node('journal-preview-share').hidden,true);
 assert.match(node('journal-preview-status').textContent,/Download the PDF/);assert.equal(c.transferState.busy,false);
});
test('failed export restores controls and shows an error',async()=>{
 const {c,node}=setup();c.fetch=async()=>({ok:false});await c.runJournalAction('preview',node('status'));
 assert.equal(c.transferState.busy,false);assert.match(node('status').textContent,/Could not create/);assert.equal(node('journal-preview-dialog').open,false);
});
test('journal actions are grouped and third-party data references appear only in Sources',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../web/index.html'),'utf8');
 for(const action of ['download','preview','share'])assert.ok(html.includes('data-journal-action="'+action+'"'));
 assert.ok(html.includes('id="journal-preview-dialog"'));
 const info=source.slice(source.indexOf('function renderSettingsInformation('),source.indexOf('function renderDataSources('));
 assert.ok(!info.includes('islandAttribution'));assert.ok(!info.includes('#libraries-panel'));assert.ok(!info.includes('ReportLab'));
 const refs=source.slice(source.indexOf('function renderDataSources('),source.indexOf('function renderAdditionalDataRemoval('));
 assert.ok(refs.includes("request('/zrodla-wyzwan.json')"));
 assert.ok(!refs.includes('#libraries-panel'));assert.ok(!refs.includes('/api/mapy-specjalne'));
 const groups=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/zrodla-wyzwan.json'),'utf8'));
 assert.ok(groups.some(group=>group.sources.some(item=>item.name.includes('ReportLab'))));
});
