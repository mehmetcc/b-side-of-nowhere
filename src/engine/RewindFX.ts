import * as THREE from 'three';

export class RewindFX {
  public active = false;
  public intensity = 0;

  private pulseRemaining = 0;
  private lastNotifiedIntensity = 0;
  private fovDirty = false;
  private readonly onIntensityChange?: (intensity: number) => void;

  constructor(onIntensityChange?: (intensity: number) => void) {
    this.onIntensityChange = onIntensityChange;
  }

  public setActive(active: boolean): void {
    this.active = active;
  }

  public triggerPulse(durationSeconds = 0.85): void {
    this.pulseRemaining = Math.max(this.pulseRemaining, durationSeconds);
  }

  public reset(): void {
    this.active = false;
    this.pulseRemaining = 0;
    this.intensity = 0;
    if (this.lastNotifiedIntensity !== 0) {
      this.lastNotifiedIntensity = 0;
      this.onIntensityChange?.(0);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    baseFov = 48,
  ): number {
    const safeDt = Math.min(dt, 0.1);

    if (this.pulseRemaining > 0) {
      this.pulseRemaining = Math.max(0, this.pulseRemaining - safeDt);
    }

    const engaged = this.active || this.pulseRemaining > 0;
    const target = engaged ? 1 : 0;
    const rate = engaged ? 6.8 : 4.2;
    const alpha = 1 - Math.exp(-rate * safeDt);

    this.intensity = THREE.MathUtils.lerp(this.intensity, target, alpha);
    if (!engaged && this.intensity < 0.002) {
      this.intensity = 0;
    }

    if (this.intensity > 0) {
      const pulseFov =
        baseFov - this.intensity * 4.2 + Math.sin(elapsed * 20) * this.intensity * 1.35;
      if (Math.abs(camera.fov - pulseFov) > 0.01) {
        camera.fov = pulseFov;
        camera.updateProjectionMatrix();
        this.fovDirty = true;
      }

      // Gentle roll tilt applied in camera local space after lookAt
      const rollTilt = Math.sin(elapsed * 8.2) * 0.032 * this.intensity;
      camera.rotateZ(rollTilt);
    } else if (this.fovDirty) {
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
      this.fovDirty = false;
    }

    if (
      Math.abs(this.intensity - this.lastNotifiedIntensity) >= 0.01 ||
      (this.intensity === 0 && this.lastNotifiedIntensity !== 0)
    ) {
      this.lastNotifiedIntensity = this.intensity;
      this.onIntensityChange?.(this.intensity);
    }

    return this.intensity;
  }
}
