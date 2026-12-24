/* Pixel-grid clustering, without pairwise distance scans or network glyphs. */
const customPinClusters=new Map();
let customPinClusterZoom;
function clusterCustomPins(markers){
  if(!hasInteractiveMap() || !markers.length){for(const node of customPinClusters.values())node.remove();customPinClusters.clear();return;}
  const groups=new Map(),used=new Set();
  const zoom = cityMap.getZoom();
  // Keep the same groups throughout a zoom gesture. Recompute once it settles.
  if (customPinClusterZoom === undefined || !cityMap.isZooming()) customPinClusterZoom = Math.floor(zoom);
  if(customPinClusterZoom<9)for(const item of markers){
    const [lon,lat]=item.pin.position,world=512*2**customPinClusterZoom;
    const x=(lon+180)/360*world,y=mercatorY(Math.max(-85,Math.min(85,lat)))*world;
    const key=Math.floor(x/48)+':'+Math.floor(y/48);
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);
  }
  for(const [key,items] of groups){
    if(items.length<2 || !items.some((item) => item.visible))continue;
    used.add(key);let button=customPinClusters.get(key);
    if(!button){button=document.createElement('button');button.type='button';button.className='map-pin-cluster';customPinClusters.set(key,button);}
    if(button.parentNode!==pinLayerElement)pinLayerElement.append(button);
    const x=items.reduce((n,p)=>n+p.x,0)/items.length,y=items.reduce((n,p)=>n+p.y,0)/items.length;
    button.textContent=items.length;button.title=items.slice(0,5).map(item=>item.pin.nazwa).join('\n');
    button.setAttribute('aria-label',tr('Grupa miejsc: ','Places: ')+items.length);button.style.transform=`translate(${x-18}px,${y-18}px)`;
    button.onclick=event=>{event.stopPropagation();cityMap.easeTo({center:cityMap.unproject([x,y]),zoom:Math.min(19,zoom+2),duration:220});};
    for(const item of items)item.element.hidden=true;
  }
  for(const [key,element] of customPinClusters)if(!used.has(key)){element.remove();customPinClusters.delete(key);}
}
function savedClusterImage(count){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=72;
  const context=canvas.getContext('2d');context.fillStyle=getComputedStyle(pinLayerElement).getPropertyValue('--marker-cluster-colour').trim();context.beginPath();context.arc(36,36,31,0,Math.PI*2);context.fill();
  context.strokeStyle='#241e34';context.lineWidth=2;context.stroke();context.fillStyle='#241e34';context.font='bold 24px sans-serif';context.textAlign='center';context.textBaseline='middle';context.fillText(String(count),36,37);
  return context.getImageData(0,0,72,72);
}

const locatedSearch={place:null,query:'',sequence:0,timer:null,controller:null};
function clearLocatedSearch(){
  const place=locatedSearch.place;locatedSearch.sequence++;locatedSearch.controller?.abort();clearTimeout(locatedSearch.timer);
  locatedSearch.place=null;locatedSearch.query='';
  cityMap?.getSource('search-location')?.setData(emptyFeatures());
  if(place&&editedPlace?.fromSearch&&key(editedPlace.place)===key(place))closePlaceDetails();
  if(place?.category==='pinezka'&&editedPin?.pin.id===place.id)closePinEditor();
}
function paintLocatedSearch(){
  if(locatedSearch.place&&cityMap?.getLayer('search-location-fill')){
    const record = markingsHidden ? null : savedPlaces.get(key(locatedSearch.place));
    const colour = record ? (usesPlannedColour(record) ? planColor : visitColor) : themeMapColour('#fff');
    cityMap.setPaintProperty('search-location-fill','fill-color',colour);
    cityMap.setPaintProperty('search-location-fill','fill-opacity',1);
  }
}
async function locateSearchPlace(place){
  const sequence=++locatedSearch.sequence;locatedSearch.controller?.abort();clearTimeout(locatedSearch.timer);
  locatedSearch.place=place;
  locatedSearch.query=normalize(search.value.trim());
  const center=place.getPosition?.() || (Number.isFinite(place.x)&&cityPosition(place.x,place.y));
  if (!center || !center.every(Number.isFinite)) return;
  const zoom={kontynent:2,panstwo:4,rejon:7,miasto:13,pinezka:15}[place.category]||13;
  if (!hasInteractiveMap()) {
    const [x, y] = project(...center);
    Object.assign(view, { x, y, zoom: 2 ** zoom });
    keepInBounds();
    updateControls();
    scheduleDraw();
    return;
  }
  cityMap.jumpTo({center,zoom});
  const source='search-location';
  if(!cityMap.getSource(source)){
    cityMap.addSource(source,{type:'geojson',data:emptyFeatures()});
    cityMap.addLayer({id:source+'-fill',type:'fill',source,paint:{'fill-color':'#31b8df','fill-opacity':0}});
    cityMap.addLayer({id:source+'-line',type:'line',source,paint:{'line-color':'#31b8df','line-width':5,'line-opacity':1}});
    cityMap.addLayer({id:source+'-point',type:'circle',source,filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':13,'circle-color':'#31b8df','circle-opacity':.25,'circle-stroke-color':'#31b8df','circle-stroke-width':3}});
  }
  const setFeature=geometry=>{
    if(sequence!==locatedSearch.sequence)return;
    cityMap.getSource(source).setData({type:'FeatureCollection',features:[{type:'Feature',properties:{id:place.id},geometry}]});
    paintLocatedSearch();
    for(const id of ['fill','line','point'])cityMap.moveLayer(source+'-'+id);
  };
  setFeature({type:'Point',coordinates:center});
  cityMap.setPaintProperty(source+'-line','line-width',5);
  cityMap.setPaintProperty(source+'-line','line-color','#31b8df');
  if(place.category!=='pinezka'){
    const controller=new AbortController();locatedSearch.controller=controller;
    try{
      const area=await request('/api/obszar?'+new URLSearchParams({category:place.category,id:place.id}),{signal:controller.signal});
      if(sequence!==locatedSearch.sequence)return;
      if(area.feature?.geometry)setFeature(area.feature.geometry);
    }catch(error){if(controller.signal.aborted)return;}
  }
  if(sequence!==locatedSearch.sequence)return;
  locatedSearch.timer=setTimeout(()=>{
    if(sequence!==locatedSearch.sequence||!cityMap.getLayer(source+'-line'))return;
    cityMap.setPaintProperty(source+'-line','line-width',1.5);
    cityMap.setPaintProperty(source+'-line','line-color','#8b8498');
  },6000);
}
