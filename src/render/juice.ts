export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export class JuiceController {
  public hitstopRemaining = 0;
  private trauma = 0;
  public shockwaves: ShockwaveRing[] = [];
  public shakeOffsetX = 0;
  public shakeOffsetY = 0;

  triggerHitstop(seconds = 0.035): void {
    this.hitstopRemaining = Math.max(this.hitstopRemaining, seconds);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  spawnShockwave(x: number, y: number, color: string, maxRadius = 2.6): void {
    this.shockwaves.push({
      x,
      y,
      radius: 0.3,
      maxRadius,
      color,
      life: 0,
      maxLife: 0.34,
    });
  }

  update(rawDt: number): boolean {
    const dt = Math.min(rawDt, 0.05);

    // Update shockwaves & camera shake even during hitstop freeze
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      const t = Math.min(1, sw.life / sw.maxLife);
      sw.radius = 0.3 + (sw.maxRadius - 0.3) * (1 - Math.pow(1 - t, 3));
      if (sw.life >= sw.maxLife) {
        this.shockwaves.splice(i, 1);
      }
    }

    if (this.trauma > 0.001) {
      const mag = this.trauma * this.trauma * 3.8;
      this.shakeOffsetX = (Math.random() * 2 - 1) * mag;
      this.shakeOffsetY = (Math.random() * 2 - 1) * mag;
      this.trauma = Math.max(0, this.trauma - dt * 3.4);
    } else {
      this.trauma = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }

    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - dt);
      return true; // currently frozen in hitstop
    }
    return false;
  }

  reset(): void {
    this.hitstopRemaining = 0;
    this.trauma = 0;
    this.shockwaves = [];
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }
}
