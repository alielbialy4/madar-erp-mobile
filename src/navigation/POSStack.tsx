import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { POSScreen } from '@/screens/pos/POSScreen';
import { TableOrderScreen } from '@/screens/dining/TableOrderScreen';
import { WaiterPosScreen } from '@/screens/dining/WaiterPosScreen';
import type { POSStackParamList } from '@/types/navigation';
import { rtlStackScreenOptions } from './rtlScreenOptions';
import { withViewModeGuard } from '@/components/security/withViewModeGuard';
import { getAllowedModesForPosScreen } from './viewModeRoutePolicy';

const Stack = createNativeStackNavigator<POSStackParamList>();

// PERF-006: Hoist guarded screen components to module scope so navigator
// re-renders never change component identity and unmount/remount POSScreen.
const GuardedPOSHome = withViewModeGuard(POSScreen, getAllowedModesForPosScreen('POSHome'));
const GuardedDiningTableOrder = withViewModeGuard(
  TableOrderScreen,
  getAllowedModesForPosScreen('DiningTableOrder'),
);
const GuardedWaiterPos = withViewModeGuard(WaiterPosScreen, getAllowedModesForPosScreen('WaiterPos'));

export function POSStack() {
  return (
    <Stack.Navigator screenOptions={rtlStackScreenOptions}>
      <Stack.Screen name="POSHome" component={GuardedPOSHome} />
      <Stack.Screen name="DiningTableOrder" component={GuardedDiningTableOrder} />
      <Stack.Screen name="WaiterPos" component={GuardedWaiterPos} />
    </Stack.Navigator>
  );
}
