const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/wyzwania.js'),'utf8');
test('overlapping challenge points use their own Polish and English names',()=>{
 for(const [current,pl,en] of [['parks','Wybierz park','Choose a park'],['bliza','Wybierz latarnię','Choose a lighthouse'],['islands','Wybierz wyspę','Choose an island'],['hewelion','Wybierz lwa','Choose a lion'],['castles','Wybierz zamek','Choose a castle'],['seas','Wybierz morze','Choose a sea'],['mountains','Wybierz szczyt','Choose a summit'],['buildings','Wybierz budowlę','Choose a building'],['unknown','Wybierz miejsce','Choose a place'],['dwarfs','Wybierz krasnala','Choose a dwarf'],['boars','Wybierz dzika','Choose a boar'],['calvary','Wybierz kaplicę','Choose a chapel'],['underground','Wybierz kopalnię lub jaskinię','Choose a mine or cave']])for(const english of [false,true]) {
  const node=()=>({children:[],append(child){this.children.push(child);},replaceChildren(...children){this.children=children;},addEventListener(){}});
  const panel=node(),c=vm.createContext({current,byId:()=>panel,sidebar:{hidden:false},document:{createElement:node},
   tr:(pl,en)=>english?en:pl,isSeas:()=>false,isHewelion:()=>false,isBuildings:()=>false,isMountains:()=>false,isCastles:()=>false,
   activeCatalogue:{entries:new Map([['first',{name:'First'}],['second',{name:'Second'}]])},nameOf:entry=>entry.name});
  vm.runInContext(source.slice(source.indexOf('  function showPointChoices('),source.indexOf('  function toggleIsland(')),c);
  c.showPointChoices(['first','second']);assert.equal(panel.children[0].textContent,english?en:pl);assert.equal(panel.children.length,3);
 }
});
