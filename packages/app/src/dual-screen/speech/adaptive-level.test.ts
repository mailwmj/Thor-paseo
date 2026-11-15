import { describe, expect, it } from "vitest";
import {
  ADAPTIVE_MIN_DB,
  createAdaptiveLevelState,
  resolveSpeechInputDb,
  rmsToDbfs,
  stepAdaptiveLevel,
} from "./adaptive-level";

function feedFrames(
  initialState = createAdaptiveLevelState(),
  db: number,
  count: number,
  dtMs = 66,
) {
  let state = initialState;
  let lastLevel = 0;
  for (let i = 0; i < count; i += 1) {
    const stepped = stepAdaptiveLevel(state, db, dtMs);
    state = stepped.state;
    lastLevel = stepped.level;
  }
  return { state, lastLevel };
}

describe("adaptive-level", () => {
  it("outputs zero on silence or steady ambient noise floor", () => {
    const quiet = feedFrames(createAdaptiveLevelState(), -62, 20);
    expect(quiet.lastLevel).toBe(0);

    // Minor ambient fluctuations within the noise gate margin stay at 0.
    const jitter = stepAdaptiveLevel(quiet.state, -60, 66);
    expect(jitter.level).toBe(0);
  });

  it("places normal speech into the mid-high range regardless of quiet vs noisy baseline", () => {
    // Quiet room (-64 dBFS) with moderate speech (-30 dBFS).
    const quietAmbient = feedFrames(createAdaptiveLevelState(), -64, 15);
    const quietSpeech = feedFrames(quietAmbient.state, -30, 12);
    expect(quietSpeech.lastLevel).toBeGreaterThanOrEqual(0.55);
    expect(quietSpeech.lastLevel).toBeLessThanOrEqual(0.95);

    // Quiet speech (-40 dBFS) in an ultra-quiet room (-68 dBFS) is still clearly visible.
    const silentAmbient = feedFrames(createAdaptiveLevelState(), -68, 15);
    const softSpeech = feedFrames(silentAmbient.state, -40, 12);
    expect(softSpeech.lastLevel).toBeGreaterThanOrEqual(0.55);
  });

  it("absorbs a higher steady ambient noise back toward zero within a few seconds", () => {
    const quiet = feedFrames(createAdaptiveLevelState(), -65, 10);
    // Steady background hum increases by 14 dB (no speech).
    const noisySteady = feedFrames(quiet.state, -51, 90, 100);
    expect(noisySteady.lastLevel).toBe(0);
    expect(noisySteady.state.noiseFloorDb).toBeGreaterThan(-55);
  });

  it("recovers sensitivity within a few seconds after a loud spike such as a cough", () => {
    const ambient = feedFrames(createAdaptiveLevelState(), -62, 15);
    const steadySpeech = feedFrames(ambient.state, -28, 15);
    const baselineSpeechLevel = steadySpeech.lastLevel;

    // Cough spikes up to -4 dBFS briefly, pushing down sensitivity immediately afterward.
    const spike = feedFrames(steadySpeech.state, -4, 3, 66);
    const immediatelyAfter = stepAdaptiveLevel(spike.state, -28, 66);
    expect(immediatelyAfter.level).toBeLessThan(baselineSpeechLevel - 0.15);

    // After ~4 seconds of normal talking, display level recovers close to baseline.
    const recovered = feedFrames(immediatelyAfter.state, -28, 60, 66);
    expect(recovered.lastLevel).toBeGreaterThanOrEqual(0.65);
    expect(recovered.lastLevel).toBeGreaterThan(immediatelyAfter.level + 0.15);
  });

  it("handles initial mid-speech press without locking noise floor to voice loudness", () => {
    const firstFrameSpeech = stepAdaptiveLevel(createAdaptiveLevelState(), -24, 66);
    expect(firstFrameSpeech.level).toBeGreaterThan(0.5);
  });

  it("converts RMS and legacy normalized level inputs safely", () => {
    expect(rmsToDbfs(0)).toBe(ADAPTIVE_MIN_DB);
    expect(rmsToDbfs(0.1)).toBeCloseTo(-20, 4);
    expect(resolveSpeechInputDb({ level: 0.8, db: -24 })).toBe(-24);
    expect(resolveSpeechInputDb({ level: 0 })).toBe(ADAPTIVE_MIN_DB);
    expect(resolveSpeechInputDb({ level: 1 })).toBe(-10);
    expect(resolveSpeechInputDb({ level: 0.5 })).toBe(-32.5);
  });
});
