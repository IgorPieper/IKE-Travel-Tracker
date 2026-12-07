"use strict";

let accessibilityAnnouncementTimer;
function announceAccessibility(message) {
  const status=document.getElementById('a11y-announcement');
  if (!status) return;
  clearTimeout(accessibilityAnnouncementTimer);
  status.textContent='';
  accessibilityAnnouncementTimer=setTimeout(()=>{status.textContent=message;},50);
}

(() => {
  const skip=document.querySelector('.skip-link');
  for (const main of document.querySelectorAll('main')) main.tabIndex=-1;
  skip.addEventListener('click',event=>{
    const main=document.querySelector(skip.getAttribute('href'));
    if (main) {event.preventDefault();main.focus();}
  });
  document.addEventListener('atlas-section-change',event=>{
    const main=document.getElementById(event.detail.id);
    if (!main) return;
    skip.href='#'+main.id;
    requestAnimationFrame(()=>{
      if (main.hidden || document.querySelector('dialog[open]')) return;
      const heading=main.querySelector('h2') || main;
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
    });
  });

  function describeMaps(root) {
    const canvases=[...(root.matches?.('.maplibregl-canvas')?[root]:[]),...(root.querySelectorAll?.('.maplibregl-canvas') || [])];
    for (const canvas of canvases) {
      if (canvas.closest('#city-map')) canvas.setAttribute('aria-describedby','map-keyboard-help');
    }
  }
  describeMaps(document);
  new MutationObserver(records=>{
    for (const record of records) for (const node of record.addedNodes) if (node.nodeType===1) describeMaps(node);
  }).observe(document.body,{childList:true,subtree:true});

  document.addEventListener('keydown',event=>{
    if (event.key!=='Tab') return;
    const dialog=event.target.closest?.('dialog[open]');
    if (!dialog) return;
    const controls=[...dialog.querySelectorAll('button,input,select,textarea,a[href],summary,[tabindex]')]
      .filter(node=>node.tabIndex>=0 && !node.matches(':disabled') && node.getClientRects().length && getComputedStyle(node).visibility!=='hidden');
    const next=event.shiftKey && document.activeElement===controls[0] ? controls.at(-1)
      : !event.shiftKey && document.activeElement===controls.at(-1) ? controls[0] : null;
    if (next) {event.preventDefault();next.focus();}
  });

  document.addEventListener('keydown',event=>{
    if (!event.target.classList?.contains('maplibregl-canvas') || !event.target.closest('#city-map')
        || !hasInteractiveMap() || event.altKey || event.ctrlKey || event.metaKey) return;
    const pan={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]}[event.key];
    if (pan) {
      event.preventDefault();event.stopPropagation();cityMap.panBy(pan,{duration:0});return;
    }
    if (event.key==='Enter' && !event.repeat && pinPlacement) {
      event.preventDefault();event.stopPropagation();
      placePinAt({altKey:true},cityMap.getCenter().toArray());
    }
  },true);

  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  document.documentElement.classList.toggle('reduced-motion',reduced.matches);
  reduced.addEventListener('change',()=>document.documentElement.classList.toggle('reduced-motion',reduced.matches));
})();
