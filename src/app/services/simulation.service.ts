import { Injectable, signal, computed, inject } from '@angular/core';
import {
  Citizen,
  CitizenState,
  Location,
  LocationType,
  MAX_SPEED_M_PER_MIN,
  Position,
  ScheduleEntry,
} from '../models/simulation.models';
import { DataService } from './data.service';
import worldData from '../initData/world.big.json';

// ── Types for the JSON seed data ────────────────────────────────

interface RawLocation {
  Icon: string;
  Name: string;
  Coord: { X: number; Y: number };
}

interface RawScheduleEntry {
  Time: string; // "HH:MM:SS"
  Location: string; // location name reference
  Activity: string;
}

interface RawCitizen {
  Icon: string;
  Firstname: string;
  Lastname: string;
  Home: string; // location name reference
  Schedule: RawScheduleEntry[];
}

interface RawWorld {
  Locations: RawLocation[];
  Citizens: RawCitizen[];
}

// ── Icon → LocationType mapping ─────────────────────────────────

const HOME_ICONS = new Set(['\u{1F3E0}', '\u{1F3E1}']); // 🏠 🏡
const WORKPLACE_ICONS = new Set(['\u{1F3E2}', '\u{1F3ED}']); // 🏢 🏭

function inferLocationType(icon: string): LocationType {
  if (HOME_ICONS.has(icon)) return LocationType.Home;
  if (WORKPLACE_ICONS.has(icon)) return LocationType.Workplace;
  return LocationType.Infrastructure;
}

/** Parse "HH:MM:SS" → minutes since midnight */
function parseTimeToMinutes(time: string): number {
  const parts = time.split(':');
  return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
}

@Injectable({ providedIn: 'root' })
export class SimulationService {
  private dataService = inject(DataService);

  /** Minutes since midnight (0–1439) */
  readonly simTime = signal(0);
  readonly simDay = signal(1);
  readonly isRunning = signal(false);
  readonly tickSpeed = signal(10);

  readonly citizens = signal<Citizen[]>([]);
  readonly locations = signal<Location[]>([]);

  /** Currently selected citizen id for editing (null = no editor open) */
  readonly selectedCitizenId = signal<number | null>(null);

  /** Currently selected location id for editing (null = no editor open) */
  readonly selectedLocationId = signal<number | null>(null);

  readonly formattedTime = computed(() => {
    const t = this.simTime();
    const h = Math.floor(t / 60);
    const m = t % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  });

  /** Human-readable date derived from simDay and the real start date. */
  readonly formattedDate = computed(() => {
    const day = this.simDay();
    const base = this.startDate;
    const d = new Date(base.getTime() + (day - 1) * 86_400_000);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  });

  readonly stats = computed(() => {
    const c = this.citizens();
    return {
      total: c.length,
      sleeping: c.filter((ci) => ci.state === CitizenState.Sleeping).length,
      traveling: c.filter((ci) => ci.state === CitizenState.Traveling).length,
      working: c.filter((ci) => ci.state === CitizenState.Working).length,
      visiting: c.filter((ci) => ci.state === CitizenState.Visiting).length,
      idle: c.filter((ci) => ci.state === CitizenState.Idle).length,
    };
  });

  private nextLocationId = 1;
  private nextCitizenId = 1;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private locationMap = new Map<number, Location>();
  /** Real-world date anchored to simDay 1 (used for formattedDate). */
  private startDate = new Date();

  constructor() {
    // Try loading from localStorage; fall back to fresh world
    const saved = this.dataService.load();
    if (saved) {
      this.loadFromSave(saved.simTime, saved.simDay, saved.locations, saved.citizens);
      // Anchor startDate so that saved simDay maps to the original real date
      this.startDate = new Date(Date.now() - (saved.simDay - 1) * 86_400_000);
    } else {
      // First launch: set simTime to current wall-clock time
      const now = new Date();
      this.simTime.set(now.getHours() * 60 + now.getMinutes());
      this.simDay.set(1);
      this.startDate = now;
      this.initWorld();
    }
  }

  // ── Persistence ───────────────────────────────────────────────

  save(): void {
    this.dataService.save(this.simTime(), this.simDay(), this.locations(), this.citizens());
  }

