---
name: "Shaft CFM Tracker"
description: "Modern, minimal, data-dense engineering design system for MEP/HVAC shaft airflow and duct sizing."
---

## Overview

Shaft CFM Tracker is a precision desktop web application for MEP and HVAC engineers scheduling airflow (CFM) and duct sizes across multi-storey building shafts. The visual language is **calm, data-dense minimalism**: crisp Nordic surfaces, hairline 1px dividers, zero heavy shadows, and an Arctic Frost blue accent reserved strictly for active cell selection, active navigation states, and primary actions. Every numerical readout and duct dimension uses a tabular monospace face so columns scan effortlessly like a refined engineering ledger.

## Colors

The palette adopts the **Nordic (Nord)** color scheme — **Snow Storm** for light mode (`#ECEFF4` / `#FFFFFF` crisp paper surfaces with `#2E3440` Polar Night ink) and **Polar Night** for dark mode (`#242933` / `#2E3440` / `#3B4252` cool slate-navy surfaces with `#ECEFF4` Snow Storm ink), paired with **Frost** accents (`#5E81AC` arctic blue, `#88C0D0` ice cyan, `#8FBCBB` frost teal).

- **Primary / Accent:** Reserved for active cell outlines, the fill handle, active page/group tabs, overridden property tags, and primary action buttons.
- **Neutrals & Dividers:** Crisp, low-contrast Nordic slate outlines (`outline-variant`) define spreadsheet cells, frozen headers, and card boundaries without visual noise.
- **Semantic Status:** Aurora crimson (`error`) is reserved exclusively for rule violations (friction over limit, dotted rule-break underlines, `N/A` states) and destructive actions.

```yaml
colors:
  accent: "#5E81AC"
  accent-hover: "#4C6B91"
  light:
    primary: "#43648E"
    on-primary: "#FFFFFF"
    primary-container: "#5E81AC"
    on-primary-container: "#151515"
    secondary: "#4C566A"
    on-secondary: "#FFFFFF"
    secondary-container: "#E5E9F0"
    on-secondary-container: "#2E3440"
    tertiary: "#2E6F7E"
    on-tertiary: "#FFFFFF"
    error: "#A83B46"
    on-error: "#FFFFFF"
    error-container: "#F7DFE2"
    on-error-container: "#691D25"
    background: "#ECEFF4"
    on-background: "#2E3440"
    surface: "#F7F9FC"
    surface-dim: "#E5E9F0"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F5F9"
    surface-container: "#E5E9F0"
    surface-container-high: "#DCE2EC"
    surface-container-highest: "#D8DEE9"
    on-surface: "#2E3440"
    surface-variant: "#E3EAF3"
    on-surface-variant: "#4C566A"
    outline: "#647087"
    outline-variant: "#D8DEE9"
    selection-tint: "#E8F0F8"
    inverse-surface: "#2E3440"
    inverse-on-surface: "#ECEFF4"
  dark:
    primary: "#88C0D0"
    on-primary: "#2E3440"
    primary-container: "#5E81AC"
    on-primary-container: "#151515"
    secondary: "#D8DEE9"
    on-secondary: "#2E3440"
    secondary-container: "#3B4252"
    on-secondary-container: "#ECEFF4"
    tertiary: "#8FBCBB"
    on-tertiary: "#2E3440"
    error: "#F9B0B8"
    on-error: "#2E3440"
    error-container: "#562D34"
    on-error-container: "#F7DFE2"
    background: "#242933"
    on-background: "#ECEFF4"
    surface: "#2E3440"
    surface-dim: "#242933"
    surface-bright: "#434C5E"
    surface-container-lowest: "#242933"
    surface-container-low: "#2E3440"
    surface-container: "#3B4252"
    surface-container-high: "#434C5E"
    surface-container-highest: "#4C566A"
    on-surface: "#ECEFF4"
    surface-variant: "#323B4B"
    on-surface-variant: "#C8D0DF"
    outline: "#9AA5B8"
    outline-variant: "#434C5E"
    selection-tint: "#334154"
    inverse-surface: "#ECEFF4"
    inverse-on-surface: "#2E3440"
```

## Typography

A dual-font engineering pairing: **Plus Jakarta Sans** handles all UI chrome, headers, labels, and settings prose with clean geometric clarity, while **JetBrains Mono** renders all airflow values (CFM), duct dimensions (`14X8`), friction rates, velocities, and row/column indices with strict tabular alignment.

```yaml
typography:
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.2px
  title-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: -0.1px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "JetBrains Mono"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.2px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 14px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a full-bleed **Desktop Application Shell** (`1280px+` target viewport) built on a 4px spacing grid. On the main Sheet view, the top ribbon, bottom sheet-group bar, and right-side Properties inspector (`300px`) lock to the viewport edges while the spreadsheet grid scrolls independently with frozen header rows and a frozen `FLOOR` column. Secondary views (Floors, Chart, Settings) use structured multi-column CSS Grid layouts with generous card breathing room.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy is achieved through **Tonal Layering and Hairline Outlines** rather than drop shadows. Grid cells sit on `surface-container-lowest`, frozen headers and side panels sit on `surface-container-low`, and toolbars sit on `surface-container`. Floating overlays (context menus, modals, and the Duct Calculator panel) use a crisp 1px `outline-variant` border with at most a whisper-light ambient shadow (`0 4px 16px rgba(0,0,0,0.08)` in light mode) — never heavy shadows or backdrop blurs.

## Shapes

Corners are **sharp to slightly rounded** to match the precision of an engineering CAD/spreadsheet tool: 2px–4px on grid inputs, tags, and cells; 6px on buttons and cards; 8px on modals and floating panels; and full-pill (`9999px`) exclusively on the Row 2 toolbar capsule and toggle switches.

```yaml
rounded:
  none: 0px
  xs: 2px
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, immediate, and mechanical. Hover, cell selection, and toggle transitions complete in `100ms` so rapid keyboard and mouse navigation across the spreadsheet never feels sluggish. Modal and panel entrances decelerate smoothly over `180ms`. Nothing bounces or loops.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

Copy is **technical, concise, and direct**. Labels use sentence case (`Override size`, `Add shaft`, `Cumulative CFM`), while building floor codes (`ROOF`, `CELLAR`), shaft IDs (`TX-1`, `TX-2A`), and duct dimensions (`14X8`) use uppercase for instant grid legibility. All numerical fields enforce `tabular-nums` and explicit engineering units (`CFM`, `in.wg/100 ft`, `fpm`, `in`). Action buttons name the exact outcome (`Apply`, `Use auto`, `Add 10 floors`, `Reset to field chart`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Toggle** → `@components/toggle.html` — `toggle-standard`, `toggle-label`, `toggle-description`
