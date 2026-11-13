// expo-camera ships native modules and, through `Camera.types`, the whole `expo` runtime, which the
// unit project cannot load. The add-host flow imports this module at the top level for its QR scan
// step, so any suite that imports the flow would fail before it renders anything.
import type { ComponentType } from "react";

export const CameraView: ComponentType<Record<string, unknown>> = () => null;

export function useCameraPermissions(): [
  { granted: boolean } | null,
  () => Promise<{ granted: boolean }>,
] {
  return [null, () => Promise.resolve({ granted: false })];
}

export interface BarcodeScanningResult {
  data: string;
  type: string;
}

export interface BarcodeSettings {
  barcodeTypes: string[];
}
