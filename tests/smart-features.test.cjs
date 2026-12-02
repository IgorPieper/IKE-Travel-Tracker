const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/mapa.js'),'utf8');
test('future arrival plans once per date change, respects User date and can be manually unchecked',()=>{
  let handler;let labels=0;
  const c=vm.createContext({placeDate:{value:'2030-01-02',addEventListener:(event,fn)=>handler=fn},placePlanned:{checked:false},layout:{current_date:'2030-01-01'},savePlacePlanning:()=>labels++,updatePlaceLabels:()=>labels++,updateEditorSaveLabels:()=>{}});
  vm.runInContext(source.slice(source.indexOf("placeDate.addEventListener('change'"),source.indexOf('addPlaceVisit.addEventListener("click", () => appendVisitDate().focus())')),c);
  handler();assert.equal(c.placePlanned.checked,true);assert.equal(labels,1);
  c.placePlanned.checked=false;assert.equal(c.placePlanned.checked,false);
  c.layout.smart_planned='off';handler();assert.equal(c.placePlanned.checked,false);
  c.layout.smart_planned='on';c.placeDate.value='2030-01-01';handler();assert.equal(c.placePlanned.checked,false);
  c.placeDate.value='2029-12-31';handler();assert.equal(c.placePlanned.checked,false);
});
test('switching Planned saves status immediately and leaves draft details untouched',async()=>{
  const calls=[],editor={place:{id:'a',category:'panstwo'},initialSnapshot:'original'};
  const c=vm.createContext({editedPlace:editor,placePlanned:{checked:true},visitQueue:Promise.resolve(),updatePlaceLabels:()=>{},saveVisit:async(place,change)=>{calls.push(change);return true;}});
  vm.runInContext(source.slice(source.indexOf('function savePlacePlanning()'),source.indexOf('placePlanned.addEventListener("change", savePlacePlanning)')),c);
  c.savePlacePlanning();await c.visitQueue;
  assert.equal(calls.length,1);assert.equal(calls[0].planowane,true);assert.equal(calls[0].odwiedzone,true);
  assert.equal('data' in calls[0],false);assert.equal('notatka' in calls[0],false);assert.equal(editor.initialSnapshot,'original');
  c.placePlanned.checked=false;c.savePlacePlanning();await c.visitQueue;assert.equal(calls[1].planowane,false);
});
