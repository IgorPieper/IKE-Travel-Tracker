"use strict";

async function readCsv(path, target) {
  try {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) throw new Error(response.statusText);
    const content = await response.text();
    if (target.textContent !== content) target.textContent = content;
    if (path === "/ustawienia.csv") {
      const language = content.match(/^language,,,,([a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3})\r?$/m)?.[1] || "en";
      if (language !== document.documentElement.lang) {
        if (!['pl', 'en'].includes(language) && !languagePacks.has(language)) {
          const packs = await fetch('/api/jezyki', {cache:'no-store'});
          if (packs.ok) registerLanguages(await packs.json());
        }
        translatePage(language);
      }
    }
  } catch {
    target.textContent = tr("Nie udało się odczytać pliku. Ponawiam próbę…", "Could not read the file. Retrying…");
  }
}

async function refreshFiles() {
  await Promise.all([
    readCsv("/ustawienia.csv", document.getElementById("settings-csv")),
    readCsv("/odwiedzone.csv", document.getElementById("visits-csv")),
    readCsv("/osiagniecia.csv", document.getElementById("achievements-csv")),
  ]);
  setTimeout(refreshFiles, 750);
}

refreshFiles();
