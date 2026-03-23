import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';

interface Beacon {
  id: number;
  name: string;
  lat: number;
  lng: number;
  captured: boolean;
  rarity: 'common' | 'rare' | 'legendary';
}

@Component({
  selector: 'app-root',
  template: `
    <div class="game-shell">
      <div class="bg-grid"></div>
      <header class="hero">
        <p class="eyebrow">Real-World Adventure Game</p>
        <h1>City Hunter: Neon Quest</h1>
        <p class="subtext">
          Walk outside, move around your area, and capture all hidden energy beacons before time runs out.
        </p>
      </header>

      <section class="hud">
        <article class="metric">
          <span>Score</span>
          <strong>{{ score }}</strong>
        </article>
        <article class="metric">
          <span>Captured</span>
          <strong>{{ beaconsCaptured }}/{{ beacons.length || 6 }}</strong>
        </article>
        <article class="metric">
          <span>Distance</span>
          <strong>{{ getDistanceLabel(totalDistanceMeters) }}</strong>
        </article>
        <article class="metric">
          <span>Nearest Beacon</span>
          <strong>{{ getDistanceLabel(nearestBeaconDistance) }}</strong>
        </article>
      </section>

      <section class="progress-row">
        <div class="bar-wrap">
          <label>Mission Progress</label>
          <div class="bar">
            <div class="fill progress" [style.width.%]="getProgressPercent()"></div>
          </div>
        </div>
        <div class="bar-wrap">
          <label>Time Left ({{ timeLeftSeconds }}s)</label>
          <div class="bar">
            <div class="fill time" [style.width.%]="getTimePercent()"></div>
          </div>
        </div>
      </section>

      <section class="actions">
        <button class="primary" (click)="startGame()" [disabled]="gameActive">Start Hunt</button>
        <button class="secondary" (click)="enableCamera()" [disabled]="cameraReady">Enable Camera</button>
        <button class="accent" (click)="usePhotoBoost()" [disabled]="!cameraReady || photoBoostUsed || !gameActive">
          Photo Boost
        </button>
        <button class="ghost" (click)="restart()">Reset</button>
      </section>

      <section class="status" [class.error]="gpsError">
        <p>{{ gpsError || statusMessage }}</p>
      </section>

      <section class="panel-wrap">
        <div class="beacon-panel">
          <h2>Beacon Tracker</h2>
          <div class="beacon-list">
            @for (beacon of beacons; track beacon.id) {
              <article class="beacon" [class.captured]="beacon.captured">
                <div class="left">
                  <span class="dot" [ngClass]="getRarityClass(beacon.rarity)"></span>
                  <div>
                    <h3>{{ beacon.name }}</h3>
                    <small>{{ beacon.rarity | titlecase }}</small>
                  </div>
                </div>
                <strong>{{ beacon.captured ? 'Captured' : 'Active' }}</strong>
              </article>
            }
          </div>
        </div>

        <div class="camera-panel">
          <h2>Immersion Cam</h2>
          <video #cameraPreview autoplay muted playsinline></video>
          <p>Use Photo Boost once during a match for bonus score and extra time.</p>
        </div>
      </section>

      @if (gameOver) {
        <section class="overlay">
          <div class="dialog">
            <h2>{{ won ? 'Victory!' : 'Mission Failed' }}</h2>
            <p>{{ statusMessage }}</p>
            <p>Final Score: <strong>{{ score }}</strong></p>
            <button class="primary" (click)="restart()">Play Again</button>
          </div>
        </section>
      }
    </div>
  `,
  standalone: false,
  styles: [`
    :host {
      display: block;
      min-height: 100vh;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      color: #f4f5ff;
    }

    * {
      box-sizing: border-box;
    }

    .game-shell {
      position: relative;
      min-height: 100vh;
      padding: 2rem 1rem 4rem;
      background:
        radial-gradient(circle at 15% 20%, rgba(73, 142, 255, 0.35), transparent 40%),
        radial-gradient(circle at 80% 0%, rgba(200, 62, 255, 0.3), transparent 40%),
        linear-gradient(160deg, #0a0b1f 0%, #121842 44%, #1e1057 100%);
      overflow: hidden;
    }

    .bg-grid {
      position: absolute;
      inset: 0;
      opacity: 0.2;
      background-image:
        linear-gradient(rgba(255, 255, 255, 0.12) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.12) 1px, transparent 1px);
      background-size: 34px 34px;
      pointer-events: none;
    }

    .hero,
    .hud,
    .progress-row,
    .actions,
    .status,
    .panel-wrap {
      position: relative;
      z-index: 2;
      max-width: 1100px;
      margin: 0 auto;
    }

    .hero h1 {
      margin: 0.3rem 0 0.6rem;
      font-size: clamp(1.9rem, 5vw, 3.1rem);
      letter-spacing: 0.4px;
    }

    .eyebrow {
      text-transform: uppercase;
      letter-spacing: 0.2rem;
      font-size: 0.75rem;
      color: #8ac6ff;
      margin: 0;
    }

    .subtext {
      margin: 0;
      max-width: 760px;
      color: #cfd8ff;
    }

    .hud {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 0.8rem;
      margin-top: 1.2rem;
    }

    .metric {
      border: 1px solid rgba(160, 170, 255, 0.35);
      background: rgba(15, 24, 60, 0.66);
      border-radius: 14px;
      padding: 0.8rem 0.95rem;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      backdrop-filter: blur(6px);
    }

    .metric span {
      display: block;
      font-size: 0.74rem;
      text-transform: uppercase;
      opacity: 0.85;
      letter-spacing: 0.08rem;
    }

    .metric strong {
      font-size: 1.3rem;
    }

    .progress-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.8rem;
      margin-top: 0.9rem;
    }

    .bar-wrap {
      border-radius: 12px;
      padding: 0.7rem;
      background: rgba(5, 10, 35, 0.66);
      border: 1px solid rgba(164, 176, 255, 0.32);
    }

    .bar-wrap label {
      display: block;
      margin-bottom: 0.45rem;
      font-size: 0.82rem;
      color: #c7cdff;
    }

    .bar {
      height: 9px;
      border-radius: 999px;
      background: rgba(220, 231, 255, 0.16);
      overflow: hidden;
    }

    .fill {
      height: 100%;
      border-radius: inherit;
      transition: width 0.25s ease;
    }

    .fill.progress {
      background: linear-gradient(90deg, #3ec9ff, #6dff99);
    }

    .fill.time {
      background: linear-gradient(90deg, #ffd970, #ff6f8c);
    }

    .actions {
      margin-top: 1rem;
      display: flex;
      flex-wrap: wrap;
      gap: 0.65rem;
    }

    button {
      border: 0;
      border-radius: 999px;
      padding: 0.62rem 1.2rem;
      color: #f6f7ff;
      cursor: pointer;
      font-weight: 600;
      transition: transform 0.15s ease, filter 0.2s ease;
    }

    button:disabled {
      cursor: not-allowed;
      opacity: 0.6;
    }

    button:not(:disabled):hover {
      transform: translateY(-1px);
      filter: brightness(1.08);
    }

    .primary { background: linear-gradient(120deg, #2286ff, #37c1ff); }
    .secondary { background: linear-gradient(120deg, #6544ff, #9e4dff); }
    .accent { background: linear-gradient(120deg, #ff7b52, #ff4eb0); }
    .ghost {
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.24);
    }

    .status {
      margin-top: 0.85rem;
      border-radius: 11px;
      padding: 0.7rem 0.9rem;
      background: rgba(33, 93, 187, 0.24);
      border: 1px solid rgba(133, 178, 255, 0.4);
    }

    .status.error {
      background: rgba(186, 39, 74, 0.25);
      border-color: rgba(255, 153, 180, 0.55);
    }

    .status p {
      margin: 0;
    }

    .panel-wrap {
      margin-top: 0.95rem;
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: 0.8rem;
    }

    .beacon-panel,
    .camera-panel {
      border-radius: 14px;
      padding: 0.85rem;
      border: 1px solid rgba(182, 192, 255, 0.3);
      background: rgba(10, 16, 45, 0.72);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
    }

    .beacon-panel h2,
    .camera-panel h2 {
      margin: 0 0 0.65rem;
      font-size: 1rem;
    }

    .beacon-list {
      display: grid;
      gap: 0.6rem;
      max-height: 360px;
      overflow: auto;
    }

    .beacon {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.55rem 0.6rem;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(178, 188, 255, 0.25);
    }

    .beacon.captured {
      background: rgba(66, 180, 133, 0.22);
      border-color: rgba(132, 255, 202, 0.6);
    }

    .left {
      display: flex;
      align-items: center;
      gap: 0.55rem;
    }

    .dot {
      width: 10px;
      height: 10px;
      border-radius: 999px;
      display: inline-block;
      box-shadow: 0 0 8px currentColor;
    }

    .dot.common { color: #74e8ff; background: #74e8ff; }
    .dot.rare { color: #c68cff; background: #c68cff; }
    .dot.legendary { color: #ffd576; background: #ffd576; }

    .beacon h3 {
      margin: 0;
      font-size: 0.92rem;
      line-height: 1.2;
    }

    .beacon small {
      text-transform: uppercase;
      letter-spacing: 0.08rem;
      opacity: 0.8;
      font-size: 0.65rem;
    }

    .camera-panel video {
      width: 100%;
      aspect-ratio: 4 / 3;
      border-radius: 10px;
      border: 1px solid rgba(172, 193, 255, 0.35);
      background: #050915;
      object-fit: cover;
    }

    .camera-panel p {
      margin: 0.6rem 0 0;
      color: #d8ddff;
      font-size: 0.85rem;
    }

    .overlay {
      position: fixed;
      inset: 0;
      z-index: 10;
      display: grid;
      place-items: center;
      background: rgba(4, 8, 26, 0.62);
      backdrop-filter: blur(4px);
    }

    .dialog {
      width: min(90vw, 360px);
      border-radius: 16px;
      text-align: center;
      padding: 1rem 1rem 1.2rem;
      border: 1px solid rgba(180, 197, 255, 0.44);
      background: linear-gradient(165deg, rgba(13, 22, 68, 0.95), rgba(25, 12, 62, 0.95));
      box-shadow: 0 18px 38px rgba(0, 0, 0, 0.5);
    }

    .dialog h2 {
      margin: 0 0 0.45rem;
      font-size: 1.35rem;
    }

    .dialog p {
      margin: 0.4rem 0;
    }

    @media (max-width: 880px) {
      .progress-row,
      .panel-wrap {
        grid-template-columns: 1fr;
      }
    }
  `]
})
export class AppComponent implements OnDestroy {
  @ViewChild('cameraPreview') cameraPreview?: ElementRef<HTMLVideoElement>;