  exportFile(): void {
    this.dataService.exportToFile(this.simTime(), this.simDay(), this.locations(), this.citizens());
  }

  async importFile(): Promise<boolean> {
    const data = await this.dataService.importFromFile();
    if (!data) return false;
    this.pause();

    // Check if this is a seed-format file (PascalCase: Locations/Citizens)
    const raw = data as any;
    if (raw.Locations && raw.Citizens) {
      this.loadFromSeedData(raw);
    } else {
      this.loadFromSave(data.simTime, data.simDay, data.locations, data.citizens);
    }

    // Spec: loading sets simulation date to today and time to 00:00
    this.simTime.set(0);
    this.simDay.set(1);
    this.startDate = new Date();
    // Clear saved state so the fresh load is clean
    this.dataService.clearSave();
    return true;
  }

  /**
   * Load from a seed-format JSON file (PascalCase keys like world.big.json).
   * Converts the seed data into the internal model.
   */
  private loadFromSeedData(raw: RawWorld): void {
    const locations: Location[] = [];
    const nameToId = new Map<string, number>();

    // Reset ID counters
    this.nextLocationId = 1;
    this.nextCitizenId = 1;

    for (const rl of raw.Locations) {
      const id = this.nextLocationId++;
      nameToId.set(rl.Name, id);
      locations.push({
        id,
        icon: rl.Icon,
        name: rl.Name,
        coordinates: { x: rl.Coord.X, y: rl.Coord.Y },
        type: inferLocationType(rl.Icon),
      });
    }

    this.locations.set(locations);
    this.rebuildLocationMap(locations);

    const homes = locations.filter((l) => l.type === LocationType.Home);
    const citizens: Citizen[] = [];

    for (const rc of raw.Citizens) {
      const homeId = nameToId.get(rc.Home);
      const home = homeId !== undefined ? this.locationMap.get(homeId) : undefined;
      const resolvedHome = home ?? homes[0];

      const schedule = this.convertSchedule(rc.Schedule, nameToId, resolvedHome.id);

      citizens.push({
        id: this.nextCitizenId++,
        icon: rc.Icon,
        firstName: rc.Firstname,
        lastName: rc.Lastname,
        homeId: resolvedHome.id,
        schedule,
        position: { ...resolvedHome.coordinates },
        state: CitizenState.Idle,
        destination: null,
        destinationLocationId: null,
        currentScheduleIndex: 0,
        travelTimeSpent: 0,
        activityTimeSpent: 0,
      });
    }

    this.citizens.set(citizens);
  }

  private loadFromSave(
    simTime: number,
    simDay: number,
    locations: Location[],
    savedCitizens: any[],
  ): void {
    this.simTime.set(simTime);
    this.simDay.set(simDay);
    this.locations.set(locations);
    this.rebuildLocationMap(locations);
    this.nextLocationId = Math.max(...locations.map((l) => l.id), 0) + 1;

    const citizens = this.dataService.hydrateCitizens(savedCitizens, locations);
    this.nextCitizenId = Math.max(...citizens.map((c) => c.id), 0) + 1;
    this.citizens.set(citizens);
  }

  private rebuildLocationMap(locations: Location[]): void {
    this.locationMap.clear();
    for (const l of locations) {
      this.locationMap.set(l.id, l);
    }
  }

  // ── World Generation (from initData JSON) ─────────────────────

  private initWorld(): void {
    const raw = worldData as RawWorld;

    // Build locations with auto-assigned IDs
    const locations: Location[] = [];
    const nameToId = new Map<string, number>();

    for (const rl of raw.Locations) {
      const id = this.nextLocationId++;
      nameToId.set(rl.Name, id);
      locations.push({
        id,
        icon: rl.Icon,
        name: rl.Name,
        coordinates: { x: rl.Coord.X, y: rl.Coord.Y },
        type: inferLocationType(rl.Icon),
      });
    }

    this.locations.set(locations);
    this.rebuildLocationMap(locations);

    // Build citizens
    const homes = locations.filter((l) => l.type === LocationType.Home);
    const citizens: Citizen[] = [];

    for (const rc of raw.Citizens) {
      const homeId = nameToId.get(rc.Home);
      const home = homeId !== undefined ? this.locationMap.get(homeId) : undefined;
      // Fall back to first home if reference not found
      const resolvedHome = home ?? homes[0];

      const schedule = this.convertSchedule(rc.Schedule, nameToId, resolvedHome.id);

      citizens.push({
        id: this.nextCitizenId++,
        icon: rc.Icon,
        firstName: rc.Firstname,
        lastName: rc.Lastname,
        homeId: resolvedHome.id,
        schedule,
        position: { ...resolvedHome.coordinates },
        state: CitizenState.Sleeping,
        destination: null,
        destinationLocationId: null,
        currentScheduleIndex: 0,
        travelTimeSpent: 0,
        activityTimeSpent: 0,
      });
    }

    this.citizens.set(citizens);
  }

