import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProductFormSectionKey, ProductFormValidationError } from '@/components/products/ProductFormContext';
import { productsAPI } from '@/api/products';
import { categoriesAPI } from '@/api/categories';
import { warehousesAPI } from '@/api/inventory';
import { suppliersAPI } from '@/api/suppliers';
import {
  addMonthsToDateString,
  applyInventoryModeChange,
  daysUntilDate,
  defaultUnits,
  inventoryModeOf,
  isRawMaterialRole,
  normalizeRecipesForSave,
  rawMaterialUnits,
  roleDefaults,
  validateOptionGroups,
} from '@/components/products/productFormUtils';
import { extractArray, extractData } from '@/utils/data';
import { normalizeYmd } from '@/utils/dateLocal';
import { normalizeApiError } from '@/utils/errors';
import { parseApiMoneyFirst } from '@/utils/parseMoney';
import { buildRawMaterialSpecs } from '@/utils/productRawMaterialSpecs';
import { isValidOptionalUnitSellingPrice } from '@/utils/productUnitPrice';
import type {
  Category,
  InventoryMode,
  OpeningStockInput,
  PickedImage,
  Product,
  ProductOptionGroupInput,
  ProductPayload,
  ProductRecipeInput,
  ProductRole,
  ProductUnitInput,
} from '@/types/api';

type Options = {
  id?: number;
  initialRawMaterial?: boolean;
};

function mapApiFieldToSection(validation?: Record<string, string[] | string>): ProductFormSectionKey {
  if (!validation) return 'basics';
  const keys = Object.keys(validation);
  if (keys.some((k) => k.startsWith('option_groups'))) return 'modifiers';
  if (keys.some((k) => k.startsWith('recipes'))) return 'recipe';
  if (keys.some((k) => ['selling_price', 'cost_price', 'is_promotional', 'promotional_price', 'promotional_start_date', 'promotional_end_date'].includes(k))) {
    return 'pricing';
  }
  if (keys.some((k) => k.startsWith('units') || k.startsWith('opening_stock') || ['min_stock_alert', 'inventory_mode', 'track_inventory', 'track_expiry', 'track_batch', 'storage_type', 'preferred_supplier_id', 'default_warehouse_id', 'default_shelf_life_days'].includes(k) || k.startsWith('specs'))) {
    return 'inventory';
  }
  if (keys.some((k) => ['description'].includes(k))) return 'extra';
  return 'basics';
}

