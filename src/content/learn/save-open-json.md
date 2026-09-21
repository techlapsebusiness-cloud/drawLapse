---
title: "Save and open JSON canvas files"
slug: save-open-json
track: export
order: 52
summary: "Download a .json canvas, or open one. Autosave is separate, in IndexedDB."
demo:
  tier: C
  poster: /learn/posters/night.svg
  alt: "Saving a canvas JSON file from the app"
shortcuts: []
next: laser-pointer
---

Save writes `{name}-{YYYY-MM-DD}.json`. Open reads that file back. Use the File System Access picker where the browser has it; otherwise you get a download.

Autosave is a different store — IndexedDB on this origin. Clearing site data drops the autosave. A JSON file you saved is yours to keep.

There is no cloud folder and no share link. If a Pro licence lapses, the JSON still opens; only video limits change.
