"use strict";

const shortcutDefinitions = {
  focus:{key:'f',title:['Lupka','Magnifier'],description:['Włącza wybór obszaru do przybliżenia.','Selects an area to focus on.']},
  pin:{key:'p',title:['Pinezka','Pin'],description:['Włącza dodawanie własnej pinezki.','Starts placing a custom pin.']},
  marks:{key:'h',title:['Oczko','Hide / show markings'],description:['Chowa lub pokazuje zaznaczenia na mapie.','Hides or shows your map markings.']},
  close:{key:'Escape',title:['Zamknij otwarty panel','Close the open panel'],description:['Zamyka otwarty panel lub okno.','Closes the open panel or dialog.']},
  reset:{key:'0',title:['Przywróć domyślny widok','Reset the map view'],description:['Przywraca domyślny widok mapy.','Restores the default map view.']},
};
let shortcutSettingsRevision=0;

function normalizedShortcutKey(key) {
  if(typeof key!=='string')return null;
  if(/^[a-z0-9]$/i.test(key))return key.toLowerCase();
  if(key==='Escape' || /^F(?:[1-9]|1[0-2])$/.test(key))return key;
  return null;
}
function shortcutKey(action) {return layout['shortcut_'+action] || shortcutDefinitions[action].key;}
function shortcutConflicts() {
  const keys=new Map(),conflicts=new Set();
  for(const action of Object.keys(shortcutDefinitions)) {
    if(layout['shortcut_'+action+'_enabled']==='off')continue;
    const key=shortcutKey(action),previous=keys.get(key);
    if(previous){conflicts.add(previous);conflicts.add(action);}else keys.set(key,action);
  }
  return conflicts;
}
function shortcutActive(action) {return layout['shortcut_'+action+'_enabled']!=='off' && !shortcutConflicts().has(action);}
function shortcutKeyLabel(action) {const key=shortcutKey(action);return key==='Escape'?'Esc':key.toUpperCase();}
function shortcutTypingTarget(event) {return Boolean(event.target?.closest?.('input,select,textarea,[contenteditable]'));}
function shortcutMatches(event,action) {
  if(event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey)return false;
  if(event.target?.closest?.('[data-shortcut-key]'))return false;
  if(shortcutTypingTarget(event)) {
    const textEntry=event.target?.closest?.('textarea,[contenteditable],input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="file"]):not([type="color"])');
    if(action!=='close' || event.key!=='Escape' && textEntry)return false;
  }
  return normalizedShortcutKey(event.key)===shortcutKey(action) && shortcutActive(action);
}
function updateShortcutPresentation() {
  for(const node of document.querySelectorAll('[data-shortcut-label]')) {
    const action=node.dataset.shortcutLabel;
    node.textContent=shortcutActive(action)?shortcutKeyLabel(action):tr('Wyłączony','Disabled');
  }
  if(typeof syncMarkingsButton==='function')syncMarkingsButton();
}
function syncShortcutSettings() {
  const conflicts=shortcutConflicts();
  for(const row of document.querySelectorAll('[data-shortcut-action]')) {
    const action=row.dataset.shortcutAction,conflict=conflicts.has(action);
    row.classList.toggle('has-conflict',conflict);
    const enabled=row.querySelector('input[type="checkbox"]'),key=row.querySelector('[data-shortcut-key]');
    enabled.checked=layout['shortcut_'+action+'_enabled']!=='off';enabled.disabled=!ready;
    key.value=shortcutKeyLabel(action);key.disabled=!ready;key.setAttribute('aria-invalid',String(conflict));
    row.querySelector('.shortcut-conflict').hidden=!conflict;
  }
  updateShortcutPresentation();
}
function saveShortcutSettings(changes) {
  const previous=Object.fromEntries(Object.keys(changes).map(key=>[key,layout[key]]));
  const revision=++shortcutSettingsRevision;Object.assign(layout,changes);syncShortcutSettings();
  layoutQueue=layoutQueue.then(async()=>{
    try {await request('/api/ustawienia',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({layout:changes})});}
    catch {
      if(revision===shortcutSettingsRevision){Object.assign(layout,previous);syncShortcutSettings();}
      document.getElementById('main-settings-status').textContent=tr('Nie udało się zapisać skrótów.','Could not save keyboard shortcuts.');
    }
  });
}
function renderShortcutSettings(section) {
  const hint=document.createElement('p');hint.className='settings-section-description';
  hint.textContent=tr('Kliknij pole i naciśnij literę, cyfrę, F1–F12 lub Esc. Czerwone skróty nie działają, dopóki nie usuniesz kolizji.',
    'Click a field and press a letter, digit, F1–F12 or Esc. Conflicting shortcuts stay inactive until you resolve the conflict.');
  section.append(hint);
  for(const [action,definition] of Object.entries(shortcutDefinitions)) {
    const row=document.createElement('div');row.className='shortcut-setting';row.dataset.shortcutAction=action;
    const label=document.createElement('label'),copy=document.createElement('span'),title=document.createElement('span'),description=document.createElement('small');
    copy.className='settings-field-copy';title.textContent=tr(...definition.title);description.textContent=tr(...definition.description);copy.append(title,description);
    const enabled=document.createElement('input');enabled.type='checkbox';enabled.addEventListener('change',()=>saveShortcutSettings({['shortcut_'+action+'_enabled']:enabled.checked?'on':'off'}));label.append(copy,enabled);
    const key=document.createElement('input');key.type='text';key.readOnly=true;key.dataset.shortcutKey=action;key.className='shortcut-key';
    key.setAttribute('aria-label',tr('Skrót: ','Shortcut: ')+tr(...definition.title));
    key.addEventListener('keydown',event=>{
      if(event.key==='Tab')return;
      event.preventDefault();event.stopPropagation();
      if(event.repeat)return;
      const value=normalizedShortcutKey(event.key);
      if(value && !event.ctrlKey && !event.altKey && !event.metaKey) {
        document.getElementById('main-settings-status').textContent='';saveShortcutSettings({['shortcut_'+action]:value});
      }
    });
    const conflict=document.createElement('p');conflict.className='shortcut-conflict';conflict.id='shortcut-conflict-'+action;conflict.textContent=tr('Ten skrót jest przypisany do kilku funkcji.','This shortcut is assigned to multiple actions.');
    key.setAttribute('aria-describedby',conflict.id);row.append(label,key,conflict);section.append(row);
  }
  const reset=document.createElement('button');reset.type='button';reset.className='settings-standard-action';reset.disabled=!ready;
  reset.textContent=tr('Przywróć domyślne skróty','Restore default shortcuts');
  reset.addEventListener('click',()=>{
    const changes={};for(const [action,{key}] of Object.entries(shortcutDefinitions)){changes['shortcut_'+action]=key;changes['shortcut_'+action+'_enabled']='on';}
    saveShortcutSettings(changes);
  });section.append(reset);syncShortcutSettings();
}

document.addEventListener('keydown',event=>{
  if(event.target?.closest?.('[data-shortcut-key]') || event.defaultPrevented)return;
  const dialogs=[...document.querySelectorAll('dialog[open]')],dialog=dialogs.at(-1);
  if(!dialog)return;
  if(!shortcutMatches(event,'close')) {
    if(event.key==='Escape')event.preventDefault();
    return;
  }
  event.preventDefault();event.stopImmediatePropagation();
  if(dialog.requestClose)dialog.requestClose();
  else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
},{capture:true});
document.addEventListener('atlas-settings-loaded',updateShortcutPresentation);
document.addEventListener('atlas-language-change',updateShortcutPresentation);
