const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/dziennik.js'),'utf8');
test('one Cities filter includes capitals and major cities, while villages remain separate',()=>{
 const c=vm.createContext({});
 vm.runInContext(source.slice(source.indexOf('  function visitType('),source.indexOf('  function visitVisible(')),c);
 for(const diary_type of ['major','cities','capitals'])assert.equal(c.visitType({kategoria:'miasto',id:'osm:1',diary_type}),'cities');
 assert.equal(c.visitType({kategoria:'miasto',id:'simc:1234567'}),'villages');
});
test('date sorting reverses dated entries and keeps undated entries last',()=>{
 const c=vm.createContext({sortDirection:'desc',cardDate:r=>r.data || ''});
 vm.runInContext(source.slice(source.indexOf('  function descendingDates('),source.indexOf('  function dateDrivenSelection(')),c);
 const rows=[{data:''},{data:'2020-01-01'},{data:'2030-01-01'}];
 assert.deepEqual([...rows].sort(c.descendingDates).map(r=>r.data),['2030-01-01','2020-01-01','']);
 c.sortDirection='asc';assert.deepEqual([...rows].sort(c.descendingDates).map(r=>r.data),['2020-01-01','2030-01-01','']);
});
function filters(layout={},range={}) {
 const c=vm.createContext({layout,selectedTags:new Set(),visits:{},undated:{checked:true},dateFilters:{from:{value:range.from||''},until:{value:range.until||''}},
  visitType:v=>v.kategoria==='wycieczka'?'trips':v.kategoria==='pinezka'?'pins':'countries',cardDate:r=>r.data||r.data_konca||''});
 vm.runInContext(source.slice(source.indexOf('  function visitVisible('),source.indexOf('  function countryName(')),c);return c;
}
test('journal status filters independently hide planned and visited entries',()=>{
 const c=filters({diary_filter_visited:'off'});
 assert.equal(c.visitVisible({kategoria:'panstwo',tryb:'plan'}),true);
 assert.equal(c.visitVisible({kategoria:'panstwo'}),false);
 c.layout.diary_filter_planned='off';assert.equal(c.visitVisible({kategoria:'panstwo',tryb:'plan'}),false);
});
test('date filters use arrival inclusively and allow undated entries separately',()=>{
 const c=filters({}, {from:'2026-01-01',until:'2026-12-31'});
 assert.equal(c.visitVisible({kategoria:'panstwo',data:'2026-01-01',data_konca:'2027-01-02'}),true);
 assert.equal(c.visitVisible({kategoria:'panstwo',data:'2025-12-31'}),false);
 assert.equal(c.visitVisible({kategoria:'panstwo'}),true);
 c.undated.checked=false;assert.equal(c.visitVisible({kategoria:'panstwo'}),false);
});
test('trip visibility follows member statuses without losing its membership',()=>{
 const c=filters({diary_filter_visited:'off'});
 c.visits.one={kategoria:'panstwo'};c.visits.two={kategoria:'panstwo',tryb:'plan'};
 const trip={kategoria:'wycieczka',miejsca:['one','two']};assert.equal(c.tripVisible(trip),true);
 c.layout.diary_filter_planned='off';assert.equal(c.tripVisible(trip),false);assert.equal(trip.miejsca.length,2);
});

test('tag filters match any selected tag and show trips with matching visits',()=>{
 const c=filters();c.selectedTags.add('holiday');
 c.visits.one={kategoria:'panstwo',tags:[{id:'holiday'}]};c.visits.two={kategoria:'panstwo',tags:[{id:'work'}]};
 assert.equal(c.visitVisible(c.visits.one),true);assert.equal(c.visitVisible(c.visits.two),false);
 assert.equal(c.tripVisible({kategoria:'wycieczka',miejsca:['one','two']}),true);
 assert.equal(c.tripVisible({kategoria:'wycieczka',miejsca:['two']}),false);
 assert.equal(c.tripVisible({kategoria:'wycieczka',miejsca:[]}),false);
});
