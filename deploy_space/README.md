---
title: SkyDelay Flight Analytics
emoji: ✈️
colorFrom: indigo
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# SkyDelay — Flight Delay Analytics & Live Sky

Multi-page React + FastAPI + PostgreSQL app over US DOT On-Time Performance data (Jan–Jun 2024),
with a scikit-learn delay-risk model and a live aircraft map (OpenSky Network).

This Space runs on a **12% random sample** of the full 3.5M-flight dataset so it can ship its own PostgreSQL.
