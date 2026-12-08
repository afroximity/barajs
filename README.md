# barajs

Live reservoir levels for Ankara, shown as an animated pixel-art scene instead of a table.

The page reads the current reservoir figures published by ASKİ (Ankara Water and Sewerage Administration) and draws them into a view of the city whose sky, sun and moon follow Ankara local time.

## What is in it

- **Scene**: a pixel-art Ankara skyline with a day and night cycle. Sky colours are interpolated between fixed phases for dawn, noon, sunset and night, using Ankara time (UTC+3) whatever the visitor's timezone is.
- **Data**: a stats panel and an LED-style billboard with the latest reservoir figures.
- **API proxy**: `api/baraj.js` is a Vercel serverless function that requests the figures from aski.gov.tr and returns them as JSON. Responses are cached at the edge for 5 minutes, so the source site is not called on every page view.

## Stack

React 19, Vite, plain CSS. One serverless function on Vercel. No database and no API keys.

## Run locally

```sh
npm install
npm run dev
```

The data request goes to `/api/baraj`, which exists only on Vercel. To see live data locally, run the project with `vercel dev`.

## Data source

Reservoir figures belong to ASKİ and are read from its public website. This project is not affiliated with ASKİ.
