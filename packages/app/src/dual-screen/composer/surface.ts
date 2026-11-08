export function composerSurfaceState(isDualActive: boolean, fullscreen: boolean) {
  return {
    topEditor: !isDualActive,
    bottomEditor: isDualActive,
    topFullscreen: !isDualActive && fullscreen,
  };
}
