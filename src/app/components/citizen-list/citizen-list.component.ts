import { Component, inject, output, computed } from '@angular/core';
import { SimulationService } from '../../services/simulation.service';
import { Citizen, CitizenState } from '../../models/simulation.models';

@Component({
  selector: 'app-citizen-list',
  templateUrl: './citizen-list.component.html',
  styleUrl: './citizen-list.component.css',
})
export class CitizenListComponent {
  readonly citizenSelected = output<number>();

  protected sim = inject(SimulationService);

  readonly sortedCitizens = computed(() => {
    return [...this.sim.citizens()].sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
    );
  });

  stateLabel(state: CitizenState): string {
    switch (state) {
      case CitizenState.Sleeping:
        return 'Sleeping';
      case CitizenState.Traveling:
        return 'Traveling';
      case CitizenState.Working:
        return 'Working';
      case CitizenState.Visiting:
        return 'Visiting';
      case CitizenState.Idle:
        return 'Idle';
    }
  }

  stateClass(state: CitizenState): string {
    return state; // enum values match CSS class names
  }

  currentActivity(citizen: Citizen): string {
    if (citizen.schedule.length === 0) return '';
    const entry = citizen.schedule[citizen.currentScheduleIndex];
    return entry?.activity ?? '';
  }

  currentLocationName(citizen: Citizen): string {
    if (citizen.state === CitizenState.Traveling && citizen.destinationLocationId) {
      const loc = this.sim.getLocation(citizen.destinationLocationId);
      return loc ? `-> ${loc.icon} ${loc.name}` : '';
    }
    const entry = citizen.schedule[citizen.currentScheduleIndex];
    if (!entry) return '';
    const loc = this.sim.getLocation(entry.locationId);
    return loc ? `${loc.icon} ${loc.name}` : '';
  }

  onCitizenClick(id: number): void {
    this.citizenSelected.emit(id);
  }
}
