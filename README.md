# README – Population Simulation Prototype

## Overview

**Competitor:** TobikenObi
**Technology:** Angular 21, TypeScript 5.9, RxJS 7.8  
**IDE/Environment:** IntelliJ IDEA Ultimate Edition, Node.js, npm, Angular CLI  
**Database:** localStorage + JSON file export/import (no external database)

---

## Description

Population Sim is a real-time life simulation application built with Angular. Citizens live in a 10km x 10km virtual world, following daily schedules (work, sleep, shop, travel). The simulation runs at variable speed and allows saving/loading state to JSON files or browser localStorage.

### Key Features

- **50 Citizens** with unique first/last names, emoji icons, and personalized daily schedules loaded from JSON seed data
- **63 Locations**: homes (20), workplaces (20), infrastructure buildings (23)
- **Schedule-Driven AI**: Citizens automatically transition between activities (sleeping, working, visiting, traveling, idle) based on per-citizen schedules defined in seed data
- **Constant Movement Speed**: All citizens travel at exactly **5 km/h** (83.33 m/min), direct-line pathfinding
- **HiDPI Canvas Rendering**: Sharp 2D map on Retina/high-DPI displays using `devicePixelRatio` scaling
- **Side Panel**: Tabbed panel with Citizens and Locations lists, sortable with status/type badges, click to edit
- **Click-to-Select**: Click citizens or locations directly on the map to open their editor; selected entities are highlighted with a glow ring
- **Editor Modals**: Full CRUD editors for citizens (name, icon picker, home, schedule with HH:MM time inputs, activity autocomplete) and locations (name, icon picker, type, coordinates with validation)
- **Icon Picker**: Visual grid of emoji icons for both citizens and locations (no manual text entry needed)
- **Schedule Conflict Validation**: Unreachable destinations (travel time exceeds available time slot) are highlighted in red; saving is blocked until conflicts are resolved
- **Activity Autocomplete**: Schedule activity fields offer suggestions via `<datalist>` drawn from all existing activities across citizens
- **Unsaved Changes Protection**: Closing an editor with unsaved changes prompts a confirmation dialog
- **Location Name Uniqueness**: Duplicate location names are rejected with validation feedback
- **Coordinate Validation**: Programmatic enforcement of 0–10000 range on location coordinates
- **Editing Disabled While Running**: All editing controls (editors, +Citizen, Import) are disabled while the simulation is running
- **Animated UI**: Side panel slide transitions, modal entrance animations, button/list hover effects
- **Persistent State**: Auto-save to localStorage every tick; manual export/import JSON files
- **Dual Import Format**: Import supports both seed-format JSON (PascalCase: `Locations`/`Citizens`) and save-format JSON (camelCase: `locations`/`citizens`); importing always resets time to 00:00 and date to today
- **Adjustable Simulation Speed**: 1x to 60x ticks per frame
- **Wall-Clock Initial Time**: On first launch, simulation time matches the real wall clock
- **Desktop App (Electron)**: One-command build to a portable `.exe` (Windows), AppImage (Linux), or DMG (macOS) — no browser or Node.js required on the target machine

---

## Installation

### Prerequisites

- **Node.js** (v18 or later, v25 recommended)
- **npm** (bundled with Node.js; v11.11.1 or later)
- **Git** (to clone the repository, optional)

### Step-by-Step

1. **Extract the archive** (if provided as .zip):

   ```bash
   unzip PopulationSim.zip
   cd PopulationSim
   ```

2. **Install dependencies**:

   ```bash
   npm install
   ```

   This downloads all required Angular, TypeScript, and RxJS packages (~500MB, takes 1-2 minutes).

3. **Verify installation**:
   ```bash
   npx ng version
   ```
   Should display Angular CLI and project details without errors.

---

## Execution

### Development Server (Recommended for Testing)

1. **Start the dev server**:

   ```bash
   npm start
   ```

   The Angular dev server will compile and start at `http://localhost:4200`

2. **Open in browser**: Navigate to `http://localhost:4200` in any modern browser

3. **Stop the server**: Press `Ctrl+C` in the terminal

### Production Build

1. **Build**: `npm run build` (output to `dist/PopulationSim/` ~220 kB gzipped)
2. **Serve** with any static file server (e.g., `http-server dist/PopulationSim/ -p 8080`)

### Desktop App (Electron) — One-Click Executable

The project includes Electron packaging to produce a **standalone desktop application** that runs without a browser, Node.js, or any other prerequisites on the target machine.

#### Quick Start (Development)

To test the app as a desktop window locally:

```bash
npm run electron:dev
```

This builds the Angular app in development mode and launches it in an Electron window.

