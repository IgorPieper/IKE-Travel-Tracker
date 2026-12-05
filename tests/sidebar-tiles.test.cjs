const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../web/js/mapa.js'),'utf8');
const copy=source.slice(source.indexOf('async function copyFeedbackEmail()'),source.indexOf('let feedbackStatusTimer;'));

test('feedback copies the contact email without following the attached Google link',async()=>{
  const copied=[];const c=vm.createContext({navigator:{clipboard:{writeText:async text=>copied.push(text)}}});
  vm.runInContext(copy,c);await c.copyFeedbackEmail();
  assert.deepEqual(copied,['mailbiznesowypike@gmail.com']);
});

test('feedback falls back to copying selected text and restores focus when Clipboard API is unavailable',async()=>{
  const calls=[],field={style:{},select:()=>calls.push('select'),remove:()=>calls.push('remove')};
  const c=vm.createContext({navigator:{},document:{activeElement:{focus:()=>calls.push('focus')},
    createElement:()=>field,body:{append:()=>calls.push('append')},execCommand:command=>{calls.push(command);return true;}}});
  vm.runInContext(copy,c);await c.copyFeedbackEmail();
  assert.equal(field.value,'mailbiznesowypike@gmail.com');assert.deepEqual(calls,['append','select','copy','remove','focus']);
});

test('each sidebar tile can be hidden independently and hiding all removes the empty footer',()=>{
  const tiles=['apps','feedback','support'].map(key=>({dataset:{sidebarSetting:'sidebar_link_'+key}})),group={};
  const c=vm.createContext({layout:{},document:{querySelectorAll:()=>tiles},byId:()=>group});
  vm.runInContext(source.slice(source.indexOf('function syncSidebarTiles()'),source.indexOf('async function copyFeedbackEmail()')),c);
  c.syncSidebarTiles();assert.ok(tiles.every(tile=>tile.hidden===false));
  c.layout.sidebar_link_feedback='off';c.syncSidebarTiles();assert.deepEqual(tiles.map(tile=>tile.hidden),[false,true,false]);assert.equal(group.hidden,false);
  c.layout.sidebar_link_apps='off';c.layout.sidebar_link_support='off';c.syncSidebarTiles();assert.equal(group.hidden,true);
});
