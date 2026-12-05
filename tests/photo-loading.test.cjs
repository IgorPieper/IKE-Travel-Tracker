const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('failed photos are hidden and a successful replacement restores the image',()=>{
  const source=fs.readFileSync(require('node:path').join(__dirname,'../web/js/zdjecia.js'),'utf8');
  const listeners={};class Photo {hidden=false;}
  const context=vm.createContext({HTMLImageElement:Photo,document:{addEventListener:(name,handler,capture)=>{
    assert.equal(capture,true);listeners[name]=handler;
  }}});
  vm.runInContext(source.slice(source.indexOf('// Failed photos stay hidden;')),context);
  const image=new Photo();listeners.error({target:image});assert.equal(image.hidden,true);
  listeners.load({target:image});assert.equal(image.hidden,false);
  const other={};listeners.error({target:other});assert.equal(other.hidden,undefined);
});
