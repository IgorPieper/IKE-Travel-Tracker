"use strict";

function diaryTripPhotos(trip, visits) {
  const photos = new Map();
  for (const row of [trip, ...trip.miejsca.map((key) => visits[key]).filter(Boolean)]) {
    for (const photo of photoRefs(row.zdjecia)) if (!photos.has(photo.id)) photos.set(photo.id, photo);
  }
  return [...photos.values()];
}

(() => {
  const view = byId("diary-view");
  const grid = byId("diary-cards");
  const status = byId("diary-status");
  const selectionStatus = byId("diary-selection-status");
  const newTrip = byId("diary-new-trip");
  const form = byId("diary-trip-form");
  const name = byId("diary-trip-name");
  const start = byId("diary-start");
  const end = byId("diary-end");
  const startUncertain = byId("diary-start-uncertain");
  const endUncertain = byId("diary-end-uncertain");
  bindUncertainDate(start, startUncertain, byId("diary-start-approx"));
  bindUncertainDate(end, endUncertain, byId("diary-end-approx"));
  const notes = byId("diary-notes");
  const save = byId("diary-save");
  const ungroup = byId("diary-ungroup");
  const endpoint = "/api/dziennik";
  let visits = {};
  let trips = [];
  let draft;
  let saving = false;
  let loadNumber = 0;
  const selectedTags = new Set();
  let tagQueue = Promise.resolve(true), tagSaving = false;
  const collapsedYears = new Set();
  let sortDirection='desc';
  setupCollectionSorting(byId('diary-filters'),direction=>{sortDirection=direction;render();});
  const filterLabels = {
    continents: ["Kontynenty", "Continents"], countries: ["Państwa", "Countries"], regions: ["Rejony", "Regions"],
    subregions: ["Podregiony", "Subregions"],
    cities: ["Miasta", "Cities"], villages: ["Wsie", "Villages"],
    pins: ["Pinezki", "Pins"], trips: ["Wycieczki", "Trips"],
    visited: ["Odwiedzone", "Visited"], planned: ["Zaplanowane", "Planned"],
  };
  const filterGroups = new Map();
  for (const [id, pl, en] of [["presets", "Widoki mapy", "Map views"], ["other", "Wycieczki i pinezki", "Trips and pins"],
    ["dates", "Daty", "Dates"], ["status", "Status miejsc", "Place status"], ["tags", "Tagi", "Tags"]]) {
    const group = document.createElement("fieldset");group.className = "gallery-filter-group";
    const legend = document.createElement("legend");legend.dataset.en = en;legend.textContent = tr(pl, en);
    const options = document.createElement("div");options.className = "gallery-tag-options";
    group.append(legend, options);byId("diary-filter-options").append(group);filterGroups.set(id, options);
  }
  const dateFilters = {};
  for (const [key, pl, en] of [["from", "Od", "From"], ["until", "Do", "Until"]]) {
    const label = document.createElement("label");label.className = "diary-date-filter";
    const text = document.createElement("span");text.dataset.en = en;text.textContent = tr(pl, en);
    const input = document.createElement("input");input.type = "date";input.max = "9999-12-31";
    label.append(text, input);filterGroups.get("dates").append(label);dateFilters[key] = input;
    input.addEventListener("input", render);
  }
  const undatedLabel = document.createElement("label");undatedLabel.className = "gallery-tag";
  const undated = document.createElement("input");undated.type = "checkbox";undated.checked = true;
  const undatedText = document.createElement("span");undatedText.dataset.en = "Undated";undatedText.textContent = tr("Bez daty", "Undated");
  undatedLabel.append(undated, undatedText);filterGroups.get("dates").append(undatedLabel);undated.addEventListener("change", render);
  const filterInputs = new Map();
  const filterRevisions = new Map();
  let savedFilters = Object.fromEntries(Object.keys(filterLabels).map((key) => [key, "on"]));
  for (const [key, labels] of Object.entries(filterLabels)) {
    const label = document.createElement("label");
    label.className = "gallery-tag" + (key === "planned" ? " is-planned" : "");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = layout["diary_filter_" + key] !== "off";
    input.disabled = !ready;
    const text = document.createElement("span");
    text.textContent = tr(...labels);
    label.append(input, text);
    filterGroups.get(["pins", "trips"].includes(key) ? "other" : ["visited", "planned"].includes(key) ? "status" : "presets").append(label);
    filterInputs.set(key, { input, text });
    input.addEventListener("change", () => saveFilters({ [key]: input.checked ? "on" : "off" }));
  }

  function syncFilters() {
    for (const [key, { input, text }] of filterInputs) {
      input.checked = layout["diary_filter_" + key] !== "off";
      input.disabled = !ready;
      text.textContent = tr(...filterLabels[key]);
    }
    syncMainSettings();
  }

  function saveFilters(updated) {
    const changes = {};
    for (const [key, value] of Object.entries(updated)) {
      layout["diary_filter_" + key] = value;
      changes["diary_filter_" + key] = value;
      filterRevisions.set(key, (filterRevisions.get(key) || 0) + 1);
    }
    const revisions = Object.fromEntries(Object.keys(updated).map((key) => [key, filterRevisions.get(key)]));
    status.textContent = "";
    syncFilters();
    if (!view.hidden) render();
    layoutQueue = layoutQueue.then(async () => {
      try {
        const response = await request("/api/ustawienia", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ layout: changes }),
        });
        for (const key of Object.keys(updated)) savedFilters[key] = response.layout["diary_filter_" + key];
      } catch {
        for (const key of Object.keys(updated)) {
          if (revisions[key] === filterRevisions.get(key)) layout["diary_filter_" + key] = savedFilters[key];
        }
        const message = tr("Nie udało się zapisać filtrów.", "Could not save filters.");
        status.textContent = message;
        byId("main-settings-status").textContent = message;
        syncFilters();
        if (!view.hidden) render();
      }
    });
  }

  function visitType(visit) {
    if (visit.kategoria === "rejon" && visit.diary_type === "subregions") return "subregions";
    if (visit.kategoria === "miasto") return visit.diary_type === "villages" || visit.id.startsWith("simc:") ? "villages" : "cities";
    return { kontynent: "continents", panstwo: "countries", rejon: "regions", pinezka: "pins", wycieczka: "trips" }[visit.kategoria];
  }

  function visitVisible(visit) {
    if (layout["diary_filter_" + visitType(visit)] === "off") return false;
    if (visit.kategoria === "wycieczka") return true;
    return layout["diary_filter_" + (visit.tryb === "plan" ? "planned" : "visited")] !== "off" && matchesDates(visit)
      && (!selectedTags.size || (visit.tags || []).some(tag=>selectedTags.has(tag.id)));
  }

  function matchesDates(row) {
    const day = cardDate(row);
    if (!day) return undated.checked;
    return (!dateFilters.from.value || day >= dateFilters.from.value) && (!dateFilters.until.value || day <= dateFilters.until.value);
  }

  function tripVisible(trip) {
    if (!visitVisible(trip) || !matchesDates(trip)) return false;
    const members = trip.miejsca.map((key) => visits[key]).filter(Boolean);
    return (selectedTags.size && (trip.tags || []).some(tag=>selectedTags.has(tag.id))) || (!members.length && !selectedTags.size) || members.some(visitVisible);
  }

  function countryName(visit) {
    if (visit.kategoria === "panstwo") return placeName(visit);
    const country = places.panstwo.find((place) => place.id === visit.panstwo_id && visit.panstwo_id);
    if (country) return displayPlaceName(country);
    const code = visit.country_code;
    if(code === "RU")return tr("rosja","russia");
    if (code && /^[A-Z]{2}$/.test(code)) return new Intl.DisplayNames([document.documentElement.lang], { type: "region" }).of(code);
    return "";
  }

  function appendCountry(parent, visit) {
    const country = countryName(visit);
    if (country) appendText(parent, "small", country, "diary-country");
  }

  function appendText(parent, tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
  }

  function dayLabel(day) {
    return formatTravelDate(day);
  }

  function tripDateLabel(trip) {
    const first = trip.data;
    const last = trip.data_konca;
    if (first && last && dateIsUncertain(trip) && dateIsUncertain({ data_niepewna: trip.data_konca_niepewna })) return tr("Bez daty", "Undated");
    const firstLabel = uncertaintyPrefix(first ? dayLabel(first) : "", trip);
    const lastLabel = uncertaintyPrefix(last ? dayLabel(last) : "", { data_niepewna: trip.data_konca_niepewna });
    if (first && last) return firstLabel === lastLabel ? firstLabel : firstLabel + " – " + lastLabel;
    if (first) return firstLabel;
    if (last) return tr("Do ", "Until ") + lastLabel;
    return tr("Bez daty", "Undated");
  }

  function placeName(visit) {
    const country = visit.kategoria === "panstwo" && places.panstwo.find((place) => place.id === visit.id);
    if(!country&&visit.kategoria==='panstwo'&&visit.country_code)return tr(visit.nazwa,englishRegion(visit.country_code)||visit.nazwa);
    return country ? displayPlaceName(country) : visit.nazwa;
  }

  function cardDate(row) {
    return row.data || (row.kategoria === "wycieczka" ? row.data_konca : "") || "";
  }

  function descendingDates(a, b) {
    const first=cardDate(a),last=cardDate(b);
    return !first ? (last ? 1 : 0) : !last ? -1 : (sortDirection==='asc' ? first.localeCompare(last) : last.localeCompare(first));
  }

  function dateDrivenSelection() {
    return draft && (draft.startEdited || draft.endEdited);
  }

  function orderCards(entries) {
    if (!dateDrivenSelection() || (!start.value && !end.value)) {
      return entries.sort((a, b) => descendingDates(a[1], b[1]));
    }
    const first = start.value ? Date.parse(start.value) : -Infinity;
    const enteredEnd = end.value ? Date.parse(end.value) : Infinity;
    const last = enteredEnd < first ? Infinity : enteredEnd;
    const hasRange = Number.isFinite(first) && Number.isFinite(last);
    const boundary = Number.isFinite(first) ? first : last;
    return entries.map((entry) => {
      const day = Date.parse(entry[1].data);
      if (!Number.isFinite(day)) return { entry, rank: 2, distance: 0, day: 0 };
      const inside = day >= first && day <= last;
      const distance = hasRange ? Math.max(first - day, day - last, 0) : Math.abs(day - boundary);
      return { entry, rank: inside ? 0 : 1, distance, day };
    }).sort((a, b) => a.rank - b.rank || a.distance - b.distance ||
      (hasRange && a.rank === 0 ? a.day - b.day : b.day - a.day)).map(({ entry }) => entry);
  }

  function claimedVisits(exceptId) {
    return new Set(trips.filter((trip) => trip.id !== exceptId).flatMap((trip) => trip.miejsca));
  }

  function memberAttractions(members, own = []) {
    const seen = new Set(own.map((name) => name.toLowerCase()));
    return [...members].flatMap((key) => readAttractionNames(visits[key]?.atrakcje)).filter((name) => {
      const key = name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function fillAttractionChips(list, names) {
    list.replaceChildren();
    for (const name of names) {
      const chip = appendText(list, "li", "");
      appendText(chip, "span", name);
    }
    list.hidden = !names.length;
  }

  function syncAutomaticTripTags() {
    if (draft.existing) return;
    const date = parseTravelDate(start.value);
    let rules;
    try { rules = JSON.parse(layout.smart_tag_rules || "[]"); } catch { return; }
    const tags = draft.tags.filter((tag) => !draft.automaticTagIds.has(tag.id));
    const catalog = tagCatalog();
    const added = new Set();
    if (date) {
      for (const rule of rules) {
        if (!(rule.when === "before" ? date < rule.date : date > rule.date)) continue;
        const key = rule.tag.name.toLowerCase();
        if (draft.dismissedAutomaticTags.has(key) || tags.some((tag) => tag.name.toLowerCase() === key) || tags.length >= 50) continue;
        const tag = catalog.find((item) => item.name.toLowerCase() === key) || rule.tag;
        tags.push(tag);
        added.add(tag.id);
      }
    }
    if (tags.length === draft.tags.length && tags.every((tag, index) => tag.id === draft.tags[index].id)) return;
    draft.tags = tags;
    draft.automaticTagIds = added;
    draft.redrawTags();
  }

  function updateSelection() {
    if (!draft) return;
    const count = draft.members.size;
    selectionStatus.textContent = tr(`Wybrane wizyty · ${count}`, `Selected visits · ${count}`)
      + (!draft.existing && count < 1 ? tr(" · wybierz co najmniej jedną wizytę", " · choose at least one visit") : "");
    save.disabled = saving || (!draft.existing && count < 1);
    const inherited=byId('diary-inherited-tags');
    if(inherited){inherited.replaceChildren();const tags=new Map([...draft.members].flatMap(key=>visits[key]?.tags||[]).map(tag=>[tag.id,tag]));
      if(tags.size){appendText(inherited,'small',tr('Tagi miejsc','Place tags'));for(const tag of tags.values()){const chip=appendText(inherited,'span',tag.name,'gallery-tag');if(tag.color)chip.style.borderColor=tag.color;}}
    }
    const inheritedAttractions = byId("diary-inherited-attractions");
    if (inheritedAttractions) fillAttractionChips(inheritedAttractions, memberAttractions(draft.members, draft.attractions));
    if (draft.existing) return;
    const dates = [...draft.members].map((key) => visits[key]?.data).filter(Boolean).sort();
    if (!draft.startEdited) start.value = dates[0] || "";
    if (!draft.endEdited) end.value = "";
    start.syncUncertainty(); end.syncUncertainty();
    if (draft.automaticTagIds) syncAutomaticTripTags();
  }

  function diaryCardSummary(header, title, countries, date, photo) {
    header.className = "diary-card-summary";
    const copy = appendText(header, "div", "", "diary-card-content");
    const heading = appendText(copy, "h3", title);
    heading.title = title;
    if (countries) appendText(copy, "p", countries, "diary-country");
    appendText(copy, "p", date, "diary-date");
    if (photo) photoGallery(header, [{ ...photo, caption: "" }]);
  }

  function visitCard(key, visit) {
    const card = document.createElement("article");
    card.className = "diary-card" + (visit.tryb === "plan" ? " is-planned" : "");
    if (draft) {
      const label = document.createElement("label");
      label.className = "diary-select-visit";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.dataset.diaryVisit = key;
      checkbox.checked = draft.members.has(key);
      checkbox.disabled = saving;
      label.append(checkbox);
      appendText(label, "span", placeName(visit));
      card.append(label);
      card.classList.toggle("is-selected", checkbox.checked);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) draft.members.add(key);
        else draft.members.delete(key);
        card.classList.toggle("is-selected", checkbox.checked);
        if (dateDrivenSelection()) render();
        else updateSelection();
      });
      appendCountry(card, visit);
      appendText(card, "p", tripDateLabel(visit), "diary-date");
      return card;
    }
    const header = document.createElement("div");
    diaryCardSummary(header, placeName(visit), visit.kategoria === "panstwo" ? "" : countryName(visit), tripDateLabel(visit), photoRefs(visit.zdjecia)[0]);
    card.append(header);
    const border = (visit.tags || []).find(tag => tag.color);
    if (border) card.style.borderColor = border.color;
    addVisitActions(card, key, visit);
    return card;
  }

  function tagCatalog() {
    const tags=new Map();for(const visit of [...Object.values(visits),...trips,...(draft?[{tags:draft.tags}]:[])]) for(const tag of visit.tags || []) tags.set(tag.id,tag);
    return [...tags.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  function renderTagFilters() {
    const options=filterGroups.get('tags'), catalog=tagCatalog(), available=new Set(catalog.map(tag=>tag.id));
    const focused=options.contains(document.activeElement) ? document.activeElement.dataset.tag : null;
    for(const id of selectedTags)if(!available.has(id))selectedTags.delete(id);
    options.replaceChildren();
    if(!catalog.length) appendText(options,'small',tr('Dodaj tagi, edytując wpis w dzienniku.','Add tags by editing a journal entry.'));
    for(const tag of catalog) {
      const label=document.createElement('label');label.className='gallery-tag';if(tag.color)label.style.borderColor=tag.color;
      const input=document.createElement('input');input.type='checkbox';input.dataset.tag=tag.id;input.checked=selectedTags.has(tag.id);
      label.append(input);appendText(label,'span',tag.name);options.append(label);
      input.addEventListener('change',()=> {input.checked?selectedTags.add(tag.id):selectedTags.delete(tag.id);render();});
      if(tag.id===focused)input.focus({preventScroll:true});
    }
  }
  function createTagEditor(visitKey, draftOwner=null) {
    const currentTags=()=> draftOwner ? draftOwner.tags : visits[visitKey]?.tags || trips.find(trip=>"wycieczka:"+trip.id===visitKey)?.tags || [];
    const section=document.createElement('section');section.className='diary-tag-editor';
    appendText(section,'h3',tr('Tagi','Tags'));
    const fields=document.createElement('fieldset'), list=document.createElement('div');list.className='diary-tag-list';
    const form=document.createElement(draftOwner?'div':'form');form.className='diary-tag-form';
    const label=document.createElement('label');appendText(label,'span',tr('Nazwa tagu','Tag name'));
    const input=document.createElement('input');input.type='text';input.maxLength=60;input.required=!draftOwner;label.append(input);
    const suggestions=document.createElement('datalist');suggestions.id='diary-tag-suggestions';input.setAttribute('list',suggestions.id);
    for(const tag of tagCatalog()) {const option=document.createElement('option');option.value=tag.name;suggestions.append(option);}
    const colorLabel=document.createElement('div');colorLabel.className='diary-tag-colour';
    const toggleLabel=document.createElement('label');toggleLabel.className='diary-tag-colour-toggle';colorLabel.append(toggleLabel);
    const useColor=document.createElement('input');useColor.type='checkbox';toggleLabel.append(useColor);appendText(toggleLabel,'span',tr('Kolor ramki','Border colour'));
    const color=document.createElement('input');color.type='color';color.value='#7043b3';color.disabled=true;color.hidden=true;color.setAttribute('aria-label',tr('Kolor tagu','Tag colour'));colorLabel.append(color);
    useColor.addEventListener('change',()=> {color.disabled=!useColor.checked;color.hidden=!useColor.checked;});
    const submit=appendText(form,'button',tr('Dodaj tag','Add tag'));submit.type=draftOwner?'button':'submit';
    const cancel=appendText(form,'button',tr('Anuluj edycję tagu','Cancel tag edit'));cancel.type='button';cancel.hidden=true;
    form.prepend(label,suggestions,colorLabel);
    const message=document.createElement('p');message.setAttribute('role','status');
    fields.append(list,form,message);section.append(fields);
    let editId=null;
    function resetForm(){editId=null;input.value='';useColor.checked=false;color.disabled=true;color.hidden=true;submit.textContent=tr('Dodaj tag','Add tag');cancel.hidden=true;}
    cancel.addEventListener('click',resetForm);
    input.addEventListener('change',()=> {
      if(editId)return;const tag=tagCatalog().find(tag=>tag.name.toLocaleLowerCase()===input.value.trim().toLocaleLowerCase());
      if(tag){useColor.checked=Boolean(tag.color);color.value=tag.color || '#7043b3';color.disabled=!useColor.checked;color.hidden=!useColor.checked;}
    });
    function draw(){
      list.replaceChildren();const tags=currentTags();
      if(!tags.length)appendText(list,'p',tr('Spróbuj oznaczyć członka rodziny.','Try tagging a family member.'),'settings-section-description');
      tags.forEach((tag,index)=> {
        const row=document.createElement('div');row.className='diary-tag-row';
        const chip=appendText(row,'span',tag.name,'gallery-tag');if(tag.color)chip.style.borderColor=tag.color;
        function button(text,title,operation,disabled=false){const button=appendText(row,'button',text);button.type='button';button.title=title;button.setAttribute('aria-label',title+' · '+tag.name);button.disabled=disabled;button.addEventListener('click',operation);}
        button('↑',tr('Przesuń wyżej','Move up'),()=> {const next=[...tags];[next[index-1],next[index]]=[next[index],next[index-1]];persist(next);},index===0);
        button('↓',tr('Przesuń niżej','Move down'),()=> {const next=[...tags];[next[index+1],next[index]]=[next[index],next[index+1]];persist(next);},index===tags.length-1);
        button(tr('Edytuj','Edit'),tr('Edytuj tag','Edit tag'),()=> {editId=tag.id;input.value=tag.name;useColor.checked=Boolean(tag.color);color.value=tag.color || '#7043b3';color.disabled=!useColor.checked;color.hidden=!useColor.checked;submit.textContent=tr('Zapisz tag','Save tag');cancel.hidden=false;input.focus();});
        button('×',tr('Usuń tag','Remove tag'),()=>persist(tags.filter(value=>value.id!==tag.id)));
        list.append(row);
      });
    }
    function persist(tags){
      if(draftOwner){
        for(const tag of draftOwner.tags){
          if(draftOwner.automaticTagIds.has(tag.id) && !tags.some((item)=>item.id===tag.id))
            draftOwner.dismissedAutomaticTags.add(tag.name.toLowerCase());
        }
        draftOwner.tags=tags;draw();resetForm();render();return;
      }
      if(tagSaving)return;tagSaving=true;fields.disabled=true;message.textContent='';
      tagQueue=(async()=> {
        try {
          const data=await request('/api/dziennik-tagi',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({visit:visitKey,tags})});
          ++loadNumber;setData(data);draw();resetForm();visitUpdates?.postMessage('journal');return true;
        } catch {message.textContent=tr('Nie udało się zapisać tagów. Sprawdź, czy nazwy się nie powtarzają.','Could not save tags. Check for duplicate names.');return false;}
        finally {tagSaving=false;fields.disabled=false;}
      })();
    }
    form.addEventListener(draftOwner?'click':'submit',event=> {
      if(draftOwner && event.target!==submit)return;
      event.preventDefault();const name=input.value.trim();if(!name)return;
      const tags=[...currentTags()], existing=tagCatalog().find(tag=>tag.name.toLocaleLowerCase()===name.toLocaleLowerCase());
      const tag={id:editId || existing?.id || crypto.randomUUID(),name,color:useColor.checked?color.value:''};
      if(editId){tags[tags.findIndex(value=>value.id===editId)]=tag;}
      else if(tags.some(value=>value.id===tag.id)){message.textContent=tr('Ten tag jest już dodany.','This tag is already added.');return;}
      else if(tags.length<50)tags.push(tag);else {message.textContent=tr('Maksymalnie 50 tagów.','Up to 50 tags.');return;}
      persist(tags);
    });
    if(draftOwner)input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();submit.click();}});
    if(draftOwner)draftOwner.redrawTags=draw;
    draw();return section;
  }

  const editorDialog = byId("diary-place-editor");
  let mountedEditor;
  function restoreEditor() {
    if (!mountedEditor) return;
    if (tagSaving) { tagQueue.then(restoreEditor);return; }
    mountedEditor.tagPanel?.remove();
    const { panel, anchor, observer, statusObserver, key: visitKey } = mountedEditor;
    mountedEditor = undefined;
    observer.disconnect();statusObserver.disconnect();
    anchor.replaceWith(panel);
    if (editorDialog.open) editorDialog.close();
    if (!view.hidden) [...grid.querySelectorAll("[data-edit-diary-visit]")]
      .find((button) => button.dataset.editDiaryVisit === visitKey)?.focus({preventScroll:true});
  }
  async function closeVisitEditor() {
    await tagQueue;
    if (await closePlaceDetails() && await closePinEditor()) restoreEditor();
  }
  byId("diary-close-place-editor").addEventListener("click", closeVisitEditor);
  editorDialog.addEventListener("cancel", (event) => {event.preventDefault();closeVisitEditor();});
  editorDialog.addEventListener("click", (event) => {
    if (event.target !== editorDialog) return;
    const box = editorDialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeVisitEditor();
  });
  function diaryPlace(visit) {
    const known = visit.kategoria === "panstwo" ? places.panstwo.find(p => p.id === visit.id)
      : visit.kategoria === "kontynent" ? continentsById.get(visit.id)
      : visit.kategoria === "rejon" ? adminRegions.get(visit.id)
      : capitalOutlines.get(visit.id) || capitalRecords.get(visit.id) || majorCities.get(visit.id);
    const position = visit.lon !== "" && visit.lat !== "" && visit.lon != null && visit.lat != null
      ? [Number(visit.lon),Number(visit.lat)] : null;
    return {...known, id:visit.id, category:visit.kategoria, name:known?.name || visit.nazwa,
      country:known?.country || visit.country_code,
      getPosition:position && position.every(Number.isFinite) ? () => position : known?.getPosition};
  }
  function diaryPin(visit) {
    return pinMarkers.find(({pin}) => pin.id === visit.id)?.pin || {...visit,
      position:[Number(visit.lon),Number(visit.lat)],
      kolejne_wizyty:Array.isArray(visit.kolejne_wizyty) ? visit.kolejne_wizyty : JSON.parse(visit.kolejne_wizyty || "[]")};
  }
  async function openVisitEditor(visitKey, visit) {
    if (saving || draft || mountedEditor) return;
    if (!await closePlaceDetails() || !await closePinEditor()) return;
    const isPin = visit.kategoria === "pinezka";
    const panel = byId(isPin ? "pin-details" : "place-details");
    const anchor = document.createComment("Journal editor origin");
    panel.before(anchor);byId("diary-place-editor-body").append(panel);
    try {
      if (isPin) await openPinEditor(diaryPin(visit),true);
      else await openPlace(diaryPlace(visit),{fromJournal:true});
      if (panel.hidden) {anchor.replaceWith(panel);return;}
      const observer = new MutationObserver(() => {if (panel.hidden) restoreEditor();});
      observer.observe(panel,{attributes:true,attributeFilter:["hidden"]});
      const message = byId("diary-place-editor-status");message.textContent = "";
      const statusObserver = new MutationObserver(() => {message.textContent = byId("status").textContent;});
      statusObserver.observe(byId("status"),{childList:true,characterData:true,subtree:true});
      mountedEditor = {panel,anchor,observer,statusObserver,key:visitKey};
      mountedEditor.tagPanel = createTagEditor(visitKey);
      byId('diary-place-editor-status').before(mountedEditor.tagPanel);
      editorDialog.setAttribute("aria-labelledby",isPin ? "pin-details-title" : "place-details-title");
      editorDialog.showModal();
      const repeatId = visitKey.includes(":visit:") ? visitKey.split(":visit:").at(-1) : null;
      const input = repeatId ? [...panel.querySelectorAll("[data-visit-id]")].find(el => el.dataset.visitId === repeatId)
        : byId(isPin ? "pin-date" : "place-date");
      const disclosure = input?.closest("details.repeat-visit");
      if (disclosure) disclosure.open = true;
      input?.focus();
      input?.closest(".place-return-visit")?.classList.add("diary-current-visit");
    } catch {
      if (mountedEditor) restoreEditor();else anchor.replaceWith(panel);
      status.textContent = tr("Nie udało się otworzyć miejsca.", "Could not open the place.");
    }
  }
  async function removeVisit(visit, visitKey = "") {
    if (saving) return;
    const repeatId = visitKey.split(":visit:")[1];
    saving = true;let success = false;
    try {
      if (!await closePlaceDetails() || !await closePinEditor()) return;
      const isPin = visit.kategoria === "pinezka";
      const row = isPin ? diaryPin(visit) : savedPlaces.get(visit.kategoria + ":" + visit.id);
      const additional = Array.isArray(row?.kolejne_wizyty) ? row.kolejne_wizyty : JSON.parse(row?.kolejne_wizyty || "[]");
      const remaining = additional.filter(visit => visit.id !== repeatId);
      if (repeatId && remaining.length === additional.length) { success = true; return; }
      const count = 1 + additional.length;
      if (!repeatId && count > 1 && !window.confirm(tr(
        `${placeName(visit)} — liczba zapisanych wizyt: ${count}. Czy usunąć je wszystkie?`,
        `${placeName(visit)} has ${count} saved visits. Delete them all?`))) return;
      if (isPin) {
        const change = repeatId ? { nazwa: row.nazwa, opis_dlugi: row.opis_dlugi, kolor: row.kolor, kolejne_wizyty: remaining } : { usun: true };
        success = await saveCustomPin(change, { pin: row });
      }
      else {
        const change = repeatId ? { odwiedzone: true, planowane: row.tryb === "plan", kolejne_wizyty: remaining } : { odwiedzone: false };
        const pending = visitQueue.then(() => saveVisit(diaryPlace(visit), change));
        visitQueue = pending.catch(() => false);success = await pending;
      }
      if (!success) throw new Error();
    } catch {
      status.textContent = repeatId ? tr("Nie udało się usunąć wizyty.", "Could not remove the visit.")
        : tr("Nie udało się usunąć miejsca.", "Could not remove the place.");
    }
    finally {saving = false;if (success) await load();}
  }
  function addVisitActions(card, visitKey, visit) {
    const open = document.createElement("button");open.type = "button";open.className = "diary-open-place";
    open.dataset.editDiaryVisit = visitKey;
    open.setAttribute("aria-label",tr("Edytuj miejsce: ","Edit place: ")+placeName(visit));
    open.addEventListener("click",(event) => {event.stopPropagation();openVisitEditor(visitKey,visit);});
    const remove = document.createElement("button");remove.type = "button";remove.className = "gallery-delete diary-delete";
    remove.textContent = "×";
    remove.title = visitKey.includes(":visit:") ? tr("Usuń wizytę", "Remove visit") : tr("Usuń miejsce", "Remove place");
    remove.setAttribute("aria-label", remove.title + " · " + placeName(visit));
    remove.disabled = saving;
    remove.addEventListener("click",(event) => {event.stopPropagation();removeVisit(visit, visitKey);});
    card.classList.add("is-editable");card.append(open,remove);
  }

  function tripCard(trip) {
    const card = document.createElement("article");
    card.className = "diary-card is-trip";
    const title = trip.nazwa || tr("Wycieczka", "Trip");
    const photos = diaryTripPhotos(trip, visits);
    const countries = [...new Set(trip.miejsca.map(key => visits[key]).filter(Boolean).map(countryName).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, document.documentElement.lang));
    const disclosure = appendText(card, "details", "", "diary-trip-disclosure");
    const summary = document.createElement("summary");
    diaryCardSummary(summary, title, countries.join(", "), tripDateLabel(trip), photos[0]);
    disclosure.append(summary);
    const details = appendText(disclosure, "div", "", "diary-trip-details");
    const actions = appendText(card, "div", "", "diary-trip-actions");
    const edit = appendText(actions, "button", tr("Edytuj", "Edit"), "diary-trip-edit");
    edit.type = "button";
    edit.setAttribute("aria-label", tr("Edytuj wycieczkę", "Edit trip") + " · " + title);
    edit.addEventListener("click", () => openForm(trip));
    const removeTrip = appendText(actions, "button", "×", "gallery-delete diary-delete");
    removeTrip.type = "button";
    removeTrip.disabled = saving;
    removeTrip.title = tr("Usuń wycieczkę", "Remove trip");
    removeTrip.setAttribute("aria-label", removeTrip.title + " · " + title);
    removeTrip.addEventListener("click", () => commit({ usun: true }, trip.id));
    const ownTags = trip.tags || [];
    if (ownTags.length) {
      const chips = appendText(details, "div", "", "gallery-tag-options diary-entry-tags");
      for (const tag of ownTags) {
        const chip = appendText(chips, "span", tag.name, "gallery-tag");
        if (tag.color) chip.style.borderColor = tag.color;
      }
    }
    const ownMatch=selectedTags.size && ownTags.some(tag=>selectedTags.has(tag.id));
    const members = trip.miejsca.map((key) => visits[key]).filter((visit) => visit && (ownMatch ? visitVisible({...visit,tags:ownTags}) : visitVisible(visit))).sort(descendingDates);
    if (members.length) {
      const list = document.createElement("ul");
      list.className = "diary-members diary-trip-places";
      for (const visit of members) {
        const visitKey = trip.miejsca.find(key => visits[key] === visit);
        const item = document.createElement('li');item.className='diary-trip-row'+(visit.tryb==='plan'?' is-planned':'');
        const open=appendText(item,'button',placeName(visit),'diary-trip-place');open.type='button';open.dataset.editDiaryVisit=visitKey;
        open.addEventListener('click',()=>openVisitEditor(visitKey,visit));
        const date=appendText(open,'time',tripDateLabel(visit));if(visit.data)date.dateTime=visit.data;
        const remove=appendText(item,'button','×','diary-trip-remove');remove.type='button';remove.disabled=saving;
        remove.title=visitKey.includes(":visit:") ? tr("Usuń wizytę", "Remove visit") : tr("Usuń miejsce", "Remove place");
        remove.setAttribute('aria-label',remove.title+' · '+placeName(visit));
        remove.addEventListener('click',()=>removeVisit(visit, visitKey));list.append(item);
      }
      details.append(list);
    } else appendText(details, "p", tr("Brak zapisanych wizyt w tej wycieczce.", "No saved visits in this trip."), "diary-date");
    if (trip.notatka) appendText(details, "p", trip.notatka, "diary-note");
    if(trip.nocleg)appendText(details,'p',tr('Nocleg: ','Accommodation: ')+trip.nocleg,'diary-note');
    const ownAttractions = readAttractionNames(trip.atrakcje);
    const attractions = [...ownAttractions, ...memberAttractions(trip.miejsca, ownAttractions)];
    if (attractions.length) fillAttractionChips(appendText(details, "ul", "", "attraction-chips diary-trip-attractions"), attractions);
    if (photos.length > 1) {
      const more = appendText(details, "button", tr("Zobacz więcej zdjęć", "View more photos"), "diary-view-more");
      more.type = "button";
      more.setAttribute("aria-label", tr("Zobacz zdjęcia wycieczki: ", "View trip photos: ") + title);
      more.addEventListener("click", () => document.dispatchEvent(new CustomEvent("atlas-open-gallery", { detail: { tripId: trip.id } })));
    }
    return card;
  }

  function render() {
    renderTagFilters();
    const focusedVisit = grid.contains(document.activeElement) && document.activeElement.dataset.diaryVisit;
    for (const section of grid.querySelectorAll("details[data-diary-year]")) {
      const year = section.dataset.diaryYear;
      if (section.open) collapsedYears.delete(year);
      else collapsedYears.add(year);
    }
    const claimed = claimedVisits(draft?.id);
    const available = Object.entries(visits).filter(([key, visit]) => !claimed.has(key) && visitVisible(visit));
    newTrip.hidden = Boolean(draft);
    newTrip.disabled = available.length < 1;
    updateSelection();
    const ordered = orderCards([...available, ...(draft ? [] : trips.filter(tripVisible).map((trip) => [trip.id, trip]))]);
    grid.replaceChildren();
    if (draft && ordered.length) {
      const cards = appendText(grid, "div", "", "diary-card-grid");
      for (const [key, row] of ordered) cards.append(visitCard(key, row));
    } else if (ordered.length) {
      const byYear = new Map();
      for (const [key, row] of ordered) {
        const year = cardDate(row).slice(0, 4);
        if (!byYear.has(year)) {
          const section = document.createElement("details");
          section.className = "diary-year";
          section.dataset.diaryYear = year;
          section.open = !collapsedYears.has(year);
          appendText(section, "summary", year || tr("Bez daty", "Undated"));
          byYear.set(year, appendText(section, "div", "", "diary-card-grid"));
          grid.append(section);
        }
        byYear.get(year).append(row.kategoria === "wycieczka" ? tripCard(row) : visitCard(key, row));
      }
    } else {
      appendText(grid, "p", draft ? tr("Brak wizyt do dodania.", "No visits to add.")
        : Object.keys(visits).length || trips.length ? tr("Brak wpisów dla wybranych filtrów.", "No entries match the selected filters.")
          : tr("Oznacz miejsca jako odwiedzone lub zaplanowane, aby zapełnić dziennik.", "Mark places as visited or planned to start your journal."));
    }
    if (focusedVisit) [...grid.querySelectorAll("[data-diary-visit]")]
      .find((checkbox) => checkbox.dataset.diaryVisit === focusedVisit)?.focus({ preventScroll: true });
  }

  function setData(data) {
    visits = data.visits;
    trips = data.trips;
    if (draft) {
      const claimed = claimedVisits(draft.id);
      draft.members = new Set([...draft.members].filter((key) => Object.hasOwn(visits, key) && !claimed.has(key)));
    }
    render();
  }

  async function load() {
    if (view.hidden || saving) return;
    const sequence = ++loadNumber;
    try {
      const data = await request(endpoint);
      if (sequence !== loadNumber) return;
      status.textContent = "";
      setData(data);
    } catch {
      if (sequence === loadNumber) status.textContent = tr("Nie udało się wczytać dziennika.", "Could not load the journal.");
    }
  }

  function openForm(trip) {
    draft = {
      id: trip?.id || crypto.randomUUID(), existing: Boolean(trip), members: new Set(trip?.miejsca),
      startEdited: Boolean(trip), endEdited: Boolean(trip), tags:structuredClone(trip?.own_tags || trip?.tags || []),
      automaticTagIds: new Set(), dismissedAutomaticTags: new Set(),
    };
    photoPicker(byId("trip-photos"), draft, trip?.zdjecia, true);
    byId("diary-form-title").textContent = trip ? tr("Edytuj wycieczkę", "Edit trip") : tr("Nowa wycieczka", "New trip");
    name.value = trip?.nazwa || "";
    start.value = trip?.data || "";
    end.value = trip?.data_konca || "";
    startUncertain.checked = dateIsUncertain(trip);
    endUncertain.checked = dateIsUncertain({ data_niepewna: trip?.data_konca_niepewna });
    start.syncUncertainty(); end.syncUncertainty();
    end.setCustomValidity("");
    notes.value = trip?.notatka || "";
    byId('diary-lodging').value=trip?.nocleg || '';
    const tripAttractions = byId("diary-attractions");
    const refreshInherited = () => fillAttractionChips(inheritedAttractions, memberAttractions(draft.members, draft.attractions));
    mountAttractions(tripAttractions, draft, trip?.atrakcje, refreshInherited);
    const inheritedAttractions = appendText(tripAttractions, "ul", "", "attraction-chips");
    inheritedAttractions.id = "diary-inherited-attractions";
    inheritedAttractions.setAttribute("aria-label", tr("Atrakcje z wizyt", "Attractions from visits"));
    byId('diary-trip-tags')?.remove();
    const tripTags=createTagEditor('wycieczka:'+draft.id,draft);tripTags.id='diary-trip-tags';
    byId('diary-trip-fields').insertBefore(tripTags,form.querySelector('.diary-form-actions'));
    byId('diary-inherited-tags')?.remove();const inherited=document.createElement('div');inherited.id='diary-inherited-tags';inherited.className='gallery-tag-options diary-entry-tags';tripTags.append(inherited);
    form.hidden = false;
    selectionStatus.hidden = false;
    ungroup.hidden = !trip;
    status.textContent = "";
    render();
    name.focus();
  }

  function closeForm() {
    byId("diary-trip-tags")?.remove();
    draft = undefined;
    form.hidden = true;
    selectionStatus.hidden = true;
    render();
  }

  async function commit(change, id = draft?.id) {
    if (!id || saving) return;
    saving = true;
    ++loadNumber;
    byId("diary-trip-fields").disabled = true;
    if(byId("diary-trip-tags"))byId("diary-trip-tags").querySelector("fieldset").disabled=true;
    status.textContent = "";
    render();
    try {
      const response = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...change }),
      });
      if (response.status === 409) {
        setData(await request(endpoint));
        status.textContent = tr("Lista wizyt się zmieniła. Sprawdź wybór i zapisz ponownie.",
          "The list of visits changed. Check your selection and save again.");
        return;
      }
      if (!response.ok) throw new Error(response.statusText);
      const data = await response.json();
      if (draft) closeForm();
      setData(data);
      visitUpdates?.postMessage("journal");
      document.dispatchEvent(new Event("atlas-journal-change"));
    } catch {
      status.textContent = tr("Nie udało się zapisać wycieczki.", "Could not save the trip.");
    } finally {
      saving = false;
      byId("diary-trip-fields").disabled = false;
      if(byId("diary-trip-tags"))byId("diary-trip-tags").querySelector("fieldset").disabled=false;
      render();
    }
  }

  newTrip.addEventListener("click", () => openForm());
  document.addEventListener("atlas-settings-loaded", ({ detail: settings }) => {
    savedFilters = Object.fromEntries(Object.keys(filterLabels).map((key) => [key, settings.layout["diary_filter_" + key] || "on"]));
    syncFilters();
  });
  document.addEventListener("atlas-language-change", () => {
    syncFilters();
    if (!view.hidden) render();
  });
  byId("diary-cancel").addEventListener("click", closeForm);
  ungroup.addEventListener("click", () => commit({ usun: true }));
  for (const [field, flag] of [[start, "startEdited"], [end, "endEdited"]]) {
    field.addEventListener("input", () => {
      if (!draft) return;
      draft[flag] = true;
      end.setCustomValidity("");
      render();
    });
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!draft) return;
    const owner = draft;
    await owner.photoUpload;
    if (draft !== owner) return;
    if (start.value && end.value && end.value < start.value) {
      end.setCustomValidity(tr("Data końca nie może być wcześniejsza od początku.", "The end date must be on or after the start date."));
      end.reportValidity();
      return;
    }
    commit({
      nazwa: name.value, data: start.value, data_konca: end.value,
      data_niepewna: startUncertain.checked, data_konca_niepewna: endUncertain.checked,
      notatka: notes.value, nocleg:byId('diary-lodging').value, miejsca: [...draft.members], zdjecia: draft.photos, tags:draft.tags, atrakcje: draft.attractions,
    });
  });
  document.querySelector('[data-section="diary-view"]').addEventListener("click", load);
  document.addEventListener("atlas-visits-change", load);
  document.addEventListener("atlas-pins-change", load);
  document.addEventListener("atlas-journal-change", load);
  document.addEventListener('atlas-date-format-change',()=>{if(!view.hidden)render();});
  visitUpdates?.addEventListener("message", (event) => { if (event.data === "journal" || event.data === "photos") load(); });
})();
