import {afterNextRender, Component, ElementRef, inject, OnDestroy, OnInit, output, ViewChild,} from '@angular/core';
import {SimulationService} from '../../services/simulation.service';
import {CitizenState, LocationType, MAP_SIZE} from '../../models/simulation.models';

@Component({
  selector: 'app-map',
  templateUrl: './map.component.html',
  styleUrl: './map.component.css',
})
export class MapComponent implements OnInit, OnDestroy {
  @ViewChild('mapCanvas', { static: true })
  canvasRef!: ElementRef<HTMLCanvasElement>;

  readonly citizenClicked = output<number>();
  readonly locationClicked = output<number>();

  private sim = inject(SimulationService);
  private animFrameId = 0;

  /** Logical (CSS-pixel) size of the square canvas. */
  private canvasSize = 700;
  /** Cached devicePixelRatio for HiDPI rendering. */
  private dpr = 1;

  constructor() {
    afterNextRender(() => {
      this.resizeCanvas();
      window.addEventListener('resize', this.onResize);
    });
  }

  ngOnInit(): void {
    this.renderLoop();
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.onResize);
  }

  // ── Click hit-testing ─────────────────────────────────────────

  onCanvasClick(event: MouseEvent): void {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();

    // Convert mouse position to logical (CSS-pixel) coordinates
    const mouseX = (event.clientX - rect.left) * (this.canvasSize / rect.width);
    const mouseY = (event.clientY - rect.top) * (this.canvasSize / rect.height);

    // ── Check citizens first (they render on top) ───────────────
    const citizenIconSize = Math.max(10, this.canvasSize / 70);
    const citizenHitRadius = citizenIconSize * 0.8;
    const citizens = this.sim.citizens();

    for (let i = citizens.length - 1; i >= 0; i--) {
      const c = citizens[i];
      const cx = this.toCanvas(c.position.x);
      const cy = this.toCanvas(c.position.y);
      const dx = mouseX - cx;
      const dy = mouseY - cy;
      if (dx * dx + dy * dy <= citizenHitRadius * citizenHitRadius) {
        this.citizenClicked.emit(c.id);
        return;
      }
    }

    // ── Check locations ─────────────────────────────────────────
    const locIconSize = Math.max(12, this.canvasSize / 60);
    const locHitRadius = locIconSize * 0.8;
    const locations = this.sim.locations();

    for (let i = locations.length - 1; i >= 0; i--) {
      const loc = locations[i];
      const lx = this.toCanvas(loc.coordinates.x);
      const ly = this.toCanvas(loc.coordinates.y);
      const dx = mouseX - lx;
      const dy = mouseY - ly;
      if (dx * dx + dy * dy <= locHitRadius * locHitRadius) {
        this.locationClicked.emit(loc.id);
        return;
      }
    }
  }

  // ── Rendering ─────Speed: 60x────────────────────────────────────────────

  private onResize = (): void => {
    this.resizeCanvas();
  };

  private resizeCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    const host = canvas.parentElement;
    if (!host) return;

    const dpr = window.devicePixelRatio || 1;
    this.dpr = dpr;

    // Logical square size (CSS pixels)
    const size = Math.floor(Math.min(host.clientWidth, host.clientHeight));
    this.canvasSize = size;

    // Set CSS display size
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    // Set backing-store resolution (physical pixels)
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
  }

  private renderLoop(): void {
    this.draw();
    this.animFrameId = requestAnimationFrame(() => this.renderLoop());
  }

  private toCanvas(val: number): number {
    return (val / MAP_SIZE) * this.canvasSize;
  }

  private draw(): void {
    const canvas = this.canvasRef.nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = this.canvasSize;
    const dpr = this.dpr;

    // Reset transform and scale for HiDPI
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, size, size);

    // Background
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, size, size);

    // Grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const pos = (i / 10) * size;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }

    // Grid labels
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.font = '10px monospace';
    for (let i = 0; i <= 10; i++) {
      const pos = (i / 10) * size;
      ctx.fillText(`${i}km`, pos + 2, 12);
      if (i > 0) ctx.fillText(`${i}km`, 2, pos - 2);
    }

    // ── Locations ───────────────────────────────────────────────
    const locations = this.sim.locations();
    const iconSize = Math.max(12, size / 60);
    const selectedLocId = this.sim.selectedLocationId();

    for (const loc of locations) {
      const lx = this.toCanvas(loc.coordinates.x);
      const ly = this.toCanvas(loc.coordinates.y);

      const isSelected = loc.id === selectedLocId;

      // Background tint based on type
      let bgColor: string;
      switch (loc.type) {
        case LocationType.Home:
          bgColor = 'rgba(78, 204, 163, 0.25)';
          break;
        case LocationType.Workplace:
          bgColor = 'rgba(233, 69, 96, 0.25)';
          break;
        case LocationType.Infrastructure:
          bgColor = 'rgba(245, 166, 35, 0.25)';
          break;
      }

      // Highlight ring for selected location
      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(lx, ly, iconSize * 1.0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw background circle
      ctx.fillStyle = bgColor;
      ctx.beginPath();
      ctx.arc(lx, ly, iconSize * 0.7, 0, Math.PI * 2);
      ctx.fill();

      // Draw icon emoji
      ctx.font = `${iconSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(loc.icon, lx, ly);

      // Name label
      ctx.font = '9px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.fillText(loc.name, lx + iconSize * 0.8, ly + 3);
    }

    // ── Citizens ────────────────────────────────────────────────
    const citizens = this.sim.citizens();
    const citizenIconSize = Math.max(10, size / 70);
    const selectedCitId = this.sim.selectedCitizenId();

    for (const c of citizens) {
      const cx = this.toCanvas(c.position.x);
      const cy = this.toCanvas(c.position.y);

      const isSelected = c.id === selectedCitId;

      // Draw travel line
      if (c.state === CitizenState.Traveling && c.destination) {
        const dx = this.toCanvas(c.destination.x);
        const dy = this.toCanvas(c.destination.y);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }

      // State ring color
      let ringColor: string;
      switch (c.state) {
        case CitizenState.Sleeping:
          ringColor = '#6c63ff';
          break;
        case CitizenState.Traveling:
          ringColor = '#ffffff';
          break;
        case CitizenState.Working:
          ringColor = '#e94560';
          break;
        case CitizenState.Visiting:
          ringColor = '#f5a623';
          break;
        case CitizenState.Idle:
          ringColor = '#4ecca3';
          break;
      }

      // Highlight glow for selected citizen
      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#ffdd57';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(cx, cy, citizenIconSize * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Ring around citizen
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, citizenIconSize * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      // Citizen icon emoji (slightly larger if selected)
      const drawSize = isSelected ? citizenIconSize * 1.3 : citizenIconSize;
      ctx.font = `${drawSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.icon, cx, cy);
    }

    // ── Time overlay (dynamically sized, pinned to bottom-right) ──
    const overlayText = `${this.sim.formattedDate()}  Day ${this.sim.simDay()}  ${this.sim.formattedTime()}`;
    const overlayFont = `${Math.max(11, Math.round(size / 50))}px monospace`;
    ctx.font = overlayFont;
    const textWidth = ctx.measureText(overlayText).width;
    const padX = 8;
    const padY = 6;
    const boxW = textWidth + padX * 2;
    const boxH = Math.max(11, Math.round(size / 50)) + padY * 2;
    const boxX = size - boxW - 4;
    const boxY = size - boxH - 4;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    // Rounded rect
    const r = 4;
    ctx.beginPath();
    ctx.moveTo(boxX + r, boxY);
    ctx.lineTo(boxX + boxW - r, boxY);
    ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
    ctx.lineTo(boxX + boxW, boxY + boxH - r);
    ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
    ctx.lineTo(boxX + r, boxY + boxH);
    ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
    ctx.lineTo(boxX, boxY + r);
    ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(overlayText, boxX + padX, boxY + boxH / 2);
  }
}