#### Building a Portable Executable

**Linux (AppImage):**

```bash
npm run electron:build
```

Output: `dist-electron/PopulationSim-<version>.AppImage` — a single file, double-click to run.

**Windows (Portable .exe):**

```bash
npm run electron:build:win
```

Output: `dist-electron/PopulationSim <version>.exe` — a single portable `.exe`, no installer needed. Just double-click.

> **Note:** Cross-compilation (building a Windows `.exe` on Linux or vice versa) may require additional tools. For best results, build on the target platform.

**macOS (DMG):**

```bash
npm run electron:build:mac
```

Output: `dist-electron/PopulationSim-<version>.dmg`

#### How It Works

Electron wraps the production Angular build (`dist/PopulationSim/browser/`) in a lightweight desktop shell. No Angular source code is modified — the Electron main process (`electron-main.js`) simply loads the built `index.html` in a native window with:

- **1280x900** default window size
- **Auto-hidden menu bar** for a clean look
- **Context isolation** enabled (security best practice)
- All existing features (localStorage persistence, JSON import/export, canvas rendering) work identically to the browser version

#### Available Scripts

| Script | Description |
|---|---|
| `npm run electron:dev` | Build (dev) + launch Electron window |
| `npm run electron:build` | Build (prod) + package Linux AppImage |
| `npm run electron:build:win` | Build (prod) + package Windows portable .exe |
| `npm run electron:build:mac` | Build (prod) + package macOS DMG |

---

## Usage Guide

### Main Interface

The layout consists of three areas:

- **Left Side Panel**: Tabbed panel with two tabs:
  - **Citizens Tab** — Alphabetically sorted list of all citizens. Each entry shows icon, name, current location, and a colored status badge (Sleeping, Traveling, Working, Visiting, Idle). Click a citizen to open the citizen editor.
  - **Locations Tab** — Alphabetically sorted list of all locations. Each entry shows icon, name, coordinates, citizen count, and a type badge (Home, Workplace, Infrastructure). Click a location to open the location editor.
  - The panel can be toggled with the **Hide/Show Panel** button in the header.

- **Center**: 2D Canvas map (1:1 aspect ratio) showing:
  - Location icons with colored background tints (green = home, red = workplace, orange = infrastructure)
  - Citizen icons with colored rings indicating current state
  - **Yellow glow ring** on the currently selected citizen
  - **White glow ring** on the currently selected location
  - Travel lines connecting moving citizens to their destinations
  - Grid overlay with kilometer labels
  - Current simulation date and time in the bottom-right corner

- **Below/Beside Map**: Control panel with playback, speed, persistence, and stats

### Controls

#### Simulation Playback

- **Play** — Start/resume simulation
- **Pause** — Pause simulation
- **Step** — Advance one simulation minute (only when paused)
- **Reset** — Clear all citizens, reload default world, reset to Day 1

#### Speed Control

- **Speed Slider** (1x-60x) — Adjusts ticks per render frame

#### Persistence

- **Save** — Persist current state to browser localStorage
- **Export JSON** — Download current world as `.json` file (disabled while simulation is running)
- **Import JSON** — Load a previously exported `.json` file or a seed-format JSON file (disabled while simulation is running). Always resets time to 00:00 and date to today.

#### Citizens & Locations

- **+ Citizen** — Add a new citizen dynamically (disabled while simulation is running)
- **Click on map** — Click a citizen or location icon on the canvas to select and open its editor (disabled while simulation is running; citizens take priority over locations at the same spot)
- **Side panel click** — Click any row in the Citizens or Locations list to open its editor (disabled while simulation is running)

#### Stats

Live counters: Total, Sleeping, Traveling, Working, Visiting, Idle

---

### Citizen Editor

The citizen editor modal includes:

- **Icon Picker**: Click the icon button to open a popup grid of citizen emoji icons (from `citizen-symbols.txt`)
- **Name Fields**: First name and last name text inputs
- **Home Selector**: Dropdown of all locations (any location can be a home, per spec)
- **Live Status Badge**: Shows the citizen's current state (auto-updates during simulation)
- **Daily Schedule Table**:
  - **Start Time**: `HH:MM` time input for each entry
  - **Location**: Dropdown of all locations; changing triggers auto-sort by start time
  - **Activity**: Text input with autocomplete suggestions from all existing activities
  - **Travel / Spend / Total**: Auto-calculated durations in `0h00` format
  - **Conflict Highlighting**: Rows where travel time exceeds available time are highlighted in red
  - **+ Add Entry**: Adds a new schedule entry
