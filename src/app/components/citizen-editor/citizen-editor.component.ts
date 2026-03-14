import { Component, input, output, inject, computed, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmModalComponent } from '../confirm-modal/confirm-modal.component';
import { SimulationService } from '../../services/simulation.service';
import {
  Citizen,
  CitizenState,
  ScheduleEntry,
  Location,
  MAX_SPEED_M_PER_MIN,
} from '../../models/simulation.models';

@Component({
  selector: 'app-citizen-editor',
  imports: [FormsModule, ConfirmModalComponent],
  templateUrl: './citizen-editor.component.html',
  styleUrl: './citizen-editor.component.css',
})
export class CitizenEditorComponent implements OnInit {
  readonly citizenId = input.required<number>();
  readonly closed = output<void>();
  readonly saved = output<Citizen>();
  readonly deleted = output<number>();

  private sim = inject(SimulationService);

  allLocations = computed(() => this.sim.locations());

  /** Live status of the citizen, auto-updates during simulation. */
  liveStatus = computed(() => {
    const citizen = this.sim.citizens().find((c) => c.id === this.citizenId());
    return citizen?.state ?? CitizenState.Idle;
  });

  /** All unique activity strings from all citizens (for autocomplete). */
  activitySuggestions = computed(() => {
    const activities = new Set<string>();
    for (const c of this.sim.citizens()) {
      for (const e of c.schedule) {
        if (e.activity) activities.add(e.activity);
      }
    }
    return [...activities].sort();
  });

  showDeleteConfirm = false;
  showUnsavedConfirm = false;

  /** Icon picker state */
  showIconPicker = false;
  readonly citizenIcons = ['👦', '👧', '👨', '👩', '👴', '👵'];

  // Working copy — mutations happen here, only committed on Save
  draft!: Citizen;
  /** Snapshot of the original for dirty-checking */
  private originalSnapshot = '';

  ngOnInit(): void {
    const citizen = this.sim.citizens().find((c) => c.id === this.citizenId());
    if (citizen) {
      // Deep clone so mutations don't leak
      this.draft = JSON.parse(JSON.stringify(citizen));
      this.originalSnapshot = JSON.stringify(this.draft);
    }
  }

  /** Check if there are unsaved changes. */
  get isDirty(): boolean {
    return JSON.stringify(this.draft) !== this.originalSnapshot;
  }

  // ── HH:MM helpers ──────────────────────────────────────────

  minutesToHHMM(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }

  onTimeChange(entry: ScheduleEntry, field: 'startTime' | 'endTime', value: string): void {
    const parts = value.split(':');
    if (parts.length === 2) {
      const h = parseInt(parts[0], 10) || 0;
      const m = parseInt(parts[1], 10) || 0;
      entry[field] = Math.max(0, Math.min(1439, h * 60 + m));
    }
    this.autoSortSchedule();
  }

  /** Format travel/spend/total as 0h00 format per spec. */
  formatDuration(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h${m.toString().padStart(2, '0')}`;
  }

  // ── Schedule calculations ──────────────────────────────────

  /** Estimated travel time for a schedule entry (minutes). */
  computeTravelTime(entry: ScheduleEntry): number {
    if (!this.draft) return 0;
    const idx = this.draft.schedule.indexOf(entry);
    let fromLoc: Location | undefined;
    if (idx <= 0) {
      fromLoc = this.sim.getLocation(this.draft.homeId);
    } else {
      fromLoc = this.sim.getLocation(this.draft.schedule[idx - 1].locationId);
    }
    const toLoc = this.sim.getLocation(entry.locationId);
    if (!fromLoc || !toLoc) return 0;
    const dist = Math.sqrt(
      (toLoc.coordinates.x - fromLoc.coordinates.x) ** 2 +
        (toLoc.coordinates.y - fromLoc.coordinates.y) ** 2,
    );
    return Math.ceil(dist / MAX_SPEED_M_PER_MIN);
  }

  /** Time spent at location = total - travel */
  computeSpendTime(entry: ScheduleEntry): number {
    const total = this.computeTotalTime(entry);
    const travel = this.computeTravelTime(entry);
    return Math.max(0, total - travel);
  }

  /** Total time for this schedule entry. */
  computeTotalTime(entry: ScheduleEntry): number {
    const idx = this.draft.schedule.indexOf(entry);
    const nextStart = idx + 1 < this.draft.schedule.length
      ? this.draft.schedule[idx + 1].startTime
      : 1440; // wraps to next day
    return nextStart - entry.startTime;
  }

  /** Check if travel time exceeds the available slot (unreachable). */
  isConflict(entry: ScheduleEntry): boolean {
    const total = this.computeTotalTime(entry);
    const travel = this.computeTravelTime(entry);
    return travel > total && total > 0;
  }

  /** Whether any schedule entry has a conflict. */
  get hasConflicts(): boolean {
    return this.draft?.schedule.some((e) => this.isConflict(e)) ?? false;
  }

  // ── Auto-sort on every edit ────────────────────────────────

  autoSortSchedule(): void {
    if (!this.draft) return;
    this.draft.schedule.sort((a, b) => a.startTime - b.startTime);
  }

  onLocationChange(): void {
    this.autoSortSchedule();
  }

  // ── Icon picker ────────────────────────────────────────────

  selectIcon(icon: string): void {
    this.draft.icon = icon;
    this.showIconPicker = false;
  }

  // ── CRUD ───────────────────────────────────────────────────

  addEntry(): void {
    const last = this.draft.schedule[this.draft.schedule.length - 1];
    const start = last ? last.startTime + this.computeTotalTime(last) : 0;
    this.draft.schedule.push({
      startTime: Math.min(start, 1439),
      endTime: Math.min(start + 60, 1439),
      locationId: this.draft.homeId,
      activity: 'Idle',
    });
    this.autoSortSchedule();
  }

  removeEntry(index: number): void {
    this.draft.schedule.splice(index, 1);
  }

  onSave(): void {
    if (this.hasConflicts) return; // Prevent saving with unreachable targets
    // Ensure homeId is a number (select returns string)
    this.draft.homeId = +this.draft.homeId;
    for (const entry of this.draft.schedule) {
      entry.locationId = +entry.locationId;
    }
    this.autoSortSchedule();
    this.saved.emit(this.draft);
  }

  onClose(): void {
    if (this.isDirty) {
      this.showUnsavedConfirm = true;
    } else {
      this.closed.emit();
    }
  }

  onDiscardConfirmed(): void {
    this.showUnsavedConfirm = false;
    this.closed.emit();
  }

  stateLabel(state: CitizenState): string {
    switch (state) {
      case CitizenState.Sleeping: return 'Sleeping';
      case CitizenState.Traveling: return 'Traveling';
      case CitizenState.Working: return 'Working';
      case CitizenState.Visiting: return 'Visiting';
      case CitizenState.Idle: return 'Idle';
    }
  }

  onDeleteConfirmed(): void {
    this.deleted.emit(this.draft.id);
  }
}
