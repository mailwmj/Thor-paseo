export const ADAPTIVE_MIN_DB = -96;
const ADAPTIVE_MAX_DB = 0;

/**
 * Prevents locks onto active speech when a press begins mid-syllable.
 * Quiet rooms still initialize directly at their measured ambient dBFS.
 */
const INITIAL_FLOOR_MAX_DB = -48;
const MIN_PEAK_HEADROOM_DB = 18;
const SILENCE_GATE_DB = 3.5;
const DISPLAY_HEADROOM_DB = 4;
const SPEECH_RISE_THRESHOLD_DB = 18;

const FLOOR_FALL_TAU_MS = 500;
const FLOOR_AMBIENT_RISE_TAU_MS = 2500;
const FLOOR_SPEECH_RISE_TAU_MS = 18000;
const PEAK_ATTACK_TAU_MS = 100;
const PEAK_DECAY_TAU_MS = 2000;

const LEGACY_FLOOR_DB = -55;
const LEGACY_RANGE_DB = 45;

export interface AdaptiveLevelState {
  readonly initialized: boolean;
  readonly noiseFloorDb: number;
  readonly speechPeakDb: number;
}

export interface AdaptiveLevelResult {
  readonly state: AdaptiveLevelState;
  readonly level: number;
}

export interface SpeechLevelInput {
  readonly level: number;
  readonly db?: number;
}

export function createAdaptiveLevelState(): AdaptiveLevelState {
  return {
    initialized: false,
    noiseFloorDb: ADAPTIVE_MIN_DB,
    speechPeakDb: ADAPTIVE_MIN_DB + MIN_PEAK_HEADROOM_DB,
  };
}

export function rmsToDbfs(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return ADAPTIVE_MIN_DB;
  return clampDb(20 * Math.log10(rms));
}

/** Reads dBFS directly when native supplies it, otherwise inverts legacy [-55, -10] level mapping. */
export function resolveSpeechInputDb(input: SpeechLevelInput): number {
  if (typeof input.db === "number" && Number.isFinite(input.db)) {
    return clampDb(input.db);
  }
  if (!Number.isFinite(input.level) || input.level <= 0) return ADAPTIVE_MIN_DB;
  const clamped = Math.min(1, Math.max(0, input.level));
  return clampDb(LEGACY_FLOOR_DB + clamped * LEGACY_RANGE_DB);
}

/**
 * Display-only adaptive meter tracking ambient floor and recent speech peaks in dBFS.
 * Decoupled from native VAD so UI responsiveness never alters speech segmentation thresholds.
 */
export function stepAdaptiveLevel(
  state: AdaptiveLevelState,
  rawDb: number,
  dtMs: number,
): AdaptiveLevelResult {
  const db = clampDb(rawDb);
  if (!state.initialized) {
    const noiseFloorDb = Math.min(db, INITIAL_FLOOR_MAX_DB);
    const speechPeakDb = Math.max(db, noiseFloorDb + MIN_PEAK_HEADROOM_DB);
    const nextState: AdaptiveLevelState = {
      initialized: true,
      noiseFloorDb,
      speechPeakDb,
    };
    return {
      state: nextState,
      level: computeNormalizedLevel(db, nextState),
    };
  }

  const elapsedMs = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  const floorTauMs = pickFloorTauMs(db, state.noiseFloorDb);
  const nextFloor = approachExp(state.noiseFloorDb, db, elapsedMs, floorTauMs);

  const minPeakDb = nextFloor + MIN_PEAK_HEADROOM_DB;
  const peakTargetDb = Math.max(db, minPeakDb);
  const peakTauMs = peakTargetDb >= state.speechPeakDb ? PEAK_ATTACK_TAU_MS : PEAK_DECAY_TAU_MS;
  const nextPeak = Math.max(
    minPeakDb,
    approachExp(state.speechPeakDb, peakTargetDb, elapsedMs, peakTauMs),
  );

  const nextState: AdaptiveLevelState = {
    initialized: true,
    noiseFloorDb: clampDb(nextFloor),
    speechPeakDb: clampDb(nextPeak),
  };
  return {
    state: nextState,
    level: computeNormalizedLevel(db, nextState),
  };
}

function clampDb(db: number): number {
  if (!Number.isFinite(db)) return ADAPTIVE_MIN_DB;
  return Math.min(ADAPTIVE_MAX_DB, Math.max(ADAPTIVE_MIN_DB, db));
}

function pickFloorTauMs(db: number, noiseFloorDb: number): number {
  if (db < noiseFloorDb) return FLOOR_FALL_TAU_MS;
  if (db - noiseFloorDb <= SPEECH_RISE_THRESHOLD_DB) return FLOOR_AMBIENT_RISE_TAU_MS;
  return FLOOR_SPEECH_RISE_TAU_MS;
}

function approachExp(current: number, target: number, dtMs: number, tauMs: number): number {
  if (dtMs <= 0 || tauMs <= 0) return current;
  const alpha = 1 - Math.exp(-dtMs / tauMs);
  return current + alpha * (target - current);
}

function computeNormalizedLevel(db: number, state: AdaptiveLevelState): number {
  const gateDb = state.noiseFloorDb + SILENCE_GATE_DB;
  if (db <= gateDb) return 0;
  const ceilingDb = Math.max(
    gateDb + MIN_PEAK_HEADROOM_DB - SILENCE_GATE_DB,
    state.speechPeakDb + DISPLAY_HEADROOM_DB,
  );
  const span = ceilingDb - gateDb;
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, (db - gateDb) / span));
}