  /**
   * Convert raw JSON schedule entries (arrival timestamps) into the app's
   * ScheduleEntry model (time ranges with startTime/endTime).
   *
   * Inserts an implicit "Sleep" block at home before the first entry and
   * a "Sleep" block after the last entry if needed to cover the full day.
   */
  private convertSchedule(
    raw: RawScheduleEntry[],
    nameToId: Map<string, number>,
    homeId: number,
  ): ScheduleEntry[] {
    if (raw.length === 0) {
      // No schedule → sleep all day at home
      return [{ startTime: 0, endTime: 1439, locationId: homeId, activity: 'Sleep' }];
    }

    const schedule: ScheduleEntry[] = [];
    const firstMinute = parseTimeToMinutes(raw[0].Time);

    // Implicit sleep at home from midnight to first entry
    if (firstMinute > 0) {
      schedule.push({
        startTime: 0,
        endTime: firstMinute,
        locationId: homeId,
        activity: 'Sleep',
      });
    }

    // Convert each raw entry into a time-range block
    for (let i = 0; i < raw.length; i++) {
      const startTime = parseTimeToMinutes(raw[i].Time);
      const endTime = i + 1 < raw.length ? parseTimeToMinutes(raw[i + 1].Time) : 1439;
      const locationId = nameToId.get(raw[i].Location) ?? homeId;

      schedule.push({
        startTime,
        endTime,
        locationId,
        activity: raw[i].Activity,
      });
    }

    return schedule;
  }

  /**
   * Create a random citizen (used by the "Add Citizen" button).
   * Derives name/icon pools from the loaded world data.
   */
  private createCitizen(locations: Location[]): Citizen {
    const homes = locations.filter((l) => l.type === LocationType.Home);
    const workplaces = locations.filter((l) => l.type === LocationType.Workplace);
    const infra = locations.filter((l) => l.type === LocationType.Infrastructure);

    const home = homes[Math.floor(Math.random() * homes.length)];
    const workplace =
      workplaces.length > 0 ? workplaces[Math.floor(Math.random() * workplaces.length)] : home;

    // Derive name/icon pools from the seed data
    const raw = worldData as RawWorld;
    const firstNames = [...new Set(raw.Citizens.map((c) => c.Firstname))];
    const lastNames = [...new Set(raw.Citizens.map((c) => c.Lastname))];
    const icons = [...new Set(raw.Citizens.map((c) => c.Icon))];

    const firstName = firstNames[this.nextCitizenId % firstNames.length];
    const lastName = lastNames[this.nextCitizenId % lastNames.length];
    const icon = icons[this.nextCitizenId % icons.length];

    const schedule = this.generateSchedule(home, workplace, infra);

    return {
      id: this.nextCitizenId++,
      icon,
      firstName,
      lastName,
      homeId: home.id,
      schedule,
      position: { ...home.coordinates },
      state: CitizenState.Sleeping,
      destination: null,
      destinationLocationId: null,
      currentScheduleIndex: 0,
      travelTimeSpent: 0,
      activityTimeSpent: 0,
    };
  }

