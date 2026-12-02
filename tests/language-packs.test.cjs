const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/jezyk.js'),'utf8');
function setup() {
  const text={textContent:'Mapa',dataset:{en:'Map'}};
  const attribute={title:'Zapisz',dataset:{enTitle:'Save',enLabel:'Save'},getAttribute:()=> 'Zapisz',setAttribute(k,v){this[k]=v;}};
  const document={documentElement:{lang:'en'},querySelectorAll:s=>s==='[data-en]'?[text]:[attribute]};
  const context=vm.createContext({document});vm.runInContext(source,context);
  return {context,text,attribute,run:s=>vm.runInContext(s,context)};
}
test('custom languages translate static text and attributes, fall back to English and switch back safely',()=>{
  const {run,text,attribute}=setup();
  run(`registerLanguages([{code:'de',name:'Deutsch',translations:{Map:'Karte',Save:'Speichern',Empty:''}}]);translatePage('de')`);
  assert.equal(text.textContent,'Karte');assert.equal(attribute.title,'Speichern');assert.equal(attribute['aria-label'],'Speichern');
  assert.equal(run(`tr('Brak','Missing')`),'Missing');assert.equal(run(`tr('Puste','Empty')`),'Empty');
  assert.equal(run(`exportLanguage()`),'en');
  run(`translatePage('pl')`);assert.equal(text.textContent,'Mapa');assert.equal(attribute.title,'Zapisz');
  assert.equal(run(`exportLanguage()`),'pl');
  run(`translatePage('en')`);assert.equal(text.textContent,'Map');
  run(`translatePage('unknown')`);assert.equal(run(`document.documentElement.lang`),'en');
});
test('language updates replace cached patterns, retain dynamic values and do not substitute executable markup',()=>{
  const {run}=setup();
  run(`registerLanguages([{code:'de',translations:{'{count} photos':'{count} Fotos','Cost: {price} $':'Preis: {price} $'}}]);translatePage('de')`);
  assert.equal(run(`tr('', '12 photos')`),'12 Fotos');assert.equal(run(`tr('', 'Cost: 5.50 $')`),'Preis: 5.50 $');
  run(`registerLanguages([{code:'de',translations:{'{count} photos':'Fotos: {count}'}}])`);
  assert.equal(run(`tr('', '7 photos')`),'Fotos: 7');assert.equal(run(`tr('', 'Cost: 3 $')`),'Cost: 3 $');
  assert.equal(run(`tr('', 'constructor')`),'constructor');
  run(`registerLanguages([{code:'de',translations:{' photos':'Fotos','Photos: ':'Fotos:'}}])`);
  assert.equal(run(`tr('', ' photos')`),' Fotos');
  assert.equal(run(`tr('', 'Photos: ')`),'Fotos: ');
});

test('generated template covers helper headings, tuples, catalogue content and counters with expressions',()=>{
  const {run}=setup();
  const pack=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../data/locales/language-template.json'),'utf8'));
  for(const key of ['Map outlines','Trips and pins','Brown bear','Check row {config_value_line} in osiagniecia.csv.'])
    assert.ok(Object.hasOwn(pack.translations,key),key);
  pack.code='de';pack.translations['Map outlines']='Kartengrenzen';
  pack.translations['{visiblePhotos_length} of {data_photos_length}']='{visiblePhotos_length} von {data_photos_length}';
  run(`registerLanguages([${JSON.stringify(pack)}]);translatePage('de')`);
  assert.equal(run(`tr('Obrysy mapy','Map outlines')`),'Kartengrenzen');
  assert.equal(run(`tr('', '4 of 21')`),'4 von 21');
});
