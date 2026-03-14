import { Component, inject, output, computed } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { SimulationService } from '../../services/simulation.service';
import { LocationType } from '../../models/simulation.models';

@Component({
  selector: 'app-location-list',
  imports: [DecimalPipe],
  templateUrl: './location-list.component.html',
  styleUrl: './location-list.component.css',
})
export class LocationListComponent {
  readonly locationSelected = output<number>();

  protected sim = inject(SimulationService);

  readonly sortedLocations = computed(() => {
    return [...this.sim.locations()].sort((a, b) => a.name.localeCompare(b.name));
  });

  typeLabel(type: LocationType): string {
    switch (type) {
      case LocationType.Home:
        return 'Home';
      case LocationType.Workplace:
        return 'Workplace';
      case LocationType.Infrastructure:
        return 'Infrastructure';
    }
  }

  typeClass(type: LocationType): string {
    return type; // enum values match CSS class names
  }

  /** Count citizens currently at or heading to this location. */
  citizenCount(locationId: number): number {
    return this.sim.citizens().filter((c) => {
      const entry = c.schedule[c.currentScheduleIndex];
      return entry?.locationId === locationId;
    }).length;
  }

  onLocationClick(id: number): void {
    this.locationSelected.emit(id);
  }
}