  /**
   * Generate a daily schedule using the new ScheduleEntry model:
   *   { startTime, endTime, locationId, activity }
   *
   * The schedule covers the full 24h (0–1439) and repeats daily.
   * Traveling begins at startTime; once arrived the citizen performs the
   * activity until endTime.
   */
  private generateSchedule(
    home: Location,
    workplace: Location,
    infra: Location[],
  ): ScheduleEntry[] {
    const schedule: ScheduleEntry[] = [];

    // Sleep at home: 00:00 → wake time
    const wakeMinute = 360 + Math.floor(Math.random() * 90); // 06:00–07:30
    schedule.push({
      startTime: 0,
      endTime: wakeMinute,
      locationId: home.id,
      activity: 'Sleep',
    });

    // Work: wake → leave-work time
    const leaveWork = 1020 + Math.floor(Math.random() * 60); // 17:00–18:00
    schedule.push({
      startTime: wakeMinute,
      endTime: leaveWork,
      locationId: workplace.id,
      activity: 'Work',
    });

    // 40% chance to visit an infrastructure location after work
    if (Math.random() < 0.4 && infra.length > 0) {
      const stop = infra[Math.floor(Math.random() * infra.length)];
      const visitEnd = leaveWork + 30 + Math.floor(Math.random() * 30); // 30–60 min visit
      schedule.push({
        startTime: leaveWork,
        endTime: visitEnd,
        locationId: stop.id,
        activity: 'Visit',
      });
      // Head home after visit
      const sleepMinute = 1320 + Math.floor(Math.random() * 60); // 22:00–23:00
      schedule.push({
        startTime: visitEnd,
        endTime: sleepMinute,
        locationId: home.id,
        activity: 'Relax',
      });
      // Night sleep
      schedule.push({
        startTime: sleepMinute,
        endTime: 1439,
        locationId: home.id,
        activity: 'Sleep',
      });
    } else {
      // Go straight home
      const sleepMinute = 1320 + Math.floor(Math.random() * 60); // 22:00–23:00
      schedule.push({
        startTime: leaveWork,
        endTime: sleepMinute,
        locationId: home.id,
        activity: 'Relax',
      });
      // Night sleep
      schedule.push({
        startTime: sleepMinute,
        endTime: 1439,
        locationId: home.id,
        activity: 'Sleep',
      });
    }

    // Sort by startTime (should already be sorted, but be safe)
    schedule.sort((a, b) => a.startTime - b.startTime);
    return schedule;
  }

  addCitizen(): void {
    const locations = this.locations();
    const citizen = this.createCitizen(locations);
    this.citizens.update((c) => [...c, citizen]);
  }

  /** Update a citizen in the array (used by the editor modal). */
  updateCitizenData(updated: Citizen): void {
    this.citizens.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
  }

  /** Remove a citizen by id. */
  removeCitizen(id: number): void {
    this.citizens.update((list) => list.filter((c) => c.id !== id));
  }

  // ── Location CRUD ─────────────────────────────────────────────

  /** Update a location in the array (used by the location editor). */
  updateLocationData(updated: Location): void {
    this.locations.update((list) => list.map((l) => (l.id === updated.id ? updated : l)));
    this.locationMap.set(updated.id, updated);
  }

  /** Add a new location. */
  addLocation(loc: Omit<Location, 'id'>): Location {
    const newLoc: Location = { ...loc, id: this.nextLocationId++ };
    this.locations.update((list) => [...list, newLoc]);
    this.locationMap.set(newLoc.id, newLoc);
    return newLoc;
  }

  /** Remove a location by id. Also clears references from citizens whose homeId matches. */
  removeLocation(id: number): void {
    this.locations.update((list) => list.filter((l) => l.id !== id));
    this.locationMap.delete(id);
  }

  // ── Simulation Control ────────────────────────────────────────

  start(): void {
    if (this.intervalId) return;
    this.isRunning.set(true);
    this.intervalId = setInterval(() => {
      const speed = this.tickSpeed();
      for (let i = 0; i < speed; i++) {
        this.tick();
      }
    }, 50);
  }

