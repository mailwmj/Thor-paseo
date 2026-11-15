/**
 * JS logs land in logcat as `ReactNativeJS`; the `PaseoDual` prefix is what keeps them greppable
 * next to the native ones.
 */
export function dualLog(message: string): void {
  console.log(`PaseoDual: ${message}`);
}
