"use strict";

// This module owns its map, camera, selection and progress. Imported text never
// becomes HTML, executable code or an atlas operation. Only validated photo URLs
// can be used as image resources.
const specialMapsUI = (() => {
  const element = id => document.getElementById(id);
  const root = element('special-maps-view');
  const picker = element('special-maps-picker');
  const workspace = element('special-map-workspace');
  const importState = {busy:false, message:''};
  const detailOverrides = new Map();
  let cards = [], active, progress = {}, viewId, selected, map, mapPromise, popup;
  let generation = 0, listGeneration = 0, saving = false, baseRequest;
  let cardBusy = false, changingLanguage = false;

  async function api(path = '', data) {
    const response = await fetch('/api/mapy-specjalne' + path, data === undefined ? {cache:'no-store'} : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
    });
    if (!response.ok) {
      const details = await response.json().catch(() => ({}));
      const error = new Error('Special map request failed');
      error.validation = typeof details.error === 'string' ? details.error : '';
      throw error;
    }
    return response.json();
  }
  const stateOf = id => Object.hasOwn(progress,id) ? progress[id] : {completed:false, checks:[]};
  const currentView = () => active?.views.find(view => view.id === viewId);
  const viewPins = () => active?.pins.filter(pin => pin.views.includes(viewId)) || [];
  const requiredChecks = pin => pin.requiredChecks ?? (pin.requirements?.length ? 1 : 0);

  function renderCards() {
    const container = element('special-map-cards');container.replaceChildren();
    const ordered = [...cards].sort((a,b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite))
      || a.name.localeCompare(b.name));
    for (const item of ordered) {
      const card = document.createElement('div');card.className = 'challenge-card special-map-choice-card';
      const button = document.createElement('button');button.type = 'button';button.className = 'challenge-choice';
      const icon = document.createElement('span');icon.className = 'challenge-choice-icon special-map-choice-icon';
      icon.setAttribute('aria-hidden','true');paintCardIcon(icon,item.icon || {emoji:'🗺️',color:'#643cb5'});
      const title = document.createElement('strong');title.textContent = item.name;
      const description = document.createElement('span');description.textContent = item.description;
      button.append(icon,title,description);button.addEventListener('click', () => openMap(item.id));
      const favorite = document.createElement('button');favorite.type = 'button';favorite.className = 'challenge-pin';
      favorite.textContent = item.favorite ? '★' : '☆';favorite.setAttribute('aria-pressed',String(Boolean(item.favorite)));
      favorite.setAttribute('aria-label',(item.favorite ? tr('Usuń z ulubionych: ', 'Remove from favourites: ') : tr('Dodaj do ulubionych: ', 'Add to favourites: ')) + item.name);
      favorite.disabled = cardBusy;favorite.addEventListener('click', () => saveCard(item.id,{favorite:!item.favorite}));
      card.append(button,favorite);container.append(card);
    }
  }
  function paintCardIcon(element, icon) {
    element.textContent = icon.emoji;element.style.color = icon.color;
    element.style.backgroundColor = icon.color + '18';element.style.borderColor = icon.color + '44';
  }
  async function saveCard(id, preferences) {
    if (cardBusy) return false;
    cardBusy = true;renderCards();element('special-maps-status').textContent = '';
    try {
      const result = await api('/wyglad',{id,preferences});++listGeneration;cards = result;return true;
    } catch {
      element('special-maps-status').textContent = tr('Nie udało się zapisać wyglądu mapy.', 'Could not save the map appearance.');
      return false;
    } finally { cardBusy = false;renderCards(); }
  }
  async function loadCards() {
    const ticket = ++listGeneration;
    try {
      const result = await api();if (ticket !== listGeneration) return;
      cards = result;renderCards();element('special-maps-status').textContent = '';
    } catch { element('special-maps-status').textContent = tr('Nie udało się wczytać map specjalnych.', 'Could not load special maps.'); }
  }

  function markerImage(category, completed) {
    const canvas = document.createElement('canvas');canvas.width = 64;canvas.height = 64;
    const context = canvas.getContext('2d');context.scale(2, 2);
    context.fillStyle = completed ? appearanceColour('visited','#7043b3') : themeMapColour(category.color);
    context.strokeStyle = '#ffffff';context.lineWidth = 1.5;
    context.beginPath();context.arc(16,16,13,0,Math.PI * 2);context.fill();context.stroke();
    context.strokeStyle = '#fff';context.fillStyle = '#fff';context.lineWidth = 2;context.lineCap = 'round';context.lineJoin = 'round';
    context.beginPath();
    if (completed) { context.moveTo(10, 16);context.lineTo(14, 20);context.lineTo(22, 11);context.stroke(); }
    else if (category.symbol === 'star') {
      for (let i = 0; i < 10; i++) { const angle = -Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? 3 : 7;
        const x = 16 + Math.cos(angle) * radius, y = 16 + Math.sin(angle) * radius;i ? context.lineTo(x,y) : context.moveTo(x,y); }
      context.closePath();context.fill();
    } else if (category.symbol === 'flag') { context.moveTo(12,23);context.lineTo(12,10);context.lineTo(22,10);context.lineTo(19,15);context.lineTo(12,15);context.stroke(); }
    else if (category.symbol === 'castle') { context.moveTo(10,22);context.lineTo(10,11);context.lineTo(13,11);context.lineTo(13,14);context.lineTo(16,14);context.lineTo(16,11);context.lineTo(19,11);context.lineTo(19,14);context.lineTo(22,14);context.lineTo(22,22);context.closePath();context.stroke(); }
    else if (category.symbol === 'diamond') { context.moveTo(16,9);context.lineTo(22,16);context.lineTo(16,23);context.lineTo(10,16);context.closePath();context.stroke(); }
    else { context.arc(16,16,4,0,Math.PI * 2);context.fill(); }
    return context.getImageData(0,0,64,64);
  }

  async function ensureMap() {
    if (mapPromise) return mapPromise;
    mapPromise = (async () => {
      baseRequest ||= fetch('/panstwa-lekkie.json').then(response => { if (!response.ok) throw new Error();return response.json(); });
      const countries = await baseRequest;
      map = new maplibregl.Map({container:'special-map-canvas',center:[19,52],zoom:4,minZoom:-2,maxZoom:19,
        dragRotate:false,renderWorldCopies:false,attributionControl:false,
        style:{version:8,sources:{
          land:{type:'geojson',data:countries,maxzoom:9,tolerance:.8},
          streets:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,maxzoom:19},
          pins:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
        },layers:[
          {id:'background',type:'background',paint:{'background-color':'#fff'}},
          {id:'land',type:'fill',source:'land',paint:{'fill-color':'#fff'}},
          {id:'streets',type:'raster',source:'streets',layout:{visibility:'none'},paint:{'raster-saturation':-.55}},
          {id:'borders',type:'line',source:'land',paint:{'line-color':'#bcb7c5','line-width':.8}},
        ]}});
      registerThemedMap(map);
      map.touchZoomRotate.disableRotation();
      map.touchPitch?.disable();
      await new Promise((resolve, reject) => {
        map.on('load', resolve);map.once('error', event => { if (!map.loaded()) reject(event.error); });
      });
      map.addLayer({id:'pins',type:'symbol',source:'pins',layout:{'icon-image':['get','image'],'icon-anchor':'center','icon-allow-overlap':true}});
      popup = new maplibregl.Popup({closeButton:false,closeOnClick:false,focusAfterOpen:false,offset:20});
      map.on('mousemove','pins', event => {
        if (!active || map.isMoving()) return;
        map.getCanvas().style.cursor = 'pointer';
        popup.setText(event.features[0].properties.name).setLngLat(event.lngLat).addTo(map);
      });
      map.on('mouseleave','pins', () => { map.getCanvas().style.cursor = '';popup.remove(); });
      map.on('movestart', () => popup.remove());
      map.on('click','pins', event => selectPin(event.features[0].properties.id, false));
      map.addControl(new maplibregl.NavigationControl({showCompass:false}), 'bottom-right');
      return map;
    })().catch(error => { map?.remove();map = undefined;mapPromise = undefined;baseRequest = undefined;throw error; });
    return mapPromise;
  }

  function updateSource() {
    if (!active || !map?.getSource('pins')) return;
    for (const category of active.markers) for (const found of [false,true]) {
      const id = 'marker-' + active.id + '-' + category.id + '-' + Number(found);
      if (!map.hasImage(id)) map.addImage(id, markerImage(category,found), {pixelRatio:2});
    }
    map.getSource('pins').setData({type:'FeatureCollection',features:viewPins().map(pin => ({
      type:'Feature',geometry:{type:'Point',coordinates:pin.position},
      properties:{id:pin.id,name:pin.name,image:'marker-' + active.id + '-' + pin.marker + '-' + Number(stateOf(pin.id).completed)},
    }))});
  }
  function syncDetails() {
    const view = currentView();if (!view || !map?.getLayer('streets')) return;
    const allowed = layout.online_details !== 'off';
    const requested = detailOverrides.get(view.id) ?? view.details;
    const input = element('special-map-details');input.checked = requested && allowed;input.disabled = !allowed;
    input.parentElement.title = allowed ? tr('Wymaga internetu.', 'Requires internet.')
      : tr('Włącz szczegółowe mapy w ustawieniach.', 'Allow detailed maps in Settings.');
    map.setLayoutProperty('streets','visibility', requested && allowed ? 'visible' : 'none');
    map.setLayoutProperty('borders','visibility', requested && allowed ? 'none' : 'visible');
  }
  function changeView(id) {
    const view = active?.views.find(item => item.id === id);if (!view) return;
    viewId = id;selected = undefined;popup?.remove();
    for (const button of element('special-map-views').children) button.setAttribute('aria-pressed',String(button.dataset.view === id));
    frameView(view);
    syncDetails();updateSource();renderPins();renderSelection();
  }
  function frameView(view) {
    if (!map || !view) return;
    map.setMaxBounds(null);map.setMinZoom(-2);map.resize();
    const b = view.area.bounds;
    map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:55,retainPadding:false,duration:0,maxZoom:17});
    const minimum = map.getZoom();
    if (view.area.type !== 'world') {
      const visible = map.getBounds(), west = visible.getWest(), south = visible.getSouth(), east = visible.getEast(), north = visible.getNorth();
      const x = (east-west) * .2, y = (north-south) * .2;
      map.setMaxBounds([[Math.max(-180,west-x),Math.max(-85,south-y)],[Math.min(180,east+x),Math.min(85,north+y)]]);
    }
    map.setMinZoom(Math.max(-2,minimum));
  }
  function renderPins() {
    if (!active) return;
    const shown = viewPins();
    const list = element('special-map-pins');list.replaceChildren();
    for (const pin of shown) {
      const item = document.createElement('li'), button = document.createElement('button');button.type = 'button';
      button.textContent = pin.name + (stateOf(pin.id).completed ? ' ✓' : '');
      button.setAttribute('aria-pressed',String(selected === pin.id));
      button.addEventListener('click', () => selectPin(pin.id,true));item.append(button);list.append(item);
    }
  }
  function selectPin(id, locate) {
    const pin = viewPins().find(item => item.id === id);if (!pin) return;
    const keyboardChoice=element('special-map-pins').contains(document.activeElement);
    selected = id;renderPins();renderSelection();
    if (keyboardChoice) {
      const heading=element('special-map-selection').querySelector('h3');
      if (heading) {heading.tabIndex=-1;heading.focus();}
    }
    if (locate) map.easeTo({center:pin.position,zoom:Math.max(map.getZoom(),12),duration:350});
  }
  function renderSelection() {
    const panel = element('special-map-selection');panel.replaceChildren();
    const pin = active?.pins.find(item => item.id === selected);
    if (!pin) { panel.textContent = tr('Wybierz pinezkę z mapy lub listy.', 'Choose a pin on the map or list.');return; }
    const state = stateOf(pin.id), heading = document.createElement('h3');heading.textContent = pin.name;panel.append(heading);
    if (pin.photo) {
      const photo = document.createElement('img');photo.className = 'building-photo';
      photo.alt = pin.photo.caption || pin.name;photo.loading = 'lazy';photo.decoding = 'async';
      photo.referrerPolicy = 'no-referrer';photo.src = pin.photo.url;panel.append(photo);
    }
    if (pin.description) { const description = document.createElement('p');description.textContent = pin.description;panel.append(description); }
    const fields = document.createElement('fieldset');fields.disabled = saving;
    const legend = document.createElement('legend');legend.textContent = tr('Wymagania', 'Requirements');fields.append(legend);
    for (const requirement of pin.requirements || []) {
      const label = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span');
      input.type = 'checkbox';input.checked = state.checks.includes(requirement.id);text.textContent = requirement.label;
      input.dataset.requirementId=requirement.id;
      input.addEventListener('change', () => {
        const checks = new Set(state.checks);input.checked ? checks.add(requirement.id) : checks.delete(requirement.id);
        savePin(pin,{checks:[...checks],completed:state.completed && checks.size >= requiredChecks(pin)});
      });
      label.append(input,text);fields.append(label);
    }
    if (pin.requirements?.length) panel.append(fields);
    const target = requiredChecks(pin);
    if (state.checks.length < target) {
      const hint = document.createElement('p');hint.className = 'settings-section-description';
      const remaining = target - state.checks.length;
      hint.textContent = remaining === 1 ? tr('Zaznacz jeszcze jedno wymaganie.', 'Check one more requirement.')
        : tr(`Zaznacz jeszcze ${remaining} wymagań.`, `Check ${remaining} more requirements.`);panel.append(hint);
    }
    const complete = document.createElement('button');complete.type = 'button';
    complete.dataset.specialMapAction='complete';
    complete.textContent = state.completed ? tr('Cofnij znalezienie', 'Undo found') : tr('Oznacz jako znalezione', 'Mark as found');
    complete.disabled = saving || !state.completed && state.checks.length < target;
    complete.addEventListener('click', () => savePin(pin,{checks:state.checks,completed:!state.completed}));panel.append(complete);
  }
  async function savePin(pin, state) {
    if (!active || saving || changingLanguage) return;
    const focused=document.activeElement;
    const restore=element('special-map-selection').contains(focused)
      ? {requirement:focused.dataset.requirementId,complete:focused.dataset.specialMapAction==='complete'} : null;
    const mapId = active.id, previous = stateOf(pin.id);saving = true;progress[pin.id] = state;
    element('special-map-save-status').textContent = '';renderSelection();renderPins();updateSource();
    try {
      const result = await api('/postep',{map:mapId,pin:pin.id,...state});
      if (active?.id === mapId) progress = result;
    } catch {
      if (active?.id === mapId) { progress[pin.id] = previous;
        element('special-map-save-status').textContent = tr('Nie udało się zapisać zaznaczeń.', 'Could not save markings.'); }
    } finally {
      saving = false;
      if (active) { renderSelection();renderPins();updateSource(); }
      const panel=element('special-map-selection');
      if (restore && active?.id===mapId && selected===pin.id && (document.activeElement===document.body || panel.contains(document.activeElement))) {
        const control=[...panel.querySelectorAll('input,button')].find(node=>restore.requirement
          ? node.dataset.requirementId===restore.requirement : restore.complete && node.dataset.specialMapAction==='complete');
        control?.focus();
      }
    }
  }
  function renderLegend() {
    const panel = element('special-map-legend');panel.replaceChildren();
    if (!active) return;
    for (const category of active.markers) {
      const row = document.createElement('p'), swatch = document.createElement('span');
      swatch.className = 'special-map-swatch';swatch.style.backgroundColor = themeMapColour(category.color);
      row.append(swatch,document.createTextNode(category.name));panel.append(row);
    }
    const found = document.createElement('p');found.textContent = tr('✓ Znalezione miejsce.', '✓ Place found.');panel.append(found);
  }
  function renderSources() {
    const button=element('special-map-toggle-sources'),panel=element('special-map-sources');
    const sameMap=panel.dataset.mapId===active?.id,wasOpen=sameMap && !panel.hidden;
    panel.replaceChildren();panel.dataset.mapId=active?.id || '';
    const links=document.createElement('div');links.className='library-links';panel.append(links);
    const sources=active?.sources || [],seen=new Set();
    for(const source of sources) {
      const key=dataSourceKey(source);if(!key || seen.has(key))continue;seen.add(key);
      const link=document.createElement(source.url?'a':'span');link.textContent=source.name;
      if(source.url){link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';}links.append(link);
    }
    button.hidden=seen.size===0;panel.hidden=!seen.size || !wasOpen;
    button.setAttribute('aria-expanded',String(!panel.hidden));
  }

  function renderMapText(result) {
    element('special-map-name').textContent = active.name;
    element('special-map-description').textContent = active.description || '';
    const buttons = element('special-map-views');buttons.replaceChildren();
    for (const view of active.views) {
      const button = document.createElement('button');button.type = 'button';button.textContent = view.name;button.dataset.view = view.id;
      button.setAttribute('aria-pressed',String(view.id === viewId));
      button.addEventListener('click', () => changeView(view.id));buttons.append(button);
    }
  }

  async function openMap(id) {
    const ticket = ++generation;element('special-maps-status').textContent = tr('Wczytywanie mapy…', 'Loading map…');
    try {
      const result = await api('/' + encodeURIComponent(id));if (ticket !== generation) return;
      picker.hidden = true;workspace.hidden = false;
      await ensureMap();if (ticket !== generation) return;
      active = result.map;progress = result.progress;detailOverrides.clear();
      map.getSource('pins').setData({type:'FeatureCollection',features:[]});
      for (const image of map.listImages()) if (image.startsWith('marker-')) map.removeImage(image);
      renderMapText(result);
      element('special-map-sidebar').hidden = false;workspace.classList.remove('sidebar-closed');
      element('special-map-toggle-sidebar').setAttribute('aria-expanded','true');
      element('special-map-sidebar-icon').textContent='«';
      renderLegend();renderSources();changeView(active.views[0].id);element('special-map-name').focus({preventScroll:true});
    } catch { if (ticket === generation) { picker.hidden = false;workspace.hidden = true;
      element('special-maps-status').textContent = tr('Nie udało się otworzyć mapy. Sprawdź obsługę WebGL i spróbuj ponownie.', 'Could not open the map. Check WebGL support and try again.'); } }
  }

  async function manageMap(item, refreshManagement) {
    const dialog = document.createElement('dialog');dialog.className = 'card import-manager special-map-manager';
    const heading = document.createElement('h2');heading.id = 'special-map-manager-title';heading.textContent = item.name;
    dialog.setAttribute('aria-labelledby',heading.id);
    const content = document.createElement('div');content.className = 'special-map-manager-content';
    const status = document.createElement('p');status.setAttribute('role','status');
    status.textContent = tr('Wczytywanie mapy…', 'Loading map…');
    const close = document.createElement('button');close.type = 'button';close.className = 'import-manager-close';close.textContent = tr('Zamknij', 'Close');
    close.addEventListener('click', () => dialog.close());
    let busy = false;
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => dialog.remove(),{once:true});
    dialog.append(heading,content,status,close);document.body.append(dialog);dialog.showModal();
    function updateActive(result) {
      if (active?.id !== item.id) return;
      active = result.map;progress = result.progress;popup?.remove();
      renderMapText(result);renderPins();renderSelection();renderLegend();renderSources();updateSource();
    }
    function action(pl,en,operation,danger=false) {
      const button = document.createElement('button');button.type = 'button';button.textContent = tr(pl,en);
      if (danger) button.className = 'special-map-danger';
      button.addEventListener('click', () => run(operation));content.append(button);return button;
    }
    async function run(operation) {
      if (busy || saving || changingLanguage) return;
      busy = true;close.disabled = true;status.textContent = '';
      const controls = [...content.querySelectorAll('button,select,input')];
      const previous = controls.map(control=>control.disabled);controls.forEach(control=>control.disabled=true);
      try { await operation(); }
      catch (error) { status.textContent = error.validation || tr('Nie udało się wykonać operacji.', 'Could not complete the operation.'); }
      finally { busy = false;close.disabled = false;controls.forEach((control,i)=>control.disabled=previous[i]); }
    }
    try {
      let result = await api('/' + encodeURIComponent(item.id));if (!dialog.isConnected) return;
      status.textContent = '';
      const languageRow = document.createElement('label');languageRow.className = 'special-map-manager-language';
      const label = document.createElement('span');label.textContent = tr('Język mapy', 'Map language');
      const language = document.createElement('select');
      for (const value of result.languages) {
        const option = document.createElement('option');option.value = value.code;
        option.textContent = value.code === 'original' ? tr('Oryginalny', 'Original') : value.name;language.append(option);
      }
      language.value = result.selectedLanguage;language.disabled = result.languages.length < 2;
      languageRow.append(label,language);content.append(languageRow);
      if (language.disabled) {
        const hint = document.createElement('p');hint.className = 'settings-section-description';
        hint.textContent = tr('Dostępny jest tylko jeden język.', 'Only one language is available.');
        languageRow.title = hint.textContent;content.append(hint);
      }
      language.addEventListener('change', () => run(async () => {
        try { result = await api('/jezyk',{map:item.id,language:language.value});updateActive(result); }
        finally { language.value = result.selectedLanguage; }
      }));
      action('Eksportuj znaczniki','Export markers',()=>downloadFile('/api/mapy-specjalne/' + encodeURIComponent(item.id) + '/postep.json',item.id+'-markings.json'));
      const file = document.createElement('input');file.type='file';file.accept='.json,application/json';file.hidden=true;content.append(file);
      const importButton = document.createElement('button');importButton.type='button';importButton.textContent=tr('Importuj znaczniki','Import markers');
      importButton.addEventListener('click',()=> { if (!busy && !saving && !changingLanguage) file.click(); });content.append(importButton);
      file.addEventListener('change', () => {
        const selected = file.files[0];file.value='';if (!selected) return;
        run(async () => {
          const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer()));
          if (data.map !== item.id) { status.textContent=tr('Ten plik jest przeznaczony dla innej mapy.','This file belongs to another map.');return; }
          if (!confirm(tr('Zastąpić znaczniki tej mapy danymi z pliku?', 'Replace this map’s markers with the file?'))) return;
          await api('/import-postepu',data);result=await api('/'+encodeURIComponent(item.id));updateActive(result);
          status.textContent=tr('Znaczniki zaimportowane.','Markers imported.');
        });
      });
      const clearHint=document.createElement('p');clearHint.className='settings-section-description';
      clearHint.textContent=tr('Wyczyszczenie usuwa zaznaczenia i checklisty. Mapa oraz jej języki pozostają.', 'Clearing removes markings and checklist answers. The map and its languages are kept.');content.append(clearHint);
      action('Wyczyść dane mapy','Clear map data',async()=> {
        if (!confirm(tr('Wyczyścić wszystkie zaznaczenia i checklisty tej mapy?', 'Clear all markings and checklist answers for this map?'))) return;
        result=await api('/wyczysc',{map:item.id});updateActive(result);
        status.textContent=tr('Dane mapy wyczyszczone.','Map data cleared.');
      },true);
      action('Usuń mapę','Remove map',async()=> {
        if (!confirm(tr(`Czy na pewno usunąć mapę „${item.name}” wraz z jej danymi i językami?`, `Are you sure you want to remove “${item.name}” with its data and languages?`))) return;
        cards=await api('/usun',{id:item.id});++listGeneration;
        if (active?.id === item.id) { ++generation;active=undefined;selected=undefined;map?.stop();popup?.remove();workspace.hidden=true;picker.hidden=false; }
        renderCards();refreshManagement();dialog.close();
      },true);
    } catch { status.textContent=tr('Nie udało się wczytać mapy.','Could not load the map.'); }
  }

  function renderImport(section) {
    const body = document.createElement('section');body.className = 'transfer-card settings-special-map-import';
    const heading = document.createElement('h4');heading.textContent = tr('Mapy specjalne', 'Special maps');
    const hint = document.createElement('p');hint.className = 'transfer-hint settings-section-description';
    hint.textContent = tr('Importuj mapę z pliku JSON. Mapy i ich zaznaczenia są oddzielone od atlasu i zapisywane tylko na tym urządzeniu.',
      'Import a JSON map. Maps and their markings are separate from the atlas and saved only on this device.');
    const file = document.createElement('input');file.type = 'file';file.accept = '.json,application/json';
    file.setAttribute('aria-label',tr('Wybierz plik mapy', 'Choose map file'));file.disabled = importState.busy;
    const actions = document.createElement('div');actions.className = 'settings-language-actions';
    const button = document.createElement('button');button.type = 'button';button.className = 'transfer-primary';button.textContent = tr('Importuj mapę', 'Import map');button.disabled = true;
    const message = document.createElement('p');message.setAttribute('role','status');message.className = 'settings-section-description';message.textContent = importState.message;
    file.addEventListener('change', () => { button.disabled = !file.files.length || importState.busy; });
    button.addEventListener('click', async () => {
      const selected = file.files[0];if (!selected || importState.busy) return;
      importState.busy = true;button.disabled = file.disabled = true;message.textContent = '';
      try {
        if (!selected.name.toLowerCase().endsWith('.json')) throw new Error();
        const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer()));
        const result = await api('',data);
        importState.message = result.map.name + ' — ' + tr('Mapa zaimportowana.', 'Map imported.');
        message.textContent = importState.message;await loadCards();renderManagement();
      } catch (error) { message.textContent = error.validation
        ? tr('Nieprawidłowy plik mapy: ', 'Invalid map file: ') + error.validation
        : error instanceof SyntaxError
          ? tr('Nieprawidłowa składnia JSON: ', 'Invalid JSON syntax: ') + error.message
          : tr('Nie udało się zaimportować mapy. Sprawdź plik i połączenie z aplikacją.', 'Could not import the map. Check the file and connection to the app.'); }
      finally { importState.busy = false;file.disabled = false;button.disabled = !file.files.length; }
    });
    actions.append(button);
    for (const [url,name,pl,en] of [
      ['/custom-map-template.json','custom-map-template.json','Pobierz szablon','Download template'],
    ]) {
      const download = document.createElement('button');download.type = 'button';download.textContent = tr(pl,en);
      download.addEventListener('click', async () => { download.disabled = true;
        try { await downloadFile(url,name); }
        catch { message.textContent = tr('Nie udało się pobrać pliku.', 'Could not download the file.'); }
        finally { download.disabled = false; }
      });actions.append(download);
    }
    const management = document.createElement('div');management.className = 'settings-language-list';
    function renderManagement() {
      management.replaceChildren();
      for (const item of cards) {
        const row = document.createElement('div');row.className = 'settings-language-row';
        const name = document.createElement('span');name.textContent = item.name;
        const manage = document.createElement('button');manage.type = 'button';manage.textContent = tr('Zarządzaj', 'Manage');
        manage.setAttribute('aria-label',tr('Zarządzaj mapą: ', 'Manage map: ') + item.name);
        manage.addEventListener('click', () => manageMap(item,renderManagement));
        row.append(name,manage);management.append(row);
      }
    }
    body.append(heading,hint,file,actions,management,message);section.append(body);renderManagement();
    api().then(result => { if (body.isConnected) { cards = result;renderManagement(); } }).catch(() => {
      if (body.isConnected) message.textContent = tr('Nie udało się wczytać map specjalnych.', 'Could not load special maps.');
    });
  }

  function showPicker() {
    ++generation;active = undefined;selected = undefined;map?.stop();popup?.remove();
    workspace.hidden = true;picker.hidden = false;loadCards();
  }
  element('special-map-back').addEventListener('click', showPicker);
  document.querySelector('[data-section="special-maps-view"]').addEventListener('click', showPicker);
  element('special-map-details').addEventListener('change', event => { if (currentView()) detailOverrides.set(viewId,event.target.checked);syncDetails(); });
  element('special-map-toggle-sidebar').addEventListener('click', event => {
    const sidebar = element('special-map-sidebar');sidebar.hidden = !sidebar.hidden;
    element('special-map-sidebar-icon').textContent=sidebar.hidden?'»':'«';
    workspace.classList.toggle('sidebar-closed',sidebar.hidden);event.currentTarget.setAttribute('aria-expanded',String(!sidebar.hidden));frameView(currentView());
  });
  element('special-map-toggle-legend').addEventListener('click', event => {
    const panel = element('special-map-legend');panel.hidden = !panel.hidden;event.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));map?.resize();
  });
  element('special-map-toggle-sources').addEventListener('click', event => {
    const panel = element('special-map-sources');panel.hidden = !panel.hidden;
    event.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));map?.resize();
  });
  element('special-map-settings').addEventListener('click', () => openSettingsPage('transfer'));
  new MutationObserver(() => { if (root.hidden) { map?.stop();popup?.remove(); }
    else if (active && !workspace.hidden) map?.resize();else loadCards();
  }).observe(root,{attributes:true,attributeFilter:['hidden']});
  new ResizeObserver(() => { if (!root.hidden && !workspace.hidden) map?.resize(); }).observe(workspace);
  document.addEventListener('atlas-online-change', syncDetails);
  document.addEventListener('atlas-appearance-change',()=>{
    if(!active || !map?.getSource('pins'))return;
    for(const category of active.markers)for(const found of [false,true]) {
      const id='marker-'+active.id+'-'+category.id+'-'+Number(found);
      if(map.hasImage(id))map.updateImage(id,markerImage(category,found));
    }
    renderLegend();
  });
  document.addEventListener('atlas-language-change', () => { renderCards();if (active) { renderPins();renderSelection();renderLegend();renderSources();syncDetails(); } });
  async function removeAllMaps() {
    if (saving || changingLanguage || importState.busy) throw new Error('Map is busy');
    const result = await api('/usun-wszystkie',{confirm:true});
    ++generation;++listGeneration;active=undefined;selected=undefined;progress={};cards=[];
    map?.stop();popup?.remove();detailOverrides.clear();
    workspace.hidden=true;picker.hidden=false;renderCards();
    return result;
  }
  return {renderImport,removeAllMaps};
})();

function renderSpecialMapImport(section) { specialMapsUI.renderImport(section); }

function removeAllSpecialMaps() { return specialMapsUI.removeAllMaps(); }
