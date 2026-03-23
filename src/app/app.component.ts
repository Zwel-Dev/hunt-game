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
          Six beacons spawn in a ring around you (roughly 50–210&nbsp;m). Walk to each marker; capture radius is
          {{ captureRadiusMeters }}&nbsp;m. Chain captures to grow your combo bonus before it times out.
        </p>
      </header>

      <section class="hud">
        <article class="metric">
          <span>Score</span>
          <strong>{{ score }}</strong>
        </article>
        <article class="metric">
          <span>Combo</span>
          <strong>x{{ combo }}</strong>
          @if (gameActive && combo > 0) {
            <small class="metric-hint">Resets after {{ comboSecondsLeft }}s idle</small>
          }
        </article>
        <article class="metric">
          <span>Captured</span>
          <strong>{{ beaconsCaptured }}/{{ beacons.length || 6 }}</strong>
        </article>
        <article class="metric">
          <span>Distance walked</span>
          <strong>{{ getDistanceLabel(totalDistanceMeters) }}</strong>
        </article>
        <article class="metric">
          <span>Nearest beacon</span>
          <strong>{{ getDistanceLabel(nearestBeaconDistance) }}</strong>
        </article>
        @if (gameActive) {
          <article class="metric metric-compass">
            <span>Head toward</span>
            <div class="compass-row">
              <div class="compass-face" aria-hidden="true">
                <span class="rose-n">N</span>
                <div class="compass-needle" [style.transform]="'rotate(' + compassRotationDeg + 'deg)'"></div>
              </div>
              <strong>{{ headingLabel }}</strong>
            </div>
          </article>
        }
      </section>

      <section class="progress-row">
        <div class="bar-wrap">
          <label>Mission Progress</label>
          <div class="bar">
            <div class="fill progress" [style.width.%]="getProgressPercent()"></div>
          </div>
        </div>
        <div class="bar-wrap">
          <label>Time left ({{ timeLeftSeconds }}s)</label>
          <div class="bar">
            <div class="fill time" [style.width.%]="getTimePercent()"></div>
          </div>
        </div>
      </section>

      @if (gameActive && !gameOver) {
        <section class="signal-section">
          <label>Proximity to nearest uncaptured beacon</label>
          <div class="bar signal-bar">
            <div
              class="fill signal"
              [class.signal-hot]="getSignalPercent() >= 85"
              [style.width.%]="getSignalPercent()"
            ></div>
          </div>
          <p class="signal-caption">{{ proximityCaption }}</p>
        </section>
      }

      <section class="actions">
        <button
          type="button"
          class="primary"
          (click)="startGame()"
          [disabled]="gameActive"
          aria-label="Start the hunt"
        >
          Start Hunt
        </button>
        @if (gameActive && !gameOver) {
          <button type="button" class="secondary" (click)="togglePause()" [attr.aria-label]="paused ? 'Resume' : 'Pause'">
            {{ paused ? 'Resume' : 'Pause' }}
          </button>
        }
        <button
          type="button"
          class="secondary"
          (click)="enableCamera()"
          [disabled]="cameraReady"
          aria-label="Enable camera for photo boost"
        >
          Enable Camera
        </button>
        <button
          type="button"
          class="accent"
          (click)="usePhotoBoost()"
          [disabled]="!cameraReady || photoBoostUsed || !gameActive || paused"
          aria-label="Photo boost: bonus score and time"
        >
          Photo Boost
        </button>
        <button type="button" class="ghost" (click)="restart()" aria-label="Reset game">Reset</button>
      </section>

      <section class="status" [class.error]="gpsError" [class.paused]="paused && gameActive">
        <p>{{ gpsError || statusMessage }}</p>
      </section>

      <section class="panel-wrap">
        <div class="beacon-panel">
          <h2>Beacon Tracker</h2>
          <div class="beacon-list">
            @for (beacon of beacons; track beacon.id) {
              <article
                class="beacon"
                [class.captured]="beacon.captured"
                [class.nearest-active]="gameActive && !beacon.captured && beacon.id === nearestBeaconId"
              >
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

    .metric-hint {
      display: block;
      margin-top: 0.25rem;
      font-size: 0.65rem;
      opacity: 0.75;
      letter-spacing: 0.04rem;
      text-transform: uppercase;
    }

    .metric-compass .compass-row {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      margin-top: 0.2rem;
    }

    .compass-face {
      position: relative;
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 1px solid rgba(160, 200, 255, 0.45);
      background: radial-gradient(circle at 50% 35%, rgba(80, 140, 255, 0.25), rgba(5, 12, 40, 0.9));
      flex-shrink: 0;
    }

    .rose-n {
      position: absolute;
      top: 3px;
      left: 50%;
      transform: translateX(-50%);
      font-size: 0.55rem;
      font-weight: 700;
      color: #9ec8ff;
      letter-spacing: 0.06rem;
    }

    .compass-needle {
      position: absolute;
      left: 50%;
      bottom: 50%;
      width: 0;
      height: 0;
      margin-left: -5px;
      border-left: 5px solid transparent;
      border-right: 5px solid transparent;
      border-bottom: 18px solid #ff6b8a;
      transform-origin: 50% 100%;
      filter: drop-shadow(0 0 4px rgba(255, 100, 140, 0.7));
    }

    .signal-section {
      position: relative;
      z-index: 2;
      max-width: 1100px;
      margin: 0.75rem auto 0;
      padding: 0.65rem 0.85rem;
      border-radius: 12px;
      background: rgba(5, 10, 35, 0.55);
      border: 1px solid rgba(164, 176, 255, 0.28);
    }

    .signal-section label {
      display: block;
      margin-bottom: 0.35rem;
      font-size: 0.78rem;
      color: #c7cdff;
    }

    .signal-bar {
      height: 10px;
    }

    .fill.signal {
      background: linear-gradient(90deg, #4a6fff, #3ec9ff);
      box-shadow: 0 0 12px rgba(62, 201, 255, 0.35);
    }

    .fill.signal.signal-hot {
      background: linear-gradient(90deg, #ffd970, #ff6f8c);
      box-shadow: 0 0 14px rgba(255, 120, 150, 0.45);
    }

    .signal-caption {
      margin: 0.45rem 0 0;
      font-size: 0.8rem;
      color: #d0d8ff;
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

    .status.paused {
      border-color: rgba(200, 190, 255, 0.55);
      background: rgba(80, 60, 160, 0.28);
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

    .beacon.nearest-active {
      border-color: rgba(255, 180, 100, 0.85);
      box-shadow: 0 0 0 1px rgba(255, 200, 120, 0.35), 0 4px 18px rgba(255, 140, 80, 0.2);
      animation: beacon-pulse 2.2s ease-in-out infinite;
    }

    @keyframes beacon-pulse {
      0%, 100% { box-shadow: 0 0 0 1px rgba(255, 200, 120, 0.35), 0 4px 18px rgba(255, 140, 80, 0.2); }
      50% { box-shadow: 0 0 0 3px rgba(255, 200, 120, 0.45), 0 6px 22px rgba(255, 140, 80, 0.35); }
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
  /** Combo multiplier resets if no capture within this window (seconds). */
  readonly comboDecaySeconds = 45;

  gameActive = false;
  gameOver = false;
  won = false;
  paused = false;
  gpsError = '';
  statusMessage = 'Start the hunt and capture all energy beacons.';

  score = 0;
  combo = 0;
  comboSecondsLeft = 0;
  beaconsCaptured = 0;
  totalDistanceMeters = 0;
  timeLeftSeconds = this.maxTimeSeconds;

  beacons: Beacon[] = [];

  currentLat?: number;
  currentLng?: number;
  nearestBeaconDistance?: number;
  nearestBeaconId?: number;
  headingLabel = '—';
  compassRotationDeg = 0;
  proximityCaption = '';

  cameraReady = false;
  photoBoostUsed = false;

  private watchId?: number;
  private timerId?: number;
  private lastLat?: number;
  private lastLng?: number;
  private cameraStream?: MediaStream;
  private lastCaptureAt?: number;
  private pauseStartedAt?: number;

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
      this.paused = false;
      this.pauseStartedAt = undefined;

      this.gameActive = true;
      this.statusMessage = 'Move in the real world to collect nearby beacons.';
      this.startTimer();
      this.startPositionWatch();
      this.captureNearbyBeacons();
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
    if (!this.gameActive || this.paused || !this.cameraReady || this.photoBoostUsed) {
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

  getSignalPercent(): number {
    if (!this.gameActive || this.nearestBeaconDistance === undefined) {
      return 0;
    }
    const d = this.nearestBeaconDistance;
    if (d <= this.captureRadiusMeters) {
      return 100;
    }
    const far = 220;
    const near = this.captureRadiusMeters;
    if (d >= far) {
      return 0;
    }
    return Math.round(((far - d) / (far - near)) * 100);
  }

  togglePause(): void {
    if (!this.gameActive || this.gameOver) {
      return;
    }
    if (this.paused) {
      const start = this.pauseStartedAt;
      this.paused = false;
      this.pauseStartedAt = undefined;
      if (start !== undefined && this.lastCaptureAt !== undefined) {
        this.lastCaptureAt += Date.now() - start;
      }
      this.statusMessage = 'Resumed — close the distance to the highlighted beacon.';
    } else {
      this.paused = true;
      this.pauseStartedAt = Date.now();
      this.statusMessage = 'Paused — timer and combo clock are frozen.';
    }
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
    this.nearestBeaconId = undefined;
    this.headingLabel = '—';
    this.compassRotationDeg = 0;
    this.proximityCaption = '';
    this.comboSecondsLeft = 0;
    this.paused = false;
    this.lastCaptureAt = undefined;

    this.photoBoostUsed = false;
  }

  private startTimer(): void {
    this.timerId = window.setInterval(() => {
      if (this.paused) {
        return;
      }
      this.tickComboDecay();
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
        if (this.paused) {
          return;
        }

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
    if (this.paused || this.currentLat === undefined || this.currentLng === undefined) {
      return;
    }

    let nearest = Number.MAX_SAFE_INTEGER;
    let nearestId: number | undefined;

    for (const beacon of this.beacons) {
      if (beacon.captured) {
        continue;
      }
      const distance = this.distanceMeters(this.currentLat, this.currentLng, beacon.lat, beacon.lng);
      if (distance < nearest) {
        nearest = distance;
        nearestId = beacon.id;
      }
    }

    let capturedThisTick = false;
    for (const beacon of this.beacons) {
      if (beacon.captured) {
        continue;
      }

      const distance = this.distanceMeters(this.currentLat, this.currentLng, beacon.lat, beacon.lng);

      if (distance <= this.captureRadiusMeters) {
        beacon.captured = true;
        this.beaconsCaptured += 1;
        this.combo += 1;
        this.lastCaptureAt = Date.now();
        this.tickComboDecay();
        this.score += this.scoreForRarity(beacon.rarity) + this.combo * 15;
        this.statusMessage = `Captured ${beacon.name}! Combo x${this.combo}`;
        capturedThisTick = true;
      }
    }

    if (capturedThisTick) {
      this.pulseCaptureFeedback();
    }

    if (nearest === Number.MAX_SAFE_INTEGER) {
      this.nearestBeaconDistance = undefined;
      this.nearestBeaconId = undefined;
      this.headingLabel = '—';
      this.compassRotationDeg = 0;
      this.proximityCaption = 'All signals acquired.';
    } else {
      this.nearestBeaconDistance = nearest;
      this.nearestBeaconId = nearestId;
      this.updateNavigationHints(nearestId, nearest);
    }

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
    this.paused = false;
    this.pauseStartedAt = undefined;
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
    const sector = (Math.PI * 2) / count;

    for (let i = 0; i < count; i += 1) {
      const baseAngle = i * sector;
      const angle = baseAngle + (Math.random() - 0.5) * sector * 0.75;
      const distance = 50 + Math.random() * 160;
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

  private tickComboDecay(): void {
    if (!this.gameActive || this.gameOver) {
      return;
    }
    if (this.combo <= 0 || this.lastCaptureAt === undefined) {
      this.comboSecondsLeft = 0;
      return;
    }
    const decayMs = this.comboDecaySeconds * 1000;
    const elapsed = Date.now() - this.lastCaptureAt;
    const remaining = decayMs - elapsed;
    if (remaining <= 0) {
      this.combo = 0;
      this.comboSecondsLeft = 0;
      this.statusMessage = 'Combo expired — chain captures faster for bigger bonuses.';
      return;
    }
    this.comboSecondsLeft = Math.max(1, Math.ceil(remaining / 1000));
  }

  private updateNavigationHints(nearestId: number | undefined, nearestDist: number): void {
    if (
      nearestId === undefined ||
      this.currentLat === undefined ||
      this.currentLng === undefined
    ) {
      this.headingLabel = '—';
      this.compassRotationDeg = 0;
      this.proximityCaption = '';
      return;
    }
    const target = this.beacons.find((b) => b.id === nearestId);
    if (!target) {
      this.headingLabel = '—';
      this.compassRotationDeg = 0;
      this.proximityCaption = '';
      return;
    }
    const bearing = this.bearingDegrees(
      this.currentLat,
      this.currentLng,
      target.lat,
      target.lng
    );
    const cardinal = this.cardinalFromBearing(bearing);
    this.headingLabel = `${cardinal} · ${Math.round(bearing)}°`;
    this.compassRotationDeg = bearing;

    if (nearestDist <= this.captureRadiusMeters) {
      this.proximityCaption = 'In capture range — hold steady for GPS to register.';
    } else if (nearestDist <= 60) {
      this.proximityCaption = 'Strong signal — you are very close.';
    } else if (nearestDist <= 120) {
      this.proximityCaption = 'Signal building — follow the needle.';
    } else {
      this.proximityCaption = 'Weak signal — head in the compass direction.';
    }
  }

  private bearingDegrees(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;
    const y = Math.sin(Δλ) * Math.cos(φ2);
    const x =
      Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
    const θ = Math.atan2(y, x);
    return ((θ * 180) / Math.PI + 360) % 360;
  }

  private cardinalFromBearing(deg: number): string {
    const sectors = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const normalized = ((deg % 360) + 360) % 360;
    const idx = Math.floor((normalized + 22.5) / 45) % 8;
    return sectors[idx];
  }

  private pulseCaptureFeedback(): void {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([35, 24, 35]);
    }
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
