"use strict";
const personalPlaceState={data:{birth:null,places:{},features:{type:'FeatureCollection',features:[]}},editors:new Map(),revision:0,drawn:-1,loaded:false,request:0,pending:null,views:new Map()};
function personalPlacesChanged(){
  syncPersonalBorders();scheduleDraw();
  for(const [wrapper,draw] of personalPlaceState.views){if(wrapper.isConnected)draw();else personalPlaceState.views.delete(wrapper);}
}
function personalPlaceKey(place){return (place.category || place.kategoria)+':'+place.id;}
function refreshPersonalPlaces(){
  const sequence=++personalPlaceState.request;
  const pending=request('/api/osobiste').then(data=> {
    if(sequence!==personalPlaceState.request)return;
    personalPlaceState.data=data;personalPlaceState.loaded=true;personalPlaceState.revision++;
    personalPlacesChanged();
  }).finally(()=>{if(personalPlaceState.pending===pending)personalPlaceState.pending=null;});
  personalPlaceState.pending=pending;return pending;
}
function ensurePersonalPlaces(){return personalPlaceState.loaded?Promise.resolve():personalPlaceState.pending || refreshPersonalPlaces();}
function personalValues(prefix){return personalPlaceState.editors.get(prefix)?.read();}
function mountPersonalEditor(prefix,place){
  if(prefix==='place'&&byId('place-rating-block'))byId('place-fields').append(byId('place-rating-block'));
  byId(prefix+'-personal')?.remove();const state=personalPlaceState.data,record=state.places[personalPlaceKey(place)];
  const section=document.createElement('details');section.id=prefix+'-personal';section.className='personal-options';
  const summary=document.createElement('summary');summary.textContent=tr('Funkcje dodatkowe','Additional functions');section.append(summary);
  function toggle(pl,en){const label=document.createElement('label');label.className='personal-toggle';const input=document.createElement('input');input.type='checkbox';const text=document.createElement('span');text.textContent=tr(pl,en);label.append(input,text);section.append(label);return {label,input};}
  const frequent=toggle('Miejsce często odwiedzane','Frequently visited place');frequent.input.id=prefix+'-frequent';
  frequent.input.checked=(prefix==='pin'?editedPin?.pin:savedPlaces.get(personalPlaceKey(place)))?.frequent==='1';
  frequent.label.title=tr('Bez daty pozostaje tylko na mapie. Data przyjazdu dodaje wizytę do dziennika.','Without an arrival date it stays on the map only. An arrival date adds a journal entry.');
  frequent.input.addEventListener('change',updateEditorSaveLabels);
  const birth=toggle('Miejsce urodzenia','Birthplace');birth.label.hidden=Boolean(state.birth);birth.input.checked=false;
  const controls={};
  for(const [role,pl,en] of [['residence','Miejsce zamieszkania','Residence'],['important','Ważne miejsce','Important place']]){
    const control=toggle(pl,en);controls[role]=control;
    if(role==='residence')control.label.title=tr('Miejsce, w którym posiadasz lub wynajmujesz nieruchomość albo było tak w przeszłości.','A place where you own or rent property, or did so in the past.');
    const options=document.createElement('div');options.className='personal-role-fields';
    const value=record?.[role];control.input.checked=Boolean(value?.enabled);
    for(const [field,pl,en] of [['from','Od','From'],['to','Do','Until']]){
      const label=document.createElement('label'),text=document.createElement('span');text.textContent=tr(pl,en);
      const input=document.createElement('input');input.type='date';input.min='0001-01-01';input.max='9999-12-31';input.value=value?.[field] || '';label.append(text,input);options.append(label);control[field]=input;
    }
    if(role==='important'){
      const label=document.createElement('label'),text=document.createElement('span');text.textContent=tr('Dlaczego to ważne miejsce?','Why is this place important?');
      const input=document.createElement('textarea');input.rows=2;input.maxLength=2000;input.value=value?.reason || '';label.append(text,input);label.className='personal-reason';options.append(label);control.reason=input;
    }
    const sync=()=>{options.hidden=!control.input.checked;for(const input of options.querySelectorAll('input,textarea'))input.disabled=!control.input.checked;};
    control.input.addEventListener('change',()=>{sync();updateEditorSaveLabels();});sync();section.append(options);
    control.from.addEventListener('change',()=>{control.to.min=control.from.value || '0001-01-01';});
  }
  byId(prefix+'-fields').append(section);
  const read=()=>({birth:birth.input.checked,residence:{enabled:controls.residence.input.checked,from:controls.residence.from.value,to:controls.residence.to.value},
    important:{enabled:controls.important.input.checked,from:controls.important.from.value,to:controls.important.to.value,reason:controls.important.reason.value}});
  personalPlaceState.editors.set(prefix,{read});
  if(prefix==='place')syncRatingPlacement();
}
function syncRatingPlacement(){
  const block=byId('place-rating-block');if(!block)return;
  block.hidden=layout.visit_rating==='hidden';
  if(layout.visit_rating==='outside')byId('place-fields').insertBefore(block,byId('place-note').previousElementSibling);
  else (byId('place-personal')||byId('place-fields')).append(block);
}
async function savePersonalPlace(place,values){
  if(!values)return;
  ++personalPlaceState.request;
  personalPlaceState.data=await request('/api/osobiste',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',category:place.category || place.kategoria,id:place.id,values})});
  personalPlaceState.loaded=true;personalPlaceState.revision++;personalPlacesChanged();visitUpdates?.postMessage('personal');
}
function personalRoleVisible(role){return role!=='lodging'&&layout[{birth:'birthplace_border',residence:'residence_borders',important:'important_borders'}[role]]!=='off';}
function syncPersonalBorders(){
  if(!cityMap?.getStyle() || !basemapReady)return;
  const source='personal-place-borders';
  if(!cityMap.getSource(source)){
    cityMap.addSource(source,{type:'geojson',data:personalPlaceState.data.features,maxzoom:14,tolerance:.4});
    for(const [role,color] of [['birth','#d5a522'],['residence','#2682d9'],['important','#26985c'],['lodging','#b56ad9']])for(const past of [false,true]){
      cityMap.addLayer({id:source+'-'+role+'-'+past,type:'line',source,
        filter:['all',['==',['get','role'],role],['==',['get','past'],past],['!=',['geometry-type'],'Point']],
        paint:{'line-color':mapBorderColor(role),'line-width':2.8,'line-offset':['get','offset'],'line-dasharray':past?[2,2]:[1,0]}});
    }
    cityMap.addLayer({id:source+'-points',type:'circle',source,filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':['+',8,['get','offset']],'circle-color':'#fff','circle-opacity':.05,'circle-stroke-color':['get','color'],'circle-stroke-width':3}});
    personalPlaceState.drawn=personalPlaceState.revision;
  }
  if(personalPlaceState.drawn!==personalPlaceState.revision){cityMap.getSource(source).setData(personalPlaceState.data.features);personalPlaceState.drawn=personalPlaceState.revision;}
  for(const layer of cityMap.getStyle().layers.filter(layer=>layer.id.startsWith(source+'-'))){
    const role=layer.id.slice((source+'-').length).split('-')[0];
    const show = !markingsHidden && isSavedPreset() && !areaFocusActive();
    cityMap.setLayoutProperty(layer.id,'visibility',!show || (layer.type==='line' && !personalRoleVisible(role))?'none':'visible');
    if(layer.type==='circle'){
      cityMap.setFilter(layer.id,['all',['==',['geometry-type'],'Point'],['in',['get','role'],['literal',['birth','residence','important','lodging'].filter(personalRoleVisible)]]]);
      cityMap.setPaintProperty(layer.id,'circle-stroke-color',['match',['get','role'],'birth',mapBorderColor('birth'),'residence',mapBorderColor('residence'),'important',mapBorderColor('important'),'lodging',mapBorderColor('lodging'),['get','color']]);
    }
    if(layer.type==='line'){
      const [role,past]=layer.id.slice((source+'-').length).split('-');
      cityMap.setPaintProperty(layer.id,'line-color',mapBorderColor(role));
      cityMap.setFilter(layer.id,['all',['==',['get','role'],role],['==',['get','past'],past==='true'],['!=',['geometry-type'],'Point'],
        ...(activePreset==='continents' && !areaFocusActive()?[['==',['get','category'],'kontynent']]:[])]);
    }
  }
}
function drawPersonalFallback(context,s){
  if(markingsHidden || !isSavedPreset() || areaFocusActive())return;
  for(const feature of personalPlaceState.data.features.features){
    if(!personalRoleVisible(feature.properties.role) || activePreset==='continents' && feature.properties.category!=='kontynent')continue;
    context.save();context.strokeStyle=mapBorderColor(feature.properties.role);context.lineWidth=(feature.properties.role==='birth'?8:feature.properties.role==='residence'?5:2.5)/s;
    context.setLineDash(feature.properties.past?[5/s,3/s]:[]);
    if(feature.geometry.type==='Point'){context.beginPath();context.arc(...project(...feature.geometry.coordinates),8/s,0,Math.PI*2);context.stroke();}
    else context.stroke(projectedPolygon(feature.geometry));context.restore();
  }
}
function renderBirthplaceSettings(section){
  const wrapper=document.createElement('div');wrapper.className='settings-birthplace';section.append(wrapper);
  function draw(){
    if(!wrapper.isConnected)return;wrapper.replaceChildren();const state=personalPlaceState.data;if(!state.birth){const empty=document.createElement('p');empty.textContent=tr('Wybierz miejsce urodzenia w funkcjach dodatkowych miejsca na mapie.','Choose your birthplace in a map place’s additional functions.');wrapper.append(empty);return;}

    const row=document.createElement('div');row.className='settings-birthplace-row';wrapper.append(row);
    const name=document.createElement('p');name.textContent=state.places[state.birth.key]?.name || '';row.append(name);
    const remove=document.createElement('button');remove.type='button';remove.textContent=tr('Usuń miejsce urodzenia','Remove birthplace');row.append(remove);
    const status=document.createElement('p');status.setAttribute('role','status');wrapper.append(status);
    async function mutate(change){remove.disabled=true;++personalPlaceState.request;try{personalPlaceState.data=await request('/api/osobiste',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)});personalPlaceState.revision++;personalPlacesChanged();visitUpdates?.postMessage('personal');}catch{status.textContent=tr('Nie udało się zapisać zmiany.','Could not save the change.');}finally{remove.disabled=false;}}
    remove.addEventListener('click',()=> {if(confirm(tr('Usunąć oznaczenie miejsca urodzenia? Będzie można wybrać nowe.','Remove the birthplace designation? You can then choose another place.')))mutate({action:'remove-birth',confirm:true});});
  }
  personalPlaceState.views.set(wrapper,draw);
  draw();refreshPersonalPlaces().catch(()=>{});
}
document.addEventListener('atlas-settings-loaded',()=>refreshPersonalPlaces().catch(()=>{}));
for(const name of ['atlas-visits-change','atlas-pins-change'])document.addEventListener(name,()=>refreshPersonalPlaces().catch(()=>{}));
document.addEventListener('atlas-language-change',()=>{if(editedPlace)mountPersonalEditor('place',editedPlace.place);if(editedPin)mountPersonalEditor('pin',{category:'pinezka',id:editedPin.pin.id});});

visitUpdates?.addEventListener('message',event=>{if(['personal','updated','pins','reset'].includes(event.data))refreshPersonalPlaces().catch(()=>{});});
