import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme, useColors } from '@/hooks/useColors';
import {
  isDarkSurfaceTier,
  resolveSurfaceTokens,
  type SurfaceTier,
  type SurfaceTokens,
} from './surfaceTokens';

export { isDarkSurfaceTier, resolveSurfaceTokens, type SurfaceTier, type SurfaceTokens };

const SurfaceContext = createContext<SurfaceTier>('canvas');

export function SurfaceProvider({
  tier,
  children,
}: {
  tier: SurfaceTier;
  children: React.ReactNode;
}) {
  return <SurfaceContext.Provider value={tier}>{children}</SurfaceContext.Provider>;
}

export function useSurfaceTier(): SurfaceTier {
  return useContext(SurfaceContext);
}

export function useSurface(overrideTier?: SurfaceTier): SurfaceTokens {
  const contextTier = useSurfaceTier();
  const tier = overrideTier ?? contextTier;
  const c = useColors();
  const scheme = useColorScheme();
  return useMemo(() => resolveSurfaceTokens(c, scheme, tier), [c, scheme, tier]);
}
