---
title: "Export a replay: the loop leaves the app"
slug: export-replay
track: live-replay
order: 43
summary: "Export & print → Video records the same live renderer into a short looping file."
demo:
  tier: C+B
  scene: arch-overview
  poster: /learn/posters/night.svg
  alt: "The same live diagram that video export records frame by frame"
shortcuts: ["Export & print"]
next: what-replay-is-not
---

**Export & print → Video** is how a live diagram leaves the app. The dialog says it plainly: **Download a short loop of the live diagram. Arrows, stamps, and architecture logos stay in motion.**

Each frame paints the committed scene, then the live layer at that timestamp — the same renderer you see on the canvas. Encoding happens in the browser. Filename: `{doc-name}-{YYYY-MM-DD}.mp4`.

Free exports are 720p, 4 seconds, with a watermark. Pro unlocks 1080p and 1080×1080, up to 8 seconds, no watermark. If nothing is moving you will see **Add arrows or components to see motion in the video.**
