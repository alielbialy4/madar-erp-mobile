import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { deliveriesAPI } from '@/api/deliveries';
import { driversAPI } from '@/api/drivers';
import { AppBottomSheet, DetailScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms/FormSection';
import { AppBanner, ConfirmDialog } from '@/components/feedback';
import { AppBadge, AppButton, AppIcon, AppInput, AppSelect, AppSwitch } from '@/components/ui';
import {
  DenseRow,
  DocumentHeader,
  FinancialRow,
  MadarSection,
  MadarSurface,
  QuickActionBar,
} from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { DELIVERY_NEXT_STATUS, deliveryStatusLabel, deliveryStatusTone } from '@/utils/deliveryStatus';
import { extractArray } from '@/utils/data';
import { asText, dateText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { usePermissions } from '@/hooks/usePermissions';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { typography } from '@/constants/typography';

type DeliveryDocument = Record<string, unknown>;
type PendingStatus = { value: string; label: string } | null;

function nested(record: unknown, key: string): unknown {
  return record && typeof record === 'object' ? (record as Record<string, unknown>)[key] : undefined;
}

function collectionMethodLabel(value: unknown): string {
  if (value === 'driver') return 'تحصيل مع المندوب';
  if (value === 'cashier') return 'محصّل عند نقطة البيع';
  return asText(value, '—');
}

function collectionStatusLabel(value: unknown): string {
  switch (String(value ?? '')) {
    case 'pending': return 'بانتظار التحصيل';
    case 'collected': return 'محصّل بالكامل';
    case 'partial_collected': return 'تحصيل جزئي معتمد';
    case 'settled': return 'تمت التسوية';
    case 'not_required': return 'غير مطلوب';
    case 'failed': return 'فشل التحصيل';
    case 'waived': return 'إعفاء معتمد';
    default: return asText(value, '—');
  }
}

export function DeliveryDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = String(route.params?.id ?? '');
  const { width } = useWindowDimensions();
  const twoCol = width >= 880;
  const { can } = usePermissions();
  const c = useColors();
  const canManageDeliveries = can(['manage_deliveries', 'access_admin_routes']);
  const canManageDrivers = can(['manage_drivers', 'manage_deliveries', 'access_admin_routes']);
  const canCollect = can(['delivery_collect', 'manage_deliveries', 'access_admin_routes']);
  const canWaivePartial = can(['delivery_cod_partial_waiver', 'access_admin_routes']);

  const [drivers, setDrivers] = useState<{ label: string; value: string; branchId: string }[]>([]);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [driversLoading, setDriversLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<PendingStatus>(null);
  const [assignConfirm, setAssignConfirm] = useState(false);
  const [codSheetOpen, setCodSheetOpen] = useState(false);
  const [collectedAmount, setCollectedAmount] = useState('');
  const [collectionNote, setCollectionNote] = useState('');
  const [waiverConfirmed, setWaiverConfirmed] = useState(false);

  const styles = useMemo(() => StyleSheet.create({
    actionGroup: { ...flexRow, gap: spacing.sm },
    actionGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
    actionButton: { flexGrow: 1, minWidth: 160 },
    heroCard: {
      gap: spacing.md,
      borderRadius: radius.card,
    },
    heroDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.borderSubtle,
      paddingTop: spacing.sm,
    },
    splitGrid: {
      flexDirection: twoCol ? 'row' : 'column',
      alignItems: 'stretch',
      gap: spacing.md,
    },
    splitCol: {
      flex: 1,
      minWidth: 0,
    },
    metaGrid: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    metaCell: {
      flexGrow: 1,
      flexBasis: '46%',
      minWidth: 140,
      padding: spacing.sm,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
      gap: 2,
    },
    metaCellWide: {
      flexBasis: '100%',
    },
    metaLabel: {
      ...textStart,
      fontFamily: fonts.medium,
      fontSize: typography.caption,
      color: c.textMuted,
    },
    metaValue: {
      ...textStart,
      fontFamily: fonts.bold,
      fontSize: typography.small,
      color: c.text,
    },
    qtyBadge: {
      minWidth: 34,
      height: 28,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: c.softPrimaryBorder,
      backgroundColor: c.softPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyBadgeText: {
      ...textLtr,
      fontFamily: fonts.extraBold,
      fontSize: typography.caption,
      color: c.primary,
    },
    timelineDot: {
      width: 30,
      height: 30,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.softSuccessBorder,
      backgroundColor: c.softSuccess,
      alignItems: 'center',
      justifyContent: 'center',
    },
    hint: { ...textStart, color: c.textMuted, fontSize: typography.small, lineHeight: 21 },
  }), [c, twoCol]);

  const loader = useCallback(() => deliveriesAPI.getById(id) as never, [id]);

  useEffect(() => {
    if (!canManageDrivers) return;
    let active = true;
    setDriversLoading(true);
    void driversAPI.getActive({ per_page: 100 })
      .then((response) => {
        if (!active) return;
        const list = extractArray<Record<string, unknown>>(response);
        setDrivers(
          list.map((driver) => ({
            label: asText(driver.name, 'سائق'),
            value: String(driver.id),
            branchId: driver.branch_id ? String(driver.branch_id) : '',
          })),
        );
      })
      .catch(() => {
        if (active) setDrivers([]);
      })
      .finally(() => {
        if (active) setDriversLoading(false);
      });
    return () => { active = false; };
  }, [canManageDrivers]);

  const resetCodSheet = () => {
    setCodSheetOpen(false);
    setPendingStatus(null);
    setCollectedAmount('');
    setCollectionNote('');
    setWaiverConfirmed(false);
  };

  const applyStatus = async (
    refresh: () => void,
    payload?: { collected_amount?: number; collection_note?: string; partial_collection_waiver?: boolean },
  ) => {
    if (!pendingStatus) return;
    setBusy(true);
    setNotice(null);
    try {
      await deliveriesAPI.updateStatus(id, { status: pendingStatus.value, ...payload });
      resetCodSheet();
      refresh();
    } catch (err) {
      setNotice(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const openStatus = (doc: DeliveryDocument, nextStatus: Exclude<PendingStatus, null>) => {
    if (!canManageDeliveries) {
      setNotice('لا تملك صلاحية إدارة التوصيل لتغيير حالة الطلب.');
      return;
    }
    const expected = Number(doc.amount_to_collect ?? nested(doc.sale, 'total') ?? 0);
    const isDriverCod = String(doc.collection_method ?? '') === 'driver' && expected > 0;
    if (nextStatus.value === 'delivered' && isDriverCod) {
      if (!canCollect) {
        setNotice('لا تملك صلاحية تحصيل مبالغ التوصيل. يلزم delivery_collect أو إدارة التوصيل.');
        return;
      }
      setPendingStatus(nextStatus);
      setCollectedAmount(String(expected));
      setCollectionNote('');
      setWaiverConfirmed(false);
      setCodSheetOpen(true);
      return;
    }
    setPendingStatus(nextStatus);
  };

  const confirmCodCollection = async (refresh: () => void, expected: number, driverEarning: number) => {
    const parsed = Number(collectedAmount);
    if (collectedAmount.trim() === '' || !Number.isFinite(parsed) || parsed < 0) {
      setNotice('أدخل مبلغًا محصّلًا صالحًا (0 أو أكبر).');
      return;
    }
    if (parsed > expected + 0.0001) {
      setNotice('المبلغ المحصّل لا يمكن أن يتجاوز المبلغ المطلوب.');
      return;
    }
    const likelyDriverNet =
      driverEarning > 0 &&
      parsed + 0.0001 < expected &&
      Math.abs((expected - parsed) - driverEarning) <= 0.009;
    if (likelyDriverNet) {
      setNotice('أدخل إجمالي المبلغ المستلم من العميل قبل خصم أجر المندوب (الخادم يحسب صافي التوريد تلقائياً).');
      return;
    }
    const isPartial = parsed + 0.0001 < expected;
    if (isPartial && !canWaivePartial) {
      setNotice('التحصيل الجزئي أو الإعفاء الكامل يحتاج صلاحية اعتماد فرق التحصيل.');
      return;
    }
    if (isPartial && !waiverConfirmed) {
      setNotice('فعّل تأكيد اعتماد الإعفاء من فرق التحصيل للمتابعة.');
      return;
    }
    if (isPartial && collectionNote.trim().length < 10) {
      setNotice('اكتب سببًا واضحًا لفرق التحصيل لا يقل عن 10 أحرف.');
      return;
    }
    await applyStatus(refresh, {
      collected_amount: parsed,
      ...(collectionNote.trim() ? { collection_note: collectionNote.trim() } : {}),
      ...(isPartial ? { partial_collection_waiver: true } : {}),
    });
  };

  const assign = async (refresh: () => void) => {
    if (!driverId) return;
    setBusy(true);
    setNotice(null);
    try {
      await deliveriesAPI.assignDriver(id, driverId);
      setAssignConfirm(false);
      setDriverId(null);
      refresh();
    } catch (err) {
      setNotice(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DetailScreenLayout<DeliveryDocument>
      title="تفاصيل التوصيل"
      onBack={navigation.goBack}
      loader={loader}
      hideIdentityCard
      sections={[]}
    >
      {(doc, { refresh }) => {
        const status = String(doc.status ?? '');
        const orderBranchId = String(doc.branch_id ?? nested(doc.sale, 'branch_id') ?? '');
        const branchScopedDrivers = drivers.filter(
          (d) => !orderBranchId || !d.branchId || d.branchId === orderBranchId,
        );
        const canShowAssignDriver = status === 'pending' || (status === 'assigned' && !doc.driver_id);
        const nextStatuses = (DELIVERY_NEXT_STATUS[status] ?? []).filter((item) => item.value !== 'assigned');
        const expectedCollect = Number(
          doc.amount_to_collect ?? (String(doc.collection_method ?? '') === 'driver' ? nested(doc.sale, 'total') : 0) ?? 0,
        );
        const driverEarning = Number(doc.driver_earning ?? doc.driver_commission ?? 0);
        const parsedCollection = Number(collectedAmount);
        const isValidParsed = collectedAmount.trim() !== '' && Number.isFinite(parsedCollection) && parsedCollection >= 0;
        const isPartialCollection = isValidParsed && parsedCollection + 0.0001 < expectedCollect;
        const handoverPreview = isValidParsed ? Math.max(0, parsedCollection - driverEarning) : 0;
        const customerName = asText(nested(nested(doc.sale, 'customer'), 'name') ?? nested(doc.customer, 'name'), 'بيع مباشر');
        const customerPhone = String(doc.customer_phone ?? nested(nested(doc.sale, 'customer'), 'phone') ?? '').trim();
        const zoneName = asText(nested(doc.delivery_zone, 'name'), 'بدون منطقة');
        const driverName = asText(nested(doc.driver, 'name'), 'لم يُعيّن');
        const cashierName = asText(nested(nested(doc.sale, 'user'), 'name'), '—');
        const deliveryAddress = asText(doc.delivery_address ?? doc.address, '—');
        const orderNotes = asText(doc.notes ?? nested(doc.sale, 'notes'), '');
        const saleId = Number(doc.sale_id ?? nested(doc.sale, 'id') ?? 0);
        const rawInvoice = asText(nested(doc.sale, 'invoice_number'), saleId ? String(saleId) : id);
        const invoiceDisplay = rawInvoice.startsWith('#') ? `\u2066\u200E${rawInvoice}\u2069` : `\u2066${rawInvoice}\u2069`;
        const totalOrderAmount = Number(nested(doc.sale, 'total') ?? doc.amount_to_collect ?? 0);
        const saleItems = Array.isArray(nested(doc.sale, 'items')) ? (nested(doc.sale, 'items') as Record<string, unknown>[]) : [];
        const timelineRows = [
          { label: 'إنشاء الطلب', value: doc.created_at },
          { label: 'تعيين المندوب', value: doc.assigned_at },
          { label: 'استلام الطلب', value: doc.picked_up_at },
          { label: 'خروج للتوصيل', value: doc.in_transit_at },
          { label: 'تأكيد التسليم', value: doc.delivered_at },
          { label: 'فشل التوصيل', value: doc.failed_at },
        ].filter((t) => Boolean(t.value));

        const quickActions: React.ComponentProps<typeof QuickActionBar>['actions'] = [
          ...(customerPhone
            ? [
                {
                  id: 'call',
                  label: `اتصال \u2066${customerPhone}\u2069`,
                  icon: 'phone' as const,
                  onPress: () => void Linking.openURL(`tel:${customerPhone}`),
                },
              ]
            : []),
          ...(saleId > 0
            ? [
                {
                  id: 'sale',
                  label: 'عرض الفاتورة',
                  icon: 'receipt-long' as const,
                  tone: 'accent' as const,
                  onPress: () => navigation.navigate('SaleDetail', { id: saleId, invoice: rawInvoice }),
                },
              ]
            : []),
        ];

        return (
          <>
            {notice ? <AppBanner tone="danger" message={notice} onDismiss={() => setNotice(null)} /> : null}

            <MadarSurface style={styles.heroCard}>
              <DocumentHeader
                title={`فاتورة ${invoiceDisplay}`}
                subtitle={`${customerName} · ${zoneName} · المندوب: ${driverName}`}
                meta={dateText(asText(doc.created_at, ''))}
                statusLabel={deliveryStatusLabel(status)}
                statusTone={deliveryStatusTone(status)}
                amount={totalOrderAmount}
                currency="ج.م"
              />
              {quickActions.length > 0 ? (
                <View style={styles.heroDivider}>
                  <QuickActionBar actions={quickActions} />
                </View>
              ) : null}
            </MadarSurface>

            {canShowAssignDriver ? (
              <FormSection title="تعيين مندوب التوصيل" subtitle="إسناد الطلب ينقله مباشرة إلى مسار التسليم" icon="person-add-alt-1">
                {canManageDeliveries && canManageDrivers ? (
                  <View style={{ gap: spacing.sm }}>
                    <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm, alignItems: twoCol ? 'flex-end' : 'stretch' }}>
                      <View style={{ flex: 1 }}>
                        <AppSelect
                          label="المندوب المتاح"
                          value={driverId}
                          options={driversLoading ? [{ label: 'جاري تحميل المندوبين...', value: '' }] : branchScopedDrivers}
                          onChange={setDriverId}
                        />
                      </View>
                      <AppButton
                        title="تعيين المندوب"
                        leftIcon="delivery-dining"
                        onPress={() => setAssignConfirm(true)}
                        disabled={!driverId || busy}
                        style={twoCol ? { minWidth: 180 } : undefined}
                      />
                    </View>
                    {branchScopedDrivers.length === 0 && !driversLoading ? (
                      <Text style={styles.hint}>لا يوجد مندوبون متاحون لهذا الفرع حالياً.</Text>
                    ) : null}
                  </View>
                ) : (
                  <AppBanner
                    tone="warning"
                    message="تعيين المندوب يتطلب صلاحية إدارة التوصيل."
                  />
                )}
              </FormSection>
            ) : null}

            {canManageDeliveries && nextStatuses.length > 0 ? (
              <FormSection title="الخطوة التشغيلية التالية" subtitle="نفّذ الانتقال بعد حدوثه الفعلي لتوثيق وقت التتبع" icon="route">
                <View style={styles.actionGrid}>
                  {nextStatuses.map((nextStatus) => {
                    const collectBlocked = nextStatus.value === 'delivered'
                      && String(doc.collection_method ?? '') === 'driver'
                      && expectedCollect > 0
                      && !canCollect;
                    const isPrimaryAdvance =
                      nextStatus.value === 'delivered' ||
                      nextStatus.value === 'in_transit' ||
                      nextStatus.value === 'picked_up';
                    return (
                      <AppButton
                        key={nextStatus.value}
                        title={nextStatus.label}
                        variant={
                          nextStatus.value === 'failed' || nextStatus.value === 'cancelled'
                            ? 'dangerGhost'
                            : isPrimaryAdvance
                              ? 'primary'
                              : 'secondary'
                        }
                        onPress={() => openStatus(doc, nextStatus)}
                        disabled={busy || collectBlocked}
                        style={styles.actionButton}
                      />
                    );
                  })}
                </View>
                {nextStatuses.some((item) => item.value === 'delivered')
                  && String(doc.collection_method ?? '') === 'driver'
                  && expectedCollect > 0 ? (
                    <AppBanner
                      tone={canCollect ? 'info' : 'warning'}
                      message={canCollect
                        ? 'تأكيد التسليم سيفتح نافذة التحصيل لإثبات المبلغ المستلم وإضافته إلى عهدة المندوب.'
                        : 'تأكيد التسليم والتحصيل غير متاح بدون صلاحية تحصيل التوصيل.'}
                    />
                  ) : null}
              </FormSection>
            ) : null}

            <View style={styles.splitGrid}>
              <View style={styles.splitCol}>
                <MadarSection title="بيانات العميل والعنوان">
                  <MadarSurface>
                    <View style={styles.metaGrid}>
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>العميل</Text>
                        <Text style={styles.metaValue}>{customerName}</Text>
                      </View>
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>الهاتف</Text>
                        <Text style={[styles.metaValue, textLtr]} translate={false}>
                          {customerPhone || '—'}
                        </Text>
                      </View>
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>المنطقة</Text>
                        <Text style={styles.metaValue}>{zoneName}</Text>
                      </View>
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>المندوب</Text>
                        <Text style={styles.metaValue}>{driverName}</Text>
                      </View>
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>الكاشير</Text>
                        <Text style={styles.metaValue}>{cashierName}</Text>
                      </View>
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>تاريخ الطلب</Text>
                        <Text style={styles.metaValue}>{dateText(asText(doc.created_at, ''))}</Text>
                      </View>
                      <View style={[styles.metaCell, styles.metaCellWide]}>
                        <Text style={styles.metaLabel}>عنوان التوصيل</Text>
                        <Text style={styles.metaValue}>{deliveryAddress}</Text>
                      </View>
                      {orderNotes ? (
                        <View style={[styles.metaCell, styles.metaCellWide]}>
                          <Text style={styles.metaLabel}>ملاحظات</Text>
                          <Text style={styles.metaValue}>{orderNotes}</Text>
                        </View>
                      ) : null}
                    </View>
                  </MadarSurface>
                </MadarSection>
              </View>

              <View style={styles.splitCol}>
                <MadarSection title="التحصيل المالي وعهدة المندوب">
                  <MadarSurface padded={false}>
                    <DenseRow
                      primary="طريقة التحصيل"
                      trailing={<Text style={styles.metaValue}>{collectionMethodLabel(doc.collection_method)}</Text>}
                    />
                    <DenseRow
                      primary="حالة التحصيل"
                      trailing={
                        <AppBadge
                          label={collectionStatusLabel(doc.collection_status)}
                          tone={
                            doc.collection_status === 'collected' || doc.collection_status === 'settled'
                              ? 'success'
                              : doc.collection_status === 'failed'
                                ? 'danger'
                                : doc.collection_status === 'pending'
                                  ? 'warning'
                                  : 'neutral'
                          }
                        />
                      }
                    />
                    <FinancialRow
                      primary="رسوم التوصيل"
                      amount={Number(doc.delivery_fee ?? 0)}
                      currency="ج.م"
                    />
                    <FinancialRow
                      primary="المبلغ المطلوب تحصيله"
                      amount={expectedCollect}
                      currency="ج.م"
                    />
                    <FinancialRow
                      primary="المبلغ المحصّل فعلياً"
                      amount={Number(doc.collected_amount ?? 0)}
                      currency="ج.م"
                      amountTone={Number(doc.collected_amount ?? 0) > 0 ? 'positive' : 'default'}
                    />
                    <FinancialRow
                      primary="صافي عهدة المندوب"
                      amount={Number(doc.amount_due_from_driver ?? 0)}
                      currency="ج.م"
                      amountTone={Number(doc.amount_due_from_driver ?? 0) > 0 ? 'negative' : 'default'}
                      showDivider={false}
                    />
                  </MadarSurface>
                </MadarSection>
              </View>
            </View>

            {saleItems.length > 0 ? (
              <MadarSection title={`أصناف الفاتورة (${numberText(saleItems.length)})`}>
                <MadarSurface padded={false}>
                  {saleItems.map((it, idx) => (
                    <FinancialRow
                      key={String(it.id ?? idx)}
                      leading={
                        <View style={styles.qtyBadge}>
                          <Text style={styles.qtyBadgeText} translate={false}>
                            {`${numberText(it.quantity ?? 0)}×`}
                          </Text>
                        </View>
                      }
                      primary={asText(nested(it.product, 'name') ?? it.product_name, 'صنف')}
                      secondary={it.unit_price != null ? `سعر الوحدة: ${money(it.unit_price)}` : undefined}
                      amount={Number(it.subtotal ?? Number(it.quantity ?? 0) * Number(it.unit_price ?? 0))}
                      currency="ج.م"
                      showDivider={idx < saleItems.length - 1}
                    />
                  ))}
                </MadarSurface>
              </MadarSection>
            ) : null}

            {timelineRows.length > 0 ? (
              <MadarSection title="خط التتبع الزمني">
                <MadarSurface padded={false}>
                  {timelineRows.map((row, idx) => (
                    <DenseRow
                      key={`${row.label}-${idx}`}
                      leading={
                        <View style={styles.timelineDot}>
                          <AppIcon name="check" size={14} color={c.success} weight="bold" />
                        </View>
                      }
                      primary={row.label}
                      trailing={<Text style={styles.hint}>{dateText(asText(row.value, ''))}</Text>}
                      showDivider={idx < timelineRows.length - 1}
                    />
                  ))}
                </MadarSurface>
              </MadarSection>
            ) : null}

            <ConfirmDialog
              visible={pendingStatus !== null && !codSheetOpen}
              title="تأكيد تغيير الحالة"
              message={`سيتم نقل الطلب إلى «${pendingStatus?.label ?? ''}» وتسجيل وقت الانتقال.`}
              confirmLabel="تأكيد الانتقال"
              onConfirm={() => void applyStatus(refresh)}
              onCancel={() => setPendingStatus(null)}
              loading={busy}
            />

            <ConfirmDialog
              visible={assignConfirm}
              title="تعيين السائق"
              message={`سيُسند الطلب إلى ${drivers.find((driver) => driver.value === driverId)?.label ?? 'السائق المحدد'}.`}
              confirmLabel="تعيين"
              onConfirm={() => void assign(refresh)}
              onCancel={() => setAssignConfirm(false)}
              loading={busy}
            />

            <AppBottomSheet
              visible={codSheetOpen}
              onClose={resetCodSheet}
              title="تأكيد التسليم والتحصيل"
              subtitle="راجع المبلغ قبل إغلاق الطلب"
              size="form"
              footer={
                <View style={styles.actionGroup}>
                  <AppButton title="رجوع" variant="secondary" onPress={resetCodSheet} disabled={busy} style={{ flex: 1 }} />
                  <AppButton
                    title="تأكيد التسليم والتحصيل"
                    onPress={() => void confirmCodCollection(refresh, expectedCollect, driverEarning)}
                    loading={busy}
                    disabled={busy || !isValidParsed || (isPartialCollection && (!canWaivePartial || !waiverConfirmed || collectionNote.trim().length < 10))}
                    style={{ flex: 2 }}
                  />
                </View>
              }
            >
              <View style={{ gap: spacing.md }}>
                <MadarSurface padded={false}>
                  <FinancialRow
                    primary="المبلغ المطلوب من العميل"
                    amount={expectedCollect}
                    currency="ج.م"
                    showDivider={driverEarning > 0}
                  />
                  {driverEarning > 0 ? (
                    <FinancialRow
                      primary="توريد متوقع للخزنة بعد أجر المندوب"
                      amount={handoverPreview}
                      currency="ج.م"
                      showDivider={false}
                    />
                  ) : null}
                </MadarSurface>
                <AppInput
                  label="المبلغ المحصّل من العميل"
                  value={collectedAmount}
                  onChangeText={setCollectedAmount}
                  keyboardType="decimal-pad"
                />
                {isPartialCollection ? (
                  <>
                    <AppBanner
                      tone={canWaivePartial ? 'warning' : 'danger'}
                      message={canWaivePartial
                        ? `يوجد فرق ${money(Math.max(0, expectedCollect - parsedCollection))}. يلزم تأكيد الإعفاء وسبب إداري واضح قبل الاعتماد.`
                        : 'لا تملك صلاحية اعتماد تحصيل جزئي أو إعفاء.'}
                    />
                    {canWaivePartial ? (
                      <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
                        <Text style={[styles.hint, { flex: 1 }]}>أعتمد الإعفاء عن فرق التحصيل</Text>
                        <AppSwitch value={waiverConfirmed} onValueChange={setWaiverConfirmed} />
                      </View>
                    ) : null}
                    <AppInput
                      label="سبب فرق التحصيل *"
                      value={collectionNote}
                      onChangeText={setCollectionNote}
                      multiline
                      placeholder="سبب لا يقل عن 10 أحرف"
                    />
                  </>
                ) : (
                  <AppInput
                    label="ملاحظة التحصيل"
                    value={collectionNote}
                    onChangeText={setCollectionNote}
                    multiline
                    placeholder="اختياري"
                  />
                )}
                <AppBanner
                  tone="info"
                  icon="account-balance-wallet"
                  message="عند التأكيد يثبت الخادم التحصيل وحالة الدين وعهدة المندوب؛ لا تُحسب هذه القيم محليًا."
                />
              </View>
            </AppBottomSheet>
          </>
        );
      }}
    </DetailScreenLayout>
  );
}
