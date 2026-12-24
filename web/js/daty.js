/* All date fields are plain text; only complete, valid dates are normalized. */
function parseTravelDate(value,order=typeof layout!=='undefined'?layout.date_order:'dmy') {
  const text=String(value||'').trim().toLowerCase().replaceAll('ł','l').normalize('NFD').replace(/\p{M}/gu,'').replace(/[,\s]+/g,' ').replace(/\.$/,'');
  if(!text)return '';
  let year,month,day,m=text.match(/^(\d{1,4})[./\- ](\d{1,2})[./\- ](\d{1,4})$/);
  if(m) {
    if(m[1].length===4)[year,month,day]=m.slice(1).map(Number);
    else if(m[3].length===4){[day,month,year]=m.slice(1).map(Number);if(month>12&&day<=12 || order==='mdy'&&day<=12&&month<=12)[day,month]=[month,day];}
    else return null;
  } else {
    const months=[['january','jan','stycznia','styczen'],['february','feb','lutego','luty'],['march','mar','marca','marzec'],['april','apr','kwietnia','kwiecien'],['may','maja','maj'],['june','jun','czerwca','czerwiec'],['july','jul','lipca','lipiec'],['august','aug','sierpnia','sierpien'],['september','sep','sept','wrzesnia','wrzesien'],['october','oct','pazdziernika','pazdziernik'],['november','nov','listopada','listopad'],['december','dec','grudnia','grudzien']];
    ['sty','lut','mar','kwi','maj','cze','lip','sie','wrz','paz','lis','gru'].forEach((short,i)=>months[i].push(short));
    const parts=text.replaceAll('.',' ').split(/[\s/\-]+/).filter(Boolean),monthParts=parts.filter(p=>months.some(names=>names.includes(p))),years=parts.filter(p=>/^\d{4}$/.test(p));
    if(parts.length!==3||monthParts.length!==1||years.length!==1)return null;
    const days=parts.filter(p=>p!==monthParts[0]&&p!==years[0]);
    if(days.length!==1||!/^\d{1,2}$/.test(days[0]))return null;
    month=months.findIndex(names=>names.includes(monthParts[0]))+1;year=Number(years[0]);day=Number(days[0]);
  }
  if(!Number.isInteger(year)||year<1||year>9999||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||day<1||day>new Date(Date.UTC(year<100?year+400:year,month,0)).getUTCDate())return null;
  return String(year).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
}
function formatTravelDate(value,order=typeof layout!=='undefined'?layout.date_order:'dmy') {
  if(!value)return '';
  const iso=parseTravelDate(value,'dmy');if(!iso)return value;
  const [year,month,day]=iso.split('-');
  return (order==='mdy'?[month,day,year]:[day,month,year]).join('/');
}
function prepareDateInput(input) {
  if(input.type!=='date'&&input.dataset.dateInput===undefined)return;
  if(input.type!=='text')input.type='text';input.dataset.dateInput='';input.maxLength=40;input.autocomplete='off';
  input.placeholder='YYYY-MM-DD';input.removeAttribute('pattern');
  input.title='YYYY-MM-DD · DD.MM.YYYY · DD/MM/YYYY · 16 December 2026';
}
function normalizeDateInputs(root=document) {
  let valid=true;
  for(const input of root.querySelectorAll('input[data-date-input],input[type="date"]')){
    prepareDateInput(input);if(input.disabled)continue;
    const result=parseTravelDate(input.value);
    input.setCustomValidity(result===null?(document.documentElement.lang==='pl'?'Wpisz poprawną datę z czterocyfrowym rokiem.':'Enter a valid date with a four-digit year.'):'');
    if(result===null)valid=false;else {
      input.value=result;
      if(result&&((parseTravelDate(input.min||'')&&result<parseTravelDate(input.min))||(parseTravelDate(input.max||'')&&result>parseTravelDate(input.max)))){
        input.setCustomValidity(document.documentElement.lang==='pl'?'Data jest poza dozwolonym zakresem.':'The date is outside the allowed range.');valid=false;
      }
    }
  }
  return valid;
}
function upgradeDateInputs(root=document) {
  if(root.matches?.('input[type="date"],input[data-date-input]'))prepareDateInput(root);
  for(const input of root.querySelectorAll?.('input[type="date"],input[data-date-input]')||[])prepareDateInput(input);
}
if(typeof document!=='undefined') {
  upgradeDateInputs();
  new MutationObserver(records=>{for(const r of records){if(r.type==='attributes')prepareDateInput(r.target);else for(const node of r.addedNodes)if(node.nodeType===1)upgradeDateInputs(node);}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['type']});
  document.addEventListener('change',event=>{if(event.target.matches?.('input[data-date-input]')&&normalizeDateInputs(event.target.parentElement))event.target.dispatchEvent(new Event('input',{bubbles:true}));},true);
  document.addEventListener('blur',event=>{if(event.target.matches?.('input[data-date-input]'))normalizeDateInputs(event.target.parentElement);},true);
  document.addEventListener('submit',event=>{if(!normalizeDateInputs(event.target)){event.preventDefault();event.stopImmediatePropagation();event.target.reportValidity();}},true);
}
