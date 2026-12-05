const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');
const load=key=>({data:JSON.parse(fs.readFileSync(path.join(__dirname,'../data/challenges/'+key+'-wyzwanie.json'),'utf8'))});
test('all challenge cards render while point achievement metrics are computed in the achievements function',()=>{
 const elements=new Map();const node=()=>({textContent:'',classList:{remove(){},toggle(){}}});
 const element=id=>{if(!elements.has(id))elements.set(id,node());return elements.get(id);};
 const loaded=new Map(['boars','calvary','dwarfs','underground'].map(key=>[key,load(key)]));
 // The remaining eight catalogues exercise every other branch of the picker.
 for(const key of ['parks','bliza','islands','hewelion','castles','seas','mountains','buildings'])loaded.set(key,{data:{features:[]},entries:new Map()});
 const empty={count:0,target:1,complete:false,label:'0 / 1',visitsLabel:'0 / 1',level:'none',tiers:{}};
 const c=vm.createContext({loadedCatalogues:loaded,byId:element,picker:{querySelector:element},tr:(pl,en)=>en,
 pointChallenges:{boars:{category:'dzik'},calvary:{category:'kaplica'},dwarfs:{category:'krasnal'},underground:{category:'podziemie'}},
 progress:{dzik:new Set(),kaplica:new Set(),krasnal:new Set(),podziemie:new Set()},
 completedParks:()=>0,blizaProgress:()=>empty,blizaGoalLabel:()=>empty.label,islandProgress:()=>empty,hewelionProgress:()=>empty,castleProgress:()=>empty,
 seasProgress:()=>empty,mountainProgress:()=>({...empty,credited:0,required:1}),buildingProgress:()=>empty,renderMedal(){},orderChallengeCards(){},
 places:{panstwo:[]},savedRows:[],usStateIds:new Set(),goalContinents:[],tripCountries:0,secretCities:{},visitedChallengeData:true});
 vm.runInContext(source.slice(source.indexOf('  function pointProgress('),source.indexOf('  const mountainVisible =')),c);
 vm.runInContext(source.slice(source.indexOf('  function achievementProgress()'),source.indexOf('  function achievementMetric(')),c);
 c.renderAchievements=()=>c.achievementProgress();
 vm.runInContext(source.slice(source.indexOf('  function renderChallengeCards()'),source.indexOf('  function mountainProgress(')),c);
 assert.doesNotThrow(()=>c.renderChallengeCards());
 assert.equal(element('boars-card-progress').textContent,'0 / 5 places visited');
 c.progress.dzik.add(loaded.get('boars').data.features.find(f=>!f.properties.optional).properties.id);
 c.progress.podziemie.add(loaded.get('underground').data.features.find(f=>f.properties.scope==='world').properties.id);
 assert.doesNotThrow(()=>c.renderChallengeCards());
 const metrics=c.achievementProgress().metrics;
 assert.equal(metrics.boars.count,1);assert.equal(metrics['underground-world'].count,1);assert.equal(metrics['underground-poland'].count,0);
});
