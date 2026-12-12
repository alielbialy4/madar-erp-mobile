import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { customersAPI, type CustomerPayload } from '@/api/customers';
import { deliveryZonesAPI } from '@/api/deliveryZones';
import { AppBottomSheet, ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppInput, AppSectionHeader, AppSelect, AppSwitch } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import type { SelectOption } from '@/components/ui/AppSelect';
import { FinancialValue } from '@/components/madar';
import { FormError } from '@/components/forms';
import { AppInlineAlert } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { CustomerDetailScreen } from '@/screens/customers/CustomerDetailScreen';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useCustomerPhoneLookup } from '@/hooks/useCustomerPhoneLookup';
import { useListResource } from '@/hooks/useListResource';
import { isTablet } from '@/constants/responsive';
import type { Customer, DeliveryZone } from '@/types/api';
import { extractArray, extractData } from '@/utils/data';
import { money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { flexRow, textStart } from '@/constants/layout';
import { useBranchStore } from '@/store/branchStore';

const CUSTOMER_SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الاسم (أ-ي)', value: 'name:asc' },
  { label: 'الأعلى ديناً', value: 'debt:desc' },
  { label: 'الأعلى محفظة', value: 'wallet_balance:desc' },
  { label: 'الأعلى نقاطاً', value: 'points_balance:desc' },
];

type ExtraPhoneLabel = 'whatsapp' | 'home' | 'work' | 'other';
type ExtraPhoneDraft = { phone: string; label: ExtraPhoneLabel; notes: string };

const schema = z.object({
  name: z.string().min(2, 'customers.validation.nameRequired').max(255, 'customers.validation.nameTooLong'),
  phone: z.string().regex(/^(?=.*\d)[0-9+\-\s()]{5,20}$/, 'customers.validation.phoneInvalid'),
  email: z.string().email('customers.validation.emailInvalid').optional().or(z.literal('')),
  notes: z.string().optional(),
  credit_limit: z.string().optional(),
});

type CustomerForm = z.infer<typeof schema>;

