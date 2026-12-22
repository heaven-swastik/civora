# CIVORA

Cinematic landing page and starter dashboard for a living city run by autonomous agents.
React 18 · TypeScript · Vite · Tailwind CSS · React Three Fiber · GSAP ScrollTrigger · Framer Motion · Lenis.

## Run

    npm install
    npm run dev

Needs Node 18 or newer. `npm run build` type-checks and builds.

## Status

This code has not been installed or run. Only its syntax and local imports were checked.
The first `npm run build` is the first full type check.

## Layout

    src/landing/    the landing page: scroll, title, scene panels, CTA button
    src/dashboard/  starter dashboard (the CTA opens /dashboard)
    src/three/      city, agents, clouds, Parent AI, camera
    src/sim/        data, types, event store
    src/shared/     story position, math, sound

## Connecting your simulation

Call `emit()` from `src/sim/store.ts` when your orchestrator sends something.
In the browser console you can try:

    civora.emit({ type: 'intervention_verified', index: 0 })

Events: agent_detected_issue, report_submitted, parent_ai_decision,
intervention_assigned, intervention_completed, intervention_verified.

## Design

Unbounded for headings, Outfit for text, JetBrains Mono for data. The CIVORA wordmark is drawn
as SVG paths. Drag turns the city; tapping a resident makes them jump.

## What is sample data

Agent personalities and routines, and the three interventions. The flood reading, the one
report and the agent names come from screenshots of the existing UI.

## Deploying

The app uses browser routes, so configure your host to serve index.html for /dashboard.
