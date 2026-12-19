import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { diningAPI } from '@/api/dining';
import { printSaleReceiptLocal } from '@/services/pos/posReceiptPrint';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { ConfirmDialog, AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { AppBadge, AppListItem } from '@/components/ui';
import { DocumentHeader, FinancialRow, MadarSection, MadarSurface, MetricBlock, QuickActionBar } from '@/components/madar';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { saleStatusBadgeTone, saleStatusLabel } from '@/utils/saleStatus';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { money, numberText } from '@/utils/format';
import { removeTableCartEntry } from '@/services/pos/tableCarts';
import { markTableLocallyAvailable, markTableLocallyOccupied } from '@/services/pos/locallyOccupiedTables';
import { registerMoneyContextFields } from '@/services/storage/registerSessionContext';
import {
  completeIdempotencyAttempt,
  idempotencyKeyForAttempt,
  resolveIdempotencyAttemptAfterError,
} from '@/utils/idempotencyAttempt';
import { normalizeApiError } from '@/utils/errors';

type TableItem = {
  id: string;
  name?: string;
  number?: number | string;
  status?: string;
  capacity?: number;
};

type ActionMode = 'merge' | 'transfer' | null;

export function TableOrderScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawTableId = route.params?.tableId;
  if (!rawTableId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف الطاولة مفقود" onRetry={navigation.goBack} />
      </AppScreen>
    );
  }
  return <TableOrder tableId={String(rawTableId)} tableName={route.params?.tableName || 'طلب الطاولة'} navigation={navigation} />;
}