- **Save**: Blocked if any schedule conflicts exist
- **Cancel**: Prompts for confirmation if there are unsaved changes
- **Delete Citizen**: Requires confirmation

### Location Editor

The location editor modal includes:

- **Icon Picker**: Click the icon button to open a popup grid of location emoji icons (from `location-symbols.txt` plus home/workplace icons)
- **Name Field**: Text input with **uniqueness validation** (duplicate names rejected)
- **Type Selector**: Home, Workplace, or Infrastructure
- **Coordinates**: X and Y inputs with **programmatic validation** (0–10000 range enforced)
- **Usage Stats**: Shows resident count and schedule reference count
- **Save**: Blocked if validation errors exist
- **Cancel**: Prompts for confirmation if there are unsaved changes
- **Delete Location**: Requires confirmation, shows impact on residents and schedules

---

## How the Simulation Works

### Daily Schedule

Each citizen has a unique schedule defined in the JSON seed data (`src/app/initData/world.big.json`). Schedules consist of time-range blocks specifying activities and target locations. Implicit "Sleep" blocks fill any gaps. Schedules are deterministic per citizen and persist across saves/loads. Schedule entries are auto-sorted by start time on every edit.

### Seed Data

The world is initialized from JSON seed files in `src/app/initData/`:

- `world.big.json` — Default world with 63 locations and 50 citizens
- `world.small.json` — Smaller test world with 3 locations and 4 citizens
- `citizen-symbols.txt` — Citizen emoji icons
- `location-symbols.txt` — Location emoji icons

Seed data uses PascalCase and is transformed at load time (camelCase conversion, time string parsing, name-to-ID resolution, implicit Sleep block insertion).

### Movement

- Citizens travel in a **direct line** to their destination
- All citizens move at a **constant speed of 5 km/h** (83.33 m/min) — no per-citizen speed variation
- Arrival threshold: within 10 meters of destination
- Movement is updated every simulation tick (1 minute)

### Persistence

**Auto-Save to localStorage** (every simulation tick):

- Stored under key `population_sim_save`
- Includes current time, day, all locations, and all citizens
- Persists across browser restarts
- On reload, simulation resumes from saved state; on first launch, time is set from the real wall clock

**Manual Save to JSON**:

- Click "Export JSON" to download
- Click "Import JSON" to restore from file (supports both seed-format and save-format JSON)
- Importing always resets simulation time to 00:00 and date to today
- JSON includes version number for compatibility checking

---

## Troubleshooting

### Port 4200 Already in Use

```bash
npm start -- --port 4201
```

### Import JSON File Fails

- The import supports two formats:
  - **Save format**: `{ "version": 1, "simTime": ..., "locations": [...], "citizens": [...] }` (camelCase)
  - **Seed format**: `{ "Locations": [...], "Citizens": [...] }` (PascalCase, same format as `world.big.json`)
- Browser console (F12) may show additional error details

### Performance Issues on Low-End Devices

- Reduce **Speed** slider to 1x-10x
- Close other browser tabs/applications
- Use a modern browser (Chrome/Firefox recommended)

---

## Data Formats

### JSON Save File Structure

```json
{
  "version": 1,
  "simTime": 480,
  "simDay": 3,
  "locations": [
    {
      "id": 1,
      "icon": "\ud83c\udfe0",
      "name": "Maple Residence",
      "coordinates": { "x": 1234, "y": 5678 },
      "type": "home"
    }
  ],
  "citizens": [
    {
      "id": 1,
      "icon": "\ud83d\udc68",
      "firstName": "Alice",
      "lastName": "Smith",
      "homeId": 1,
      "schedule": [
        { "startTime": 0, "endTime": 390, "locationId": 1, "activity": "Sleep" },
        { "startTime": 390, "endTime": 1050, "locationId": 22, "activity": "Work" },
        { "startTime": 1050, "endTime": 1350, "locationId": 1, "activity": "Relax" },
        { "startTime": 1350, "endTime": 1439, "locationId": 1, "activity": "Sleep" }
      ]
    }
  ]
}
```

**Field Descriptions:**

- `simTime`: Minutes since midnight (0-1439)
- `simDay`: Day number (starts at 1)
- `locations`: Array of all buildings/infrastructure
- `citizens`: Array of all citizens (sans runtime state like position)
- `schedule[].startTime`: Minutes since midnight — when this block begins
- `schedule[].endTime`: Minutes since midnight — when this block ends
- `schedule[].locationId`: Target location id
- `schedule[].activity`: Human-readable label, e.g. "Work", "Sleep", "Shopping"

---

## Changelog

### v1.1 — Competition Spec Compliance (March 14, 2026)

