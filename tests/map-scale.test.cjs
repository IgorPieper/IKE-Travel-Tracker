const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const main=fs.readFileSync(path.join(__dirname,'../web/js/mapa.js'),'utf8');
const challenges=fs.readFileSync(path.join(__dirname,'../web/js/wyzwania.js'),'utf8');

test('shared map scale follows zoom and latitude and switches kilometres to metres',()=>{
  const c=vm.createContext({document:{documentElement:{lang:'en'}}});
  vm.runInContext(main.slice(main.indexOf('const scaleNumbers ='),main.indexOf('function keepInBounds()')),c);
  const stage={clientWidth:800,clientHeight:500},bar={style:{}},label={textContent:''};
  c.updateDistanceScale(stage,x=>[x*.001,0],bar,label);
  assert.equal(label.textContent,'10 km');assert.equal(bar.style.width,'90px');
  c.updateDistanceScale(stage,x=>[x*.00001,0],bar,label);
  assert.equal(label.textContent,'100 m');assert.equal(bar.style.width,'90px');
  c.updateDistanceScale(stage,x=>[x*.00001,60],bar,label);
  assert.equal(label.textContent,'50 m');assert.equal(bar.style.width,'90px');
  stage.clientWidth=0;
  c.updateDistanceScale(stage,()=>{throw Error('Hidden map must not be projected');},bar,label);
  assert.equal(label.textContent,'50 m');
});

test('challenge scale uses its own map camera and refreshes on camera and size changes',()=>{
  const elements={'challenge-map-stage':{clientWidth:800,clientHeight:400},'challenge-scale-bar':{},'challenge-scale-distance':{}};
  let call;
  const c=vm.createContext({map:{unproject:([x,y])=>({toArray:()=>[x/100,y/100]})},byId:id=>elements[id],updateDistanceScale:(...args)=>{call=args;}});
  vm.runInContext(challenges.slice(challenges.indexOf('  function updateChallengeScale()'),challenges.indexOf('  function showAreaHover(')),c);
  c.updateChallengeScale();
  assert.equal(call[0],elements['challenge-map-stage']);assert.deepEqual(call[1](300),[3,2]);
  assert.equal(call[2],elements['challenge-scale-bar']);assert.equal(call[3],elements['challenge-scale-distance']);
  for(const event of ['move','resize'])assert.ok(challenges.includes('map.on("'+event+'", updateChallengeScale)'));
});