  readonly maxTimeSeconds = 300;
  readonly captureRadiusMeters = 30;

  gameActive = false;
  gameOver = false;
  won = false;
  gpsError = '';
  statusMessage = 'Start the hunt and capture all energy beacons.';

  score = 0;
  combo = 0;
  beaconsCaptured = 0;
  totalDistanceMeters = 0;
  timeLeftSeconds = this.maxTimeSeconds;

  beacons: Beacon[] = [];

  currentLat?: number;
  currentLng?: number;
  nearestBeaconDistance?: number;

  cameraReady = false;
  photoBoostUsed = false;

  private watchId?: number;
  private timerId?: number;
  private lastLat?: number;
  private lastLng?: number;
  private cameraStream?: MediaStream;

  ngOnDestroy(): void {
    this.stopGameWatchers();
    this.stopCamera();
  }

  async startGame(): Promise<void> {
    this.resetState();

    if (!navigator.geolocation) {
      this.gpsError = 'Geolocation is not available on this device.';
      return;
    }

    try {
      const initialPosition = await this.getCurrentPosition();
      this.currentLat = initialPosition.coords.latitude;
      this.currentLng = initialPosition.coords.longitude;
      this.lastLat = this.currentLat;
      this.lastLng = this.currentLng;
      this.beacons = this.generateBeacons(this.currentLat, this.currentLng, 6);

      this.gameActive = true;
      this.statusMessage = 'Move in the real world to collect nearby beacons.';
      this.startTimer();
      this.startPositionWatch();
    } catch (error) {
      this.gpsError = 'Please allow location access to play this game.';
      this.statusMessage = 'Unable to start without location permission.';
    }
  }

