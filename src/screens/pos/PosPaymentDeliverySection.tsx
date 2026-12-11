import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { PosOrderTypeSegment, PosSheetSection, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { PosCustomerPickerTrigger } from './PosCustomerPickerTrigger';
import { customersAPI } from '@/api/customers';
import type { Customer, CustomerAddress, SaleCustomerSnapshot } from '@/types/api';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';

export type PosCustomerLookupRow = {
  id: number;
  name: string;
  phone: string;
  orders_count?: number;
  addresses?: CustomerAddress[];
  latest_delivery_address?: {
    address_text?: string;
    delivery_phone?: string | null;
    delivery_zone_id?: string | null;
    customer_address_id?: string | null;
  } | null;
  latest_order?: { invoice_number?: string | null } | null;
};

export type PosCustomerLookupData = {
  exists: boolean;
  exact_match: boolean;
  customers: PosCustomerLookupRow[];
  duplicate_phone_warning: string | null;
};

const MANUAL_ADDRESS = '__manual__';

type Props = {
  active: boolean;
  isOnline: boolean;
  branchId?: string | null;
  customers: Customer[];
  selectedCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
  onCustomerCreated: (customer: Customer) => void;
  needsDelivery: boolean;
  deliveryZones: { id: string; name: string; delivery_fee: number | string; branch_id?: string | null }[];
  deliveryZonesKnown?: boolean;
  platformManagedDelivery?: boolean;
  deliveryZoneId: string;
  onDeliveryZoneChange: (id: string) => void;
  deliveryAddress: string;
  onDeliveryAddressChange: (v: string) => void;
  deliveryPhone: string;
  onDeliveryPhoneChange: (v: string) => void;
  deliveryFee: number;
  customerAddressId?: string | null;
  onCustomerAddressIdChange?: (id: string | null) => void;
  offlineCustomerSnapshot?: SaleCustomerSnapshot | null;
  onOfflineCustomerSnapshotChange?: (snapshot: SaleCustomerSnapshot | null) => void;
  manualDeliveryFee?: string;
  onManualDeliveryFeeChange?: (v: string) => void;
  deliveryFeeOverrideReason?: string;
  onDeliveryFeeOverrideReasonChange?: (v: string) => void;
  deliveryCollectionMethod?: 'cashier' | 'driver';
  onDeliveryCollectionMethodChange?: (v: 'cashier' | 'driver') => void;
  customerOnly?: boolean;
  needsDeliveryValue: boolean;
  onNeedsDeliveryChange: (v: boolean) => void;
};

function addressLine(addr: CustomerAddress): string {
  return [addr.address_line_1, addr.area, addr.city].filter(Boolean).join('، ') || addr.label || '';
}

function InputRow({ children }: { children: React.ReactNode }) {
  return <View style={{ ...flexRow, gap: spacing.sm, alignItems: 'flex-start' }}>{children}</View>;
}

function InputCol({ children, flex = 1 }: { children: React.ReactNode; flex?: number }) {
  return <View style={{ flex, minWidth: 0 }}>{children}</View>;
}

export function PosPaymentDeliverySection({
  active,
  isOnline,
  branchId,
  customers,
  selectedCustomer,
  onSelectCustomer,
  onCustomerCreated,
  needsDelivery,
  deliveryZones,
  deliveryZonesKnown = true,
  platformManagedDelivery = false,
  deliveryZoneId,
  onDeliveryZoneChange,
  deliveryAddress,
  onDeliveryAddressChange,
  deliveryPhone,
  onDeliveryPhoneChange,
  deliveryFee,
  customerAddressId: _customerAddressId = null,
  onCustomerAddressIdChange,
  offlineCustomerSnapshot = null,
  onOfflineCustomerSnapshotChange,
  manualDeliveryFee = '',
  onManualDeliveryFeeChange,
  deliveryFeeOverrideReason = '',
  onDeliveryFeeOverrideReasonChange,
  deliveryCollectionMethod = 'cashier',
  onDeliveryCollectionMethodChange,
  customerOnly = false,
  needsDeliveryValue,
  onNeedsDeliveryChange,
}: Props) {
  const c = useColors();
  const s = usePosSheetStyles();

  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupData, setLookupData] = useState<PosCustomerLookupData | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [savedAddressId, setSavedAddressId] = useState(MANUAL_ADDRESS);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newZoneId, setNewZoneId] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrLabel, setAddrLabel] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrZoneId, setAddrZoneId] = useState('');
  const [addingAddress, setAddingAddress] = useState(false);
  const lookupDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filterAddressesForBranch = useCallback(
    (list: CustomerAddress[]) => {
      if (!branchId) return list;
      return list.filter((addr) => {
        const zBranch = (addr.delivery_zone as { branch_id?: string | null } | null | undefined)?.branch_id;
        return !zBranch || String(zBranch) === String(branchId);
      });
    },
    [branchId],
  );

  const savedAddressOptions = useMemo(
    () => [
      { value: MANUAL_ADDRESS, label: 'عنوان يدوي' },
      ...savedAddresses.map((addr) => ({
        value: String(addr.id),
        label: addr.label?.trim() || addressLine(addr) || 'عنوان محفوظ',
      })),
    ],
    [savedAddresses],
  );

  const runLookup = useCallback(
    async (phone: string) => {
      const trimmed = phone.trim();
      if (!trimmed) {
        setLookupData(null);
        return;
      }
      if (!isOnline) {
        const lower = trimmed.toLowerCase();
        const matched = customers
          .filter(
            (cust) =>
              String(cust.phone ?? cust.primary_phone ?? '').toLowerCase().includes(lower) ||
              String(cust.name ?? '').toLowerCase().includes(lower),
          )
          .slice(0, 10)
          .map((cust) => ({
            id: cust.id,
            name: cust.name,
            phone: String(cust.phone ?? cust.primary_phone ?? ''),
            addresses: cust.addresses,
            latest_delivery_address: cust.default_address
              ? {
                  address_text: addressLine(cust.default_address),
                  delivery_zone_id: cust.default_address.delivery_zone_id ?? null,
                  customer_address_id: cust.default_address.id ?? null,
                }
              : null,
          }));
        setLookupData({
          exists: matched.length > 0,
          exact_match: matched.some((m) => m.phone === trimmed),
          customers: matched,
          duplicate_phone_warning: null,
        });
        return;
      }
      setLookupLoading(true);
      try {
        const res = await customersAPI.lookupForPos(trimmed);
        const data = extractData<PosCustomerLookupData>(res as never);
        setLookupData(data ?? null);
      } catch {
        setLookupData(null);
      } finally {
        setLookupLoading(false);
      }
    },
    [customers, isOnline],
  );

  useEffect(() => {
    if (!active || !needsDelivery) {
      if (lookupDebounceRef.current) clearTimeout(lookupDebounceRef.current);
      return;
    }
    const q = lookupPhone.trim();
    if (q.length < 3) {
      setLookupData(null);
      return;
    }
    if (lookupDebounceRef.current) clearTimeout(lookupDebounceRef.current);
    lookupDebounceRef.current = setTimeout(() => void runLookup(q), 350);
    return () => {
      if (lookupDebounceRef.current) clearTimeout(lookupDebounceRef.current);
    };
  }, [active, needsDelivery, lookupPhone, runLookup]);

  useEffect(() => {
    if (!active || !needsDelivery || !selectedCustomer?.id) {
      setSavedAddresses([]);
      setSavedAddressId(MANUAL_ADDRESS);
      return;
    }
    if (!isOnline) {
      const cachedList = filterAddressesForBranch(selectedCustomer.addresses ?? []);
      setSavedAddresses(cachedList);
      const def = cachedList.find((a) => a.is_default) ?? cachedList[0];
      if (def) {
        setSavedAddressId(String(def.id));
        onCustomerAddressIdChange?.(String(def.id));
        if (!deliveryAddress.trim()) onDeliveryAddressChange(addressLine(def));
        const zId = def.delivery_zone_id ?? def.delivery_zone?.id;
        if (zId && !deliveryZoneId) onDeliveryZoneChange(String(zId));
      }
      return;
    }
    let cancelled = false;
    setAddressesLoading(true);
    void customersAPI
      .getAddresses(selectedCustomer.id)
      .then((res) => {
        if (cancelled) return;
        const rawList = extractData<CustomerAddress[]>(res as never) ?? [];
        const list = filterAddressesForBranch(Array.isArray(rawList) ? rawList : []);
        setSavedAddresses(list);
        const def = list.find((a) => a.is_default) ?? list[0];
        if (def && !deliveryAddress.trim()) {
          setSavedAddressId(String(def.id));
          onCustomerAddressIdChange?.(String(def.id));
          onDeliveryAddressChange(addressLine(def));
          const zId = def.delivery_zone_id ?? def.delivery_zone?.id;
          if (zId) onDeliveryZoneChange(String(zId));
        }
      })
      .catch(() => {
        if (!cancelled) setSavedAddresses([]);
      })
      .finally(() => {
        if (!cancelled) setAddressesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active, needsDelivery, selectedCustomer?.id, isOnline, filterAddressesForBranch]);

  useEffect(() => {
    if (!needsDelivery || !selectedCustomer?.phone) return;
    if (!deliveryPhone.trim()) {
      onDeliveryPhoneChange(String(selectedCustomer.phone).trim());
    }
  }, [needsDelivery, selectedCustomer?.id, selectedCustomer?.phone, deliveryPhone, onDeliveryPhoneChange]);

  const applyLookupCustomer = (row: PosCustomerLookupRow) => {
    const customer: Customer = {
      id: row.id,
      name: row.name,
      phone: row.phone,
    };
    onOfflineCustomerSnapshotChange?.(null);
    onSelectCustomer(customer);
    setLookupPhone(row.phone);
    onDeliveryPhoneChange(row.phone);
    setShowNewCustomer(false);
    if (row.latest_delivery_address?.address_text) {
      onDeliveryAddressChange(row.latest_delivery_address.address_text);
      onCustomerAddressIdChange?.(
        row.latest_delivery_address.customer_address_id
          ? String(row.latest_delivery_address.customer_address_id)
          : null,
      );
      if (row.latest_delivery_address.delivery_zone_id) {
        onDeliveryZoneChange(String(row.latest_delivery_address.delivery_zone_id));
      }
    }
  };

  const handleAddCustomerAddress = async () => {
    if (!selectedCustomer?.id || !isOnline) return;
    if (!addrLine.trim()) {
      setCreateError('أدخل نص العنوان المحفوظ');
      return;
    }
    setAddingAddress(true);
    setCreateError(null);
    try {
      const res = await customersAPI.addAddress(selectedCustomer.id, {
        label: addrLabel.trim() || undefined,
        address_line_1: addrLine.trim(),
        delivery_zone_id: addrZoneId || undefined,
        ...(addrZoneId ? { zone_id: addrZoneId } : {}),
      } as Partial<CustomerAddress>);
      const created = extractData<CustomerAddress>(res as never);
      if (created?.id) {
        setSavedAddresses((prev) => [created, ...prev]);
        setSavedAddressId(String(created.id));
        onCustomerAddressIdChange?.(String(created.id));
      }
      onDeliveryAddressChange(addrLine.trim());
      if (addrZoneId) onDeliveryZoneChange(addrZoneId);
      setShowAddAddress(false);
      setAddrLabel('');
      setAddrLine('');
      setAddrZoneId('');
    } catch (err) {
      setCreateError(normalizeApiError(err).message);
    } finally {
      setAddingAddress(false);
    }
  };

  const handleQuickCreate = async () => {
    const name = newName.trim();
    const phone = newPhone.trim();
    if (!name || !phone) {
      setCreateError('الاسم والهاتف مطلوبان');
      return;
    }
    if (!isOnline) {
      onSelectCustomer(null);
      onCustomerAddressIdChange?.(null);
      onOfflineCustomerSnapshotChange?.({
        name,
        phone,
        address: newAddress.trim() || deliveryAddress.trim() || null,
        delivery_zone_id: newZoneId || deliveryZoneId || null,
      });
      onDeliveryPhoneChange(phone);
      if (newAddress.trim()) onDeliveryAddressChange(newAddress.trim());
      if (newZoneId) onDeliveryZoneChange(newZoneId);
      setShowNewCustomer(false);
      setNewName('');
      setNewPhone('');
      setNewAddress('');
      setNewZoneId('');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const payload: Parameters<typeof customersAPI.quickCreateForPos>[0] = {
        name,
        phone,
        branch_id: branchId ?? undefined,
      };
      if (newAddress.trim()) {
        payload.address = {
          address_line_1: newAddress.trim(),
          zone_id: newZoneId || undefined,
          delivery_zone_id: newZoneId || undefined,
        };
      }
      const response = await customersAPI.quickCreateForPos(payload);
      const data = extractData<Customer | { customer?: Customer; address?: CustomerAddress }>(response as never);
      const customer = data && typeof data === 'object' && 'customer' in data ? data.customer : (data as Customer);
      const createdAddrId =
        (data && typeof data === 'object' && 'address' in data && data.address?.id) ||
        customer?.default_address?.id ||
        customer?.addresses?.[0]?.id ||
        null;
      if (!customer?.id) throw new Error('تعذر إنشاء العميل');
      onOfflineCustomerSnapshotChange?.(null);
      onCustomerCreated(customer);
      onSelectCustomer(customer);
      onCustomerAddressIdChange?.(createdAddrId ? String(createdAddrId) : null);
      onDeliveryPhoneChange(phone);
      if (newAddress.trim()) onDeliveryAddressChange(newAddress.trim());
      if (newZoneId) onDeliveryZoneChange(newZoneId);
      setShowNewCustomer(false);
      setNewName('');
      setNewPhone('');
      setNewAddress('');
      setNewZoneId('');
    } catch (err) {
      setCreateError(normalizeApiError(err).message);
    } finally {
      setCreating(false);
    }
  };

  const openQuickAdd = () => {
    setShowNewCustomer(true);
    if (!needsDeliveryValue) onNeedsDeliveryChange(true);
  };

  const deliveryPanelContent = (
    <View
      style={{
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.xxl,
        borderWidth: 1.5,
        borderColor: c.primarySoftBorder,
        backgroundColor: c.primarySoftMuted,
      }}
    >
      {!isOnline ? (
        <Text style={{ ...textStart, fontSize: typography.tiny, color: c.warning, fontFamily: fonts.bold }}>
          وضع بدون اتصال: يبحث الهاتف محلياً في عملاء الكتالوج المخزّن أو يُحفظ العميل الجديد مع الطلب للمزامنة لاحقاً.
        </Text>
      ) : null}
      {offlineCustomerSnapshot ? (
        <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ ...textStart, fontSize: typography.small, color: c.success, fontFamily: fonts.bold }}>
            عميل أوفلاين: {offlineCustomerSnapshot.name} ({offlineCustomerSnapshot.phone})
          </Text>
          <AppButton
            title="إزالة"
            size="sm"
            variant="ghost"
            onPress={() => onOfflineCustomerSnapshotChange?.(null)}
          />
        </View>
      ) : null}
      {(
        <View style={{ gap: spacing.sm }}>
          <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
            <MaterialIcons name="search" size={18} color={c.primary} />
            <Text style={{ ...textStart, fontSize: typography.small, fontFamily: fonts.bold, color: c.primary }}>
              بحث برقم الهاتف
            </Text>
          </View>
          <InputRow>
            <InputCol flex={2}>
              <AppInput
                label="هاتف العميل"
                value={lookupPhone}
                onChangeText={setLookupPhone}
                placeholder="01xxxxxxxxx"
                keyboardType="phone-pad"
              />
            </InputCol>
            <InputCol>
              <View style={{ paddingTop: 22 }}>
                <AppButton
                  title="بحث"
                  variant="secondary"
                  size="default"
                  fullWidth
                  loading={lookupLoading}
                  disabled={lookupPhone.trim().length < 3}
                  onPress={() => void runLookup(lookupPhone)}
                />
              </View>
            </InputCol>
          </InputRow>

          {lookupLoading ? (
            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs }}>
              <ActivityIndicator size="small" color={c.primary} />
              <Text style={{ fontSize: typography.tiny, color: c.textMuted, fontFamily: fonts.medium }}>جاري البحث...</Text>
            </View>
          ) : null}

          {lookupData?.duplicate_phone_warning ? (
            <Text style={{ ...textStart, fontSize: typography.tiny, color: c.warning, fontFamily: fonts.medium }}>
              {lookupData.duplicate_phone_warning}
            </Text>
          ) : null}

          {lookupData?.exists && lookupData.customers.length > 0 ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={{ ...textStart, fontSize: typography.tiny, color: c.success, fontFamily: fonts.bold }}>
                {lookupData.exact_match ? 'عميل مسجّل' : 'تطابق محتمل'}
              </Text>
              {lookupData.customers.map((row) => (
                <View
                  key={row.id}
                  style={{
                    borderWidth: selectedCustomer?.id === row.id ? 2 : 1,
                    borderColor: selectedCustomer?.id === row.id ? c.primary : c.borderSubtle,
                    borderRadius: radius.xl,
                    padding: spacing.md,
                    gap: spacing.xs,
                    backgroundColor: selectedCustomer?.id === row.id ? c.surface : c.surfaceMuted,
                  }}
                >
                  <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: typography.body, color: c.text }}>{row.name}</Text>
                    <AppButton
                      title={selectedCustomer?.id === row.id ? 'محدد' : 'اختيار'}
                      size="sm"
                      variant={selectedCustomer?.id === row.id ? 'primary' : 'outline'}
                      onPress={() => applyLookupCustomer(row)}
                    />
                  </View>
                  <Text style={{ fontSize: typography.small, color: c.textMuted }}>{row.phone}</Text>
                  {row.latest_delivery_address?.address_text ? (
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: typography.tiny, color: c.textMuted }} numberOfLines={2}>
                        آخر عنوان: {row.latest_delivery_address.address_text}
                      </Text>
                      <Pressable onPress={() => applyLookupCustomer(row)}>
                        <Text style={{ fontSize: typography.tiny, color: c.primary, fontFamily: fonts.bold }}>
                          استخدام هذا العنوان
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {lookupData && !lookupData.exists && lookupPhone.trim().length >= 3 && !lookupLoading ? (
            <View style={{ gap: spacing.sm }}>
              <Text style={{ ...textStart, fontSize: typography.small, color: c.textMuted }}>
                الرقم غير مسجّل — يمكنك إضافة عميل جديد.
              </Text>
              {!showNewCustomer ? (
                <AppButton
                  title="إضافة عميل جديد"
                  variant="outline"
                  onPress={() => {
                    setShowNewCustomer(true);
                    setNewPhone(lookupPhone.trim());
                  }}
                />
              ) : null}
            </View>
          ) : null}

          {!showNewCustomer && !lookupData ? (
            <AppButton title="إضافة عميل سريع" variant="outline" onPress={openQuickAdd} />
          ) : null}

          {showNewCustomer ? (
            <View
              style={{
                gap: spacing.sm,
                padding: spacing.md,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: c.primarySoftBorder,
                borderRadius: radius.xl,
                backgroundColor: c.surface,
              }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: typography.body, color: c.primary }}>عميل جديد</Text>
              <AppInput label="الاسم *" value={newName} onChangeText={setNewName} placeholder="اسم العميل" />
              <AppInput
                label="الهاتف *"
                value={newPhone}
                onChangeText={setNewPhone}
                placeholder="01xxxxxxxxx"
                keyboardType="phone-pad"
              />
              {deliveryZones.length > 0 ? (
                <AppSelect
                  label="منطقة التوصيل"
                  value={newZoneId}
                  options={[{ value: '', label: 'بدون منطقة' }, ...deliveryZones.map((z) => ({ value: String(z.id), label: z.name }))]}
                  onChange={setNewZoneId}
                />
              ) : null}
              <AppInput
                label="عنوان التوصيل (اختياري)"
                value={newAddress}
                onChangeText={setNewAddress}
                placeholder="العنوان الكامل"
              />
              {createError ? <Text style={s.errorText}>{createError}</Text> : null}
              <View style={{ ...flexRow, gap: spacing.sm }}>
                <AppButton
                  title="حفظ واختيار"
                  loading={creating}
                  onPress={() => void handleQuickCreate()}
                  style={{ flex: 1 }}
                />
                <AppButton title="إلغاء" variant="ghost" onPress={() => setShowNewCustomer(false)} />
              </View>
            </View>
          ) : null}
        </View>
      )}

      {selectedCustomer && savedAddresses.length > 0 ? (
        <AppSelect
          label="عنوان محفوظ"
          value={savedAddressId}
          options={savedAddressOptions}
          onChange={(v) => {
            setSavedAddressId(v);
            if (v === MANUAL_ADDRESS) {
              onCustomerAddressIdChange?.(null);
              return;
            }
            const row = savedAddresses.find((a) => String(a.id) === v);
            if (row) {
              onCustomerAddressIdChange?.(String(row.id));
              onDeliveryAddressChange(addressLine(row));
              const zId = row.delivery_zone_id ?? row.delivery_zone?.id;
              if (zId) onDeliveryZoneChange(String(zId));
            }
          }}
        />
      ) : addressesLoading ? (
        <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm }}>
          <ActivityIndicator size="small" color={c.primary} />
          <Text style={{ fontSize: typography.tiny, color: c.textMuted }}>جاري تحميل العناوين...</Text>
        </View>
      ) : null}

      {selectedCustomer && isOnline ? (
        !showAddAddress ? (
          <AppButton
            title="+ حفظ عنوان جديد للعميل"
            size="sm"
            variant="outline"
            onPress={() => {
              setAddrLine(deliveryAddress);
              setAddrZoneId(deliveryZoneId);
              setShowAddAddress(true);
            }}
          />
        ) : (
          <View
            style={{
              gap: spacing.xs,
              padding: spacing.sm,
              borderWidth: 1,
              borderColor: c.borderSubtle,
              borderRadius: radius.xl,
              backgroundColor: c.surface,
            }}
          >
            <AppInput label="تسمية العنوان (اختياري)" value={addrLabel} onChangeText={setAddrLabel} placeholder="المنزل / العمل" />
            <AppInput label="العنوان *" value={addrLine} onChangeText={setAddrLine} placeholder="العنوان التفصيلي" />
            {deliveryZones.length > 0 ? (
              <AppSelect
                label="منطقة التوصيل"
                value={addrZoneId}
                options={[{ value: '', label: 'بدون منطقة' }, ...deliveryZones.map((z) => ({ value: String(z.id), label: z.name }))]}
                onChange={setAddrZoneId}
              />
            ) : null}
            <View style={{ ...flexRow, gap: spacing.xs }}>
              <AppButton title="حفظ العنوان" size="sm" loading={addingAddress} onPress={() => void handleAddCustomerAddress()} />
              <AppButton title="إلغاء" size="sm" variant="ghost" onPress={() => setShowAddAddress(false)} />
            </View>
          </View>
        )
      ) : null}

      {platformManagedDelivery ? (
        <Text style={{ ...textStart, fontSize: typography.tiny, color: c.info, fontFamily: fonts.bold }}>
          التوصيل مدار عبر منصة قناة البيع (رسوم التوصيل على الفاتورة = 0.00).
        </Text>
      ) : !deliveryZonesKnown ? (
        <View style={s.warningBanner}>
          <Text style={s.warningText}>
            تعذر التحقق من مناطق التوصيل لهذا الفرع. حدّث الكتالوج قبل إتمام طلب التوصيل.
          </Text>
        </View>
      ) : deliveryZones.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ ...textStart, fontSize: typography.tiny, fontFamily: fonts.bold, color: c.textCaption }}>
            منطقة التوصيل *
          </Text>
          {deliveryZones.map((zone) => {
            const selected = deliveryZoneId === String(zone.id);
            return (
              <Pressable
                key={zone.id}
                onPress={() => onDeliveryZoneChange(String(zone.id))}
                style={{
                  minHeight: 48,
                  borderRadius: radius.xl,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? c.primary : c.borderSubtle,
                  backgroundColor: selected ? c.surface : c.surfaceMuted,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm,
                  ...flexRow,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Text style={{ fontFamily: fonts.bold, fontSize: typography.body, color: selected ? c.primary : c.text }}>
                  {zone.name}
                </Text>
                <Text style={{ fontFamily: fonts.bold, fontSize: typography.small, color: c.textMuted }}>
                  {money(Number(zone.delivery_fee ?? 0))}
                </Text>
              </Pressable>
            );
          })}
          {!deliveryZoneId ? (
            <Text style={s.errorText}>يجب اختيار منطقة التوصيل لإتمام الطلب.</Text>
          ) : null}
        </View>
      ) : (
        <Text style={{ fontSize: typography.tiny, color: c.textMuted }}>لا توجد مناطق توصيل نشطة في الكاتالوج.</Text>
      )}

      <AppInput
        label="عنوان التوصيل *"
        value={deliveryAddress}
        onChangeText={(v) => {
          setSavedAddressId(MANUAL_ADDRESS);
          onCustomerAddressIdChange?.(null);
          onDeliveryAddressChange(v);
        }}
        placeholder="العنوان الكامل"
      />
      <AppInput
        label="هاتف التوصيل *"
        value={deliveryPhone}
        onChangeText={onDeliveryPhoneChange}
        placeholder="01xxxxxxxxx"
        keyboardType="phone-pad"
      />

      {!platformManagedDelivery && onManualDeliveryFeeChange ? (
        <InputRow>
          <InputCol>
            <AppInput
              label="تعديل رسوم التوصيل (اختياري)"
              value={manualDeliveryFee}
              onChangeText={onManualDeliveryFeeChange}
              placeholder={String(deliveryFee)}
              keyboardType="decimal-pad"
            />
          </InputCol>
          {manualDeliveryFee.trim() !== '' && onDeliveryFeeOverrideReasonChange ? (
            <InputCol flex={2}>
              <AppInput
                label="سبب تعديل الرسوم"
                value={deliveryFeeOverrideReason}
                onChangeText={onDeliveryFeeOverrideReasonChange}
                placeholder="مثال: عرض توصيل مجاني"
              />
            </InputCol>
          ) : null}
        </InputRow>
      ) : null}

      {deliveryFee > 0 ? (
        <Text style={{ ...textStart, fontSize: typography.small, color: c.primary, fontFamily: fonts.bold }}>
          رسوم التوصيل: {money(deliveryFee)}
        </Text>
      ) : null}

      {onDeliveryCollectionMethodChange ? (
        <View style={{ gap: spacing.xs }}>
          <Text style={{ ...textStart, fontSize: typography.tiny, fontFamily: fonts.bold, color: c.textCaption }}>
            طريقة تحصيل طلب التوصيل
          </Text>
          <View style={{ ...flexRow, gap: spacing.xs }}>
            {(
              [
                {
                  key: 'cashier' as const,
                  label: 'دفع مسبق عند الكاشير',
                  icon: 'point-of-sale' as const,
                },
                {
                  key: 'driver' as const,
                  label: 'تحصيل مع المندوب (COD)',
                  icon: 'local-shipping' as const,
                },
              ]
            ).map((opt) => {
              const activeMode = deliveryCollectionMethod === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => onDeliveryCollectionMethodChange(opt.key)}
                  style={{
                    flex: 1,
                    minHeight: 46,
                    borderRadius: radius.xl,
                    borderWidth: activeMode ? 2 : 1,
                    borderColor: activeMode ? c.primary : c.borderSubtle,
                    backgroundColor: activeMode ? c.surface : c.surfaceMuted,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: spacing.xs,
                    ...flexRow,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: spacing.xs,
                  }}
                  accessibilityRole="button"
                >
                  <MaterialIcons
                    name={opt.icon}
                    size={16}
                    color={activeMode ? c.primary : c.textMuted}
                  />
                  <Text
                    style={{
                      fontFamily: fonts.bold,
                      fontSize: typography.tiny,
                      color: activeMode ? c.primary : c.text,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {!selectedCustomer && !offlineCustomerSnapshot ? (
        <View style={s.warningBanner}>
          <MaterialIcons name="info-outline" size={18} color={c.warning} />
          <Text style={s.warningText}>اختر عميلاً أو أضف عميلاً جديداً قبل إتمام التوصيل.</Text>
        </View>
      ) : !deliveryAddress.trim() ? (
        <View style={s.warningBanner}>
          <Text style={s.warningText}>أدخل عنوان التوصيل.</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      {!customerOnly ? (
        <PosOrderTypeSegment needsDelivery={needsDeliveryValue} onChange={onNeedsDeliveryChange} />
      ) : null}

      <PosSheetSection label="العميل">
        <PosCustomerPickerTrigger
          customers={customers}
          selectedCustomer={selectedCustomer}
          onSelectCustomer={onSelectCustomer}
          onQuickAdd={openQuickAdd}
        />
      </PosSheetSection>

      {needsDelivery ? (
        <PosSheetSection label="بيانات التوصيل">{deliveryPanelContent}</PosSheetSection>
      ) : null}
    </>
  );
}
