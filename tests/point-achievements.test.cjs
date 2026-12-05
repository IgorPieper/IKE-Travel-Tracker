const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');
const catalogue=key=>({data:JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/'+key+'-wyzwanie.json'),'utf8'))});
function context(){
 const c=vm.createContext({pointChallenges:{boars:{category:'dzik'},calvary:{category:'kaplica'},dwarfs:{category:'krasnal'},underground:{category:'podziemie'}},progress:{dzik:new Set(),kaplica:new Set(),krasnal:new Set(),podziemie:new Set()},tr:(pl,en)=>en});
 vm.runInContext(source.slice(source.indexOf('  function pointProgress('),source.indexOf('  const mountainVisible =')),c);return c;
}
test('dwarf tiers count both maps; boars ignore the historical optional figurine',()=>{
 const c=context(),boars=catalogue('boars'),dwarfs=catalogue('dwarfs'),calvary=catalogue('calvary');
 c.progress.dzik=new Set(boars.data.features.filter(f=>f.properties.optional).map(f=>f.properties.id));
 assert.equal(c.pointAchievementMetrics('boars',boars).boars.count,0);
 for(const [key,category,data,total] of [['boars','dzik',boars,5],['calvary','kaplica',calvary,26],['dwarfs','krasnal',dwarfs,1177]]){
  c.progress[category]=new Set(data.data.features.map(f=>f.properties.id).concat('unknown-id'));
  assert.equal(c.pointAchievementMetrics(key,data)[key].count,total);
  c.progress[category].delete(data.data.features.find(f=>!f.properties.optional).properties.id);
  assert.equal(c.pointAchievementMetrics(key,data)[key].count,total-1);
 }
 c.progress.krasnal=new Set(dwarfs.data.features.filter(f=>f.properties.scope==='wroclaw').map(f=>f.properties.id));
 assert.equal(c.pointAchievementMetrics('dwarfs',dwarfs).dwarfs.count,1091);
});
test('Polish mines, all Polish underground routes and foreign routes count independently',()=>{
 const c=context(),data=catalogue('underground');
 const features=data.data.features;
 const metric=()=>c.pointAchievementMetrics('underground',data);
 c.progress.podziemie=new Set(features.filter(f=>f.properties.scope==='world').map(f=>f.properties.id));
 assert.equal(metric()['underground-world'].count,60);assert.equal(metric()['underground-poland'].count,0);
 c.progress.podziemie=new Set(features.filter(f=>f.properties.scope==='poland'&&f.properties.group==='cave').map(f=>f.properties.id));
 assert.equal(metric()['underground-polish-mines'].count,0);assert.equal(metric()['underground-poland'].count,11);assert.equal(metric()['underground-world'].count,0);
 c.progress.podziemie=new Set(features.map(f=>f.properties.id).concat('unknown'));
 assert.equal(metric()['underground-polish-mines'].count,12);assert.equal(metric()['underground-poland'].count,23);assert.equal(metric()['underground-world'].count,60);
 c.progress.podziemie.clear();assert.equal(metric()['underground-world'].count,0);
});