function TableOrder({ tableId, tableName, navigation }: { tableId: string; tableName: string; navigation: any }) {
  const c = useColors();
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const [order, setOrder] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [actionMode, setActionMode] = useState<ActionMode>(null);
  const [tables, setTables] = useState<TableItem[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [selectedTable, setSelectedTable] = useState<TableItem | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [settleConfirm, setSettleConfirm] = useState(false);
  const [releaseConfirm, setReleaseConfirm] = useState(false);
  const [printConfirm, setPrintConfirm] = useState(false);
  const [printBlocked, setPrintBlocked] = useState<string | null>(null);
  const settleOpIdRef = useRef<string | null>(null);

  const styles = useMemo(() => StyleSheet.create({
    summaryText: {
      ...textStart,
      fontSize: typography.body,
      color: c.text,
      marginBottom: spacing.xs,
    },
    messageText: {
      ...textStart,
      fontSize: typography.small,
      color: c.info,
      marginBottom: spacing.md,
    },
    actionsContainer: {
      gap: spacing.md,
    },
    sheetHeader: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.lg,
    },
    sheetTitle: {
      fontSize: typography.h3,
      fontWeight: '900',
      color: c.text,
      ...textStart,
      flex: 1,
    },
    tableList: {
      paddingBottom: spacing.xl,
    },
    separator: {
      height: spacing.sm,
    },
  }), [c]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await diningAPI.getActiveOrder(tableId);
      setOrder((response.data as any)?.order ?? (response.data as any) ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [tableId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openTablePicker = async (mode: ActionMode) => {
    if (!activeBranch?.id || !mode) return;
    setActionMode(mode);
    setSelectedTable(null);
    setTablesLoading(true);
    try {
      const status = mode === 'merge' ? 'occupied' : 'available';
      const response = await diningAPI.listTablesForBranch(activeBranch.id, status);
      const data = response.data as any;
      const list: TableItem[] = Array.isArray(data?.tables)
        ? data.tables.filter((t: TableItem) => String(t.id) !== tableId)
        : [];
      setTables(list);
    } catch (err) {
      setMessage(normalizeApiError(err).message);
      setTables([]);
    } finally {
      setTablesLoading(false);
    }
  };

  const closeTablePicker = () => {
    setActionMode(null);
    setSelectedTable(null);
    setTables([]);
  };

  const requestConfirm = (table: TableItem) => {
    setSelectedTable(table);
    setConfirmVisible(true);
  };

  const executeAction = async () => {
    if (!selectedTable || !actionMode) return;
    const targetId = String(selectedTable.id);
    setActionLoading(true);
    try {
      if (actionMode === 'merge') {
        await diningAPI.mergeOrder(tableId, targetId);
        try {
          await removeTableCartEntry(tableId);
          await removeTableCartEntry(targetId);
          await markTableLocallyAvailable(tableId);
          await markTableLocallyOccupied(targetId);
        } catch (localErr) {
          try {
            await diningAPI.unmergeOrder(targetId, tableId);
          } catch {
            /* best-effort */
          }
          throw localErr;
        }
      } else {
        await diningAPI.transferOrder(tableId, targetId);
        try {
          await removeTableCartEntry(tableId);
          await removeTableCartEntry(targetId);
          await markTableLocallyAvailable(tableId);
          await markTableLocallyOccupied(targetId);
        } catch (localErr) {
          try {
            await diningAPI.transferOrder(targetId, tableId);
          } catch {
            /* best-effort */
          }
          throw localErr;
        }
      }
      setMessage(actionMode === 'merge' ? 'تم دمج الطاولات بنجاح' : 'تم نقل الطلب بنجاح');
      emitDomainInvalidation('dining');
      setConfirmVisible(false);
      closeTablePicker();
      await load();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setActionLoading(false);
    }
  };

  const settle = async () => {
    setMessage(null);
    setActionLoading(true);
    try {
      const total = Number(order?.total ?? order?.grand_total ?? 0);
      const registerCtx = await registerMoneyContextFields();
      const response = await diningAPI.settleOrder(tableId, {
        client_op_id: idempotencyKeyForAttempt(settleOpIdRef),
        price_defining_options_version: 1,
        payment_type: 'cash',
        paid: total,
        cash_tendered: total,
        service_charge: Number(order?.service_charge ?? 0),
        ...registerCtx,
      });
      completeIdempotencyAttempt(settleOpIdRef);
      emitDomainInvalidation('dining');
      setMessage(response.message || 'تمت تسوية الطاولة');
      await load();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(settleOpIdRef, normalized);
      setMessage(normalized.message);
    } finally {
      setActionLoading(false);
      setSettleConfirm(false);
    }
  };

  const printPreInvoice = async () => {
    const saleId = Number(order?.id ?? order?.sale_id);
    if (!saleId) {
      setPrintBlocked('لا يوجد رقم بيع لطباعة فاتورة مبدئية.');
      return;
    }
    if (!activeBranch?.id) {
      setPrintBlocked('يجب اختيار فرع قبل الطباعة.');
      return;
    }
    setActionLoading(true);
    try {
      const result = await printSaleReceiptLocal(saleId, activeBranch.id, {
        isReprint: false,
        documentTitle: 'فاتورة طاولة',
        showBarcode: false,
      });
      setMessage(result.ok ? result.message : result.message);
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setActionLoading(false);
      setPrintConfirm(false);
    }
  };

  const releaseTable = async () => {
    setActionLoading(true);
    try {
      await diningAPI.releaseForPos(tableId);
      emitDomainInvalidation('dining');
      setMessage('تم إخلاء الطاولة');
      await load();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setActionLoading(false);
      setReleaseConfirm(false);
    }
  };

  const confirmTitle = actionMode === 'merge' ? 'تأكيد دمج الطاولات' : 'تأكيد نقل الطلب';
  const confirmMessage =
    actionMode === 'merge'
      ? `هل تريد دمج طلب هذه الطاولة مع "${selectedTable?.name || selectedTable?.number || '—'}"؟ سيتم نقل جميع الأصناف.`
      : `هل تريد نقل طلب هذه الطاولة إلى "${selectedTable?.name || selectedTable?.number || '—'}"؟`;

  return (
    <AppScreen title={tableName} onBack={navigation.goBack} refreshing={loading && Boolean(order)} onRefresh={load}>
      {loading && !order ? <AppLoadingState /> : null}
      {error && !order ? <AppErrorState message={error} onRetry={load} /> : null}
      {!loading && !error && !order ? (
        <AppEmptyState
          title="لا يوجد طلب نشط"
          message="يمكن إضافة أصناف للطاولة من شاشة نقطة البيع عند فتح طلب طاولة."
        />
      ) : null}
      {order ? (
        <>
          <DocumentHeader
            title={tableName}
            subtitle={order.invoice_number ? `طلب ${String(order.invoice_number)}` : undefined}
            statusLabel={saleStatusLabel(order.status)}
            statusTone={saleStatusBadgeTone(order.status)}
            amount={Number(order.total ?? 0)}
            currency="ج.م"
          />
          <MetricBlock label="إجمالي الطلب" value={money(order.total ?? 0)} level="A" />

          <MadarSection title="الملخص المالي">
            <MadarSurface>
              {order.subtotal != null ? <FinancialRow primary="المجموع الفرعي" amount={order.subtotal} currency="ج.م" showDivider /> : null}
              {Number(order.discount ?? 0) > 0 ? <FinancialRow primary="الخصم" amount={Number(order.discount)} amountPrefix="-" amountTone="positive" currency="ج.م" showDivider /> : null}
              {Number(order.tax ?? 0) > 0 ? <FinancialRow primary="الضريبة" amount={Number(order.tax)} currency="ج.م" showDivider /> : null}
              {Number(order.service_charge ?? 0) > 0 ? <FinancialRow primary="رسوم الخدمة" amount={Number(order.service_charge)} currency="ج.م" showDivider /> : null}
              <FinancialRow primary="الإجمالي" amount={Number(order.total ?? 0)} currency="ج.م" showDivider={false} />
            </MadarSurface>
          </MadarSection>

          <MadarSection title="الأصناف">
            <MadarSurface padded={false}>
              {(order.items ?? []).length === 0 ? (
                <AppEmptyState title="لا توجد أصناف" />
              ) : (
                order.items.map((item: any, index: number) => (
                  <AppListItem
                    key={String(item.id ?? index)}
                    title={String(item.product?.name ?? item.product_name ?? 'صنف')}
                    subtitle={`الكمية: ${numberText(item.quantity)}`}
                    meta={money(item.subtotal ?? 0)}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>

          <MadarSection title="إجراءات الطاولة">
            <MadarSurface>
              {message ? <Text style={styles.messageText}>{message}</Text> : null}
              {printBlocked ? <Text style={styles.messageText}>{printBlocked}</Text> : null}
              <QuickActionBar
                wrap
                actions={[
                  { id: 'waiter', label: 'إضافة أصناف', icon: 'add', onPress: () => navigation.navigate('WaiterPos'), tone: 'accent' },
                  { id: 'print', label: 'طباعة مبدئية', icon: 'print', onPress: () => setPrintConfirm(true) },
                  { id: 'settle', label: 'تسوية نقدية', icon: 'account-balance-wallet', onPress: () => setSettleConfirm(true), tone: 'accent' },
                  { id: 'transfer', label: 'نقل', icon: 'swap-horiz', onPress: () => openTablePicker('transfer') },
                  { id: 'merge', label: 'دمج', icon: 'merge-type', onPress: () => openTablePicker('merge') },
                  { id: 'release', label: 'إخلاء', icon: 'logout', onPress: () => setReleaseConfirm(true), tone: 'danger' },
                ]}
              />
            </MadarSurface>
          </MadarSection>
        </>
      ) : null}

      <AppBottomSheet visible={actionMode !== null} onClose={closeTablePicker} size="form" scrollable={false}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>
            {actionMode === 'merge' ? 'اختر طاولة مزدحمة للدمج' : 'اختر طاولة فارغة للنقل'}
          </Text>
          <AppBadge
            label={actionMode === 'merge' ? 'مزدحمة فقط' : 'فارغة فقط'}
            tone={actionMode === 'merge' ? 'warning' : 'success'}
          />
        </View>

        {tablesLoading ? (
          <AppLoadingState />
        ) : tables.length === 0 ? (
          <AppEmptyState
            title={
              actionMode === 'merge'
                ? 'لا توجد طاولات مزدحمة متاحة للدمج'
                : 'لا توجد طاولات فارغة متاحة للنقل'
            }
          />
        ) : (
          <FlatList
            data={tables}
            keyExtractor={(item) => String(item.id)}
            style={{ flex: 1, minHeight: 0 }}
            renderItem={({ item }) => (
              <AppListItem
                title={item.name || `طاولة ${item.number ?? item.id}`}
                subtitle={`السعة: ${item.capacity ?? '—'}`}
                badge={
                  <AppBadge
                    label={item.status === 'available' ? 'فارغة' : item.status === 'occupied' ? 'مزدحمة' : String(item.status ?? '—')}
                    tone={item.status === 'available' ? 'success' : item.status === 'occupied' ? 'warning' : 'default'}
                  />
                }
                onPress={() => requestConfirm(item)}
              />
            )}
            contentContainerStyle={styles.tableList}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
          />
        )}
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmVisible}
        title={confirmTitle}
        message={confirmMessage}
        confirmLabel={actionMode === 'merge' ? 'دمج' : 'نقل'}
        onConfirm={executeAction}
        onCancel={() => setConfirmVisible(false)}
        loading={actionLoading}
      />

      <ConfirmDialog
        visible={settleConfirm}
        title="تأكيد التسوية النقدية"
        message={`سيتم تسوية الطاولة بمبلغ ${money(order?.total ?? 0)}. هل أنت متأكد؟`}
        confirmLabel="تسوية"
        onConfirm={settle}
        onCancel={() => setSettleConfirm(false)}
        loading={actionLoading}
      />

      <ConfirmDialog
        visible={printConfirm}
        title="طباعة فاتورة مبدئية"
        message="إرسال تذكرة/فاتورة مبدئية للطابعة؟"
        confirmLabel="طباعة"
        onConfirm={printPreInvoice}
        onCancel={() => setPrintConfirm(false)}
        loading={actionLoading}
      />

      <ConfirmDialog
        visible={releaseConfirm}
        title="تأكيد إخلاء الطاولة"
        message="سيتم إخلاء الطاولة. هل أنت متأكد؟"
        confirmLabel="إخلاء"
        onConfirm={releaseTable}
        onCancel={() => setReleaseConfirm(false)}
        loading={actionLoading}
      />
    </AppScreen>
  );
}
