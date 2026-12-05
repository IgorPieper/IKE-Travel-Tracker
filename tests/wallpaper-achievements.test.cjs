const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');
test('wallpaper achievements require visited subregions, not countries, parent regions or planned marks',()=>{
 const c=vm.createContext({places:{panstwo:[{id:'us',code:'US'},{id:'nz',code:'NZ'}]},savedRows:[],usStateIds:new Set(),goalContinents:[],tripCountries:0,secretCities:{},visitedChallengeData:false,developerAllAchievements:false});
 vm.runInContext(source.slice(source.indexOf('  function achievementProgress()'),source.indexOf('  function showAchievementToasts()')),c);
 for(const id of ['gb-world:US:ADM2:52423323B39454223771984','gb-world:NZ:ADM2:77531721B40420864534448']){
  const definition={rule:'rejony:'+id,levels:[{target:1}]};
  c.savedRows=[{kategoria:'panstwo',id:'us'},{kategoria:'rejon',id:'ne:NZL-3403'},{kategoria:'rejon',id,tryb:'plan'}];
  assert.equal(c.achievementState(definition,c.achievementProgress()).complete,false);
  c.savedRows.push({kategoria:'rejon',id,tryb:'visited'});
  assert.equal(c.achievementState(definition,c.achievementProgress()).complete,true);
  c.savedRows.pop();assert.equal(c.achievementState(definition,c.achievementProgress()).complete,false);
 }
});
