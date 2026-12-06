"use strict";

const themedMaps = new Set();
const pendingThemeMaps = new WeakSet();
const rasterThemeDefaults = new WeakMap();
const themeLayerCache = new WeakMap();
const themeLayerRevisions = new WeakMap();
const mapLayerRevision = map => themeLayerRevisions.get(map) || 0;
function sameStyleValue(a,b) {
  return a===b || Array.isArray(a) && Array.isArray(b) && a.length===b.length && a.every((value,index)=>sameStyleValue(value,b[index]));
}
const darkRasterPaint = {
  'raster-brightness-min': .72,
  'raster-brightness-max': .08,
  'raster-saturation': -.65,
  'raster-hue-rotate': 180,
};
const mapThemePalette = new Map([
  ['#fff','#1b2230'],['#ffffff','#1b2230'],['white','#1b2230'],
  ['#dceef8','#173247'],['#cae5f6','#1b394e'],['#deefdf','#253e34'],
  ['#dcebd9','#293f32'],['#fae1e6','#442c3c'],
  ['#477a9d','#8ebdd9'],['#8057b6','#c5a1f0'],
  ['#ba7428','#f3c27b'],
  ['#edf6fa','#173247'],['#f5f2fa','#232a3b'],
]);

function themeMapColour(colour) {
  const dark=document.documentElement.dataset.theme==='dark';
  if(dark)return typeof colour==='string'?mapThemePalette.get(colour.toLowerCase()) || colour:colour;
  return [...mapThemePalette].find(([,value])=>value===colour)?.[0] || colour;
}

function themeMapLineColour(value) {
  if(!Array.isArray(value))return themeMapColour(value);
  const next=value.map(themeMapLineColour);
  return next.some((part,index)=>part!==value[index])?next:value;
}

function themeMapFallback(value) {
  // Status expressions retain the user's visited and planned colours. Only the
  // unmarked/default branch follows the theme.
  if(!Array.isArray(value))return themeMapColour(value);
  if(!['case','match','coalesce'].includes(value[0]))return value;
  const fallback=themeMapFallback(value.at(-1));
  return fallback===value.at(-1)?value:[...value.slice(0,-1),fallback];
}

function queueMapTheme(map) {
  if(pendingThemeMaps.has(map))return;
  pendingThemeMaps.add(map);
  requestAnimationFrame(()=>{
    pendingThemeMaps.delete(map);
    // Sources/tiles may still be loading even though the style can already be
    // painted. Waiting for isStyleLoaded leaves online challenge maps light.
    if(!themedMaps.has(map))return;
    let layers=themeLayerCache.get(map);
    if(!layers) {
      layers=new Map((map.getStyle()?.layers || []).map(layer=>[layer.id,{...layer,paint:{...layer.paint}}]));
      themeLayerCache.set(map,layers);
    }
    for(const layer of layers.values()) {
      for(const property of ['background-color','fill-color','line-color']) {
        const value=layer.paint?.[property];
        if(value===undefined)continue;
        const themed=property==='line-color'?themeMapLineColour(value):themeMapFallback(value);
        if(themed!==value)map.setPaintProperty(layer.id,property,themed);
      }
      if(layer.type==='raster' && !layer.metadata?.['ike:preserve-raster-colours']) {
        const defaults=rasterThemeDefaults.get(map);
        let original=defaults.get(layer.id);
        if(!original || original.source!==layer.source) {
          original={source:layer.source,paint:{}};
          for(const property of Object.keys(darkRasterPaint))original.paint[property]=layer.paint?.[property] ?? null;
          defaults.set(layer.id,original);
        }
        const dark=document.documentElement.dataset.theme==='dark';
        for(const [property,darkValue] of Object.entries(darkRasterPaint)) {
          const value=dark?darkValue:original.paint[property];
          if((layer.paint?.[property] ?? null)!==value)map.setPaintProperty(layer.id,property,value);
        }
      }
    }
  });
}

function registerThemedMap(map) {
  if(themedMaps.has(map))return;
  themedMaps.add(map);
  rasterThemeDefaults.set(map,new Map());
  themeLayerRevisions.set(map,0);
  // Apply colours before MapLibre renders them. A deferred styledata update
  // otherwise lets repeated layer refreshes briefly restore the light palette.
  const setPaintProperty=map.setPaintProperty;
  map.setPaintProperty=function(layer,property,value,...options) {
    const themed=property==='line-color'?themeMapLineColour(value):['background-color','fill-color'].includes(property)?themeMapFallback(value):value;
    const cached=themeLayerCache.get(map)?.get(layer);
    if(cached && sameStyleValue(cached.paint[property],themed))return this;
    const result=setPaintProperty.call(this,layer,property,themed,...options);
    if(cached)cached.paint[property]=themed;
    return result;
  };
  if(map.addLayer) {
    const addLayer=map.addLayer;
    map.addLayer=function(layer,...args) {
      const result=addLayer.call(this,layer,...args);
      themeLayerCache.get(map)?.set(layer.id,{...layer,paint:{...layer.paint}});
      themeLayerRevisions.set(map,mapLayerRevision(map)+1);
      queueMapTheme(map);
      return result;
    };
  }
  if(map.removeLayer) {
    const removeLayer=map.removeLayer;
    map.removeLayer=function(id,...args) {
      const result=removeLayer.call(this,id,...args);
      themeLayerCache.get(map)?.delete(id);rasterThemeDefaults.get(map)?.delete(id);
      themeLayerRevisions.set(map,mapLayerRevision(map)+1);
      return result;
    };
  }
  const update=()=>queueMapTheme(map);
  const reset=()=>{themeLayerCache.delete(map);themeLayerRevisions.set(map,mapLayerRevision(map)+1);update();};
  map.on('load',reset);map.on('style.load',reset);
  // Source updates, filters and layer moves do not change paint colours. Added
  // layers and paint mutations are already handled by the wrappers above.
  map.on('styledata',()=>{if(!themeLayerCache.has(map))update();});
  map.on('remove',()=>themedMaps.delete(map));
  update();
}

function applyTheme(dark) {
  document.documentElement.dataset.theme=dark?'dark':'light';
  try {localStorage.setItem('ike-theme',dark?'dark':'light');} catch {}
  for(const map of themedMaps)queueMapTheme(map);
  document.dispatchEvent(new Event('atlas-theme-change'));
}