Audited the codebase against the competition PDF specification and implemented 14 gap items:

#### Speed & Movement
1. **Constant 5 km/h speed** — Removed per-citizen `speed` field from `Citizen` and `SavedCitizen` interfaces. All movement now uses the global `MAX_SPEED_M_PER_MIN` constant directly.

#### Import/Export
2. **Import sets time=00:00, date=today** — `importFile()` resets `simTime` to 0, `simDay` to 1, and anchors `startDate` to today. Supports both seed-format (PascalCase) and save-format (camelCase) JSON files.

#### Editing Controls
3. **Disable editing while simulation is running** — `+Citizen`, `Import`, `Export` buttons are disabled; editor opening is guarded in event handlers. Prevents data corruption during active simulation.

#### Map Highlighting
4. **Highlight selected citizen on map** — Yellow glow ring and enlarged icon for the currently selected citizen.
5. **Highlight selected location on map** — White glow ring around the currently selected location.

#### Citizen Editor Enhancements
6. **Live citizen status in editor** — Real-time status badge (Sleeping/Traveling/Working/Visiting/Idle) that auto-updates during simulation.
7. **HH:MM time inputs** — Replaced numeric minute inputs with `<input type="time">` showing proper `HH:MM` format, with bidirectional conversion helpers.
8. **Activity autocomplete** — Schedule activity fields offer `<datalist>` suggestions drawn from all existing activities across all citizens.
9. **Icon picker (citizen)** — Visual popup grid of citizen emoji icons from `citizen-symbols.txt`, replacing the manual text input.
10. **Schedule conflict validation** — Travel time vs. available time slot is checked per entry. Conflicting rows are highlighted in red. Save is blocked until all conflicts are resolved.
11. **Auto-sort schedule on every edit** — Schedule entries are automatically re-sorted by start time whenever time or location values change.
12. **Cancel with unsaved changes confirmation** — Dirty tracking via JSON snapshot comparison. Closing an editor with unsaved changes shows a "Discard changes?" confirmation modal.

#### Location Editor Enhancements
13. **Location name uniqueness validation** — Duplicate names (case-insensitive) are rejected with an inline error message. Save is blocked.
14. **Programmatic coordinate validation** — X and Y coordinates are validated to be within the 0–10000 range on save, with inline error messages. Not just HTML `min`/`max` attributes.

Additionally for the location editor:
- **Icon picker (location)** — Visual popup grid of location emoji icons (15 icons from `location-symbols.txt` plus home/workplace icons).
- **Dirty tracking + unsaved changes confirmation** — Same behavior as citizen editor.
- **Travel/Spend/Total in `0h00` format** — Duration columns in the citizen schedule table now use the spec-required format (e.g., `1h30`, `0h45`).

---

## Comments & Observations

### Known Behavior

1. **Citizens can occupy the same tile** — No collision detection; this is intentional.
2. **Schedule entries are per citizen** — Each citizen follows their own unique schedule from the seed data.
3. **Travel lines are visual only** — Thin white lines connecting traveling citizens to their destination.
4. **Location types are inferred from icons** — House emojis map to Home, building/factory emojis to Workplace, everything else to Infrastructure.

### Browser Compatibility

- **Chrome/Chromium** (v90+) — Full support
- **Firefox** (v88+) — Full support
- **Safari** (v15+) — Full support
- **Edge** (v90+) — Full support
- **IE 11** — Not supported

---

## Feedback (Optional)

### For Future Enhancement

1. **Heat Maps**: Visualize population density or foot traffic
2. **Multi-world Slots**: Save multiple worlds and switch between them
3. **Performance Metrics**: Display FPS, simulation tick timing, memory usage
4. **Pathfinding**: Road-based navigation instead of direct-line movement
5. **Citizen Needs/Moods**: Hunger, happiness, social needs affecting behavior

### Development Observations

- Angular's standalone components and signals API make this codebase clean and reactive
- Canvas rendering via `requestAnimationFrame` provides smooth visuals without library overhead
- TypeScript interfaces ensure type safety for the complex location/schedule relationships
- localStorage/JSON approach is pragmatic for prototype; a real backend would use a proper database
- HiDPI canvas support uses `devicePixelRatio` to scale the backing store while keeping drawing code in logical pixels

---

## Support

If you encounter issues not covered above:

1. **Check the browser console** (F12) for error messages
2. **Verify Node.js and npm versions**:
   ```bash
   node --version
   npm --version
   ```
3. **Clear npm cache** if build issues persist:
   ```bash
   npm cache clean --force
   npm install
   ```
4. **Try a different browser** to rule out browser-specific issues

---

**Last Updated:** March 14, 2026
