/**
 * Backend Reachability & Network State Machine Spec:
 * - Distinguishes device connectivity from actual backend reachability.
 * - Transitions offline when backend requests fail without HTTP response, even if device is on Wi-Fi.
 * - Triggers auto-sync once when backend recovers (`offline -> online`).
 * - Clears periodic probe timer on `stop()` (zero timer leak).
 *
 * Run: npx tsx src/store/networkReachabilityStateMachine.spec.ts
 */
import assert from 'node:assert/strict';
import Module from 'node:module';

let netInfoCb: ((state: { isConnected: boolean; isInternetReachable: boolean | null }) => void) | null = null;
let fetchState = { isConnected: true, isInternetReachable: true as boolean | null };

const origLoad = (Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load;
(Module as unknown as { _load: (r: string, p: unknown, m: boolean) => unknown })._load = function (
  req: string,
  parent: unknown,
  isMain: boolean,
) {
  if (req === '@react-native-community/netinfo') {
    return {
      __esModule: true,
      default: {
        addEventListener: (cb: typeof netInfoCb) => {
          netInfoCb = cb;
          return () => {
            netInfoCb = null;
          };
        },
        fetch: async () => fetchState,
      },
    };
  }
  return origLoad.apply(this, [req, parent, isMain]);
};

async function main() {
  const {
    registerAutoSyncCallback,
    registerBackendReachabilityProbe,
    useNetworkStore,
  } = await import('./networkStore');

  let syncCalls = 0;
  let probeReturn = false;
  registerAutoSyncCallback(async () => {
    syncCalls += 1;
  });
  registerBackendReachabilityProbe(async () => probeReturn);

  const stop1 = useNetworkStore.getState().start();
  const stop2 = useNetworkStore.getState().start(); // Ref-counted duplicate mount (App + RootNavigator)
  await Promise.resolve();

  assert.equal(useNetworkStore.getState().isOnline, true);
  assert.equal(useNetworkStore.getState().isDeviceConnected, true);

  // Device stays on Wi-Fi, but backend becomes unreachable (connection refused / outage)
  useNetworkStore.getState().reportBackendUnreachable();
  assert.equal(useNetworkStore.getState().isDeviceConnected, true);
  assert.equal(useNetworkStore.getState().isBackendReachable, false);
  assert.equal(useNetworkStore.getState().isOnline, false);

  // Disposing one mount keeps listener alive
  stop2();
  assert.ok(netInfoCb);

  // Failed probe stays offline and triggers zero sync
  assert.equal(await useNetworkStore.getState().probeBackendReachability(), false);
  assert.equal(useNetworkStore.getState().isOnline, false);
  assert.equal(syncCalls, 0);

  // Backend recovers -> flips online and triggers auto-sync once
  probeReturn = true;
  assert.equal(await useNetworkStore.getState().probeBackendReachability(), true);
  assert.equal(useNetworkStore.getState().isOnline, true);
  assert.equal(useNetworkStore.getState().isBackendReachable, true);
  assert.equal(syncCalls, 1);

  // Subsequent reachable ping while already online does not re-trigger sync
  useNetworkStore.getState().reportBackendReachable();
  assert.equal(syncCalls, 1);

  // Device disconnects physically -> offline, backend recovery alone stays offline until device reconnects
  netInfoCb?.({ isConnected: false, isInternetReachable: false });
  assert.equal(useNetworkStore.getState().isOnline, false);
  useNetworkStore.getState().reportBackendReachable();
  assert.equal(useNetworkStore.getState().isOnline, false);

  // Device reconnects -> back online and triggers auto-sync
  netInfoCb?.({ isConnected: true, isInternetReachable: true });
  assert.equal(useNetworkStore.getState().isOnline, true);
  assert.equal(syncCalls, 2);

  // Final cleanup tears down listener and probe timer
  stop1();
  assert.equal(netInfoCb, null);

  console.log('networkReachabilityStateMachine.spec.ts: OK');
}

void main();
