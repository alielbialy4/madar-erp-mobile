import { CommonActions, type NavigationState, type PartialState } from '@react-navigation/native';
import { navigationRef, notifyScopeResetListeners } from './navigationRef';
import { getAllowedModesForMoreScreen, isViewModeAllowed } from './viewModeRoutePolicy';
import { useBranchStore } from '@/store/branchStore';
import type { MoreStackParamList } from '@/types/navigation';

export function getNestedStackIndex(
  state: NavigationState | PartialState<NavigationState> | undefined,
  tabName: string,
): number | null {
  const route = state?.routes.find((r) => r.name === tabName);
  const nested = route?.state;
  if (nested && typeof nested.index === 'number') return nested.index;
  return null;
}

type TabNavigate = {
  getState: () => NavigationState | PartialState<NavigationState>;
  navigate: (name: string, params?: { screen: string }) => void;
};

/** Pops a tab's nested stack to its root screen when depth > 0. Returns true if a pop was dispatched. */
export function popTabStackToRoot(navigation: TabNavigate, tabName: string, rootScreen: string): boolean {
  const index = getNestedStackIndex(navigation.getState(), tabName);
  if (index == null || index <= 0) return false;
  navigation.navigate(tabName, { screen: rootScreen });
  return true;
}

function hasRecordSpecificParam(params: unknown): boolean {
  if (!params || typeof params !== 'object') return false;
  const rec = params as Record<string, unknown>;
  return (
    rec.id !== undefined ||
    rec.saleId !== undefined ||
    rec.purchaseId !== undefined ||
    rec.tableId !== undefined ||
    rec.shiftId !== undefined
  );
}

/** Full app navigation reset after global↔branch scope change (mirrors web `window.location.reload` on current page). */
export function resetAppNavigationOnScopeChange(): void {
  if (!navigationRef.isReady()) return;

  const nextViewMode = useBranchStore.getState().viewMode;
  const rootState = navigationRef.getRootState();
  const activeTabRoute = rootState?.routes?.[rootState.index ?? 0];
  const activeTabName = activeTabRoute?.name ?? 'DashboardTab';

  let nextTabIndex = 0;
  let moreRoutes: Array<{ name: string; params?: Record<string, unknown> }> = [{ name: 'MoreHome' }];

  if (activeTabName === 'POSTab' && nextViewMode === 'branch') {
    nextTabIndex = 1;
  } else if (activeTabName === 'ProductsTab') {
    nextTabIndex = 2;
  } else if (activeTabName === 'SalesTab') {
    nextTabIndex = 3;
  } else if (activeTabName === 'MoreTab') {
    nextTabIndex = 4;
    const moreState = activeTabRoute?.state;
    const topMore = moreState?.routes?.[moreState.index ?? 0];
    if (
      topMore?.name &&
      topMore.name !== 'MoreHome' &&
      !hasRecordSpecificParam(topMore.params) &&
      isViewModeAllowed(
        getAllowedModesForMoreScreen(topMore.name as keyof MoreStackParamList),
        nextViewMode,
      )
    ) {
      moreRoutes = [
        { name: 'MoreHome' },
        {
          name: topMore.name,
          ...(topMore.params ? { params: topMore.params as Record<string, unknown> } : {}),
        },
      ];
    }
  }

  navigationRef.dispatch(
    CommonActions.reset({
      index: nextTabIndex,
      routes: [
        { name: 'DashboardTab' },
        {
          name: 'POSTab',
          state: { index: 0, routes: [{ name: 'POSHome' }] },
        },
        {
          name: 'ProductsTab',
          state: { index: 0, routes: [{ name: 'ProductsHome' }] },
        },
        {
          name: 'SalesTab',
          state: { index: 0, routes: [{ name: 'SalesHome' }] },
        },
        {
          name: 'MoreTab',
          state: { index: moreRoutes.length - 1, routes: moreRoutes },
        },
      ],
    }),
  );

  notifyScopeResetListeners();
}
