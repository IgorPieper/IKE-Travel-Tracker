"use strict";

const languagePacks = new Map();
function registerLanguages(packs) {
  for (const pack of packs) {
    const patterns = [];
    for (const [key, value] of Object.entries(pack.translations)) {
      if (!/\{\w+\}/.test(key)) continue;
      const tokens = [];
      const pattern = key.split(/(\{\w+\})/).map((part) => {
        if (/^\{\w+\}$/.test(part)) { tokens.push(part); return '([\\s\\S]*?)'; }
        return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
      patterns.push({match: new RegExp('^' + pattern + '$'), tokens, value});
    }
    patterns.sort((a, b) => b.match.source.replace(/\(\[\\s\\S\]\*\?\)/g, '').length
      - a.match.source.replace(/\(\[\\s\\S\]\*\?\)/g, '').length);
    languagePacks.set(pack.code, {...pack, patterns});
  }
}
const tr = (pl, en) => {
  const language = document.documentElement.lang;
  if (language === 'pl') return pl;
  const pack = languagePacks.get(language);
  if (!pack || typeof en !== 'string') return en;
  const preserveSpacing = (value) => {
    if (/^\s/.test(en) && !/^\s/.test(value)) value = en.match(/^\s+/)[0] + value;
    if (/\s$/.test(en) && !/\s$/.test(value)) value += en.match(/\s+$/)[0];
    return value;
  };
  if (Object.hasOwn(pack.translations, en) && pack.translations[en]) return preserveSpacing(pack.translations[en]);
  for (const {match, tokens, value} of pack.patterns) {
    const parts = en.match(match);
    if (parts && value) {
      const values = new Map(tokens.map((token, i) => [token, parts[i + 1]]));
      return preserveSpacing(value.replace(/\{\w+\}/g, token => values.get(token) ?? token));
    }
  }
  return en;
};
const exportLanguage = () => document.documentElement.lang === 'pl' ? 'pl' : 'en';
const originalText = new WeakMap();
const originalAttributes = new WeakMap();

function translatePage(language) {
  document.documentElement.lang = language === 'pl' || language === 'en' || languagePacks.has(language) ? language : 'en';
  for (const element of document.querySelectorAll("[data-en]")) {
    if (!originalText.has(element)) originalText.set(element, element.textContent);
    element.textContent = tr(originalText.get(element), element.dataset.en);
  }
  for (const element of document.querySelectorAll("[data-en-label], [data-en-title]")) {
    if (!originalAttributes.has(element)) {
      originalAttributes.set(element, { label: element.getAttribute("aria-label"), title: element.title });
    }
    const original = originalAttributes.get(element);
    if (element.dataset.enLabel) element.setAttribute("aria-label", tr(original.label, element.dataset.enLabel));
    if (element.dataset.enTitle) element.title = tr(original.title, element.dataset.enTitle);
  }
}
