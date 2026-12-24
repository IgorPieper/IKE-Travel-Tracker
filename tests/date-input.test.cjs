const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const c=vm.createContext({});vm.runInContext(fs.readFileSync('web/js/daty.js','utf8'),c);
test('typed dates normalize consistently without browser locale or timezone guesses',()=>{
 for(const value of ['2026-12-16','16.12.2026','16/12/2026','12/16/2026','16 grudnia 2026','December 16, 2026'])assert.equal(c.parseTravelDate(value),'2026-12-16');
 for(const value of ['31.02.2026','2026-02-29','01/02/26','tomorrow'])assert.equal(c.parseTravelDate(value),null);
 assert.equal(c.parseTravelDate('29.02.2024'),'2024-02-29');assert.equal(c.parseTravelDate('01/02/2026'),'2026-02-01');
});
test('Polish month abbreviations work in any date order',()=>{
 for(const [text,expected] of [['10 lis 2025','2025-11-10'],['2026 maj 24','2026-05-24'],['24-maj-2026','2026-05-24'],['lis. 10, 2025','2025-11-10'],['2025/10/lis','2025-11-10']])assert.equal(c.parseTravelDate(text),expected,text);
 assert.equal(c.parseTravelDate('2025 lis 2026'),null);
});
test('compact dates and American numeric input respect the selected order',()=>{
 assert.equal(c.formatTravelDate('2026-05-24'),'24/05/2026');
 assert.equal(c.formatTravelDate('2026-05-24','mdy'),'05/24/2026');
 assert.equal(c.parseTravelDate('05/06/2026','mdy'),'2026-05-06');
 assert.equal(c.parseTravelDate('05/06/2026','dmy'),'2026-06-05');
});
