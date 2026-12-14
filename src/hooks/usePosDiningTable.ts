import { useCallback, useRef, useState } from 'react';
import { diningAPI } from '@/api/dining';
import type { Coupon, Customer } from '@/types/api';
import {
  getTableCartsRecord,
  removeTableCartEntry,
  setTableCartsRecord,
  type TableCartSnapshot,
} from '@/services/pos/tableCarts';
import {
  markTableLocallyAvailable,
  markTableLocallyOccupied,
} from '@/services/pos/locallyOccupiedTables';
import type { CartLine } from '@/store/posStore';
import {
  cartContextFromSale,
  diningTableDisplayName,
  saleMetaFromServer,
  type PosDiningTableSelection,
} from '@/utils/posDining';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';

type AppliedCoupon = { coupon: Coupon; discount: number } | null;

type Args = {
  online: boolean;
  lines: CartLine[];
  cartDiscount: number;
  selectedCustomer: Customer | null;
  appliedCoupon: AppliedCoupon;
  clearCartContext: () => void;
  restoreCart: (snapshot: {
    lines: CartLine[];
    cartDiscount: number;
    customer: Customer | null;
    appliedCoupon: AppliedCoupon;
  }) => void;
  onLocallyOccupiedChange?: (ids: string[]) => void;
  onError?: (message: string) => void;
};

