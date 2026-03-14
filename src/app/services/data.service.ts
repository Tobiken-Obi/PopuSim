import { Injectable } from '@angular/core';
import {
  Citizen,
  Location,
  SaveData,
  SavedCitizen,
  CitizenState,
} from '../models/simulation.models';

const STORAGE_KEY = 'population_sim_save';
const SAVE_VERSION = 1;

@Injectable({ providedIn: 'root' })
export class DataService {
  // ── Save to localStorage ──────────────────────────────────────

  save(simTime: number, simDay: number, locations: Location[], citizens: Citizen[]): void {
    const data = this.buildSaveData(simTime, simDay, locations, citizens);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  // ── Load from localStorage ────────────────────────────────────

  load(): SaveData | null {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      const data: SaveData = JSON.parse(raw);
      if (data.version !== SAVE_VERSION) return null;
      return data;
    } catch {
      return null;
    }
  }

  hasSave(): boolean {
    return localStorage.getItem(STORAGE_KEY) !== null;
  }

  clearSave(): void {
    localStorage.removeItem(STORAGE_KEY);
  }

  // ── Export to JSON file download ──────────────────────────────

  exportToFile(simTime: number, simDay: number, locations: Location[], citizens: Citizen[]): void {
    const data = this.buildSaveData(simTime, simDay, locations, citizens);
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `population_sim_day${simDay}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ── Import from JSON file ─────────────────────────────────────

  /**
   * Import a JSON file. Accepts both save-format (camelCase) and
   * seed-format (PascalCase) files. Returns the parsed object or null.
   */
  importFromFile(): Promise<any | null> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const data = JSON.parse(reader.result as string);
            // Accept if it's either a save-format or seed-format JSON
            if (data.version || (data.Locations && data.Citizens)) {
              resolve(data);
            } else {
              resolve(null);
            }
          } catch {
            resolve(null);
          }
        };
        reader.onerror = () => resolve(null);
        reader.readAsText(file);
      };
      input.click();
    });
  }

  // ── Hydrate saved citizens back into full runtime objects ─────

  hydrateCitizens(saved: SavedCitizen[], locations: Location[]): Citizen[] {
    const locMap = new Map(locations.map((l) => [l.id, l]));
    return saved.map((sc) => {
      const home = locMap.get(sc.homeId);
      const startPos = home ? { ...home.coordinates } : { x: 0, y: 0 };
      return {
        id: sc.id,
        icon: sc.icon,
        firstName: sc.firstName,
        lastName: sc.lastName,
        homeId: sc.homeId,
        schedule: sc.schedule,
        position: startPos,
        state: CitizenState.Idle,
        destination: null,
        destinationLocationId: null,
        currentScheduleIndex: 0,
        travelTimeSpent: 0,
        activityTimeSpent: 0,
      };
    });
  }

  // ── Internal ──────────────────────────────────────────────────

  private buildSaveData(
    simTime: number,
    simDay: number,
    locations: Location[],
    citizens: Citizen[],
  ): SaveData {
    return {
      version: SAVE_VERSION,
      simTime,
      simDay,
      locations,
      citizens: citizens.map((c) => this.stripRuntime(c)),
    };
  }

  private stripRuntime(c: Citizen): SavedCitizen {
    return {
      id: c.id,
      icon: c.icon,
      firstName: c.firstName,
      lastName: c.lastName,
      homeId: c.homeId,
      schedule: c.schedule,
    };
  }
}
