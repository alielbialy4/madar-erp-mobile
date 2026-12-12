import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { diningAPI } from '@/api/dining';
import { posAPI } from '@/api/pos';
import { financialAccountsAPI } from '@/api/financialAccounts';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { shiftsAPI } from '@/api/shifts';
import { printSaleReceiptLocal } from '@/services/pos/posReceiptPrint';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { ConfirmDialog, AppEmptyState, AppErrorState, AppLoadingState, AppSkeletonDetailHero } from '@/components/feedback';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import { AppBadge, AppButton, AppInput, AppSelect } from '@/components/ui';
import { DenseRow, DocumentHeader, FinancialRow, FinancialValue, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { useBranchStore } from '@/store/branchStore';
import { usePosStore } from '@/store/posStore';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { extractArray } from '@/utils/data';
import { money, normalizeCurrencyLabel, numberText } from '@/utils/format';
import { availablePaymentAccounts, buildCanonicalPaymentLine, defaultPaymentAccount, resolvePosCashTarget } from '@/utils/paymentAccounts';
import { removeTableCartEntry } from '@/services/pos/tableCarts';
import { markTableLocallyAvailable, markTableLocallyOccupied } from '@/services/pos/locallyOccupiedTables';
import { registerMoneyContextFields, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';
import { normalizeApiError } from '@/utils/errors';
import type { FinancialAccount, SalePayload } from '@/types/api';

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
  const catalogAccounts = usePosStore((state) => state.financialAccounts);
  const catalogSettings = usePosStore((state) => state.catalogSettings);
  const loadCatalog = usePosStore((state) => state.loadCatalog);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [order, setOrder] = useState<Record<string, any> | null>(null);
  const [childSplits, setChildSplits] = useState<Record<string, any>[]>([]);
  const [shiftVaultId, setShiftVaultId] = useState<string | null>(null);
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);
  const registerMode = String(
    (activeBranch?.settings as Record<string, unknown> | undefined)?.register_mode ??
      (catalogSettings as Record<string, unknown> | undefined)?.register_mode ??
      'legacy_shared_drawer',
  );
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
  const [settlePaymentType, setSettlePaymentType] = useState<SalePayload['payment_type']>('cash');
  const [settleAccountId, setSettleAccountId] = useState('');
  const [settleReference, setSettleReference] = useState('');
  const [releaseConfirm, setReleaseConfirm] = useState(false);
  const [printConfirm, setPrintConfirm] = useState(false);
  const [printBlocked, setPrintBlocked] = useState<string | null>(null);

  const effectiveAccounts = accounts.length > 0 ? accounts : catalogAccounts;
  const nonCashAccountMethods = new Set(['card', 'instapay', 'electronic_wallet', 'bank_transfer']);
  const eligibleSettleAccounts = useMemo(
    () =>
      nonCashAccountMethods.has(settlePaymentType)
        ? availablePaymentAccounts(effectiveAccounts, settlePaymentType)
        : [],
    [effectiveAccounts, settlePaymentType],
  );

  useEffect(() => {
    if (catalogAccounts.length === 0) {
      void loadCatalog();
    }
    if (activeBranch?.id) {
      void shiftsAPI
        .current(activeBranch.id)
        .then((res) => setShiftVaultId((res.data as { vault_id?: string | null } | null)?.vault_id ?? null))
        .catch(() => setShiftVaultId(null));
      void financialAccountsAPI
        .available({ branch_id: activeBranch.id, capability: 'sales' })
        .then((res) => {
          const list = extractArray<FinancialAccount>(res);
          if (list.length > 0) setAccounts(list);
        })
        .catch(() => {});
    }
  }, [activeBranch?.id, catalogAccounts.length, loadCatalog]);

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
      const loadedOrder = (response.data as any)?.order ?? (response.data as any) ?? null;
      setOrder(loadedOrder);
      if (loadedOrder && String(loadedOrder.status ?? '') === 'split') {
        const inlineChildren = Array.isArray(loadedOrder.split_sales)
          ? loadedOrder.split_sales
          : Array.isArray(loadedOrder.child_sales)
            ? loadedOrder.child_sales
            : Array.isArray(loadedOrder.children)
              ? loadedOrder.children
              : null;
        if (inlineChildren && inlineChildren.length > 0) {
          setChildSplits(inlineChildren);
        } else if (loadedOrder.id) {
          try {
            const childRes = await posAPI.getSales({ parent_sale_id: loadedOrder.id, per_page: 50 });
            setChildSplits(extractArray<Record<string, any>>(childRes));
          } catch {
            setChildSplits([]);
          }
        }
      } else {
        setChildSplits([]);
      }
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
    if (String(order?.status ?? '') === 'split') {
      setMessage('تم تقسيم الفاتورة؛ يرجى تحصيل الفواتير الفرعية من القائمة أدناه.');
      return;
    }
    const isCash = settlePaymentType === 'cash';
    const isNonCashAccount = nonCashAccountMethods.has(settlePaymentType);
    if (isCash && registerMode === 'multi_register' && (drawerBlocked || !drawerSession)) {
      setMessage('اختر جلسة درج مفتوحة لتحصيل النقد في وضع تعدد الصناديق.');
      return;
    }
    const resolvedAccountId =
      settleAccountId || defaultPaymentAccount(effectiveAccounts, settlePaymentType)?.id || '';
    if (isNonCashAccount && !resolvedAccountId) {
      setMessage('اختر حساب التحصيل لطريقة الدفع غير النقدية.');
      return;
    }
    if (
      (settlePaymentType === 'card' || settlePaymentType === 'instapay' || settlePaymentType === 'bank_transfer') &&
      !settleReference.trim()
    ) {
      setMessage('أدخل رقم مرجع العملية قبل تأكيد التسوية.');
      return;
    }
    setActionLoading(true);
    try {
      const total = Number(order?.total ?? order?.grand_total ?? 0);
      const registerContext = isCash
        ? registerMode === 'multi_register'
          ? registerMoneyContextFromSession(drawerSession)
          : await registerMoneyContextFields()
        : {};
      const cashTarget = resolvePosCashTarget({
        registerMode,
        shiftVaultId,
        sessionDrawerAccountId: drawerSession?.drawer?.financial_account_id ?? null,
        hasActiveRegisterSession: registerMode === 'multi_register' ? Boolean(drawerSession) : true,
      });
      const paymentLine = buildCanonicalPaymentLine({
        accounts: effectiveAccounts,
        paymentMethod: settlePaymentType,
        accountId: isCash ? drawerSession?.drawer?.financial_account_id ?? null : resolvedAccountId,
        amount: total,
        cashTarget,
        shiftVaultId,
        reference: isNonCashAccount ? settleReference.trim() || null : null,
      });
      const response = await diningAPI.settleOrder(tableId, {
        price_defining_options_version: 1,
        payment_type: settlePaymentType,
        paid: total,
        ...(isCash ? { cash_tendered: total } : {}),
        ...(paymentLine ? { payment_lines: [paymentLine] } : {}),
        service_charge: Number(order?.service_charge ?? 0),
        discount: Number(order?.discount ?? 0),
        promotion_discount: Number(order?.promotion_discount ?? 0),
        coupon_id: order?.coupon_id ?? null,
        coupon_discount: Number(order?.coupon_discount ?? 0),
        ...registerContext,
      });
      await removeTableCartEntry(tableId);
      await markTableLocallyAvailable(tableId);
      setMessage(response.message || 'تمت تسوية الطاولة');
      setSettleConfirm(false);
      await load();
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setActionLoading(false);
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
    <AppScreen title={tableName} onBack={navigation.goBack} refreshing={loading} onRefresh={load}>
      {loading ? <AppSkeletonDetailHero /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      {!loading && !error && !order ? (
        <AppEmptyState
          title="لا يوجد طلب نشط"
          message="يمكن إضافة أصناف للطاولة من شاشة نقطة البيع عند فتح طلب طاولة."
        />
      ) : null}
      {order ? (
        <>
          <MadarSurface style={{ gap: spacing.md }}>
            <DocumentHeader
              title={tableName}
              subtitle={[
                order.invoice_number ? `فاتورة \u2066${order.invoice_number}\u2069` : order.id ? `طلب \u2066\u200E#${order.id}\u2069` : null,
                `${numberText((order.items ?? []).length)} أصناف`,
              ].filter(Boolean).join(' · ')}
              statusLabel={
                ({
                  pending: 'قيد الانتظار',
                  open: 'مفتوح',
                  preparing: 'قيد التحضير',
                  ready: 'جاهز',
                  served: 'تم التقديم',
                  split: 'فاتورة مقسّمة',
                  completed: 'مكتمل',
                  cancelled: 'ملغى',
                } as Record<string, string>)[String(order.status ?? '')] ?? String(order.status ?? '—')
              }
              statusTone={
                String(order.status ?? '') === 'completed' || String(order.status ?? '') === 'served'
                  ? 'success'
                  : String(order.status ?? '') === 'cancelled'
                    ? 'danger'
                    : 'warning'
              }
              amount={Number(order.total ?? 0)}
              currency={normalizeCurrencyLabel((order as { currency?: string | null }).currency)}
            />
            {message ? <Text style={styles.messageText}>{message}</Text> : null}
            {printBlocked ? <Text style={styles.messageText}>{printBlocked}</Text> : null}
            <QuickActionBar
              actions={[
                { id: 'waiter', label: 'إضافة أصناف', icon: 'add', onPress: () => navigation.navigate('WaiterPos'), tone: 'accent' },
                ...(String(order.status ?? '') !== 'split'
                  ? [
                      {
                        id: 'settle',
                        label: 'تسوية الطاولة',
                        icon: 'account-balance-wallet' as const,
                        onPress: () => {
                          setSettlePaymentType('cash');
                          setSettleAccountId('');
                          setSettleReference('');
                          setDrawerSessionId('');
                          setDrawerSession(null);
                          setDrawerBlocked(false);
                          setSettleConfirm(true);
                        },
                        tone: 'accent' as const,
                      },
                    ]
                  : []),
                { id: 'print', label: 'طباعة مبدئية', icon: 'print', onPress: () => setPrintConfirm(true) },
                { id: 'transfer', label: 'نقل', icon: 'swap-horiz', onPress: () => openTablePicker('transfer') },
                { id: 'merge', label: 'دمج', icon: 'merge-type', onPress: () => openTablePicker('merge') },
                { id: 'release', label: 'إخلاء', icon: 'logout', onPress: () => setReleaseConfirm(true), tone: 'danger' },
              ]}
            />
          </MadarSurface>

          <MadarSection title="الأصناف">
            <MadarSurface padded={false}>
              {(order.items ?? []).length === 0 ? (
                <AppEmptyState title="لا توجد أصناف" />
              ) : (
                order.items.map((item: any, index: number) => (
                  <FinancialRow
                    key={String(item.id ?? index)}
                    primary={String(item.product?.name ?? item.product_name ?? 'صنف')}
                    secondary={`الكمية: ${numberText(item.quantity)}${item.unit_price != null ? ` · سعر الوحدة: ${money(item.unit_price)}` : ''}`}
                    amount={Number(item.subtotal ?? 0)}
                    currency="ج.م"
                    showDivider={index < (order.items?.length ?? 0) - 1}
                  />
                ))
              )}
            </MadarSurface>
          </MadarSection>

          {String(order.status ?? '') === 'split' ? (
            <MadarSection title="الفواتير الفرعية المقسّمة">
              <MadarSurface padded={false}>
                {childSplits.length === 0 ? (
                  <DenseRow
                    primary="هذه الفاتورة مقسّمة"
                    secondary="انتقل إلى قائمة المبيعات أو تفاصيل الفاتورة الأصلية لتحصيل كل جزء على حدة."
                    onPress={() => order.id && navigation.navigate('SaleDetail', { id: Number(order.id) })}
                    showDivider={false}
                  />
                ) : (
                  childSplits.map((child, idx) => (
                    <FinancialRow
                      key={String(child.id ?? idx)}
                      primary={child.invoice_number ? `\u2066${child.invoice_number}\u2069` : `جزء رقم \u2066#${child.id}\u2069`}
                      secondary={`الحالة: ${String(child.status ?? 'pending')} · المدفوع: ${money(child.paid ?? 0)}`}
                      amount={Number(child.total ?? 0)}
                      currency="ج.م"
                      onPress={() => navigation.navigate('SaleDetail', { id: Number(child.id) })}
                      showDivider={idx < childSplits.length - 1}
                    />
                  ))
                )}
              </MadarSurface>
            </MadarSection>
          ) : null}
        </>
      ) : null}

      <AppBottomSheet
        visible={actionMode !== null}
        onClose={closeTablePicker}
        title={actionMode === 'merge' ? 'اختر طاولة مشغولة للدمج' : 'اختر طاولة متاحة للنقل'}
        size="form"
        scrollable={false}
      >
        <View style={{ marginBottom: spacing.sm, alignSelf: 'flex-start' }}>
          <AppBadge
            label={actionMode === 'merge' ? 'طاولات مشغولة فقط' : 'طاولات متاحة فقط'}
            tone={actionMode === 'merge' ? 'warning' : 'success'}
            dot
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
              <DenseRow
                primary={item.name || `طاولة ${item.number ?? item.id}`}
                secondary={`السعة: ${item.capacity ?? '—'}`}
                status={
                  <AppBadge
                    label={item.status === 'available' ? 'فارغة' : item.status === 'occupied' ? 'مزدحمة' : String(item.status ?? '—')}
                    tone={item.status === 'available' ? 'success' : item.status === 'occupied' ? 'warning' : 'default'}
                    dot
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

      <AppBottomSheet
        visible={settleConfirm}
        onClose={() => !actionLoading && setSettleConfirm(false)}
        title={`تسوية طلب ${tableName}`}
        size="form"
        footer={
          <View style={[flexRow, { gap: spacing.sm }]}>
            <View style={{ flex: 1 }}>
              <AppButton title="إلغاء" variant="secondary" onPress={() => setSettleConfirm(false)} disabled={actionLoading} fullWidth />
            </View>
            <View style={{ flex: 2 }}>
              <AppButton title="تأكيد التسوية" onPress={() => void settle()} loading={actionLoading} fullWidth />
            </View>
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          <MadarSurface style={{ backgroundColor: c.surfaceMuted, ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[styles.summaryText, { marginBottom: 0, color: c.textMuted }]}>المبلغ المستحق</Text>
            <FinancialValue amount={Number(order?.total ?? 0)} currency="ج.م" level="value" />
          </MadarSurface>
          <AppSelect
            label="طريقة الدفع"
            value={settlePaymentType}
            onChange={(v) => {
              const method = ((v as SalePayload['payment_type']) || 'cash');
              setSettlePaymentType(method);
              if (nonCashAccountMethods.has(method)) {
                setSettleAccountId(defaultPaymentAccount(effectiveAccounts, method)?.id ?? '');
              } else {
                setSettleAccountId('');
                setSettleReference('');
              }
            }}
            options={[
              { label: 'نقدي', value: 'cash' },
              { label: 'بطاقة', value: 'card' },
              { label: 'InstaPay', value: 'instapay' },
              { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
              { label: 'تحويل بنكي', value: 'bank_transfer' },
            ]}
          />
          {settlePaymentType === 'cash' && registerMode === 'multi_register' ? (
            <RegisterDrawerSessionPicker
              visible={settleConfirm}
              required
              branchId={activeBranch?.id ?? null}
              value={drawerSessionId}
              onChange={(sid, sess) => {
                setDrawerSessionId(sid);
                setDrawerSession(sess);
              }}
              onAvailabilityChange={(info) => setDrawerBlocked(info.requiredBlocked)}
            />
          ) : null}
          {nonCashAccountMethods.has(settlePaymentType) ? (
            <>
              <AppSelect
                label="حساب التحصيل *"
                value={settleAccountId || defaultPaymentAccount(effectiveAccounts, settlePaymentType)?.id || ''}
                onChange={setSettleAccountId}
                options={eligibleSettleAccounts.map((acc) => ({
                  label: acc.name,
                  value: String(acc.id),
                }))}
              />
              <AppInput
                label={
                  settlePaymentType === 'card' || settlePaymentType === 'instapay' || settlePaymentType === 'bank_transfer'
                    ? 'رقم المرجع *'
                    : 'رقم المرجع'
                }
                value={settleReference}
                onChangeText={setSettleReference}
                placeholder="مثال: REF-1001"
              />
            </>
          ) : null}
          {message ? <Text style={styles.messageText}>{message}</Text> : null}
        </View>
      </AppBottomSheet>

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
