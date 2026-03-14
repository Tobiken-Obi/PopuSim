import { Component, input, output, inject, computed, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmModalComponent } from '../confirm-modal/confirm-modal.component';
import { SimulationService } from '../../services/simulation.service';
import { Location, LocationType, MAP_SIZE } from '../../models/simulation.models';

@Component({
  selector: 'app-location-editor',
  imports: [FormsModule, ConfirmModalComponent],
  templateUrl: './location-editor.component.html',
  styleUrl: './location-editor.component.css',
})
export class LocationEditorComponent implements OnInit {
  readonly locationId = input.required<number>();
  readonly closed = output<void>();
  readonly saved = output<Location>();
  readonly deleted = output<number>();

  private sim = inject(SimulationService);

  showDeleteConfirm = false;
  showUnsavedConfirm = false;

  locationTypes = [
    { value: LocationType.Home, label: 'Home' },
    { value: LocationType.Workplace, label: 'Workplace' },
    { value: LocationType.Infrastructure, label: 'Infrastructure' },
  ];

  readonly mapSize = MAP_SIZE;

  /** Icon picker state */
  showIconPicker = false;
  readonly locationIcons = [
    '🏠', '🏡', '🏢', '🏭',
    '🏥', '🏫', '🏋️', '🎬', '🛒', '☕', '📚', '🚓', '🚒', '⛪', '🏨',
  ];

  // Working copy
  draft!: Location;
  /** Snapshot of the original for dirty-checking */
  private originalSnapshot = '';

  /** Number of citizens who have this location as their home. */
  residentCount = 0;

  /** Number of citizens whose schedule references this location. */
  scheduledCount = 0;

  /** Validation errors */
  nameError = '';
  coordXError = '';
  coordYError = '';

  ngOnInit(): void {
    const location = this.sim.locations().find((l) => l.id === this.locationId());
    if (location) {
      this.draft = JSON.parse(JSON.stringify(location));
      this.originalSnapshot = JSON.stringify(this.draft);
    }

    // Compute usage stats
    const id = this.locationId();
    const citizens = this.sim.citizens();
    this.residentCount = citizens.filter((c) => c.homeId === id).length;
    this.scheduledCount = citizens.filter((c) =>
      c.schedule.some((e) => e.locationId === id),
    ).length;
  }

  /** Check if there are unsaved changes. */
  get isDirty(): boolean {
    return JSON.stringify(this.draft) !== this.originalSnapshot;
  }

  /** Whether all validations pass. */
  get hasErrors(): boolean {
    this.validate();
    return !!(this.nameError || this.coordXError || this.coordYError);
  }

  // ── Icon picker ────────────────────────────────────────────────

  selectIcon(icon: string): void {
    this.draft.icon = icon;
    this.showIconPicker = false;
  }

  // ── Validation ─────────────────────────────────────────────────

  validate(): void {
    // Name uniqueness
    const otherLocations = this.sim.locations().filter((l) => l.id !== this.draft.id);
    const nameTrimmed = this.draft.name.trim();
    if (!nameTrimmed) {
      this.nameError = 'Name is required';
    } else if (otherLocations.some((l) => l.name.trim().toLowerCase() === nameTrimmed.toLowerCase())) {
      this.nameError = 'Name already exists';
    } else {
      this.nameError = '';
    }

    // Coordinate validation (programmatic, 0-10000)
    const x = this.draft.coordinates.x;
    if (x == null || x < 0 || x > MAP_SIZE) {
      this.coordXError = `X must be 0–${MAP_SIZE}`;
    } else {
      this.coordXError = '';
    }

    const y = this.draft.coordinates.y;
    if (y == null || y < 0 || y > MAP_SIZE) {
      this.coordYError = `Y must be 0–${MAP_SIZE}`;
    } else {
      this.coordYError = '';
    }
  }

  // ── CRUD ───────────────────────────────────────────────────────

  onSave(): void {
    this.validate();
    if (this.nameError || this.coordXError || this.coordYError) return;
    // Clamp coordinates programmatically just in case
    this.draft.coordinates.x = Math.max(0, Math.min(MAP_SIZE, this.draft.coordinates.x));
    this.draft.coordinates.y = Math.max(0, Math.min(MAP_SIZE, this.draft.coordinates.y));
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

  onDeleteConfirmed(): void {
    this.deleted.emit(this.draft.id);
  }
}
