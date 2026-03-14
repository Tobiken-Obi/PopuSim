// ── Coordinates & Map ────────────────────────────────────────────

export interface Position {
  x: number; // 0–10000 meters
  y: number; // 0–10000 meters
}

export const MAP_SIZE = 10_000; // meters (10 km)
export const MAX_SPEED_KMH = 5;
export const MAX_SPEED_M_PER_MIN = (MAX_SPEED_KMH * 1000) / 60; // ≈ 83.33 m/min
export const SIM_STEP_MINUTES = 1;

// ── Location ────────────────────────────────────────────────────

export enum LocationType {
  Home = 'home',
  Workplace = 'workplace',
  Infrastructure = 'infrastructure',
}

export interface Location {
  id: number;
  icon: string;
  name: string;
  coordinates: Position;
  type: LocationType;
}

// ── Citizen ─────────────────────────────────────────────────────

export enum CitizenState {
  Sleeping = 'sleeping',
  Traveling = 'traveling',
  Working = 'working',
  Visiting = 'visiting',
  Idle = 'idle',
}

/**
 * A single block in a citizen's daily schedule.
 * Traveling starts at `startTime`. Once arrived the citizen
 * performs `activity` until `endTime`.
 */
export interface ScheduleEntry {
  /** Minutes since midnight – when to depart / start (0–1439) */
  startTime: number;
  /** Minutes since midnight – when this block ends (0–1439) */
  endTime: number;
  /** Target location id */
  locationId: number;
  /** Human-readable activity label, e.g. "Work", "Sleep", "Shopping" */
  activity: string;
}

export interface Citizen {
  id: number;
  icon: string;
  firstName: string;
  lastName: string;
  /** Reference to a home Location by id */
  homeId: number;
  /** Daily schedule – sorted by startTime, repeats every day */
  schedule: ScheduleEntry[];

  // ── Runtime state (not persisted) ──
  position: Position;
  state: CitizenState;
  destination: Position | null;
  destinationLocationId: number | null;
  /** Index into `schedule` for the currently active entry */
  currentScheduleIndex: number;
  /** Minutes spent traveling for the current schedule entry */
  travelTimeSpent: number;
  /** Minutes spent doing the activity at the location */
  activityTimeSpent: number;
}

// ── Save / Load ─────────────────────────────────────────────────

export interface SaveData {
  version: number;
  simTime: number;
  simDay: number;
  locations: Location[];
  citizens: SavedCitizen[];
}

/** Citizen data as persisted (no runtime state) */
export interface SavedCitizen {
  id: number;
  icon: string;
  firstName: string;
  lastName: string;
  homeId: number;
  schedule: ScheduleEntry[];
}
