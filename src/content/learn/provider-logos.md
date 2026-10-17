---
title: "Provider logos are drawn, not images"
slug: provider-logos
track: architecture
order: 32
summary: "AWS, Redis, Stripe, Postgres and the others are vectors on the canvas with their own motion."
demo:
  tier: B
  scene: provider-logos
  poster: /learn/posters/night.svg
  alt: "Provider logos for AWS, Redis, Stripe, and Postgres animating on the live layer"
shortcuts: []
next: play-live-diagram
---

Provider marks are drawn in-canvas. They are not PNG assets dropped on the board. Color and motion stay on the live layer.

AWS, Azure, GCP, Cloudflare, Kafka, S3, FCM, Redis, Stripe, Postgres, and the rest of the cloud / cache / database / payment groups work the same way.

Because they are scene objects, they export with the diagram — still frames on the page tab, motion on the video tab.