export function CustomersScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const branches = useBranchStore((state) => state.branches);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const tablet = isTablet(width);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | string | null>(null);
  const [selectedName, setSelectedName] = useState<string | undefined>();
  const [detailRefreshTick, setDetailRefreshTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [branchId, setBranchId] = useState('');
  const [extraPhones, setExtraPhones] = useState<ExtraPhoneDraft[]>([]);
  const [includeAddress, setIncludeAddress] = useState(false);
  const [createAddress, setCreateAddress] = useState({
    label: '',
    address_line_1: '',
    address_line_2: '',
    city: '',
    area: '',
    delivery_zone_id: '',
    notes: '',
  });
  const [createZones, setCreateZones] = useState<DeliveryZone[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterBranchId, setFilterBranchId] = useState('');
  const [hasAddressFilter, setHasAddressFilter] = useState('');
  const [deliveryZoneId, setDeliveryZoneId] = useState('');
  const [hasDebtFilter, setHasDebtFilter] = useState('');
  const [hasWalletFilter, setHasWalletFilter] = useState('');
  const [hasPointsFilter, setHasPointsFilter] = useState('');
  const [lastOrderFrom, setLastOrderFrom] = useState('');
  const [lastOrderTo, setLastOrderTo] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [deliveryZonesLoading, setDeliveryZonesLoading] = useState(false);
  const debounced = useDebouncedValue(query);
  const activeFilterCount = useMemo(
    () =>
      [
        viewMode === 'global' ? filterBranchId : '',
        hasAddressFilter,
        deliveryZoneId,
        hasDebtFilter,
        hasWalletFilter,
        hasPointsFilter,
        lastOrderFrom,
        lastOrderTo,
        sortChoice !== 'created_at:desc' ? sortChoice : '',
      ].filter(Boolean).length,
    [deliveryZoneId, filterBranchId, hasAddressFilter, hasDebtFilter, hasPointsFilter, hasWalletFilter, lastOrderFrom, lastOrderTo, sortChoice, viewMode],
  );
  const params = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      search: debounced,
      sort_by,
      sort_dir: sort_dir as 'asc' | 'desc',
      ...(viewMode === 'global' && filterBranchId ? { branch_id: filterBranchId } : {}),
      ...(hasAddressFilter === 'yes' ? { has_address: 1 } : hasAddressFilter === 'no' ? { has_address: 0 } : {}),
      ...(deliveryZoneId ? { delivery_zone_id: deliveryZoneId } : {}),
      ...(hasDebtFilter === 'yes' ? { has_debt: true } : hasDebtFilter === 'no' ? { has_debt: false } : {}),
      ...(hasWalletFilter === 'yes' ? { has_wallet: true } : hasWalletFilter === 'no' ? { has_wallet: false } : {}),
      ...(hasPointsFilter === 'yes' ? { has_points: true } : hasPointsFilter === 'no' ? { has_points: false } : {}),
      ...(lastOrderFrom ? { last_order_from: lastOrderFrom } : {}),
      ...(lastOrderTo ? { last_order_to: lastOrderTo } : {}),
    };
  }, [debounced, deliveryZoneId, filterBranchId, hasAddressFilter, hasDebtFilter, hasPointsFilter, hasWalletFilter, lastOrderFrom, lastOrderTo, sortChoice, viewMode]);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Customer & Record<string, unknown>>(customersAPI.getAll, params);
  const { control, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<CustomerForm>({ resolver: zodResolver(schema), defaultValues: { name: '', phone: '', email: '', notes: '', credit_limit: '' } });
  const phoneMatch = useCustomerPhoneLookup(watch('phone') ?? '', open);
  const branchOptions = useMemo<SelectOption[]>(() => [
    { label: t('customers.create.selectBranch'), value: '' },
    ...branches.map((branch) => ({ label: branch.name, value: branch.id })),
  ], [branches, t]);
  const customerBranchFilterOptions = useMemo<SelectOption[]>(() => [
    { label: t('customers.list.filter.allBranches'), value: '' },
    ...branches.map((branch) => ({ label: branch.name, value: branch.id })),
  ], [branches, t]);
  const zoneFilterOptions = useMemo<SelectOption[]>(() => [
    { label: t('ui.all'), value: '' },
    ...deliveryZones.map((zone) => ({ label: zone.name, value: zone.id })),
  ], [deliveryZones, t]);

  useEffect(() => {
    const zoneBranchId = viewMode === 'global' ? filterBranchId : activeBranch?.id;
    if (!zoneBranchId) {
      setDeliveryZones([]);
      setDeliveryZonesLoading(false);
      return;
    }
    let active = true;
    setDeliveryZonesLoading(true);
    void deliveryZonesAPI.getActive({ branch_id: zoneBranchId })
      .then((response) => {
        if (active) setDeliveryZones(extractArray<DeliveryZone>(extractData(response)));
      })
      .catch(() => {
        if (active) setDeliveryZones([]);
      })
      .finally(() => {
        if (active) setDeliveryZonesLoading(false);
      });
    return () => { active = false; };
  }, [activeBranch?.id, filterBranchId, viewMode]);

  useEffect(() => {
    if (open && viewMode === 'global' && branches.length === 1) setBranchId(branches[0].id);
  }, [branches, open, viewMode]);

  useEffect(() => {
    if (!open || !includeAddress) return;
    const targetBranch = viewMode === 'global' ? branchId : activeBranch?.id ?? '';
    if (!targetBranch) {
      setCreateZones([]);
      return;
    }
    let active = true;
    void deliveryZonesAPI
      .getActive({ branch_id: targetBranch })
      .then((res) => {
        if (active) setCreateZones(extractArray<DeliveryZone>(extractData(res)));
      })
      .catch(() => {
        if (active) setCreateZones([]);
      });
    return () => {
      active = false;
    };
  }, [activeBranch?.id, branchId, includeAddress, open, viewMode]);

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const parsedCreditLimit = values.credit_limit?.trim() ? Number(values.credit_limit) : undefined;
      if (parsedCreditLimit != null && (!Number.isFinite(parsedCreditLimit) || parsedCreditLimit < 0)) {
        setFormError(t('customers.validation.invalidCreditLimit'));
        return;
      }
      if (viewMode === 'global' && !branchId) {
        setFormError(t('customers.validation.branchRequired'));
        return;
      }
      if (includeAddress && !createAddress.address_line_1.trim()) {
        setFormError(t('customers.validation.addressRequired'));
        return;
      }
      const additionalPhones = extraPhones
        .map((row) => ({
          phone: row.phone.trim(),
          label: t(`customers.phones.labels.${row.label}`),
          notes: row.notes.trim() || undefined,
        }))
        .filter((row) => row.phone.length > 0);
      const payload: CustomerPayload = {
        name: values.name.trim(),
        phone: values.phone.trim(),
        ...(values.email?.trim() ? { email: values.email.trim() } : {}),
        ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
        ...(parsedCreditLimit != null ? { credit_limit: parsedCreditLimit } : {}),
        ...(viewMode === 'global' ? { branch_id: branchId } : {}),
        ...(additionalPhones.length ? { additional_phones: additionalPhones } : {}),
      };
      const createRes = await customersAPI.create(payload);
      const created = extractData<Customer>(createRes) ?? (createRes as unknown as Customer);
      if (includeAddress && created?.id && createAddress.address_line_1.trim()) {
        await customersAPI
          .addAddress(Number(created.id), {
            label: createAddress.label.trim() || null,
            address_line_1: createAddress.address_line_1.trim(),
            address_line_2: createAddress.address_line_2.trim() || null,
            city: createAddress.city.trim() || null,
            area: createAddress.area.trim() || null,
            notes: createAddress.notes.trim() || null,
            delivery_zone_id: createAddress.delivery_zone_id || null,
            is_default: true,
          })
          .catch(() => {});
      }
      setOpen(false);
      reset();
      setExtraPhones([]);
      setIncludeAddress(false);
      setCreateAddress({ label: '', address_line_1: '', address_line_2: '', city: '', area: '', delivery_zone_id: '', notes: '' });
      setBranchId('');
      await refresh();
    } catch (err) {
      setFormError(normalizeApiError(err).message);
    }
  });

  const closeCreate = () => {
    if (isSubmitting) return;
    setOpen(false);
    setFormError(null);
    setExtraPhones([]);
    setIncludeAddress(false);
    setCreateAddress({ label: '', address_line_1: '', address_line_2: '', city: '', area: '', delivery_zone_id: '', notes: '' });
    setBranchId('');
    reset();
  };

  const openExistingCustomer = (id: number, name: string) => {
    closeCreate();
    if (tablet) {
      setSelectedId(id);
      setSelectedName(name);
      return;
    }
    navigation.navigate('CustomerDetail', { id, name });
  };

  const clearFilters = () => {
    setQuery('');
    setFilterBranchId('');
    setHasAddressFilter('');
    setDeliveryZoneId('');
    setHasDebtFilter('');
    setHasWalletFilter('');
    setHasPointsFilter('');
    setLastOrderFrom('');
    setLastOrderTo('');
    setSortChoice('created_at:desc');
  };

  const openCustomer = (item: Customer) => {
    if (tablet) {
      setSelectedId(item.id);
      setSelectedName(item.name);
      return;
    }
    navigation.navigate('CustomerDetail', { id: item.id, name: item.name });
  };

  useEffect(() => {
    if (!tablet || items.length === 0) return;
    if (selectedId == null || !items.some((it) => String(it.id) === String(selectedId))) {
      setSelectedId(items[0].id);
      setSelectedName(items[0].name);
    }
  }, [tablet, items, selectedId]);

  const langPrefix = (t('Language') === 'Language' ? 'en' : t('Language') === 'Langue' ? 'fr' : 'ar');
  const rowLabels =
    langPrefix === 'fr'
      ? {
          debt: 'Dette',
          wallet: 'Portefeuille',
          points: 'pts',
          debtor: 'Débiteur',
          ordersText: (n: number) => `${n} cmd`,
          addCustomer: 'Ajouter un client',
        }
      : langPrefix === 'en'
        ? {
            debt: 'Debt',
            wallet: 'Wallet',
            points: 'pts',
            debtor: 'Debtor',
            ordersText: (n: number) => `${n} ${n === 1 ? 'order' : 'orders'}`,
            addCustomer: 'Add customer',
          }
        : {
            debt: 'مديونية',
            wallet: 'المحفظة',
            points: 'نقاط',
            debtor: 'مدين',
            ordersText: (n: number) => `${n} طلب`,
            addCustomer: 'إضافة عميل',
          };

  const debtorsCount = useMemo(
    () => items.filter((it) => Number(it.debt ?? 0) > 0.005).length,
    [items],
  );
  const walletHoldersCount = useMemo(
    () => items.filter((it) => Number(it.wallet_balance ?? 0) > 0.005).length,
    [items],
  );
  const hasAnyFilter = Boolean(query.trim() || activeFilterCount > 0);
  const colMinWidth = tablet ? 220 : '100%';

  return (
    <ListScreenLayout
      title="العملاء"
      subtitle="بحث وتفاصيل ومحفظة وولاء"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث بالاسم أو الهاتف..."
      onRefresh={() => {
        refresh();
        setDetailRefreshTick((k) => k + 1);
      }}
      refreshing={refreshing}
      contentStyle={tablet ? { flex: 1 } : undefined}
      fab={{ onPress: () => setOpen(true), label: rowLabels.addCustomer }}
      filters={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <AppChip
            label="الكل"
            active={!hasDebtFilter && !hasWalletFilter && !hasPointsFilter}
            onPress={() => {
              setHasDebtFilter('');
              setHasWalletFilter('');
              setHasPointsFilter('');
            }}
          />
          <AppChip
            label="عليهم مديونية"
            active={hasDebtFilter === 'yes'}
            onPress={() => setHasDebtFilter((prev) => (prev === 'yes' ? '' : 'yes'))}
          />
          <AppChip
            label="لديهم محفظة"
            active={hasWalletFilter === 'yes'}
            onPress={() => setHasWalletFilter((prev) => (prev === 'yes' ? '' : 'yes'))}
          />
          <AppChip
            label="لديهم نقاط"
            active={hasPointsFilter === 'yes'}
            onPress={() => setHasPointsFilter((prev) => (prev === 'yes' ? '' : 'yes'))}
          />
          <AppChip
            label="الأعلى ديناً"
            active={sortChoice === 'debt:desc'}
            onPress={() => setSortChoice((prev) => (prev === 'debt:desc' ? 'created_at:desc' : 'debt:desc'))}
          />
          <AppChip
            label={t('customers.list.filter.title')}
            count={activeFilterCount > 0 ? activeFilterCount : undefined}
            active={activeFilterCount > 0}
            onPress={() => setFiltersOpen(true)}
          />
          {hasAnyFilter ? <AppChip label={t('Clear')} active={false} onPress={clearFilters} /> : null}
        </ScrollView>
      }
      hero={{
        eyebrow: 'المبيعات وبرامج العملاء',
        title: 'العملاء',
        subtitle: 'إدارة ملفات العملاء والمحافظ الإلكترونية والمديونيات ونقاط الولاء',
        stats: [
          { label: 'العملاء', value: items.length },
          { label: 'عليهم مديونية', value: debtorsCount },
          { label: 'لديهم محفظة', value: walletHoldersCount },
        ],
        actions: (
          <View style={styles.filterRow}>
            <AppButton
              title={rowLabels.addCustomer}
              size="sm"
              leftIcon="add"
              onPress={() => setOpen(true)}
            />
            <AppButton
              title="تقرير مديونيات العملاء"
              size="sm"
              variant="secondary"
              leftIcon="assessment"
              onPress={() => navigation.navigate('ReportViewer', { reportId: 'customer-debts' })}
            />
          </View>
        ),
        compact: true,
      }}
    >
      <MasterDetailLayout
        emptyTitle="اختر عميلاً"
        emptyMessage="اختر عميلاً من القائمة لمراجعة المحفظة والولاء دون مغادرة الشاشة."
        master={
          <ResourceList
            data={items}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRefresh={() => {
              refresh();
              setDetailRefreshTick((k) => k + 1);
            }}
            onEndReached={loadMore}
            emptyTitle="لا يوجد عملاء"
            emptyCtaLabel="إضافة عميل"
            onEmptyCta={() => setOpen(true)}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => {
              const debtVal = Number(item.debt ?? 0);
              const walletVal = Number(item.wallet_balance ?? 0);
              const pointsVal = Number(item.points_balance ?? 0);
              const ordersCount = Number(item.orders_count ?? item.sales_count ?? 0);
              const phoneStr = item.phone ?? item.primary_phone ?? '';
              const isDebtor = debtVal > 0.005;
              const isSelected = tablet && selectedId === item.id;

              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => openCustomer(item)}
                  style={({ pressed }) => [
                    styles.customerRow,
                    { backgroundColor: c.surface, borderBottomColor: c.borderSubtle },
                    isSelected && {
                      backgroundColor: c.softPrimary,
                      borderStartWidth: 3,
                      borderStartColor: c.accent,
                    },
                    pressed && { opacity: 0.92 },
                  ]}
                >
                  <View
                    style={[
                      styles.avatarBox,
                      {
                        backgroundColor: isDebtor ? c.softDanger : c.softPrimary,
                        borderColor: isDebtor ? c.softDangerBorder : c.accentBorder,
                      },
                    ]}
                  >
                    <AppIcon name="person" size={19} color={isDebtor ? c.danger : c.accent} weight="duotone" />
                  </View>
                  <View style={styles.customerMain}>
                    <View style={styles.customerTopLine}>
                      <Text style={[styles.customerName, { color: c.text }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <FinancialValue
                        amount={isDebtor ? debtVal : walletVal}
                        currency="ج.م"
                        level="inline"
                        tone={isDebtor ? 'negative' : walletVal > 0.005 ? 'positive' : 'default'}
                      />
                    </View>
                    <View style={styles.customerBottomLine}>
                      <Text style={[styles.customerPhone, { color: c.textMuted }]} numberOfLines={1}>
                        {phoneStr ? `\u2066${phoneStr}\u2069` : 'بدون هاتف'}
                      </Text>
                      <View style={styles.badgeCluster}>
                        {isDebtor ? <AppBadge label={rowLabels.debtor} tone="danger" dot /> : null}
                        <AppBadge label={rowLabels.ordersText(ordersCount)} tone="default" />
                        {pointsVal > 0 ? (
                          <AppBadge label={`${numberText(pointsVal)} ${rowLabels.points}`} tone="info" />
                        ) : null}
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            }}
          />
        }
        detail={
          selectedId != null ? (
            <CustomerDetailScreen
              key={`${String(selectedId)}:${detailRefreshTick}`}
              route={{
                params: { id: selectedId, name: selectedName, embedded: true, onMutated: refresh },
              }}
              navigation={{
                goBack: () => setSelectedId(null),
                navigate: navigation.navigate,
              }}
            />
          ) : null
        }
      />

      <AppBottomSheet
        visible={open}
        onClose={closeCreate}
        title={t('customers.create.title')}
        size="form"
        footer={
          <View style={styles.filterRow}>
            <AppButton
              title={t('Cancel')}
              variant="secondary"
              style={{ flex: 1 }}
              disabled={isSubmitting}
              onPress={closeCreate}
            />
            <AppButton
              title={t('Save')}
              style={{ flex: 1 }}
              onPress={submit}
              loading={isSubmitting}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <View style={styles.twoCol}>
            <View style={{ flex: 1, minWidth: colMinWidth }}>
              <Controller control={control} name="name" render={({ field }) => <AppInput label={t('customers.create.name')} value={field.value} onChangeText={field.onChange} error={errors.name?.message ? t(errors.name.message) : undefined} />} />
            </View>
            <View style={{ flex: 1, minWidth: colMinWidth }}>
              <Controller control={control} name="phone" render={({ field }) => <AppInput label={t('customers.create.phone')} value={field.value} onChangeText={field.onChange} error={errors.phone?.message ? t(errors.phone.message) : undefined} keyboardType="phone-pad" maxLength={20} />} />
            </View>
          </View>
          {phoneMatch ? (
            <View style={{ gap: spacing.sm }}>
              <AppInlineAlert message={t(phoneMatch.kind === 'exact' ? 'customers.create.phoneExactMatch' : 'customers.create.phoneSimilarMatch')} />
              <AppButton
                title={t('customers.create.useExisting')}
                variant="secondary"
                size="sm"
                onPress={() => openExistingCustomer(phoneMatch.customer.id, phoneMatch.customer.name)}
              />
            </View>
          ) : null}
          <View style={styles.twoCol}>
            <View style={{ flex: 1, minWidth: colMinWidth }}>
              <Controller control={control} name="email" render={({ field }) => <AppInput label={t('customers.create.email')} value={field.value} onChangeText={field.onChange} error={errors.email?.message ? t(errors.email.message) : undefined} keyboardType="email-address" />} />
            </View>
            <View style={{ flex: 1, minWidth: colMinWidth }}>
              <Controller control={control} name="credit_limit" render={({ field }) => <AppInput label={t('Credit limit')} value={field.value ?? ''} onChangeText={field.onChange} keyboardType="decimal-pad" placeholder={t('Credit limit optional')} />} />
            </View>
          </View>
          {viewMode === 'global' ? <AppSelect label={t('customers.create.branch')} value={branchId} options={branchOptions} onChange={setBranchId} required /> : null}
          <Controller control={control} name="notes" render={({ field }) => <AppInput label={t('customers.create.notesOptional')} value={field.value ?? ''} onChangeText={field.onChange} multiline numberOfLines={3} />} />
          <View style={{ gap: spacing.sm }}>
            <AppSectionHeader title={t('customers.create.extraPhones')} />
            {extraPhones.map((row, index) => (
              <View
                key={`phone-${index}`}
                style={[styles.subCard, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted }]}
              >
                <View style={styles.twoCol}>
                  <View style={{ flex: 1, minWidth: colMinWidth }}>
                    <AppInput
                      label={t('customers.create.phonePlaceholder')}
                      value={row.phone}
                      onChangeText={(phone) => setExtraPhones((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, phone } : item))}
                      keyboardType="phone-pad"
                      maxLength={20}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: colMinWidth }}>
                    <AppSelect
                      label={t('Type')}
                      value={row.label}
                      options={(['whatsapp', 'home', 'work', 'other'] as const).map((label) => ({ label: t(`customers.phones.labels.${label}`), value: label }))}
                      onChange={(label) => setExtraPhones((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, label: label as ExtraPhoneLabel } : item))}
                    />
                  </View>
                </View>
                <AppInput
                  label={t('customers.create.notesOptional')}
                  value={row.notes}
                  onChangeText={(notes) => setExtraPhones((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, notes } : item))}
                />
                <View style={{ alignSelf: 'flex-start' }}>
                  <AppButton
                    title={t('customers.create.deletePhoneAria')}
                    variant="dangerGhost"
                    size="sm"
                    onPress={() => setExtraPhones((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  />
                </View>
              </View>
            ))}
            <AppButton title={t('customers.create.addAnotherPhone')} variant="secondary" size="sm" leftIcon="add" onPress={() => setExtraPhones((current) => [...current, { phone: '', label: 'whatsapp', notes: '' }])} />
          </View>
          <View style={[styles.subCard, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted }]}>
            <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ ...textStart, fontFamily: fonts.bold, color: c.text }}>{t('customers.addresses.addTitle')}</Text>
              <AppSwitch value={includeAddress} onValueChange={setIncludeAddress} />
            </View>
            {includeAddress ? (
              <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
                <View style={styles.twoCol}>
                  <View style={{ flex: 1, minWidth: colMinWidth }}>
                    <AppInput
                      label={t('customers.form.addressLabel')}
                      value={createAddress.label}
                      onChangeText={(label) => setCreateAddress((a) => ({ ...a, label }))}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: colMinWidth }}>
                    <AppSelect
                      label={t('customers.form.deliveryZone')}
                      value={createAddress.delivery_zone_id}
                      options={[
                        { label: t('customers.form.noZone'), value: '' },
                        ...createZones.map((z) => ({
                          label: `${z.name}${z.delivery_fee != null ? ` · ${money(z.delivery_fee)}` : ''}`,
                          value: z.id,
                        })),
                      ]}
                      onChange={(delivery_zone_id) => setCreateAddress((a) => ({ ...a, delivery_zone_id }))}
                    />
                  </View>
                </View>
                <AppInput
                  label={t('customers.form.address')}
                  value={createAddress.address_line_1}
                  onChangeText={(address_line_1) => setCreateAddress((a) => ({ ...a, address_line_1 }))}
                  required
                />
                <AppInput
                  label={t('customers.form.addressDetails')}
                  value={createAddress.address_line_2}
                  onChangeText={(address_line_2) => setCreateAddress((a) => ({ ...a, address_line_2 }))}
                />
                <View style={styles.twoCol}>
                  <View style={{ flex: 1, minWidth: colMinWidth }}>
                    <AppInput
                      label={t('customers.form.city')}
                      value={createAddress.city}
                      onChangeText={(city) => setCreateAddress((a) => ({ ...a, city }))}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: colMinWidth }}>
                    <AppInput
                      label={t('customers.form.area')}
                      value={createAddress.area}
                      onChangeText={(area) => setCreateAddress((a) => ({ ...a, area }))}
                    />
                  </View>
                </View>
                <AppInput
                  label={t('customers.form.addressNotes')}
                  value={createAddress.notes}
                  onChangeText={(notes) => setCreateAddress((a) => ({ ...a, notes }))}
                  multiline
                />
              </View>
            ) : null}
          </View>
          <FormError message={formError} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('customers.list.filter.title')}
        size="form"
        footer={
          <View style={styles.filterRow}>
            <AppButton
              title={t('Clear')}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                clearFilters();
                setFiltersOpen(false);
              }}
            />
            <AppButton
              title="تطبيق"
              style={{ flex: 1 }}
              onPress={() => setFiltersOpen(false)}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          {viewMode === 'global' ? (
            <AppSelect
              label={t('customers.list.filter.allBranches')}
              value={filterBranchId}
              options={customerBranchFilterOptions}
              onChange={(value) => { setFilterBranchId(value); setDeliveryZoneId(''); }}
            />
          ) : null}
          <AppSelect
            label={t('customers.list.filter.addressesPlaceholder')}
            value={hasAddressFilter}
            options={[
              { label: t('customers.list.filter.allCustomers'), value: '' },
              { label: t('customers.list.filter.hasAddress'), value: 'yes' },
              { label: t('customers.list.filter.noAddress'), value: 'no' },
            ]}
            onChange={setHasAddressFilter}
          />
          <AppSelect
            label={deliveryZonesLoading ? t('customers.form.deliveryZoneLoading') : t('customers.list.table.deliveryZone')}
            value={deliveryZoneId}
            options={zoneFilterOptions}
            onChange={setDeliveryZoneId}
          />
          <AppSelect
            label={t('reports.common.debts')}
            value={hasDebtFilter}
            options={[
              { label: t('customers.list.filter.allCustomers'), value: '' },
              { label: t('reports.common.hasDebt'), value: 'yes' },
              { label: t('reports.common.noDebt'), value: 'no' },
            ]}
            onChange={setHasDebtFilter}
          />
          <AppSelect
            label={t('customers.list.filter.hasWallet')}
            value={hasWalletFilter}
            options={[
              { label: t('customers.list.filter.allCustomers'), value: '' },
              { label: t('customers.list.filter.hasWallet'), value: 'yes' },
              { label: t('customers.list.filter.noWallet'), value: 'no' },
            ]}
            onChange={setHasWalletFilter}
          />
          <AppSelect
            label={t('customers.list.filter.hasPoints')}
            value={hasPointsFilter}
            options={[
              { label: t('customers.list.filter.allCustomers'), value: '' },
              { label: t('customers.list.filter.hasPoints'), value: 'yes' },
              { label: t('customers.list.filter.noPoints'), value: 'no' },
            ]}
            onChange={setHasPointsFilter}
          />
          <AppSelect
            label="الترتيب"
            value={sortChoice}
            options={CUSTOMER_SORT_OPTIONS}
            onChange={setSortChoice}
          />
          <AppDateRangePicker
            title={`${t('customers.list.filter.lastOrderFrom')} — ${t('customers.list.filter.lastOrderTo')}`}
            fromDate={lastOrderFrom}
            toDate={lastOrderTo}
            onChangeFrom={setLastOrderFrom}
            onChangeTo={setLastOrderTo}
            onApplyRange={(from, to) => {
              setLastOrderFrom(from);
              setLastOrderTo(to);
            }}
          />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  twoCol: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  subCard: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
  },
  customerRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  avatarBox: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  customerMain: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  customerTopLine: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  customerName: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.body,
  },
  customerBottomLine: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  customerPhone: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.small,
    flexShrink: 1,
  },
  badgeCluster: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
});
