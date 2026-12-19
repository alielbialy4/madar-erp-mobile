import React from 'react';
import { type RouteProp, useRoute } from '@react-navigation/native';
import { ViewModeGuard } from '@/components/security/ViewModeGuard';
import { withViewModeGuard } from '@/components/security/withViewModeGuard';
import { getAllowedModesForMoreScreen, getAllowedModesForWebRoute } from './viewModeRoutePolicy';
import type { MoreStackParamList } from '@/types/navigation';
import { ParityModuleScreen } from '@/screens/shared/ParityModuleScreen';


const guardedScreenCache = new Map<string, React.ComponentType<any>>();

export function guardMoreScreen<K extends keyof MoreStackParamList>(
  screen: K,
  Component: React.ComponentType<any>,
): React.ComponentType<any> {
  const cached = guardedScreenCache.get(String(screen));
  if (cached) return cached;
  const modes = getAllowedModesForMoreScreen(screen);
  const resolved = modes.length === 2 ? Component : withViewModeGuard(Component, modes);
  guardedScreenCache.set(String(screen), resolved);
  return resolved;
}

type ParityModuleProps = React.ComponentProps<typeof ParityModuleScreen>;

export function GuardedParityModuleScreen(props: ParityModuleProps) {
  const route = useRoute<RouteProp<MoreStackParamList, 'ParityModule'>>();
  const modes = getAllowedModesForWebRoute(route.params.webRoute);
  return (
    <ViewModeGuard allowedModes={modes}>
      <ParityModuleScreen {...props} />
    </ViewModeGuard>
  );
}
