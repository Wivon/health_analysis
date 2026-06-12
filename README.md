# Nutrition Averages

Small static web app that shows average daily nutrition intake from an Apple Health export.

## Usage

1. Put the Apple Health export at `data/export.xml` (Health app → profile → Export All Health Data, unzip).
2. Run `python3 extract.py` — parses the export and writes `app/nutrition_data.js` (daily totals per nutrient).
3. Open `app/index.html` in a browser (works from `file://`, no server needed).

## Features

- Period selector: 7 / 30 / 90 / 365 days, anchored on the most recent logged day.
- One card per nutrient (energy, macros, vitamins, minerals), averaged **per logged day** — days with no food logged don't drag the average down. Each card shows coverage (e.g. "19/30 days logged").
- "Copy JSON summary" button copies a structured summary of the current period's averages, ready to paste into an LLM for analysis.