export function useProductForm({ id, initialRawMaterial }: Options) {
  const isEdit = Boolean(id);
  const [rawMaterialMode, setRawMaterialMode] = useState(initialRawMaterial ?? false);
  const [loadedProductId, setLoadedProductId] = useState<number | null>(null);
  const loading = isEdit && loadedProductId !== id;
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [errorSectionKey, setErrorSectionKey] = useState<ProductFormSectionKey | null>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [barcodes, setBarcodes] = useState<string[]>(['']);
  const [costPrice, setCostPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [minStockAlert, setMinStockAlert] = useState('5');
  const [inventoryMode, setInventoryModeState] = useState<InventoryMode>('stock_product');
  const [productRole, setProductRole] = useState<ProductRole>(initialRawMaterial ? 'raw_material' : 'sellable_product');
  const [isSellable, setIsSellable] = useState(true);
  const [isPurchasable, setIsPurchasable] = useState(true);
  const [isRecipeIngredient, setIsRecipeIngredient] = useState(false);
  const [trackInventory, setTrackInventory] = useState(true);
  const [trackExpiry, setTrackExpiry] = useState(false);
  const [trackBatch, setTrackBatch] = useState(false);
  const [storageType, setStorageType] = useState<string | null>(null);
  const [preferredSupplierId, setPreferredSupplierId] = useState<string | null>(null);
  const [defaultWarehouseId, setDefaultWarehouseId] = useState<string | null>(null);
  const [specBrand, setSpecBrand] = useState('');
  const [specGrade, setSpecGrade] = useState('');
  const [specOrigin, setSpecOrigin] = useState('');
  const [existingSpecs, setExistingSpecs] = useState<unknown>({});
  const [productionDate, setProductionDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [shelfLifeMonths, setShelfLifeMonths] = useState('');
  const [active, setActive] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [isPromotional, setIsPromotional] = useState(false);
  const [promotionalPrice, setPromotionalPrice] = useState('');
  const [promoStart, setPromoStart] = useState('');
  const [promoEnd, setPromoEnd] = useState('');
  const [image, setImage] = useState<PickedImage | null>(null);
  const [remoteImage, setRemoteImage] = useState<string | null>(null);
  const [units, setUnits] = useState<ProductUnitInput[]>(() => (initialRawMaterial ? rawMaterialUnits() : defaultUnits()));
  const [openingStock, setOpeningStock] = useState<OpeningStockInput[]>([]);
  const [optionGroups, setOptionGroupsState] = useState<ProductOptionGroupInput[]>([]);
  const setOptionGroups = useCallback((next: ProductOptionGroupInput[]) => {
    setOptionGroupsState(next);
    if (next.some((group) => group.price_behavior === 'defines_base_price')) {
      setSellingPrice('0');
      setIsPromotional(false);
      setPromotionalPrice('');
      setPromoStart('');
      setPromoEnd('');
    }
  }, []);
  const [recipes, setRecipes] = useState<ProductRecipeInput[]>([]);
  const [recipesHydrated, setRecipesHydrated] = useState(!isEdit);
  const [productVariants, setProductVariants] = useState<Product['variants']>([]);
  const [recipeCostPreview, setRecipeCostPreview] = useState<number | null>(null);

  const setInventoryMode = useCallback(
    (mode: InventoryMode) => {
      const patch = applyInventoryModeChange(
        {
          name,
          description,
          categoryId,
          barcodes,
          costPrice,
          sellingPrice,
          minStockAlert,
          inventoryMode,
          productRole,
          isSellable,
          isPurchasable,
          isRecipeIngredient,
          trackInventory,
          trackExpiry,
          active,
          featured,
          isPromotional,
          promotionalPrice,
          promoStart,
          promoEnd,
          units,
        },
        mode,
        rawMaterialMode,
      );
      if (patch.inventoryMode) setInventoryModeState(patch.inventoryMode);
      if (patch.trackInventory != null) setTrackInventory(patch.trackInventory);
      if (patch.trackExpiry != null) setTrackExpiry(patch.trackExpiry);
      if (patch.minStockAlert != null) setMinStockAlert(patch.minStockAlert);
      if (patch.productRole) setProductRole(patch.productRole);
      if (patch.isSellable != null) setIsSellable(patch.isSellable);
      if (patch.isPurchasable != null) setIsPurchasable(patch.isPurchasable);
      if (patch.isRecipeIngredient != null) setIsRecipeIngredient(patch.isRecipeIngredient);
      if (mode !== 'stock_product') setOpeningStock([]);
    },
    [
      rawMaterialMode,
      name,
      description,
      categoryId,
      barcodes,
      costPrice,
      sellingPrice,
      minStockAlert,
      inventoryMode,
      productRole,
      isSellable,
      isPurchasable,
      isRecipeIngredient,
      trackInventory,
      trackExpiry,
      active,
      featured,
      isPromotional,
      promotionalPrice,
      promoStart,
      promoEnd,
      units,
    ],
  );

  const applyProductRole = useCallback(
    (role: ProductRole) => {
      const defaults = roleDefaults(role);
      setProductRole(defaults.productRole);
      setInventoryModeState(defaults.inventoryMode);
      setTrackInventory(defaults.trackInventory);
      setTrackExpiry(defaults.trackExpiry);
      setIsSellable(defaults.isSellable);
      setIsPurchasable(defaults.isPurchasable);
      setIsRecipeIngredient(defaults.isRecipeIngredient);
      setMinStockAlert(defaults.minStockAlert);
      if (role === 'service') setOpeningStock([]);
      if (role === 'raw_material' || role === 'packaging_material') setRawMaterialMode(true);
    },
    [],
  );

  const expiryDays = useMemo(() => daysUntilDate(expiryDate), [expiryDate]);

  const updateProductionDate = useCallback(
    (value: string) => {
      setProductionDate(value);
      if (value && shelfLifeMonths) {
        const calculated = addMonthsToDateString(value, shelfLifeMonths);
        if (calculated) setExpiryDate(calculated);
      }
    },
    [shelfLifeMonths],
  );

  const updateShelfLifeMonths = useCallback(
    (value: string) => {
      setShelfLifeMonths(value);
      if (productionDate && value) {
        const calculated = addMonthsToDateString(productionDate, value);
        if (calculated) setExpiryDate(calculated);
      }
    },
    [productionDate],
  );

  useEffect(() => {
    categoriesAPI.getAll({ per_page: 200 }).then((res) => setCategories(extractArray<Category>(res))).catch(() => {});
    warehousesAPI.list({ status: 'active', active_only: 1, per_page: 100 }).then((res) => {
      setWarehouses(extractArray<{ id: string; name: string }>(res).map((w) => ({ id: String(w.id), name: String(w.name) })));
    }).catch(() => {});
    suppliersAPI.getAll({ per_page: 200 }).then((res) => {
      setSuppliers(extractArray<{ id: number; name: string }>(res).map((s) => ({ id: Number(s.id), name: String(s.name) })));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setRecipesHydrated(false);
    productsAPI
      .getById(id, { include: 'recipes' })
      .then((res) => {
        if (!active) return;
        const p = extractData<Product>(res);
        if (!p) return;
        const loadedRole = (p.product_role ?? 'sellable_product') as ProductRole;
        const isPureRawRole = loadedRole === 'raw_material' || loadedRole === 'packaging_material';
        const isUnsellableSemi =
          loadedRole === 'semi_finished' &&
          !Boolean(p.is_sellable) &&
          !(Array.isArray(p.option_groups) && p.option_groups.length > 0);
        const loadedIsRaw = isPureRawRole || isUnsellableSemi;
        setRawMaterialMode(loadedIsRaw);
        setProductRole(loadedRole);
        setIsSellable(p.is_sellable ?? (loadedRole !== 'service' && !isPureRawRole));
        setIsPurchasable(p.is_purchasable ?? !isPureRawRole);
        setIsRecipeIngredient(p.is_recipe_ingredient ?? isRawMaterialRole(loadedRole));
        setName(p.name);
        setDescription(p.description ?? '');
        setCategoryId(p.category_id != null ? String(p.category_id) : null);
        setBrand(p.brand != null ? String(p.brand) : '');
        const specs = p.specs && typeof p.specs === 'object' ? (p.specs as Record<string, unknown>) : {};
        setExistingSpecs(specs);
        setTrackBatch(Boolean(p.track_batch));
        setStorageType(p.storage_type ? String(p.storage_type) : null);
        setPreferredSupplierId(p.preferred_supplier_id != null ? String(p.preferred_supplier_id) : null);
        setDefaultWarehouseId(p.default_warehouse_id != null ? String(p.default_warehouse_id) : null);
        setSpecBrand(specs.brand != null ? String(specs.brand) : '');
        setSpecGrade(specs.grade != null ? String(specs.grade) : '');
        setSpecOrigin(specs.origin != null ? String(specs.origin) : '');
        setRecipeCostPreview(p.recipe_costing?.recipe_cost != null ? Number(p.recipe_costing.recipe_cost) : null);
        setProductionDate(specs.production_date ? String(specs.production_date) : '');
        setExpiryDate(specs.expiry_date ? String(specs.expiry_date) : '');
        setShelfLifeMonths(
          specs.shelf_life_months != null
            ? String(specs.shelf_life_months)
            : p.default_shelf_life_days != null
              ? String(Math.round(Number(p.default_shelf_life_days) / 30))
              : '',
        );
        const bc = (p.barcodes ?? []).filter(Boolean) as string[];
        setBarcodes(bc.length > 0 ? bc : p.barcode ? [p.barcode] : ['']);
        setCostPrice(String(parseApiMoneyFirst(p.cost_price) ?? 0));
        setSellingPrice(String(parseApiMoneyFirst(p.selling_price) ?? 0));
        setMinStockAlert(String(p.min_stock_alert ?? 0));
        const mode = inventoryModeOf(p);
        setInventoryModeState(mode);
        setTrackInventory(mode === 'stock_product');
        setTrackExpiry(mode === 'stock_product' && Boolean(p.track_expiry));
        setActive(p.active !== false && p.is_active !== false);
        setFeatured(Boolean(p.featured));
        setIsPromotional(Boolean(p.is_promotional));
        setPromotionalPrice(String(parseApiMoneyFirst(p.promotional_price) ?? ''));
        setPromoStart(normalizeYmd(p.promotional_start_date));
        setPromoEnd(normalizeYmd(p.promotional_end_date));
        setRemoteImage(p.image ?? null);
        const pWithLegacyUnit = p as Product & {
          base_unit?: { id?: number; name?: string; factor_to_base?: number; selling_price?: number | string | null; barcode?: string | null } | string | null;
          unit?: { id?: number; name?: string } | string | null;
        };
        const legacyBaseObj =
          typeof pWithLegacyUnit.base_unit === 'object' && pWithLegacyUnit.base_unit
            ? pWithLegacyUnit.base_unit
            : typeof pWithLegacyUnit.unit === 'object' && pWithLegacyUnit.unit
              ? pWithLegacyUnit.unit
              : null;
        const legacyBaseName =
          typeof pWithLegacyUnit.base_unit === 'string'
            ? pWithLegacyUnit.base_unit.trim()
            : typeof pWithLegacyUnit.unit === 'string'
              ? pWithLegacyUnit.unit.trim()
              : (legacyBaseObj?.name ?? '').trim();
        setUnits(
          (p.units ?? []).length > 0
            ? p.units!.map((u) => ({
                id: u.id,
                name: u.name,
                factor_to_base: Number(u.factor_to_base ?? 1),
                selling_price: u.selling_price != null && u.selling_price !== '' ? Number(u.selling_price) : null,
                is_base: Boolean(u.is_base),
                barcode: u.barcode ?? undefined,
              }))
            : legacyBaseName
              ? [
                  {
                    id: legacyBaseObj?.id,
                    name: legacyBaseName,
                    factor_to_base: 1,
                    selling_price: null,
                    is_base: true,
                  },
                ]
              : loadedIsRaw
                ? rawMaterialUnits()
                : defaultUnits(),
        );
        setProductVariants(p.variants ?? []);
        if (Array.isArray(p.recipes)) {
          setRecipes(
            p.recipes.map((row) => ({
              id: row.id,
              variant_id: row.variant_id ?? null,
              modifier_option_id: row.modifier_option_id ?? null,
              ingredient_product_id: Number(row.ingredient_product_id ?? 0),
              ingredient_product: row.ingredient_product ?? undefined,
              quantity: Number(row.quantity ?? 0),
              unit_id: Number(row.unit_id ?? 0),
              unit: row.unit ?? undefined,
              waste_percentage: Number(row.waste_percentage ?? 0),
              warehouse_id: row.warehouse_id ?? null,
              is_active: row.is_active !== false,
            })),
          );
          setRecipesHydrated(true);
        }
        setOptionGroups(
          (p.option_groups ?? []).map((g, gi) => ({
            id: g.id,
            title: g.title ?? g.name ?? '',
            selection_type: g.selection_type,
            pricing_type: g.pricing_type,
            price_behavior: g.price_behavior,
            group_price: g.group_price != null ? Number(g.group_price) : null,
            is_required: Boolean(g.is_required),
            is_active: g.is_active !== false,
            min_selections: g.min_selections ?? null,
            max_selections: g.max_selections ?? null,
            sort_order: g.sort_order ?? gi,
            options: (g.options ?? []).map((o, oi) => ({
              id: o.id,
              name: o.name,
              price: Number(o.price ?? 0),
              sort_order: o.sort_order ?? oi,
              is_active: o.is_active !== false,
            })),
          })),
        );
      })
      .catch((err) => {
        if (active) setFormError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (active) setLoadedProductId(id);
      });
    return () => { active = false; };
  }, [id, setOptionGroups]);

  const buildPayload = useCallback(
    (normalizedRecipes: ProductRecipeInput[]): ProductPayload => {
      const cleanBarcodes = barcodes.map((b) => b.trim()).filter(Boolean);
      const cleanUnits = units
        .filter((u) => u.name.trim())
        .map((u) => (u.is_base ? { ...u, factor_to_base: 1, selling_price: null } : u));
      const baseUnits = cleanUnits.length > 0 ? cleanUnits : rawMaterialMode ? rawMaterialUnits() : defaultUnits();
      const effectiveInventoryMode: InventoryMode = rawMaterialMode ? 'stock_product' : inventoryMode;
      const isStockMode = effectiveInventoryMode === 'stock_product';
      const shelfMonths = shelfLifeMonths.trim() === '' || !Number.isFinite(Number(shelfLifeMonths))
        ? null
        : Math.max(0, Number(shelfLifeMonths));
      const rawSpecs = rawMaterialMode
        ? buildRawMaterialSpecs(existingSpecs, {
            production_date: productionDate.trim() || null,
            expiry_date: expiryDate.trim() || null,
            shelf_life_months: shelfMonths,
            brand: specBrand.trim() || null,
            grade: specGrade.trim() || null,
            origin: specOrigin.trim() || null,
          })
        : undefined;

      const normalizedGroups = rawMaterialMode ? [] : optionGroups.filter((g) => g.title.trim());
      const priceIsDefinedByOption = normalizedGroups.some((group) => group.price_behavior === 'defines_base_price');
      const effectiveIsSellable = rawMaterialMode
        ? productRole === 'semi_finished'
          ? Boolean(isSellable)
          : false
        : Boolean(isSellable);

      return {
        name: name.trim(),
        description: description.trim() || undefined,
        category_id: categoryId ? Number(categoryId) : null,
        brand: rawMaterialMode ? (specBrand.trim() || null) : (brand.trim() || null),
        barcodes: cleanBarcodes,
        barcode: cleanBarcodes[0],
        cost_price: Number(costPrice) || 0,
        selling_price: (!effectiveIsSellable && rawMaterialMode) || priceIsDefinedByOption ? 0 : Number(sellingPrice) || 0,
        min_stock_alert: isStockMode ? Number(minStockAlert) || 0 : 0,
        inventory_mode: effectiveInventoryMode,
        product_role: rawMaterialMode
          ? productRole
          : effectiveInventoryMode === 'non_stock'
            ? 'service'
            : productRole === 'service'
              ? 'sellable_product'
              : productRole,
        is_sellable: effectiveIsSellable,
        is_purchasable: rawMaterialMode ? true : isPurchasable,
        is_recipe_ingredient: rawMaterialMode ? true : isRecipeIngredient,
        track_inventory: isStockMode,
        track_expiry: isStockMode && trackExpiry,
        track_batch: rawMaterialMode ? trackBatch : undefined,
        storage_type: rawMaterialMode ? storageType : undefined,
        preferred_supplier_id: rawMaterialMode
          ? preferredSupplierId ? Number(preferredSupplierId) : null
          : undefined,
        default_warehouse_id: rawMaterialMode ? defaultWarehouseId : undefined,
        default_shelf_life_days: rawMaterialMode
          ? shelfMonths === null ? null : Math.round(shelfMonths * 30)
          : undefined,
        specs: rawSpecs,
        active,
        featured: rawMaterialMode ? false : featured,
        is_promotional: rawMaterialMode || priceIsDefinedByOption ? false : isPromotional,
        promotional_price: !rawMaterialMode && !priceIsDefinedByOption && isPromotional ? Number(promotionalPrice) || 0 : undefined,
        promotional_start_date: !rawMaterialMode && !priceIsDefinedByOption && isPromotional && promoStart ? promoStart : undefined,
        promotional_end_date: !rawMaterialMode && !priceIsDefinedByOption && isPromotional && promoEnd ? promoEnd : undefined,
        image,
        units: effectiveInventoryMode === 'non_stock' ? defaultUnits() : baseUnits,
        opening_stock:
          !isEdit && isStockMode
            ? openingStock.filter((r) => r.warehouse_id && Number(r.quantity) > 0)
            : undefined,
        option_groups: isEdit && !rawMaterialMode ? normalizedGroups : rawMaterialMode ? [] : normalizedGroups.length ? normalizedGroups : undefined,
        recipes:
          ((!rawMaterialMode && effectiveInventoryMode === 'recipe_product') || productRole === 'semi_finished') &&
          (!isEdit || recipesHydrated)
            ? normalizedRecipes
            : undefined,
      };
    },
    [
      barcodes,
      units,
      rawMaterialMode,
      inventoryMode,
      shelfLifeMonths,
      productionDate,
      expiryDate,
      specBrand,
      specGrade,
      specOrigin,
      existingSpecs,
      name,
      description,
      categoryId,
      brand,
      costPrice,
      sellingPrice,
      minStockAlert,
      productRole,
      isSellable,
      isPurchasable,
      isRecipeIngredient,
      trackExpiry,
      trackBatch,
      storageType,
      preferredSupplierId,
      defaultWarehouseId,
      active,
      featured,
      isPromotional,
      promotionalPrice,
      promoStart,
      promoEnd,
      image,
      openingStock,
      optionGroups,
      isEdit,
      recipesHydrated,
    ],
  );

  const validate = useCallback((): ProductFormValidationError | null => {
    if (!name.trim()) {
      return { message: rawMaterialMode ? 'اسم المادة الخام مطلوب' : 'اسم المنتج مطلوب', sectionKey: 'basics' };
    }
    const priceIsDefinedByOption = optionGroups.some((group) => group.price_behavior === 'defines_base_price');
    const effectiveIsSellable = rawMaterialMode
      ? productRole === 'semi_finished'
        ? Boolean(isSellable)
        : false
      : Boolean(isSellable);
    if (!priceIsDefinedByOption && productRole !== 'raw_material' && productRole !== 'packaging_material' && effectiveIsSellable && Number(sellingPrice) <= 0) {
      return { message: 'سعر البيع مطلوب', sectionKey: 'pricing' };
    }
    if (!rawMaterialMode && !priceIsDefinedByOption && isPromotional) {
      if (Number(promotionalPrice) <= 0) {
        return { message: 'سعر الترويج مطلوب', sectionKey: 'pricing' };
      }
      if (!promoStart || !promoEnd) {
        return { message: 'حدد تاريخ بداية ونهاية العرض الترويجي', sectionKey: 'pricing' };
      }
      const start = new Date(promoStart);
      const end = new Date(promoEnd);
      if (start > end) return { message: 'تاريخ بداية العرض يجب أن يكون قبل النهاية', sectionKey: 'pricing' };
    }
    if (inventoryMode !== 'non_stock') {
      const bases = units.filter((u) => u.is_base);
      if (bases.length !== 1) return { message: 'حدد وحدة أساسية واحدة', sectionKey: 'inventory' };
      if (units.some((unit) => !unit.is_base && !(Number(unit.factor_to_base) > 0))) {
        return { message: 'معامل التحويل يجب أن يكون أكبر من صفر', sectionKey: 'inventory' };
      }
      if (units.some((unit) => !unit.is_base && !isValidOptionalUnitSellingPrice(unit.selling_price))) {
        return { message: 'سعر بيع الوحدة يجب أن يكون صفراً أو أكبر وبحد أقصى منزلتين عشريتين', sectionKey: 'inventory' };
      }
    }
    const recipeValidation = normalizeRecipesForSave(recipes, inventoryMode, rawMaterialMode, active, productRole);
    if (recipeValidation.error) return { message: recipeValidation.error, sectionKey: 'recipe' };
    if (!rawMaterialMode && optionGroups.length > 0) {
      if (optionGroups.filter((group) => group.price_behavior === 'defines_base_price').length > 1) {
        return { message: 'يمكن لمجموعة واحدة فقط تحديد سعر المنتج', sectionKey: 'modifiers' };
      }
      const groupErr = validateOptionGroups(optionGroups);
      if (groupErr) return { message: groupErr, sectionKey: 'modifiers' };
    }
    return null;
  }, [
    name,
    rawMaterialMode,
    productRole,
    isSellable,
    sellingPrice,
    isPromotional,
    promotionalPrice,
    promoStart,
    promoEnd,
    units,
    recipes,
    inventoryMode,
    active,
    optionGroups,
  ]);

  const save = useCallback(async (): Promise<ProductFormValidationError | null> => {
    const err = validate();
    if (err) {
      setFormError(err.message);
      setSectionError(err.message);
      setErrorSectionKey(err.sectionKey);
      return err;
    }
    setSubmitting(true);
    setFormError(null);
    setSectionError(null);
    setErrorSectionKey(null);
    try {
      const recipeResult = normalizeRecipesForSave(recipes, inventoryMode, rawMaterialMode, active, productRole);
      if (recipeResult.error) {
        const recipeErr: ProductFormValidationError = { message: recipeResult.error, sectionKey: 'recipe' };
        setFormError(recipeErr.message);
        setSectionError(recipeErr.message);
        setErrorSectionKey(recipeErr.sectionKey);
        return recipeErr;
      }
      const payload = buildPayload(recipeResult.rows);
      if (isEdit && id) await productsAPI.update(id, payload);
      else await productsAPI.create(payload);
      return null;
    } catch (e) {
      const normalized = normalizeApiError(e);
      const apiErr: ProductFormValidationError = {
        message: normalized.message,
        sectionKey: mapApiFieldToSection(normalized.validation),
      };
      setFormError(apiErr.message);
      setSectionError(apiErr.message);
      setErrorSectionKey(apiErr.sectionKey);
      return apiErr;
    } finally {
      setSubmitting(false);
    }
  }, [validate, recipes, inventoryMode, rawMaterialMode, active, productRole, buildPayload, isEdit, id]);

  const selectableCategories = useMemo(() => {
    const activeOnly = categories.filter((cat) => cat.active !== false);
    if (!categoryId) return activeOnly;
    const current = categories.find((cat) => String(cat.id) === String(categoryId));
    if (current && current.active === false) {
      return [
        { ...current, name: `${current.name} (غير نشط)` },
        ...activeOnly.filter((cat) => String(cat.id) !== String(current.id)),
      ];
    }
    return activeOnly;
  }, [categories, categoryId]);

  return {
    productId: id,
    isEdit,
    rawMaterialMode,
    loading,
    submitting,
    formError,
    sectionError,
    errorSectionKey,
    setFormError,
    setErrorSectionKey,
    categories: selectableCategories,
    warehouses,
    suppliers,
    name,
    setName,
    description,
    setDescription,
    categoryId,
    setCategoryId,
    brand,
    setBrand,
    barcodes,
    setBarcodes,
    costPrice,
    setCostPrice,
    sellingPrice,
    setSellingPrice,
    minStockAlert,
    setMinStockAlert,
    inventoryMode,
    setInventoryMode,
    productRole,
    applyProductRole,
    setProductRole,
    isSellable,
    setIsSellable,
    isPurchasable,
    setIsPurchasable,
    isRecipeIngredient,
    setIsRecipeIngredient,
    trackInventory,
    trackExpiry,
    setTrackExpiry,
    trackBatch,
    setTrackBatch,
    storageType,
    setStorageType,
    preferredSupplierId,
    setPreferredSupplierId,
    defaultWarehouseId,
    setDefaultWarehouseId,
    specBrand,
    setSpecBrand,
    specGrade,
    setSpecGrade,
    specOrigin,
    setSpecOrigin,
    productionDate,
    updateProductionDate,
    expiryDate,
    setExpiryDate,
    shelfLifeMonths,
    updateShelfLifeMonths,
    expiryDays,
    active,
    setActive,
    featured,
    setFeatured,
    isPromotional,
    setIsPromotional,
    promotionalPrice,
    setPromotionalPrice,
    promoStart,
    setPromoStart,
    promoEnd,
    setPromoEnd,
    image,
    setImage,
    remoteImage,
    units,
    setUnits,
    openingStock,
    setOpeningStock,
    optionGroups,
    setOptionGroups,
    recipes,
    setRecipes,
    productVariants,
    recipeCostPreview,
    save,
  };
}

export type ProductFormState = ReturnType<typeof useProductForm>;
