const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/wyzwania.js'),'utf8');
test('dwarfs have a city view and an outside view independent of challenge duration',()=>{
 const c=vm.createContext({current:'dwarfs',dwarfExtent:'poland',cityChallenges:new Set(['dwarfs']),undergroundExtent:'poland'});
 for(const prefix of ['  const isCityChallenge =','  const pointVisible ='])vm.runInContext(source.split('\n').find(line=>line.startsWith(prefix)),c);
 assert.equal(vm.runInContext('isCityChallenge()',c),true);
 assert.equal(vm.runInContext("pointVisible({properties:{scope:'wroclaw'}})",c),true);
 c.dwarfExtent='world';assert.equal(vm.runInContext('isCityChallenge()',c),false);
 assert.equal(vm.runInContext("pointVisible({properties:{scope:'outside'}})",c),true);
 assert.equal(vm.runInContext("pointVisible({properties:{scope:'wroclaw'}})",c),false);
 assert.match(source,/mediumChallenges = new Set\(\['islands','parks','bliza','dwarfs'\]\)/);
});
test('relief sits below country outlines and is visible only in mountain maps',()=>{
 assert.ok(source.indexOf("{id:'challenge-mountain-relief'")<source.indexOf('{ id: "challenge-countries"'));
 assert.match(source,/"challenge-mountain-relief":isMountains\(\)/);
 assert.match(source,/'ike:preserve-raster-colours':true/);
});
