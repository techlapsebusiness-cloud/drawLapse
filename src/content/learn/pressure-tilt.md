---
title: "Pressure and tilt with a stylus"
slug: pressure-tilt
track: sketch
order: 11
summary: "A stylus can thin and thicken a stroke as you press, and tilt the nib."
demo:
  tier: A
  trace: pressure-tilt
  poster: /learn/posters/night.svg
  alt: "A cream stroke that thins and thickens with stylus pressure"
shortcuts: ["P"]
next: ink-stays-ink
---

On a pen display or tablet, pressure changes the stroke width as you draw. Press harder for a thicker mark; ease off to taper.

Tilt is read from the stylus when the browser reports it. A mouse or trackpad still draws — you just get a steady width.

Apple Pencil on Safari is sampled from the stylus touch path (not only pointer events), so solid ink and the five line styles stay smooth instead of turning into a polyline.

The ink is the same pencil tool. Nothing about pressure turns the stroke into a shape.