export function usePosDiningTable({
  online,
  lines,
  cartDiscount,
  selectedCustomer,
  appliedCoupon,
  clearCartContext,
  restoreCart,
  onLocallyOccupiedChange,
  onError,
}: Args) {
  const [selectedTable, setSelectedTableRaw] = useState<PosDiningTableSelection | null>(null);
  const [switching, setSwitching] = useState(false);
  const linesRef = useRef(lines);
  linesRef.current = lines;

  const loadActiveOrder = useCallback(
    async (tableId: string): Promise<{ sale: Record<string, unknown> | null; table: PosDiningTableSelection } | null> => {
      const response = await diningAPI.getActiveOrder(tableId);
      const responseRoot = response as unknown as Record<string, unknown>;
      const rootGen = responseRoot.table_draft_generation != null ? Number(responseRoot.table_draft_generation) : null;
      const sale = extractData<Record<string, unknown>>(response);
      if (!sale?.id) {
        return Number.isFinite(rootGen)
          ? { sale: null, table: { id: tableId, draftGeneration: Math.trunc(rootGen as number) } }
          : null;
      }
      const mergedSale = {
        ...sale,
        table_draft_generation: responseRoot.table_draft_generation ?? sale.table_draft_generation,
      };
      return {
        sale: mergedSale,
        table: {
          id: tableId,
          ...saleMetaFromServer(mergedSale),
        },
      };
    },
    [],
  );

  const saveCartForCurrentTable = useCallback(async () => {
    if (!selectedTable?.id || linesRef.current.length === 0) return;
    const map = await getTableCartsRecord();
    map[selectedTable.id] = {
      lines: linesRef.current,
      cartDiscount,
      customer: selectedCustomer,
      appliedCoupon,
    };
    await setTableCartsRecord(map);
    const ids = await markTableLocallyOccupied(selectedTable.id);
    onLocallyOccupiedChange?.(ids);
  }, [selectedTable, cartDiscount, selectedCustomer, appliedCoupon, onLocallyOccupiedChange]);

  const removeCartForTable = useCallback(async (tableId: string) => {
    await removeTableCartEntry(tableId);
  }, []);

  const releaseLocalTable = useCallback(async (tableId: string) => {
    await removeTableCartEntry(tableId);
    const ids = await markTableLocallyAvailable(tableId);
    onLocallyOccupiedChange?.(ids);
  }, [onLocallyOccupiedChange]);

  const loadCartForTable = useCallback(async (tableId: string): Promise<TableCartSnapshot | null> => {
    const map = await getTableCartsRecord();
    return map[tableId] ?? null;
  }, []);

  const setDiningTable = useCallback(
    async (
      table: PosDiningTableSelection | null,
      options?: { forceRelease?: boolean; skipServerRelease?: boolean },
    ) => {
      const skipSavingCurrentTable = options?.forceRelease === true;
      const skipServerRelease = options?.skipServerRelease === true;
      const hadLinesBeforeClear = linesRef.current.length > 0;
      const previousTableId = selectedTable?.id ?? null;

      setSwitching(true);
      try {
        if (previousTableId && previousTableId !== table?.id && !skipSavingCurrentTable) {
          await saveCartForCurrentTable();
        }

        clearCartContext();

        let nextTable = table;

        if (table?.id) {
          const cached = await loadCartForTable(table.id);
          let restored = false;

          if (online) {
            try {
              const loaded = await loadActiveOrder(table.id);
              if (loaded) {
                if (loaded.sale) {
                  const ctx = cartContextFromSale(loaded.sale);
                  if (ctx.lines.length > 0) {
                    restoreCart(ctx);
                    restored = true;
                  }
                  await removeCartForTable(table.id);
                  const ids = await markTableLocallyOccupied(table.id);
                  onLocallyOccupiedChange?.(ids);
                }
                nextTable = { ...table, ...loaded.table };
              }
            } catch {
              /* fall back to cache */
            }
          }

          if (!restored && cached && cached.lines.length > 0) {
            restoreCart({
              lines: cached.lines,
              cartDiscount: cached.cartDiscount || 0,
              customer: cached.customer,
              appliedCoupon: cached.appliedCoupon ?? null,
            });
            await removeCartForTable(table.id);
            const ids = await markTableLocallyOccupied(table.id);
            onLocallyOccupiedChange?.(ids);
          }
        } else if (previousTableId) {
          const shouldRelease = skipSavingCurrentTable || !hadLinesBeforeClear;
          if (shouldRelease && online && !skipServerRelease && selectedTable?.activeOrderId) {
            diningAPI.releaseForPos(previousTableId).catch((err) => {
              const status = (err as { response?: { status?: number } })?.response?.status;
              if (status === 422) return;
              onError?.(
                `تعذر تحرير الطاولة على الخادم — قد تبقى مشغولة مركزياً. ${normalizeApiError(err).message}`,
              );
            });
          }
          if (shouldRelease) {
            const ids = await markTableLocallyAvailable(previousTableId);
            onLocallyOccupiedChange?.(ids);
          }
        }

        setSelectedTableRaw(nextTable);
      } finally {
        setSwitching(false);
      }
    },
    [
      selectedTable,
      saveCartForCurrentTable,
      clearCartContext,
      loadCartForTable,
      online,
      restoreCart,
      removeCartForTable,
      onLocallyOccupiedChange,
      loadActiveOrder,
      onError,
    ],
  );

  const updateTableMeta = useCallback((patch: Partial<PosDiningTableSelection>) => {
    setSelectedTableRaw((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const transferDiningTable = useCallback(
    async (sourceId: string, target: PosDiningTableSelection) => {
      const map = await getTableCartsRecord();
      delete map[sourceId];
      delete map[target.id];
      await setTableCartsRecord(map);
      await markTableLocallyAvailable(sourceId);
      await markTableLocallyOccupied(target.id);

      if (selectedTable?.id === sourceId) {
        let nextTable: PosDiningTableSelection = {
          id: target.id,
          name: target.name,
          number: target.number ?? null,
          hallName: target.hallName ?? null,
        };
        if (online) {
          try {
            const loaded = await loadActiveOrder(target.id);
            if (loaded?.sale) {
              restoreCart(cartContextFromSale(loaded.sale));
              setSelectedTableRaw({ ...nextTable, ...loaded.table });
              return;
            }
            if (loaded?.table) {
              nextTable = { ...nextTable, ...loaded.table };
            }
          } catch {
            /* fall through */
          }
        }
        restoreCart({
          lines: linesRef.current,
          cartDiscount,
          customer: selectedCustomer,
          appliedCoupon,
        });
        setSelectedTableRaw({
          ...nextTable,
          activeOrderId: selectedTable.activeOrderId ?? null,
          printSequence: selectedTable.printSequence ?? null,
          invoiceNumber: selectedTable.invoiceNumber ?? null,
          saleUpdatedAt: selectedTable.saleUpdatedAt ?? null,
        });
      }
    },
    [
      selectedTable,
      online,
      restoreCart,
      cartDiscount,
      selectedCustomer,
      appliedCoupon,
      loadActiveOrder,
    ],
  );

  const mergeDiningTable = useCallback(
    async (sourceId: string, target: PosDiningTableSelection) => {
      const sourceLines = selectedTable?.id === sourceId ? linesRef.current : [];
      const map = await getTableCartsRecord();
      const cachedTarget = map[target.id] ?? null;
      delete map[sourceId];
      delete map[target.id];
      await setTableCartsRecord(map);

      let targetLines = cachedTarget?.lines ?? [];
      let nextTarget: PosDiningTableSelection = {
        id: target.id,
        name: target.name,
        number: target.number ?? null,
        hallName: target.hallName ?? null,
      };
      let loadedFromServer = false;

      if (online) {
        try {
          const loaded = await loadActiveOrder(target.id);
          if (loaded?.sale) {
            loadedFromServer = true;
            const ctx = cartContextFromSale(loaded.sale);
            targetLines = ctx.lines;
            nextTarget = { ...nextTarget, ...loaded.table };
          } else if (loaded?.table) {
            nextTarget = { ...nextTarget, ...loaded.table };
          }
        } catch {
          const msg = 'تعذر تحميل طلب الطاولة بعد الدمج من السيرفر.';
          onError?.(msg);
          throw new Error('merge_active_order_load_failed');
        }
      }

      if (!loadedFromServer && selectedTable?.id === sourceId) {
        targetLines = [...targetLines, ...sourceLines];
      }

      if (selectedTable?.id === sourceId) {
        restoreCart({
          lines: targetLines,
          cartDiscount: cachedTarget?.cartDiscount || 0,
          customer: cachedTarget?.customer ?? null,
          appliedCoupon: cachedTarget?.appliedCoupon ?? null,
        });
        setSelectedTableRaw(nextTarget);
      }

      await markTableLocallyAvailable(sourceId);
      await markTableLocallyOccupied(target.id);
    },
    [selectedTable?.id, online, restoreCart, onError, loadActiveOrder],
  );

  const selectedTableName = selectedTable ? diningTableDisplayName(selectedTable) : null;

  return {
    selectedTable,
    selectedTableName,
    switching,
    setDiningTable,
    updateTableMeta,
    saveCartForCurrentTable,
    removeCartForTable,
    releaseLocalTable,
    transferDiningTable,
    mergeDiningTable,
    loadActiveOrder,
  };
};
