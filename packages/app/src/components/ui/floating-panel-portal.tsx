import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react";
import { StyleSheet, View } from "react-native";
import { PortalHost } from "@gorhom/portal";

export const DEFAULT_FLOATING_PANEL_PORTAL_HOST = "content-floating-panels";

/**
 * THOR(ux-v2 R1-05): the lower Thor surface's own portal host.
 *
 * A native `Modal` opened on the lower surface presents on the Activity's display — the upper
 * screen — so overlays there render into this surface's portal host instead. The lower root
 * provides this name, and every other root keeps the default. It addresses the host; it is not
 * what says which surface a tree belongs to (`useFloatingPanelLowerSurface` is).
 */
export const BOTTOM_SURFACE_PORTAL_HOST = "thor-bottom-floating-panels";

const FloatingPanelPortalHostNameContext = createContext(DEFAULT_FLOATING_PANEL_PORTAL_HOST);

/**
 * THOR(ux-v2 R2-02): "this tree is the lower Thor surface", as an explicit flag.
 *
 * A surface's host name cannot answer that question: any provider inside a surface may rename the
 * host for its own floating panels (`screens/workspace` does), and the upper screen has its own
 * host too. Overlays that must not open a native `Modal` on the lower surface read this flag, which
 * only the lower root sets. The name still addresses the host; the flag says which surface it is on.
 */
const FloatingPanelLowerSurfaceContext = createContext(false);

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const portalHostElements = new Map<string, View>();

function measureElement(element: View): Promise<Rect> {
  return new Promise((resolve) => {
    element.measureInWindow((x, y, width, height) => {
      resolve({ x, y, width, height });
    });
  });
}

export function measureFloatingPanelPortalHost(name: string): Promise<Rect | null> {
  const element = portalHostElements.get(name);
  if (!element) return Promise.resolve(null);
  return measureElement(element);
}

export function FloatingPanelPortalHostNameProvider({
  hostName,
  lowerSurface = false,
  children,
}: {
  hostName: string;
  /** Set by the lower root only; see `FloatingPanelLowerSurfaceContext`. */
  lowerSurface?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <FloatingPanelPortalHostNameContext.Provider value={hostName}>
      <FloatingPanelLowerSurfaceContext.Provider value={lowerSurface}>
        {children}
      </FloatingPanelLowerSurfaceContext.Provider>
    </FloatingPanelPortalHostNameContext.Provider>
  );
}

export function useFloatingPanelPortalHostName(): string {
  return useContext(FloatingPanelPortalHostNameContext);
}

export function useFloatingPanelLowerSurface(): boolean {
  return useContext(FloatingPanelLowerSurfaceContext);
}

export function FloatingPanelPortalHost({
  name = DEFAULT_FLOATING_PANEL_PORTAL_HOST,
}: {
  name?: string;
}): ReactElement {
  const hostRef = useRef<View>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    portalHostElements.set(name, host);
    return () => {
      if (portalHostElements.get(name) === host) {
        portalHostElements.delete(name);
      }
    };
  }, [name]);

  return (
    <View ref={hostRef} collapsable={false} pointerEvents="box-none" style={styles.host}>
      <PortalHost name={name} />
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    ...StyleSheet.absoluteFill,
  },
});
