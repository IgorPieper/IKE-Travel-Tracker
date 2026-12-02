const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');
function context(rows=[]) {
 const c=vm.createContext({savedRows:rows,places:{panstwo:[{id:'fr',code:'FR'},{id:'pl',code:'PL'},{id:'ca',code:'CA'}]},
  usStateIds:new Set(),goalContinents:[],tripCountries:0,secretCities:{},visitedChallengeData:null});
 vm.runInContext(source.slice(source.indexOf('  function achievementProgress()'),source.indexOf('  function achievementState(')),c);
 return c;
}

test('country groups count only their visited members, excluding planned and repeated visits',()=>{
 const c=context([{kategoria:'panstwo',id:'fr'},{kategoria:'panstwo',id:'fr'},
  {kategoria:'panstwo',id:'pl',tryb:'plan'},{kategoria:'panstwo',id:'ca'}]);
 const progress=c.achievementProgress();
 assert.equal(c.achievementMetric('panstwo:FR|PL',progress).count,1);
 assert.equal(c.achievementMetric('panstwo:FR|FR|CA',progress).count,2);
 assert.equal(c.achievementMetric('panstwo:PL',progress).count,0);
 c.savedRows[2].tryb='';
 assert.equal(c.achievementMetric('panstwo:FR|PL',c.achievementProgress()).count,2);
 c.savedRows=[];
 assert.equal(c.achievementMetric('panstwo:FR|PL',c.achievementProgress()).count,0);
});

test('all-county groups require each distinct county while existing any-region achievements stay unchanged',()=>{
 const c=context([{kategoria:'rejon',id:'one'},{kategoria:'rejon',id:'two',tryb:'plan'}]);
 let progress=c.achievementProgress();
 assert.equal(c.achievementMetric('rejony:one|two|one',progress).count,1);
 assert.equal(c.achievementMetric('rejon:one|two',progress).count,1);
 c.savedRows[1].tryb='';progress=c.achievementProgress();
 assert.equal(c.achievementMetric('rejony:one|two',progress).count,2);
 assert.equal(c.achievementMetric('rejon:one|two',progress).count,1);
 c.savedRows=[];assert.equal(c.achievementMetric('rejony:one|two',c.achievementProgress()).count,0);
});

test('Hiroshima and Nagasaki require two distinct visited cities, excluding plans and repeat visits',()=>{
 const c=context();
 c.places.panstwo=[{id:'jp',code:'JP'},{id:'other',code:'US'}];
 c.displayPlaceName=place=>place.code;
 c.normalize=value=>value.toLowerCase();
 c.savedCityPosition=row=>Number.isFinite(row.lon)&&Number.isFinite(row.lat)?[row.lon,row.lat]:null;
 vm.runInContext(source.slice(source.indexOf('  const secretCities ='),source.indexOf('  let achievementDefinitions')).replace('const secretCities =','secretCities ='),c);
 const h={kategoria:'miasto',id:'legacy-h',nazwa:'Hiroshima',panstwo_id:'jp',lon:132.45,lat:34.39};
 const n={kategoria:'miasto',id:'legacy-n',nazwa:'長崎市',panstwo_id:'jp',lon:129.88,lat:32.75};
 c.savedRows=[h,h,{...n,tryb:'plan'},{kategoria:'panstwo',id:'jp'}];
 assert.equal(c.achievementProgress().metrics['hiroshima-nagasaki'].count,1);
 c.savedRows=[h,n];assert.equal(c.achievementProgress().metrics['hiroshima-nagasaki'].count,2);
 c.savedRows=[h,{...n,panstwo_id:'other'}];assert.equal(c.achievementProgress().metrics['hiroshima-nagasaki'].count,1);
 c.savedRows=[h,{...n,lon:140,lat:35}];assert.equal(c.achievementProgress().metrics['hiroshima-nagasaki'].count,1);
 c.savedRows=[];assert.equal(c.achievementProgress().metrics['hiroshima-nagasaki'].count,0);
});
