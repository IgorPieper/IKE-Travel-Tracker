"use strict";

const themedMaps = new Set();
const pendingThemeMaps = new WeakSet();
const rasterThemeDefaults = new WeakMap();
const themeLayerCache = new WeakMap();
const themeLayerRevisions = new WeakMap();
const originalThemePaint = new WeakMap();
const applyingMapTheme = new WeakSet();
const visionPalettes = {
  deuteranopia: {visited:'#0072b2',planned:'#e69f00',birth:'#f0e442',residence:'#56b4e9',important:'#cc79a7',capital:'#d55e00'},
  protanopia: {visited:'#56b4e9',planned:'#f0e442',birth:'#e69f00',residence:'#0072b2',important:'#cc79a7',capital:'#f0e442'},
  tritanopia: {visited:'#b34273',planned:'#009e73',birth:'#e6ab9a',residence:'#007c91',important:'#dc6560',capital:'#cc3366'},
  achromatopsia: {visited:'#595959',planned:'#c5c5c5',birth:'#eeeeee',residence:'#8c8c8c',important:'#444444',capital:'#b3b3b3'},
};
function appearanceColour(role, fallback) {
  const {colorblind,contrast,theme}=document.documentElement.dataset;
  if(visionPalettes[colorblind]?.[role])return visionPalettes[colorblind][role];
  if(contrast==='high')return ({visited:theme==='dark'?'#00c8ff':'#005a86',planned:theme==='dark'?'#ffe600':'#8a4400',birth:'#e6b800',residence:'#00a6ff',important:'#00a86b',capital:'#eb456c'})[role] || fallback;
  return fallback;
}
function applyAppearance(settings) {
  const root=document.documentElement;
  root.dataset.contrast=settings.high_contrast==='on'?'high':'normal';
  root.dataset.colorblind=settings.colorblind_mode==='on' && visionPalettes[settings.colorblind_type]?settings.colorblind_type:'off';
  try {localStorage.setItem('ike-contrast',root.dataset.contrast);localStorage.setItem('ike-colorblind',root.dataset.colorblind);} catch {}
  applyTheme(settings.dark_mode==='on');
}
function accessibleCategoryColour(colour) {
  if(typeof colour!=='string')return colour;
  const roles={'#b695e5':'visited','#8057b6':'visited','#4b2883':'visited','#f5c689':'planned','#ba7428':'planned',
    '#d5a522':'birth','#dca71d':'birth','#2682d9':'residence','#26985c':'important','#c33e4f':'capital',
    '#4380a2':'residence','#b98742':'planned','#df9c45':'planned','#276b82':'residence','#bc5b4b':'capital',
    '#9d611b':'planned','#76509a':'important','#736660':'residence','#ba8b38':'planned','#c7637d':'important',
    '#d8ad38':'planned','#287bb7':'residence','#c34452':'capital','#7043b3':'visited'};
  return roles[colour.toLowerCase()]?appearanceColour(roles[colour.toLowerCase()],colour):colour;
}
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
  const accessible=accessibleCategoryColour(colour);
  if(accessible!==colour)return accessible;
  if(document.documentElement.dataset.contrast==='high' && typeof colour==='string') {
    const canonical=[...mapThemePalette].find(([,value])=>value===colour)?.[0] || colour.toLowerCase();
    if(['#fff','#ffffff','white'].includes(canonical))return dark?'#050505':'#ffffff';
    if(['#dceef8','#cae5f6','#edf6fa'].includes(canonical))return dark?'#002d46':'#d0ecff';
    if(['#deefdf','#dcebd9'].includes(canonical))return dark?'#214a30':'#d0e7ce';
    if(canonical==='#fae1e6')return dark?'#682c48':'#f3bdd0';
    if(['#8b8498','#8b7a9f','#9e94b1','#aaa4b2','#bcb5c7','#a19aab','#bdb1cb','#756d7c'].includes(canonical))return dark?'#ffffff':'#111111';
  }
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

function mapPaintColour(property,value) {
  if(!['background-color','fill-color','line-color','circle-color','circle-stroke-color','text-color'].includes(property))return value;
  const active=document.documentElement.dataset.contrast==='high' || Boolean(visionPalettes[document.documentElement.dataset.colorblind]);
  if(active || property==='line-color')return themeMapLineColour(value);
  return ['background-color','fill-color'].includes(property)?themeMapFallback(value):value;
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
      const originals=originalThemePaint.get(map);
      for(const layer of layers.values())if(!originals.has(layer.id))originals.set(layer.id,{...layer.paint});
    }
    for(const layer of layers.values()) {
      for(const property of ['background-color','fill-color','line-color','circle-color','circle-stroke-color','text-color']) {
        const value=originalThemePaint.get(map)?.get(layer.id)?.[property] ?? layer.paint?.[property];
        if(value===undefined)continue;
        const themed=mapPaintColour(property,value);
        if(!sameStyleValue(themed,layer.paint?.[property])) {
          applyingMapTheme.add(map);
          try {map.setPaintProperty(layer.id,property,themed);} finally {applyingMapTheme.delete(map);}
        }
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
  originalThemePaint.set(map,new Map());
  // Apply colours before MapLibre renders them. A deferred styledata update
  // otherwise lets repeated layer refreshes briefly restore the light palette.
  const setPaintProperty=map.setPaintProperty;
  map.setPaintProperty=function(layer,property,value,...options) {
    if(!applyingMapTheme.has(map)) {
      const originals=originalThemePaint.get(map);
      if(!originals.has(layer))originals.set(layer,{});
      originals.get(layer)[property]=value;
    }
    const themed=applyingMapTheme.has(map)?value:mapPaintColour(property,value);
    const cached=themeLayerCache.get(map)?.get(layer);
    if(cached && sameStyleValue(cached.paint[property],themed))return this;
    const result=setPaintProperty.call(this,layer,property,themed,...options);
    if(cached)cached.paint[property]=themed;
    return result;
  };
  if(map.addLayer) {
    const addLayer=map.addLayer;
    map.addLayer=function(layer,...args) {
      originalThemePaint.get(map).set(layer.id,{...layer.paint});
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
      originalThemePaint.get(map)?.delete(id);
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
