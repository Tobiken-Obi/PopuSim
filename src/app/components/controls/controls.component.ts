import { Component, inject } from '@angular/core';
import { SimulationService } from '../../services/simulation.service';

@Component({
  selector: 'app-controls',
  templateUrl: './controls.component.html',
  styleUrl: './controls.component.css',
})
export class ControlsComponent {
  protected sim = inject(SimulationService);

  onSpeedChange(event: Event): void {
    const value = +(event.target as HTMLInputElement).value;
    this.sim.setSpeed(value);
  }

  async onImport(): Promise<void> {
    const ok = await this.sim.importFile();
    if (!ok) {
      alert('Failed to import file. Make sure it is a valid PopulationSim JSON export.');
    }
  }
}
