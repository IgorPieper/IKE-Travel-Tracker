const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../web/js/skroty.js'),'utf8');
function setup(){
 const handlers={},status={};const c=vm.createContext({layout:{},ready:true,layoutQueue:Promise.resolve(),Event,
  tr:(pl,en)=>en,document:{querySelectorAll:()=>[],getElementById:()=>status,addEventListener:(name,fn)=>handlers[name]=fn},request:async()=>({})});
 vm.runInContext(source,c);return {c,handlers,status};
}
const event=(key,extra={})=>({key,defaultPrevented:false,target:{closest:()=>null},preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){},...extra});

test('default shortcuts match their actions and ignore modifiers, repeats and typing',()=>{
 const {c}=setup();
 for(const [action,key] of [['focus','f'],['pin','p'],['marks','h'],['close','Escape'],['reset','0']])assert.equal(c.shortcutMatches(event(key),action),true);
 for(const extra of [{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true},{repeat:true},{target:{closest:()=>({})}}])assert.equal(c.shortcutMatches(event('f',extra),'focus'),false);
 assert.equal(c.normalizedShortcutKey('Q'),'q');assert.equal(c.normalizedShortcutKey('F12'),'F12');assert.equal(c.normalizedShortcutKey('ArrowLeft'),null);
});
test('conflicts disable every duplicate binding; disabling one resolves the conflict',()=>{
 const {c}=setup();c.layout.shortcut_focus='p';
 assert.deepEqual([...c.shortcutConflicts()].sort(),['focus','pin']);
 assert.equal(c.shortcutMatches(event('p'),'focus'),false);assert.equal(c.shortcutMatches(event('p'),'pin'),false);
 c.layout.shortcut_pin_enabled='off';assert.equal(c.shortcutMatches(event('p'),'focus'),true);assert.equal(c.shortcutMatches(event('p'),'pin'),false);
 c.layout.shortcut_focus_enabled='off';assert.equal(c.shortcutMatches(event('p'),'focus'),false);
});
test('remapped or disabled close shortcut controls native modal Escape behaviour',()=>{
 const {c,handlers}=setup();let closed=0;c.document.querySelectorAll=selector=>selector==='dialog[open]'?[{requestClose:()=>closed++}]:[];
 c.layout.shortcut_close='x';const esc=event('Escape');handlers.keydown(esc);assert.equal(esc.defaultPrevented,true);assert.equal(closed,0);
 handlers.keydown(event('x'));assert.equal(closed,1);
 const select={closest:selector=>selector==='input,select,textarea,[contenteditable]'?{}:null};
 handlers.keydown(event('x',{target:select}));assert.equal(closed,2);
 c.layout.shortcut_close_enabled='off';handlers.keydown(event('x'));handlers.keydown(event('Escape'));assert.equal(closed,2);
});
test('saving shortcuts sends only settings, preserves unrelated data and rolls back a failed save',async()=>{
 const {c,status}=setup(),changes=[];c.layout.user_name='Traveller';
 c.request=async(url,options)=>changes.push([url,JSON.parse(options.body)]);
 c.saveShortcutSettings({shortcut_focus:'g'});await c.layoutQueue;
 assert.equal(changes[0][0],'/api/ustawienia');assert.deepEqual(changes[0][1],{layout:{shortcut_focus:'g'}});
 assert.equal(c.layout.user_name,'Traveller');assert.equal(c.shortcutMatches(event('g'),'focus'),true);
 c.request=async()=>{throw Error('offline')};c.saveShortcutSettings({shortcut_focus:'k'});await c.layoutQueue;
 assert.equal(c.layout.shortcut_focus,'g');assert.equal(status.textContent,'Could not save keyboard shortcuts.');
});