  pause(): void {
    this.isRunning.set(false);
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  toggleRunning(): void {
    if (this.isRunning()) {
      this.pause();
    } else {
      this.start();
    }
  }

  stepOnce(): void {
    this.tick();
  }

  setSpeed(speed: number): void {
    this.tickSpeed.set(speed);
  }

  // ── Core Tick ─────────────────────────────────────────────────

  private tick(): void {
    let time = this.simTime();
    time++;
    if (time >= 1440) {
      time = 0;
      this.simDay.update((d) => d + 1);
    }
    this.simTime.set(time);

    this.citizens.update((citizens) => citizens.map((c) => this.updateCitizen({ ...c }, time)));

    // Auto-save every tick
    this.save();
  }

  // ── Citizen tick update (new schedule model) ──────────────────

  /**
   * Determines the active schedule entry for the current time,
   * starts travel at `startTime`, tracks travel + activity time,
   * and transitions state accordingly.
   */
  private updateCitizen(c: Citizen, time: number): Citizen {
    if (c.schedule.length === 0) {
      c.state = CitizenState.Idle;
      return c;
    }

    // Find which schedule entry is active at this time
    const entryIndex = this.findScheduleIndex(c.schedule, time);
    const entry = c.schedule[entryIndex];

    // Detect schedule entry change → reset travel/activity counters
    if (entryIndex !== c.currentScheduleIndex) {
      c.currentScheduleIndex = entryIndex;
      c.travelTimeSpent = 0;
      c.activityTimeSpent = 0;

      // Start traveling to the entry's target location
      const targetLoc = this.locationMap.get(entry.locationId);
      if (targetLoc) {
        const dist = this.distanceTo(c.position, targetLoc.coordinates);
        if (dist > 10) {
          c.state = CitizenState.Traveling;
          c.destination = { ...targetLoc.coordinates };
          c.destinationLocationId = targetLoc.id;
        } else {
          // Already at destination — go straight to activity
          c.state = this.activityState(entry.activity, targetLoc.type);
          c.destination = null;
          c.destinationLocationId = null;
        }
      }
    }

    // ── Movement / state transitions ───────────────────────────
    if (c.state === CitizenState.Traveling && c.destination) {
      c.position = this.moveTowards(c.position, c.destination, MAX_SPEED_M_PER_MIN);
      c.travelTimeSpent++;

      if (this.hasArrived(c)) {
        c.position = c.destination ? { ...c.destination } : c.position;
        c.destination = null;
        c.destinationLocationId = null;
        const targetLoc = this.locationMap.get(entry.locationId);
        c.state = targetLoc
          ? this.activityState(entry.activity, targetLoc.type)
          : CitizenState.Idle;
      }
    } else if (c.state !== CitizenState.Traveling) {
      // Doing the activity at the location
      c.activityTimeSpent++;
    }

    return c;
  }

  /**
   * Find the schedule entry index that contains `time`.
   * Returns the index of the entry where startTime <= time < endTime,
   * or the last entry if time falls past all entries (overnight wrap).
   */
  private findScheduleIndex(schedule: ScheduleEntry[], time: number): number {
    for (let i = 0; i < schedule.length; i++) {
      const e = schedule[i];
      if (time >= e.startTime && time < e.endTime) {
        return i;
      }
    }
    // If time == 1439 and endTime == 1439, pick the last entry
    return schedule.length - 1;
  }

  /**
   * Map an activity label + location type to a CitizenState.
   */
  private activityState(activity: string, locationType: LocationType): CitizenState {
    const lower = activity.toLowerCase();
    if (lower === 'sleep') return CitizenState.Sleeping;
    if (lower === 'work') return CitizenState.Working;
    if (lower === 'visit' || lower === 'shopping') return CitizenState.Visiting;
    // Fallback based on location type
    switch (locationType) {
      case LocationType.Workplace:
        return CitizenState.Working;
      case LocationType.Infrastructure:
        return CitizenState.Visiting;
      default:
        return CitizenState.Idle;
    }
  }

  // ── Helpers ───────────────────────────────────────────────────

  private moveTowards(from: Position, to: Position, speed: number): Position {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist <= speed) return { ...to };
    const ratio = speed / dist;
    return { x: from.x + dx * ratio, y: from.y + dy * ratio };
  }

  private hasArrived(c: Citizen): boolean {
    if (!c.destination) return true;
    return this.distanceTo(c.position, c.destination) < 10;
  }

  private distanceTo(a: Position, b: Position): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  getLocation(id: number): Location | undefined {
    return this.locationMap.get(id);
  }

  /**
   * Compute estimated travel time (minutes) between two positions
   * at the constant 5 km/h speed.
   */
  estimateTravelTime(from: Position, to: Position): number {
    const dist = this.distanceTo(from, to);
    return Math.ceil(dist / MAX_SPEED_M_PER_MIN);
  }
}
