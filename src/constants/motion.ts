/**
 * MADAR SIGNATURE Centralized Motion System
 * - Instant tactile feedback (80–120ms)
 * - Fast micro-state changes (120–180ms)
 * - Standard layout/tab transitions (180–250ms)
 * - Overlay sheets & dialogs (220–320ms)
 * - Reduced-motion safe durations & spring presets
 */
export const motion = {
  duration: {
    instant: 95,
    fast: 150,
    normal: 210,
    standard: 210,
    overlay: 260,
    slow: 300,
    shimmer: 1350,
    // Eclipse Halo X timing specification
    eclipsePress: 95,
    eclipseSelect: 215,
    eclipseIndicatorMorph: 265,
    eclipseOrbitalArc: 420,
    eclipseHaloPulse: 460,
  },
  scale: {
    buttonPress: 0.98,
    cardPress: 0.99,
    iconPress: 0.94,
    chipPress: 0.96,
    eclipseOrbPress: 0.94,
    eclipseTabPress: 0.95,
    eclipseIconActive: 1.07,
  },
  spring: {
    /** Classic RN Animated compatibility */
    default: { friction: 9, tension: 130 },
    snappy: { friction: 8, tension: 150 },
    gentle: { friction: 11, tension: 90 },
  },
  reanimatedSpring: {
    /** Reanimated 4 mass-stiffness-damping presets (no deprecated restThresholds) */
    tactile: { damping: 24, stiffness: 360, mass: 0.8 },
    dock: { damping: 26, stiffness: 310, mass: 0.85 },
    orbital: { damping: 28, stiffness: 330, mass: 0.82 },
    sheet: { damping: 28, stiffness: 290, mass: 0.9 },
    gentle: { damping: 24, stiffness: 210, mass: 1 },
  },
  stagger: {
    listItem: 32,
    chip: 24,
  },
} as const;

export function resolveDuration(ms: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : ms;
}
