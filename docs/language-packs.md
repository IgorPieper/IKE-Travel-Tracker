# Custom interface languages

Open **Settings → Import and export → Custom languages**, download the JSON template, edit
it and use **Import language**. The imported language is selected immediately
and remains available after restarting. No internet connection is required.

```json
{
  "format": "ike-travel-tracker-language",
  "version": 1,
  "code": "de",
  "name": "Deutsch",
  "translations": {
    "Map": "Karte",
    "Settings": "Einstellungen",
    "User": "Benutzer",
    "Save": "Speichern",
    "Cancel": "Abbrechen"
  }
}
```

- Set `code` to the language code, for example `de`, `fr`, `es` or `pt-BR`.
  Built-in `en` and `pl` cannot be replaced.
- Set `name` to the name shown in the language selector.
- Keep the English keys in `translations` and edit their values. You can start
  with a small file: missing or empty translations fall back to English.
- Preserve `{placeholders}` in translated values. For example,
  `"{count} photos": "{count} Fotos"` translates a changing photo count.
- Importing the same code updates that language. Invalid files leave the
  existing language untouched. Maximum file size: 2 MB.
- Use **Remove** beside an imported language to delete it. Built-in Polish and
  English cannot be removed. Removing the selected language switches to English.
  With two or more languages, **Manage custom languages** opens a separate
  window containing the language list and removal controls.

Files are stored in `data/user/languages/<code>.json`; the selected language is
saved in `data/user/ustawienia.csv`. Copy the entire `data/user` folder when
moving the app. Personal names, notes and custom photo tags are not translated.
Imported packs are ignored by Git and excluded from application release archives.
Only the blank application template is included in the source repository.
Map place names and journal PDF/Word exports retain their built-in English
fallback for custom interface languages. Polish exports remain Polish.

The template includes interface text, helper-generated settings and filter
labels, achievement definitions, challenge descriptions and park attractions.
Dynamic values, including expressions such as photo counts, use named
`{placeholders}`. Keep these names when editing a translated sentence.
Lighthouse and other personal place names are not interface translations.
Developers can refresh the template with
`python scripts/prepare_language_template.py` after changing interface text.
