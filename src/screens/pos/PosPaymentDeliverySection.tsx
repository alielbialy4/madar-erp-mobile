import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppButton, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { AppSkeletonList } from '@/components/feedback';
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
  hideNonDeliveryCustomerCard?: boolean;
  onOpenQuickCustomerModal?: () => void;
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
  hideNonDeliveryCustomerCard = false,
  onOpenQuickCustomerModal,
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
        gap: spacing.sm + 2,
        padding: spacing.md,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
      }}
    >
      {!isOnline ? (
        <Text style={{ ...textStart, fontSize: typography.tiny, color: c.warning, fontFamily: fonts.bold }}>
          وضع بدون اتصال: يبحث الهاتف محلياً في عملاء الكتالوج المخزّن أو يُحفظ العميل الجديد مع الطلب للمزامنة لاحقاً.
        </Text>
      ) : null}

      {/* Step 1: Selected customer summary badge OR inline lookup/quick-create (matches Web DeliveryCustomerStep) */}
      {selectedCustomer || offlineCustomerSnapshot ? (
        <View
          style={{
            ...flexRow,
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: spacing.sm,
            padding: spacing.sm + 2,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: c.softPrimaryBorder,
            backgroundColor: c.softPrimary,
          }}
        >
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={{ ...textStart, fontSize: typography.tiny, fontFamily: fonts.bold, color: c.primary }}>
              {offlineCustomerSnapshot ? 'عميل أوفلاين (يُزامَن مع الطلب)' : 'العميل المختار'}
            </Text>
            <Text style={{ ...textStart, fontSize: typography.body, fontFamily: fonts.bold, color: c.text }} numberOfLines={1}>
              {selectedCustomer?.name ?? offlineCustomerSnapshot?.name}
            </Text>
            {(selectedCustomer?.phone ?? offlineCustomerSnapshot?.phone) ? (
              <Text style={{ ...textStart, fontSize: typography.small, color: c.textMuted }} numberOfLines={1}>
                {selectedCustomer?.phone ?? offlineCustomerSnapshot?.phone}
              </Text>
            ) : null}
          </View>
          <AppButton
            title="تغيير"
            size="sm"
            variant="secondary"
            onPress={() => {
              onSelectCustomer(null);
              onOfflineCustomerSnapshotChange?.(null);
              onCustomerAddressIdChange?.(null);
              setLookupPhone('');
              setLookupData(null);
            }}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.xs + 2 }}>
          <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs }}>
            <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
              <AppIcon name="search" size={17} color={c.primary} />
              <Text style={{ ...textStart, fontSize: typography.small, fontFamily: fonts.bold, color: c.text }}>
                العميل (بحث برقم الهاتف)
              </Text>
            </View>
            {!showNewCustomer ? (
              <AppButton
                title="+ عميل جديد"
                size="sm"
                variant="secondary"
                onPress={openQuickAdd}
              />
            ) : null}
          </View>
          <View style={{ ...flexRow, gap: spacing.xs, alignItems: 'center' }}>
            <View style={{ flex: 2.4, minWidth: 0 }}>
              <AppInput
                value={lookupPhone}
                onChangeText={setLookupPhone}
                placeholder="01xxxxxxxxx"
                keyboardType="phone-pad"
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppButton
                title="بحث"
                variant={lookupPhone.trim().length >= 3 ? 'primary' : 'secondary'}
                size="default"
                fullWidth
                loading={lookupLoading}
                disabled={lookupPhone.trim().length < 3}
                onPress={() => void runLookup(lookupPhone)}
              />
            </View>
          </View>

          {lookupLoading ? <AppSkeletonList rows={1} /> : null}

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
                    borderWidth: 1,
                    borderColor: c.border,
                    borderRadius: radius.control,
                    padding: spacing.sm + 2,
                    gap: 4,
                    backgroundColor: c.surfaceMuted,
                    ...flexRow,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.body, color: c.text }} numberOfLines={1}>
                      {row.name}
                    </Text>
                    <Text style={{ ...textStart, fontSize: typography.small, color: c.textMuted }} numberOfLines={1}>
                      {row.phone}
                    </Text>
                    {row.latest_delivery_address?.address_text ? (
                      <Text style={{ ...textStart, fontSize: typography.tiny, color: c.textCaption }} numberOfLines={1}>
                        آخر عنوان: {row.latest_delivery_address.address_text}
                      </Text>
                    ) : null}
                  </View>
                  <AppButton
                    title="اختيار"
                    size="sm"
                    variant="primary"
                    onPress={() => applyLookupCustomer(row)}
                  />
                </View>
              ))}
            </View>
          ) : null}

          {lookupData && !lookupData.exists && lookupPhone.trim().length >= 3 && !lookupLoading ? (
            <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
              <Text style={{ ...textStart, flex: 1, fontSize: typography.small, color: c.textMuted }}>
                الرقم غير مسجّل
              </Text>
              {!showNewCustomer ? (
                <AppButton
                  title="إضافة عميل جديد"
                  size="sm"
                  variant="primary"
                  onPress={() => {
                    setShowNewCustomer(true);
                    setNewPhone(lookupPhone.trim());
                  }}
                />
              ) : null}
            </View>
          ) : null}

          {showNewCustomer ? (
            <View
              style={{
                gap: spacing.sm,
                padding: spacing.md,
                borderWidth: 1,
                borderColor: c.softPrimaryBorder,
                borderRadius: radius.control,
                backgroundColor: c.surfaceMuted,
              }}
            >
              <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.body, color: c.primary }}>
                عميل سريع للتوصيل
              </Text>
              <InputRow>
                <InputCol>
                  <AppInput label="الاسم *" value={newName} onChangeText={setNewName} placeholder="اسم العميل" />
                </InputCol>
                <InputCol>
                  <AppInput
                    label="الهاتف *"
                    value={newPhone}
                    onChangeText={setNewPhone}
                    placeholder="01xxxxxxxxx"
                    keyboardType="phone-pad"
                  />
                </InputCol>
              </InputRow>
              {deliveryZones.length > 0 ? (
                <AppSelect
                  label="منطقة التوصيل"
                  value={newZoneId}
                  options={[{ value: '', label: 'بدون منطقة' }, ...deliveryZones.map((z) => ({ value: String(z.id), label: `${z.name} (${money(Number(z.delivery_fee ?? 0))})` }))]}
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
                <AppButton title="إلغاء" variant="secondary" onPress={() => setShowNewCustomer(false)} />
              </View>
            </View>
          ) : null}
        </View>
      )}

      {/* Step 2: Saved Address dropdown + Address & Contact Phone */}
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
        <AppSkeletonList rows={1} />
      ) : null}

      <InputRow>
        <InputCol flex={1.35}>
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
        </InputCol>
        <InputCol flex={1}>
          <AppInput
            label="هاتف التوصيل *"
            value={deliveryPhone}
            onChangeText={onDeliveryPhoneChange}
            placeholder="01xxxxxxxxx"
            keyboardType="phone-pad"
          />
        </InputCol>
      </InputRow>

      {selectedCustomer && isOnline ? (
        !showAddAddress ? (
          <View style={{ alignItems: 'flex-start' }}>
            <AppButton
              title="+ حفظ عنوان جديد للعميل"
              size="sm"
              variant="secondary"
              onPress={() => {
                setAddrLine(deliveryAddress);
                setAddrZoneId(deliveryZoneId);
                setShowAddAddress(true);
              }}
            />
          </View>
        ) : (
          <View
            style={{
              gap: spacing.xs,
              padding: spacing.sm,
              borderWidth: 1,
              borderColor: c.borderSubtle,
              borderRadius: radius.control,
              backgroundColor: c.surfaceMuted,
            }}
          >
            <AppInput label="تسمية العنوان (اختياري)" value={addrLabel} onChangeText={setAddrLabel} placeholder="المنزل / العمل" />
            <AppInput label="العنوان *" value={addrLine} onChangeText={setAddrLine} placeholder="العنوان التفصيلي" />
            {deliveryZones.length > 0 ? (
              <AppSelect
                label="منطقة التوصيل"
                value={addrZoneId}
                options={[{ value: '', label: 'بدون منطقة' }, ...deliveryZones.map((z) => ({ value: String(z.id), label: `${z.name} (${money(Number(z.delivery_fee ?? 0))})` }))]}
                onChange={setAddrZoneId}
              />
            ) : null}
            <View style={{ ...flexRow, gap: spacing.xs }}>
              <AppButton title="حفظ العنوان" size="sm" loading={addingAddress} onPress={() => void handleAddCustomerAddress()} />
              <AppButton title="إلغاء" size="sm" variant="secondary" onPress={() => setShowAddAddress(false)} />
            </View>
          </View>
        )
      ) : null}

      {/* Step 3: Compact 2-Col Zone Select + Delivery Fee Grid (matches Web DeliveryCheckoutPanel) */}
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
      ) : (
        <View style={{ gap: spacing.xs }}>
          <InputRow>
            {deliveryZones.length > 0 ? (
              <InputCol flex={1.35}>
                <AppSelect
                  label="منطقة التوصيل *"
                  value={deliveryZoneId}
                  onChange={onDeliveryZoneChange}
                  options={[
                    { value: '', label: 'اختر المنطقة' },
                    ...deliveryZones.map((zone) => ({
                      value: String(zone.id),
                      label: `${zone.name} (${money(Number(zone.delivery_fee ?? 0))})`,
                    })),
                  ]}
                />
              </InputCol>
            ) : (
              <InputCol flex={1.35}>
                <Text style={{ ...textStart, fontSize: typography.tiny, color: c.textMuted, paddingTop: spacing.md }}>
                  لا توجد مناطق توصيل نشطة
                </Text>
              </InputCol>
            )}
            {onManualDeliveryFeeChange ? (
              <InputCol flex={1}>
                <AppInput
                  label="رسوم التوصيل"
                  value={manualDeliveryFee}
                  onChangeText={onManualDeliveryFeeChange}
                  placeholder={deliveryFee > 0 ? String(deliveryFee) : '0.00'}
                  keyboardType="decimal-pad"
                />
              </InputCol>
            ) : null}
          </InputRow>

          {manualDeliveryFee.trim() !== '' && onDeliveryFeeOverrideReasonChange ? (
            <AppInput
              label="سبب تعديل رسوم التوصيل"
              value={deliveryFeeOverrideReason}
              onChangeText={onDeliveryFeeOverrideReasonChange}
              placeholder="مثال: عرض توصيل مجاني"
            />
          ) : null}

          {deliveryFee > 0 ? (
            <Text style={{ ...textStart, fontSize: typography.tiny, color: c.primary, fontFamily: fonts.bold }}>
              رسوم التوصيل المطبقة: {money(deliveryFee)}
            </Text>
          ) : null}
        </View>
      )}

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
                    minHeight: 48,
                    borderRadius: radius.control,
                    borderWidth: activeMode ? 1.5 : 1,
                    borderColor: activeMode ? c.primary : c.border,
                    backgroundColor: activeMode ? c.primary : c.surface,
                    paddingHorizontal: spacing.xs + 2,
                    paddingVertical: spacing.xs + 2,
                    ...flexRow,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: spacing.xs,
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: activeMode }}
                >
                  <AppIcon
                    name={opt.icon}
                    size={16}
                    color={activeMode ? c.primaryForeground : c.textMuted}
                    weight={activeMode ? 'fill' : 'regular'}
                  />
                  <Text
                    style={{
                      flexShrink: 1,
                      fontFamily: fonts.bold,
                      fontSize: typography.tiny,
                      lineHeight: 15,
                      textAlign: 'center',
                      color: activeMode ? c.primaryForeground : c.textSecondary,
                    }}
                    numberOfLines={2}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ gap: spacing.sm + 2 }}>
      {!customerOnly ? (
        <PosOrderTypeSegment needsDelivery={needsDeliveryValue} onChange={onNeedsDeliveryChange} />
      ) : null}

      {!hideNonDeliveryCustomerCard && (!needsDelivery || customerOnly) ? (
        <PosSheetSection label="العميل">
          <View style={{ ...flexRow, gap: spacing.xs, alignItems: 'stretch' }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <PosCustomerPickerTrigger
                customers={customers}
                selectedCustomer={selectedCustomer}
                onSelectCustomer={onSelectCustomer}
                onQuickAdd={onOpenQuickCustomerModal ?? openQuickAdd}
              />
            </View>
            {isOnline ? (
              <Pressable
                onPress={onOpenQuickCustomerModal ?? openQuickAdd}
                accessibilityRole="button"
                accessibilityLabel="إضافة عميل سريع"
                style={{
                  width: 52,
                  minHeight: 52,
                  borderRadius: radius.xl,
                  backgroundColor: c.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="person-add-alt-1" size={20} color={c.primaryForeground} weight="bold" />
              </Pressable>
            ) : null}
          </View>
        </PosSheetSection>
      ) : null}

      {needsDelivery ? (
        <PosSheetSection label="بيانات التوصيل">{deliveryPanelContent}</PosSheetSection>
      ) : null}
    </View>
  );
}
