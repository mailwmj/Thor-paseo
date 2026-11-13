/**
 * Build-time switch for the Thor dual-screen feature. `EXPO_PUBLIC_THOR_DUAL=1` is inlined into the
 * bundle, so an ordinary build never reaches anything under `src/dual-screen/`: the mount point and
 * the surface registration both sit behind this constant, and the native module only starts when JS
 * calls `enable()`.
 */
export const THOR_DUAL_ENABLED = process.env.EXPO_PUBLIC_THOR_DUAL === "1";
