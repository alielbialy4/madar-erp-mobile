import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { promotionsAPI } from '@/api/promotions';
import { productsAPI } from '@/api/products';
import { categoriesAPI } from '@/api/categories';
import { AppBottomSheet, FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppBanner, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppAmountInput, AppBadge, AppButton, AppDatePicker, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractArray, extractData } from '@/utils/data';
import { dateDaysFromNowLocal, todayLocalDateString, normalizeYmd } from '@/utils/dateLocal';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import type { Category, Product } from '@/types/api';

type ScopeType = 'all' | 'products' | 'categories';

export function PromotionFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const id = route.params?.id as string | undefined;
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const branch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, ['manage_promotions']);
  const toast = useToast();

  const [loading, setLoading] = useState(Boolean(id));
  const [name, setName] = useState('');
  const [promotionBranchId, setPromotionBranchId] = useState<string>(
    viewMode === 'branch' && branch?.id ? String(branch.id) : '',
  );
  const [loadedIsGlobalPromo, setLoadedIsGlobalPromo] = useState(false);
  const [type, setType] = useState('percentage_discount');
  const [rewardValue, setRewardValue] = useState('');
  const [startDate, setStartDate] = useState(todayLocalDateString);
  const [endDate, setEndDate] = useState(() => dateDaysFromNowLocal(30));
  const [origStart, setOrigStart] = useState<{ ymd: string; raw: string } | null>(null);
  const [origEnd, setOrigEnd] = useState<{ ymd: string; raw: string } | null>(null);
  const [minCart, setMinCart] = useState('');
  const [minQuantity, setMinQuantity] = useState('');
  const [buyQty, setBuyQty] = useState('2');
  const [getQty, setGetQty] = useState('1');
  const [dineIn, setDineIn] = useState(true);
  const [takeaway, setTakeaway] = useState(true);
  const [delivery, setDelivery] = useState(true);
  const [stackable, setStackable] = useState(false);

  const [scopeType, setScopeType] = useState<ScopeType>('all');
  const [productIds, setProductIds] = useState<number[]>([]);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [scopePickerOpen, setScopePickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const debouncedPickerSearch = useDebouncedValue(pickerSearch);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [scopeNeedsWebReview, setScopeNeedsWebReview] = useState(false);
  const [priority, setPriority] = useState('100');
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isGlobalPromoBlockedInBranchView = Boolean(id) && viewMode === 'branch' && loadedIsGlobalPromo;

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    void promotionsAPI
      .getById(id)
      .then((res) => {
        if (!mounted) return;
        const p = extractData(res) as Record<string, unknown> | undefined;
        if (!p) return;
        setName(String(p.name ?? ''));
        setLoadedIsGlobalPromo(p.branch_id == null);
        setPromotionBranchId(p.branch_id == null ? '' : String(p.branch_id));
        const loadedType = String(p.type ?? 'percentage_discount');
        setType(loadedType);
        const config = p.config && typeof p.config === 'object' ? (p.config as Record<string, unknown>) : {};
        if (loadedType === 'bogo' && config.discount_percent_on_get != null) {
          setRewardValue(String(config.discount_percent_on_get));
        } else {
          setRewardValue(String(p.reward_value ?? ''));
        }
        const rawStart = p.start_date ? String(p.start_date) : '';
        const rawEnd = p.end_date ? String(p.end_date) : '';
        const normStart = normalizeYmd(rawStart);
        const normEnd = normalizeYmd(rawEnd);
        setStartDate(normStart);
        setEndDate(normEnd);
        setOrigStart(rawStart ? { ymd: normStart, raw: rawStart } : null);
        setOrigEnd(rawEnd ? { ymd: normEnd, raw: rawEnd } : null);
        setPriority(String(p.priority ?? 100));
        setIsActive(p.is_active !== false);
        const cond = Array.isArray(p.conditions) ? (p.conditions as Record<string, unknown>[]) : [];
        const min = cond.find((x) => x.condition_type === 'min_cart_total');
        const productCondition = cond.find((x) => x.condition_type === 'specific_product');
        const categoryCondition = cond.find((x) => x.condition_type === 'specific_category');
        const unsupportedLegacy = cond.some((x) => x.condition_type === 'specific_brand') || Boolean(productCondition && categoryCondition);
        const isV2 = Number(config.schema_version ?? 0) >= 2;

        if (isV2) {
          const sType = String(config.scope_type ?? 'all');
          setScopeType(sType === 'products' || sType === 'categories' ? sType : 'all');
          setProductIds(Array.isArray(config.product_ids) ? config.product_ids.map(Number).filter(Boolean) : []);
          setCategoryIds(Array.isArray(config.category_ids) ? config.category_ids.map(Number).filter(Boolean) : []);
          setMinCart(config.minimum_cart_total == null ? '' : String(config.minimum_cart_total));
          setMinQuantity(config.minimum_item_quantity == null ? '' : String(config.minimum_item_quantity));
          const channels = Array.isArray(config.order_types) ? config.order_types.map(String) : ['dine_in', 'takeaway', 'delivery'];
          setDineIn(channels.includes('dine_in'));
          setTakeaway(channels.includes('takeaway'));
          setDelivery(channels.includes('delivery'));
          setStackable(config.stackable === true);
          setBuyQty(String(config.buy_qty ?? 2));
          setGetQty(String(config.get_qty ?? 1));
        } else {
          const pIds = (productCondition?.condition_value as Record<string, unknown> | undefined)?.product_ids;
          const cIds = (categoryCondition?.condition_value as Record<string, unknown> | undefined)?.category_ids;
          setScopeType(productCondition ? 'products' : categoryCondition ? 'categories' : 'all');
          setProductIds(Array.isArray(pIds) ? pIds.map(Number).filter(Boolean) : []);
          setCategoryIds(Array.isArray(cIds) ? cIds.map(Number).filter(Boolean) : []);
          if (min) setMinCart(String((min.condition_value as Record<string, unknown>)?.min ?? ''));
          setScopeNeedsWebReview(unsupportedLegacy);
        }
      })
      .catch((err) => {
        if (mounted) setError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (!scopePickerOpen) return;
    setPickerLoading(true);
    if (scopeType === 'products') {
      void productsAPI
        .getAll({ ...(debouncedPickerSearch ? { search: debouncedPickerSearch } : {}), per_page: 100 })
        .then(async (res) => {
          const fetched = extractArray<Product>(res);
          const missingIds = productIds.filter((pid) => !fetched.some((p) => Number(p.id) === Number(pid)));
          let pinnedExtras: Product[] = [];
          if (!debouncedPickerSearch && missingIds.length > 0) {
            const loaded = await Promise.all(
              missingIds.slice(0, 20).map((pid) =>
                productsAPI
                  .getById(pid)
                  .then((r) => extractData<Product>(r))
                  .catch(() => null),
              ),
            );
            pinnedExtras = loaded.filter((p): p is Product => Boolean(p));
          }
          const combined = [...pinnedExtras, ...fetched];
          combined.sort((a, b) => Number(productIds.includes(Number(b.id))) - Number(productIds.includes(Number(a.id))));
          setProducts(combined);
        })
        .catch(() => setProducts([]))
        .finally(() => setPickerLoading(false));
    } else if (scopeType === 'categories') {
      void categoriesAPI.getAll({ per_page: 100 })
        .then((res) => setCategories(extractArray<Category>(res)))
        .catch(() => setCategories([]))
        .finally(() => setPickerLoading(false));
    } else {
      setPickerLoading(false);
    }
  }, [debouncedPickerSearch, scopePickerOpen, scopeType]);

  const toggleProductId = (pid: number) => {
    setProductIds((prev) => (prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]));
  };

  const toggleCategoryId = (cid: number) => {
    setCategoryIds((prev) => (prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]));
  };

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لإدارة العروض.');
      return;
    }
    if (isGlobalPromoBlockedInBranchView) {
      setError('لا يمكن تعديل عرض شامل لكل الفروع أثناء العمل داخل فرع واحد. انتقل إلى العرض الشامل أولاً.');
      return;
    }
    if (!name.trim()) {
      setError('أدخل اسم العرض.');
      return;
    }
    const parsedReward = type === 'bogo' && !rewardValue.trim() ? 100 : Number(rewardValue);
    if (!Number.isFinite(parsedReward) || parsedReward <= 0) {
      setError('أدخل قيمة خصم موجبة أكبر من صفر.');
      return;
    }
    if ((type === 'percentage_discount' || type === 'bogo') && parsedReward > 100) {
      setError('نسبة الخصم لا يمكن أن تتجاوز 100%.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError('تاريخ النهاية يجب أن يكون مساوياً أو لاحقاً لتاريخ البداية.');
      return;
    }
    if (scopeNeedsWebReview) {
      setError('هذا عرض قديم بنطاق مركب. راجع نطاقه قبل الحفظ.');
      return;
    }
    if (scopeType === 'products' && productIds.length === 0) {
      setError('اختر منتجاً واحداً على الأقل لنطاق العرض.');
      return;
    }
    if (scopeType === 'categories' && categoryIds.length === 0) {
      setError('اختر تصنيفاً واحداً على الأقل لنطاق العرض.');
      return;
    }
    const channels = [dineIn ? 'dine_in' : null, takeaway ? 'takeaway' : null, delivery ? 'delivery' : null].filter(Boolean);
    if (channels.length === 0) {
      setError('اختر قناة طلب واحدة على الأقل.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const config: Record<string, unknown> = {
        schema_version: 2,
        scope_type: scopeType,
        product_ids: scopeType === 'products' ? productIds : [],
        category_ids: scopeType === 'categories' ? categoryIds : [],
        minimum_cart_total: minCart.trim() ? Number(minCart) : null,
        minimum_item_quantity: minQuantity.trim() ? Number(minQuantity) : null,
        order_types: channels,
        stackable,
      };
      if (type === 'bogo') {
        config.buy_qty = Math.max(1, Number(buyQty) || 2);
        config.get_qty = Math.max(1, Number(getQty) || 1);
        config.discount_percent_on_get = parsedReward;
      }
      const startYmd = startDate || todayLocalDateString();
      const endYmd = endDate || todayLocalDateString();
      const effectiveStart =
        origStart && startDate === origStart.ymd && origStart.raw.length > 10
          ? origStart.raw
          : `${startYmd} 00:00:00`;
      const effectiveEnd =
        origEnd && endDate === origEnd.ymd && origEnd.raw.length > 10 && !origEnd.raw.endsWith('00:00:00')
          ? origEnd.raw
          : `${endYmd} 23:59:59`;
      const effectiveBranch =
        viewMode === 'branch' && branch?.id
          ? String(branch.id)
          : promotionBranchId.trim() || null;
      const payload: Record<string, unknown> = {
        name: name.trim(),
        type,
        reward_value: parsedReward,
        start_date: effectiveStart,
        end_date: effectiveEnd,
        is_active: isActive,
        priority: priority.trim() === '' ? 100 : Number(priority) || 0,
        branch_id: effectiveBranch,
        config,
        conditions: [],
      };
      if (id) await promotionsAPI.update(id, payload);
      else await promotionsAPI.create(payload);
      toast.success(id ? 'تم تحديث العرض' : 'تم إنشاء العرض');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id || !canManage) return;
    setBusy(true);
    try {
      await promotionsAPI.delete(id);
      toast.success('تم حذف العرض');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
      setDeleteConfirm(false);
    }
  };

  const filteredCategories = categories.filter((cat) =>
    !pickerSearch.trim() || String(cat.name ?? '').toLowerCase().includes(pickerSearch.trim().toLowerCase()),
  );

  if (loading) {
    return (
      <FormScreenLayout title={id ? 'تعديل عرض' : 'عرض جديد'} onBack={navigation.goBack}>
        <AppLoadingState />
      </FormScreenLayout>
    );
  }

  const colMinWidth = tablet ? 240 : '100%';
  const heroRewardLabel =
    type === 'fixed_discount'
      ? money(Number(rewardValue) || 0)
      : type === 'bogo'
        ? `BOGO ${Number(rewardValue) || 100}%`
        : `${Number(rewardValue) || 0}%`;

  return (
    <FormScreenLayout
      title={id ? 'تعديل عرض' : 'عرض جديد'}
      onBack={navigation.goBack}
      headerRight={
        <AppButton
          title="تقرير العروض"
          size="sm"
          variant="secondary"
          leftIcon="assessment"
          onPress={() => navigation.navigate('ReportViewer', { reportId: 'marketing-promotions' })}
        />
      }
      heroBadge={
        <View style={{ alignSelf: 'flex-start' }}>
          <AppBadge
            label={id ? (isActive ? 'عرض نشط' : 'عرض متوقف') : 'عرض ترويجي جديد'}
            tone={id ? (isActive ? 'success' : 'danger') : 'info'}
            dot
          />
        </View>
      }
      heroTitle={name.trim() || 'إعداد العرض الترويجي'}
      heroSubtitle="تطبيق تلقائي داخل نقطة البيع والخادم عند استيفاء الشروط"
      heroAmount={heroRewardLabel}
      onCancel={navigation.goBack}
      onSave={canManage && !isGlobalPromoBlockedInBranchView ? () => void save() : undefined}
      saveLabel={id ? 'حفظ التعديلات' : 'إنشاء العرض'}
      saveLoading={busy}
      onDelete={id && canManage && !isGlobalPromoBlockedInBranchView ? () => setDeleteConfirm(true) : undefined}
    >
      {isGlobalPromoBlockedInBranchView ? (
        <AppBanner
          tone="warning"
          message="هذا عرض شامل لكل الفروع. لتعديله أو حذفه، انتقل إلى وضع «كل الفروع» (العرض الشامل)."
        />
      ) : null}
      {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}

      <FormSection title="تفاصيل العرض" subtitle="اسم الحملة ونوع الامتياز وفترة السريان" icon="campaign">
        <View style={styles.twoCol}>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            <AppInput label="الاسم *" value={name} onChangeText={setName} editable={canManage && !isGlobalPromoBlockedInBranchView} />
          </View>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            <AppSelect
              label="نطاق الفرع"
              value={viewMode === 'branch' && !loadedIsGlobalPromo && branch?.id ? String(branch.id) : promotionBranchId}
              options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
              onChange={setPromotionBranchId}
              disabled={viewMode === 'branch'}
            />
          </View>
        </View>
        <View style={styles.twoCol}>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            <AppSelect
              label="نوع العرض *"
              value={type}
              options={[
                { label: 'نسبة خصم (%)', value: 'percentage_discount' },
                { label: 'مبلغ ثابت', value: 'fixed_discount' },
                { label: 'اشترِ واحصل (BOGO)', value: 'bogo' },
              ]}
              onChange={setType}
            />
          </View>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            {type === 'fixed_discount' ? (
              <AppAmountInput
                label="مبلغ الخصم *"
                value={rewardValue}
                onChangeText={setRewardValue}
                editable={canManage}
              />
            ) : (
              <AppInput
                label={type === 'bogo' ? 'نسبة الخصم على القطعة المجانية (%) *' : 'نسبة الخصم (%) *'}
                value={rewardValue}
                onChangeText={setRewardValue}
                keyboardType="decimal-pad"
                editable={canManage}
                placeholder={type === 'bogo' ? '100' : '15'}
              />
            )}
          </View>
        </View>
        {type === 'bogo' ? (
          <View style={styles.twoCol}>
            <View style={{ flex: 1, minWidth: colMinWidth }}>
              <AppInput label="كمية الشراء" value={buyQty} onChangeText={setBuyQty} keyboardType="number-pad" editable={canManage} />
            </View>
            <View style={{ flex: 1, minWidth: colMinWidth }}>
              <AppInput label="كمية المكافأة" value={getQty} onChangeText={setGetQty} keyboardType="number-pad" editable={canManage} />
            </View>
          </View>
        ) : null}
        <View style={styles.twoCol}>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            <AppDatePicker label="تاريخ البداية" value={startDate} onChange={setStartDate} required />
          </View>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            <AppDatePicker label="تاريخ النهاية" value={endDate} onChange={setEndDate} minDate={startDate} required />
          </View>
        </View>
      </FormSection>

      <FormSection title="النطاق والشروط" subtitle="العناصر المؤهلة وحدود السلة والكمية" icon="category">
        <AppSelect
          label="نطاق التطبيق"
          value={scopeType}
          options={[
            { label: 'الطلب بالكامل', value: 'all' },
            { label: 'منتجات محددة', value: 'products' },
            { label: 'تصنيفات محددة', value: 'categories' },
          ]}
          onChange={(v) => {
            setScopeNeedsWebReview(false);
            setScopeType((v as ScopeType) || 'all');
          }}
        />
        {scopeType === 'products' ? (
          <AppButton
            title={`اختيار المنتجات (${productIds.length} محدد)`}
            variant="secondary"
            leftIcon="inventory-2"
            onPress={() => {
              setPickerSearch('');
              setScopePickerOpen(true);
            }}
          />
        ) : null}
        {scopeType === 'categories' ? (
          <AppButton
            title={`اختيار التصنيفات (${categoryIds.length} محدد)`}
            variant="secondary"
            leftIcon="category"
            onPress={() => {
              setPickerSearch('');
              setScopePickerOpen(true);
            }}
          />
        ) : null}
        <View style={styles.twoCol}>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            <AppAmountInput label="حد أدنى لقيمة الطلب (اختياري)" value={minCart} onChangeText={setMinCart} editable={canManage} />
          </View>
          <View style={{ flex: 1, minWidth: colMinWidth }}>
            <AppInput label="أقل كمية مؤهلة (اختياري)" value={minQuantity} onChangeText={setMinQuantity} keyboardType="number-pad" editable={canManage} />
          </View>
        </View>
      </FormSection>

      <FormSection title="القنوات والتفعيل" subtitle="قنوات البيع المسموحة وترتيب الأولوية" icon="tune">
        <SwitchRow label="متاح لطلبات الصالة" value={dineIn} onValueChange={setDineIn} disabled={!canManage} />
        <SwitchRow label="متاح للاستلام (تيك أواي)" value={takeaway} onValueChange={setTakeaway} disabled={!canManage} />
        <SwitchRow label="متاح للتوصيل" value={delivery} onValueChange={setDelivery} disabled={!canManage} />
        <SwitchRow label="قابل للتجميع مع عروض أخرى" value={stackable} onValueChange={setStackable} disabled={!canManage} />
        <AppInput label="الأولوية" value={priority} onChangeText={setPriority} keyboardType="number-pad" editable={canManage} />
        <SwitchRow label="العرض نشط" value={isActive} onValueChange={setIsActive} disabled={!canManage} />
      </FormSection>

      <AppBottomSheet
        visible={scopePickerOpen}
        onClose={() => setScopePickerOpen(false)}
        title={scopeType === 'products' ? 'تحديد المنتجات' : 'تحديد التصنيفات'}
        size="form"
        footer={<AppButton title="تم الاختيار" onPress={() => setScopePickerOpen(false)} />}
      >
        <View style={{ gap: spacing.md }}>
          <AppInput label="بحث" value={pickerSearch} onChangeText={setPickerSearch} placeholder="اكتب للاختيار..." />
          {pickerLoading ? <AppLoadingState /> : (
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: spacing.xs }}>
              {scopeType === 'products'
                ? products.map((prod) => {
                    const pid = Number(prod.id);
                    const picked = productIds.includes(pid);
                    return (
                      <Pressable
                        key={pid}
                        onPress={() => toggleProductId(pid)}
                        style={[
                          styles.pickRow,
                          { borderColor: picked ? c.accent : c.borderSubtle, backgroundColor: picked ? c.softPrimary : c.surface },
                        ]}
                      >
                        <Text style={{ color: c.text, ...textStart, flex: 1 }}>{prod.name}</Text>
                        <AppBadge label={picked ? 'محدد ✓' : 'اختر'} tone={picked ? 'info' : 'default'} />
                      </Pressable>
                    );
                  })
                : filteredCategories.map((cat) => {
                    const cid = Number(cat.id);
                    const picked = categoryIds.includes(cid);
                    return (
                      <Pressable
                        key={cid}
                        onPress={() => toggleCategoryId(cid)}
                        style={[
                          styles.pickRow,
                          { borderColor: picked ? c.accent : c.borderSubtle, backgroundColor: picked ? c.softPrimary : c.surface },
                        ]}
                      >
                        <Text style={{ color: c.text, ...textStart, flex: 1 }}>{cat.name}</Text>
                        <AppBadge label={picked ? 'محدد ✓' : 'اختر'} tone={picked ? 'info' : 'default'} />
                      </Pressable>
                    );
                  })}
            </ScrollView>
          )}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف العرض"
        message="هل تريد حذف هذا العرض الترويجي نهائياً؟"
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}

const styles = StyleSheet.create({
  twoCol: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  pickRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.control,
    borderWidth: 1,
  },
});
