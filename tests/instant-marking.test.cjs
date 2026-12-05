const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/mapa.js'),'utf8');
function saveContext(previous=[]){
  let resolve,reject;
  const request=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const c=vm.createContext({savedRows:previous,savedPlaces:new Map(previous.map(row=>[row.kategoria+':'+row.id,row])),
    key:p=>p.category+':'+p.id,status:{},request:()=>request,scheduleDraw:()=>{},updateSidebar:()=>{},showHover:()=>{},
    visitUpdates:null,tr:(pl,en)=>en});
  c.readMarked=rows=>{c.savedRows=rows;c.savedPlaces=new Map(rows.map(row=>[row.kategoria+':'+row.id,row]));};
  vm.runInContext(source.slice(source.indexOf('async function saveVisit('),source.indexOf('function refreshMapVisits(')),c);
  return {c,resolve,reject};
}
test('a single click selects immediately rather than waiting for the double-click timer',()=>{
  let selected=0;
  const c=vm.createContext({consumeFocusSelection:()=>false,pendingMapClick:undefined,
    setTimeout:()=>{throw Error('Click must not wait');}});
  vm.runInContext(source.slice(source.indexOf('function queuePlaceClick('),source.indexOf('function cancelPlaceClick(')),c);
  c.queuePlaceClick({},()=>selected++);assert.equal(selected,1);
});
test('marking is visible while the CSV request is pending, then the server confirms it',async()=>{
  const {c,resolve}=saveContext();
  const saved=c.saveVisit({category:'panstwo',id:'PL',name:'Poland'},{odwiedzone:true,planowane:true});
  assert.equal(c.savedPlaces.get('panstwo:PL').tryb,'plan');
  resolve([{kategoria:'panstwo',id:'PL',tryb:'plan',nazwa:'Poland'}]);
  assert.equal(await saved,true);
});
test('failed saves restore the prior marking and details without losing other places',async()=>{
  const before=[{kategoria:'miasto',id:'city',tryb:'',notatka:'Keep this note'},
    {kategoria:'panstwo',id:'PL',tryb:''}];
  const {c,reject}=saveContext(before);
  const saved=c.saveVisit({category:'miasto',id:'city',name:'City'},{odwiedzone:true,planowane:true});
  assert.equal(c.savedPlaces.get('miasto:city').tryb,'plan');
  reject(Error('File locked'));assert.equal(await saved,false);
  assert.equal(c.savedRows,before);assert.equal(c.savedPlaces.get('miasto:city').notatka,'Keep this note');
});
