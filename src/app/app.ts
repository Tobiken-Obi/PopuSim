import { Component, inject } from '@angular/core';
import { MapComponent } from './components/map/map.component';
import { ControlsComponent } from './components/controls/controls.component';
import { CitizenEditorComponent } from './components/citizen-editor/citizen-editor.component';
import { LocationEditorComponent } from './components/location-editor/location-editor.component';
import { CitizenListComponent } from './components/citizen-list/citizen-list.component';
import { LocationListComponent } from './components/location-list/location-list.component';
import { SimulationService } from './services/simulation.service';
import { Citizen, Location } from './models/simulation.models';

@Component({
  selector: 'app-root',
  imports: [
    MapComponent,
    ControlsComponent,
    CitizenEditorComponent,
    LocationEditorComponent,
    CitizenListComponent,
    LocationListComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected sim = inject(SimulationService);

  editingCitizenId: number | null = null;
  editingLocationId: number | null = null;

  /** Which side-panel tab is active: 'citizens' or 'locations' */
  activeTab: 'citizens' | 'locations' = 'citizens';

  /** Whether the side panel (citizen/location list) is open */
  sidePanelOpen = true;

  // ── Citizen events ──────────────────────────────────────────

  onCitizenClicked(citizenId: number): void {
    if (this.sim.isRunning()) return; // Editing disabled while running
    this.sim.selectedCitizenId.set(citizenId);
    this.editingCitizenId = citizenId;
  }

  onEditorSaved(citizen: Citizen): void {
    this.sim.updateCitizenData(citizen);
    this.editingCitizenId = null;
    this.sim.selectedCitizenId.set(null);
  }

  onEditorClosed(): void {
    this.editingCitizenId = null;
    this.sim.selectedCitizenId.set(null);
  }

  onEditorDeleted(citizenId: number): void {
    this.sim.removeCitizen(citizenId);
    this.editingCitizenId = null;
    this.sim.selectedCitizenId.set(null);
  }

  // ── Location events ─────────────────────────────────────────

  onLocationClicked(locationId: number): void {
    if (this.sim.isRunning()) return; // Editing disabled while running
    this.sim.selectedLocationId.set(locationId);
    this.editingLocationId = locationId;
  }

  onLocationEditorSaved(location: Location): void {
    this.sim.updateLocationData(location);
    this.editingLocationId = null;
    this.sim.selectedLocationId.set(null);
  }

  onLocationEditorClosed(): void {
    this.editingLocationId = null;
    this.sim.selectedLocationId.set(null);
  }

  onLocationEditorDeleted(locationId: number): void {
    this.sim.removeLocation(locationId);
    this.editingLocationId = null;
    this.sim.selectedLocationId.set(null);
  }
}