  async enableCamera(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.statusMessage = 'Camera is not supported on this browser.';
      return;
    }

    try {
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      });
      const video = this.cameraPreview?.nativeElement;
      if (video) {
        video.srcObject = this.cameraStream;
        await video.play();
      }
      this.cameraReady = true;
      this.statusMessage = 'Camera online. Use Photo Boost once per match.';
    } catch {
      this.statusMessage = 'Camera permission denied.';
    }
  }

  usePhotoBoost(): void {
    if (!this.gameActive || !this.cameraReady || this.photoBoostUsed) {
      return;
    }
    this.photoBoostUsed = true;
    this.score += 120;
    this.timeLeftSeconds = Math.min(this.maxTimeSeconds, this.timeLeftSeconds + 30);
    this.statusMessage = 'Photo Boost activated: +120 score and +30 seconds.';
  }

  getProgressPercent(): number {
    if (!this.beacons.length) {
      return 0;
    }
    return Math.round((this.beaconsCaptured / this.beacons.length) * 100);
  }

  getTimePercent(): number {
    return Math.round((this.timeLeftSeconds / this.maxTimeSeconds) * 100);
  }

  getDistanceLabel(distance?: number): string {
    if (distance === undefined) {
      return '--';
    }
    if (distance < 1000) {
      return `${Math.round(distance)} m`;
    }
    return `${(distance / 1000).toFixed(2)} km`;
  }

  getRarityClass(rarity: Beacon['rarity']): string {
    return rarity;
  }

  restart(): void {
    this.stopGameWatchers();
    this.stopCamera();
    this.resetState();
  }

  private resetState(): void {
    this.stopGameWatchers();
    this.gpsError = '';
    this.gameActive = false;
    this.gameOver = false;
    this.won = false;
    this.statusMessage = 'Start the hunt and capture all energy beacons.';

    this.score = 0;
    this.combo = 0;
    this.beaconsCaptured = 0;
    this.totalDistanceMeters = 0;
    this.timeLeftSeconds = this.maxTimeSeconds;

    this.beacons = [];
    this.currentLat = undefined;
    this.currentLng = undefined;
    this.lastLat = undefined;
    this.lastLng = undefined;
    this.nearestBeaconDistance = undefined;

    this.photoBoostUsed = false;
  }

  private startTimer(): void {
    this.timerId = window.setInterval(() => {
      this.timeLeftSeconds -= 1;
      if (this.timeLeftSeconds <= 0) {
        this.timeLeftSeconds = 0;
        this.finishGame(false, 'Time is up. Try a faster route!');
      }
    }, 1000);
  }

  private startPositionWatch(): void {
    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        this.currentLat = position.coords.latitude;
        this.currentLng = position.coords.longitude;

        if (this.lastLat !== undefined && this.lastLng !== undefined) {
          this.totalDistanceMeters += this.distanceMeters(
            this.lastLat,
            this.lastLng,
            this.currentLat,
            this.currentLng
          );
        }

        this.lastLat = this.currentLat;
        this.lastLng = this.currentLng;

        this.captureNearbyBeacons();
      },
      () => {
        this.gpsError = 'Location updates stopped. Check GPS and signal.';
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000
      }
    );
  }

  private captureNearbyBeacons(): void {
    if (this.currentLat === undefined || this.currentLng === undefined) {
      return;
    }

    let nearest = Number.MAX_SAFE_INTEGER;

    for (const beacon of this.beacons) {
      if (beacon.captured) {
        continue;
      }

      const distance = this.distanceMeters(this.currentLat, this.currentLng, beacon.lat, beacon.lng);
      nearest = Math.min(nearest, distance);

      if (distance <= this.captureRadiusMeters) {
        beacon.captured = true;
        this.beaconsCaptured += 1;
        this.combo += 1;
        this.score += this.scoreForRarity(beacon.rarity) + this.combo * 15;
        this.statusMessage = `Captured ${beacon.name}! Combo x${this.combo}`;
      }
    }

    this.nearestBeaconDistance = Number.isFinite(nearest) ? nearest : undefined;

    if (this.beaconsCaptured === this.beacons.length && this.beacons.length > 0) {
      this.finishGame(true, 'All beacons captured. You are the city champion!');
    }
  }

  private finishGame(won: boolean, message: string): void {
    if (!this.gameActive) {
      return;
    }
    this.won = won;
    this.gameOver = true;
    this.gameActive = false;
    this.statusMessage = message;
    this.stopGameWatchers();
  }

  private stopGameWatchers(): void {
    if (this.timerId !== undefined) {
      window.clearInterval(this.timerId);
      this.timerId = undefined;
    }
    if (this.watchId !== undefined) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = undefined;
    }
  }

  private stopCamera(): void {
    if (this.cameraStream) {
      for (const track of this.cameraStream.getTracks()) {
        track.stop();
      }
      this.cameraStream = undefined;
    }
    this.cameraReady = false;
  }

  private scoreForRarity(rarity: Beacon['rarity']): number {
    if (rarity === 'legendary') {
      return 220;
    }
    if (rarity === 'rare') {
      return 150;
    }
    return 90;
  }

  private generateBeacons(centerLat: number, centerLng: number, count: number): Beacon[] {
    const result: Beacon[] = [];
    const names = ['Aurora', 'Pulse', 'Nova', 'Rift', 'Echo', 'Orbit', 'Zenith', 'Flare'];

    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 40 + Math.random() * 180;
      const dLat = (distance * Math.cos(angle)) / 111320;
      const dLng = (distance * Math.sin(angle)) / (111320 * Math.cos((centerLat * Math.PI) / 180));
      const roll = Math.random();
      const rarity: Beacon['rarity'] =
        roll > 0.88 ? 'legendary' : roll > 0.55 ? 'rare' : 'common';

      result.push({
        id: i + 1,
        name: `${names[i % names.length]} Beacon`,
        lat: centerLat + dLat,
        lng: centerLng + dLng,
        captured: false,
        rarity
      });
    }

    return result;
  }

  private getCurrentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      });
    });
  }

  private distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRadians = (value: number): number => (value * Math.PI) / 180;
    const earthRadius = 6371000;
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadius * c;
  }
}
