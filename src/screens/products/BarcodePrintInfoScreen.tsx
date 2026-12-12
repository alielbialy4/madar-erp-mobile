import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Barcode from 'react-native-barcode-svg';
import * as Print from 'expo-print';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { productsAPI } from '@/api/products';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { SwitchRow } from '@/components/forms';
import { AppBadge, AppButton, AppCard, AppIcon, AppInput, AppSearchField } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { Text } from '@/components/ui/AppText';
import { AppEmptyState, AppSkeletonList, useToast } from '@/components/feedback';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useColors } from '@/hooks/useColors';
import { appWritingDirection, flexRow, textLtr, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { extractArray, extractData } from '@/utils/data';
import { money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import type { Product } from '@/types/api';
import type { MoreStackParamList, ProductsStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList | ProductsStackParamList, 'BarcodePrintInfo'>;
type Route = RouteProp<MoreStackParamList | ProductsStackParamList, 'BarcodePrintInfo'>;

type PrintEntry = {
  key: string;
  productId: number;
  name: string;
  barcode: string;
  unitName?: string | null;
  price?: number | string | null;
  copies: number;
};

type LabelSize = '38x25' | '40x30' | '50x25';

const LABEL_SIZES: { id: LabelSize; label: string; widthMm: number; heightMm: number; cardWidth: number }[] = [
  { id: '38x25', label: '38 × 25 مم', widthMm: 38, heightMm: 25, cardWidth: 152 },
  { id: '40x30', label: '40 × 30 مم', widthMm: 40, heightMm: 30, cardWidth: 164 },
  { id: '50x25', label: '50 × 25 مم', widthMm: 50, heightMm: 25, cardWidth: 192 },
];

type BarcodeSource = {
  key: string;
  label: string;
  barcode: string;
  price: number | string | null;
  unitName?: string | null;
};

function getProductBarcodeSources(product: Product): BarcodeSource[] {
  const sources: BarcodeSource[] = [];
  const seen = new Set<string>();
  const primary = product.barcode && String(product.barcode).trim();
  const list = Array.isArray(product.barcodes) ? product.barcodes.map((b) => String(b ?? '').trim()).filter(Boolean) : [];
  const mainBarcodes = Array.from(new Set([...(primary ? [primary] : []), ...list]));

  mainBarcodes.forEach((code, idx) => {
    seen.add(code);
    const effectivePrice =
      (product as Product & { effective_price?: number | string | null }).effective_price ??
      (product.is_promotional && product.promotional_price != null ? product.promotional_price : null) ??
      product.selling_price ??
      null;
    sources.push({
      key: `${product.id}-main-${idx}`,
      label: product.unit ? `${product.name} (${product.unit})` : product.name,
      barcode: code,
      price: effectivePrice,
      unitName: product.unit ?? null,
    });
  });

  (product.units ?? []).forEach((u) => {
    const code = u.barcode && String(u.barcode).trim();
    if (!code || seen.has(code)) return;
    seen.add(code);
    sources.push({
      key: `${product.id}-unit-${u.id ?? u.name}`,
      label: `${product.name} — ${u.name}`,
      barcode: code,
      price: u.selling_price ?? product.selling_price ?? null,
      unitName: u.name,
    });
  });

  return sources;
}

import i18n from '@/i18n';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderBarcodeSvgMarkup(code: string): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const JsBarcode = require('jsbarcode');
    const runner = JsBarcode?.default ?? JsBarcode;
    const isEan13 = /^\d{12,13}$/.test(code);
    const dataHolder: { encodings?: Array<{ data?: string }> } = {};
    try {
      runner(dataHolder, code, {
        format: isEan13 ? 'EAN13' : 'CODE128',
        displayValue: false,
      });
    } catch {
      runner(dataHolder, String(code), {
        format: 'CODE128',
        displayValue: false,
      });
    }
    const bits = (dataHolder.encodings ?? []).map((e) => e.data ?? '').join('');
    if (!bits) return '';
    const barHeight = 38;
    const margin = 2;
    const rects: string[] = [];
    let i = 0;
    while (i < bits.length) {
      if (bits[i] === '1') {
        let run = 1;
        while (i + run < bits.length && bits[i + run] === '1') run += 1;
        rects.push(`<rect x="${margin + i}" y="0" width="${run}" height="${barHeight}" fill="black" />`);
        i += run;
      } else {
        i += 1;
      }
    }
    const totalWidth = bits.length + margin * 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${barHeight}" preserveAspectRatio="none" style="width:100%;max-width:100%;height:38px;display:block;margin:0 auto;">${rects.join('')}</svg>`;
  } catch {
    return '';
  }
}

function isValidEan13Code(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  const digits = value.split('').map((d) => Number(d));
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += digits[i] * (i % 2 === 0 ? 1 : 3);
  }
  const expectedCheck = (10 - (sum % 10)) % 10;
  return digits[12] === expectedCheck;
}

function BarcodeGraphicPreview({
  value,
  maxWidth,
  lineColor,
  backgroundColor,
}: {
  value: string;
  maxWidth: number;
  lineColor: string;
  backgroundColor: string;
}) {
  const isEan13 = isValidEan13Code(value);
  return (
    <Barcode
      value={value}
      format={isEan13 ? 'EAN13' : 'CODE128'}
      singleBarWidth={1.3}
      height={36}
      maxWidth={maxWidth}
      lineColor={lineColor}
      backgroundColor={backgroundColor}
    />
  );
}

export function BarcodePrintInfoScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isTablet = width >= 900;
  const prefillProductId = route.params?.productId;

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 280);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Product[]>([]);
  const [selected, setSelected] = useState<PrintEntry[]>([]);
  const [showName, setShowName] = useState(true);
  const [showBarcodeGraphic, setShowBarcodeGraphic] = useState(true);
  const [showBarcodeNumber, setShowBarcodeNumber] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [labelSize, setLabelSize] = useState<LabelSize>('40x30');
  const [printing, setPrinting] = useState(false);

  const sizeConfig = useMemo(
    () => LABEL_SIZES.find((s) => s.id === labelSize) ?? LABEL_SIZES[1],
    [labelSize],
  );

  const addSource = useCallback((product: Product, source: BarcodeSource) => {
    setSelected((prev) => {
      const existing = prev.find((item) => item.key === source.key);
      if (existing) {
        return prev.map((item) => (item.key === source.key ? { ...item, copies: item.copies + 1 } : item));
      }
      return [
        ...prev,
        {
          key: source.key,
          productId: product.id,
          name: source.unitName ? `${product.name} (${source.unitName})` : product.name,
          barcode: source.barcode,
          unitName: source.unitName,
          price: source.price,
          copies: 1,
        },
      ];
    });
  }, []);

  useEffect(() => {
    if (!prefillProductId) return;
    let active = true;
    productsAPI
      .getById(Number(prefillProductId))
      .then((res) => {
        if (!active) return;
        const product = extractData<Product>(res);
        if (!product) return;
        const sources = getProductBarcodeSources(product);
        if (sources.length > 0) addSource(product, sources[0]);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [prefillProductId, addSource]);

  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    let active = true;
    setSearching(true);
    productsAPI
      .search(trimmed, { context: 'all' })
      .then((res) => {
        if (!active) return;
        setResults(extractArray<Product>(res));
      })
      .catch(() => {
        if (active) setResults([]);
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  const setCopies = (key: string, nextValue: number) => {
    const safe = Math.max(1, Math.min(999, Math.floor(nextValue || 1)));
    setSelected((prev) => prev.map((item) => (item.key === key ? { ...item, copies: safe } : item)));
  };

  const removeEntry = (key: string) => {
    setSelected((prev) => prev.filter((item) => item.key !== key));
  };

  const totalLabels = useMemo(() => selected.reduce((sum, item) => sum + item.copies, 0), [selected]);

  const expandedPreview = useMemo(() => {
    const items: Array<PrintEntry & { previewKey: string }> = [];
    for (const entry of selected) {
      const cap = Math.min(entry.copies, 30);
      for (let i = 0; i < cap; i++) {
        items.push({ ...entry, previewKey: `${entry.key}-${i}` });
      }
    }
    return items;
  }, [selected]);

  const buildPrintableHtml = useCallback(() => {
    const labelsHtml: string[] = [];
    for (const entry of selected) {
      const svgMarkup = showBarcodeGraphic ? renderBarcodeSvgMarkup(entry.barcode) : '';
      const formattedPrice =
        entry.price != null && !Number.isNaN(Number(entry.price))
          ? money(Number(entry.price))
          : '';
      for (let i = 0; i < entry.copies; i++) {
        labelsHtml.push(`
          <div class="label-card">
            ${showName ? `<div class="label-name">${escapeHtml(entry.name)}</div>` : ''}
            ${showBarcodeGraphic && svgMarkup ? `<div class="label-svg">${svgMarkup}</div>` : ''}
            ${showBarcodeNumber ? `<div class="label-code" dir="ltr">${escapeHtml(entry.barcode)}</div>` : ''}
            ${showPrice && formattedPrice ? `<div class="label-price">${escapeHtml(formattedPrice)}</div>` : ''}
          </div>
        `);
      }
    }

    const activeLang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').split('-')[0];
    const activeDir = activeLang === 'ar' ? 'rtl' : 'ltr';
    return `<!doctype html>
<html dir="${activeDir}" lang="${activeLang}">
<head>
<meta charset="utf-8" />
<title>طباعة الباركود</title>
<style>
  @page { margin: 4mm; size: auto; }
  body { margin: 0; padding: 8px; background: white; color: black; font-family: 'Tajawal', system-ui, -apple-system, sans-serif; }
  .grid { display: flex; flex-wrap: wrap; gap: 6px; }
  .label-card {
    width: ${sizeConfig.widthMm}mm;
    min-height: ${sizeConfig.heightMm}mm;
    border: 1px dashed silver;
    border-radius: 4px;
    padding: 3px 5px;
    box-sizing: border-box;
    text-align: center;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    page-break-inside: avoid;
  }
  .label-name { font-size: 10px; font-weight: 700; margin-bottom: 2px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .label-svg { width: 100%; margin: 1px 0; }
  .label-code { font-size: 9px; letter-spacing: 0.6px; margin-top: 1px; }
  .label-price { font-size: 11px; font-weight: 700; margin-top: 2px; }
</style>
</head>
<body><div class="grid">${labelsHtml.join('')}</div></body>
</html>`;
  }, [selected, showBarcodeGraphic, showBarcodeNumber, showName, showPrice, sizeConfig]);

  const handlePrint = async () => {
    if (selected.length === 0) {
      toast.error('أضف منتجاً واحداً على الأقل لطباعة الملصقات');
      return;
    }
    setPrinting(true);
    try {
      const html = buildPrintableHtml();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!doc) {
          iframe.remove();
          throw new Error('تعذر تهيئة نافذة الطباعة في المتصفح');
        }
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } finally {
            setTimeout(() => iframe.remove(), 1200);
          }
        }, 250);
      } else {
        await Print.printAsync({ html });
      }
      toast.success(`تم إرسال ${totalLabels} ملصق باركود للطباعة`);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setPrinting(false);
    }
  };

  const styles = useMemo(() => createStyles(c), [c]);

  const controlsColumn = (
    <View style={styles.col}>
      <AppCard>
        <View style={styles.sectionGap}>
          <Text style={styles.cardTitle}>البحث عن المنتجات</Text>
          <AppSearchField
            value={query}
            onChangeText={setQuery}
            placeholder="ابحث باسم المنتج أو الباركود لإضافته..."
          />
          {searching ? (
            <AppSkeletonList rows={2} />
          ) : null}
          {results.length > 0 ? (
            <View style={styles.resultsList}>
              {results.map((product) => {
                const sources = getProductBarcodeSources(product);
                return (
                  <View key={product.id} style={styles.resultBlock}>
                    {sources.length === 0 ? (
                      <View style={styles.resultRowDisabled}>
                        <Text style={styles.resultName}>{product.name}</Text>
                        <AppBadge label="بدون باركود" tone="warning" />
                      </View>
                    ) : (
                      sources.map((src) => (
                        <Pressable
                          key={src.key}
                          onPress={() => addSource(product, src)}
                          style={({ pressed }) => [styles.resultRow, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                          accessibilityLabel={`إضافة ${src.label}`}
                        >
                          <View style={styles.resultMeta}>
                            <Text style={styles.resultName} numberOfLines={1}>{src.label}</Text>
                            <Text style={[styles.resultCode, textLtr]}>{src.barcode}</Text>
                          </View>
                          <View style={styles.resultAction}>
                            {src.price != null ? (
                              <FinancialValue amount={Number(src.price)} currency="ج.م" level="inline" />
                            ) : null}
                            <AppIcon name="add-circle" size={22} color={c.accent} weight="fill" />
                          </View>
                        </Pressable>
                      ))
                    )}
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      </AppCard>

      <AppCard>
        <View style={styles.sectionGap}>
          <Text style={styles.cardTitle}>إعدادات الملصق</Text>
          <Text style={styles.fieldLabel}>مقاس الملصق</Text>
          <View style={styles.sizeRow}>
            {LABEL_SIZES.map((preset) => {
              const active = labelSize === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setLabelSize(preset.id)}
                  style={[styles.sizePill, active && styles.sizePillActive]}
                >
                  <Text style={[styles.sizeText, active && styles.sizeTextActive]}>{preset.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <SwitchRow label="عرض اسم المنتج" value={showName} onValueChange={setShowName} />
          <SwitchRow label="عرض رسم الباركود" value={showBarcodeGraphic} onValueChange={setShowBarcodeGraphic} />
          <SwitchRow label="عرض رقم الباركود" value={showBarcodeNumber} onValueChange={setShowBarcodeNumber} />
          <SwitchRow label="عرض السعر" value={showPrice} onValueChange={setShowPrice} />
        </View>
      </AppCard>
    </View>
  );

  const queueAndPreviewColumn = (
    <View style={styles.col}>
      <AppCard>
        <View style={styles.sectionGap}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>{`قائمة الطباعة (${numberText(totalLabels)} ملصق)`}</Text>
            {selected.length > 0 ? (
              <AppButton title="مسح القائمة" size="sm" variant="dangerGhost" onPress={() => setSelected([])} />
            ) : null}
          </View>
          {selected.length === 0 ? (
            <AppEmptyState
              title="لا توجد ملصقات محددة"
              message="ابحث عن منتج وأضفه لتحديد عدد النسخ ومعاينة الملصق."
            />
          ) : (
            <View style={styles.sectionGap}>
              {selected.map((item) => (
                <View key={item.key} style={styles.queueCard}>
                  <View style={styles.queueTopRow}>
                    <View style={styles.resultMeta}>
                      <Text style={styles.resultName} numberOfLines={1}>{item.name}</Text>
                      <Text style={[styles.resultCode, textLtr]}>{item.barcode}</Text>
                    </View>
                    {item.price != null && !Number.isNaN(Number(item.price)) ? (
                      <FinancialValue amount={Number(item.price)} currency="ج.م" level="inline" />
                    ) : null}
                  </View>

                  <View style={styles.queueControlsRow}>
                    <Text style={styles.fieldLabel}>عدد النسخ</Text>
                    <View style={styles.stepper}>
                      <Pressable
                        onPress={() => setCopies(item.key, item.copies - 1)}
                        style={styles.stepBtn}
                        accessibilityLabel="إنقاص النسخ"
                      >
                        <AppIcon name="remove" size={18} color={c.text} />
                      </Pressable>
                      <View style={styles.copiesInput}>
                        <AppInput
                          value={String(item.copies)}
                          onChangeText={(txt) => setCopies(item.key, Number(txt.replace(/[^\d]/g, '')) || 1)}
                          keyboardType="number-pad"
                        />
                      </View>
                      <Pressable
                        onPress={() => setCopies(item.key, item.copies + 1)}
                        style={styles.stepBtn}
                        accessibilityLabel="زيادة النسخ"
                      >
                        <AppIcon name="add" size={18} color={c.text} />
                      </Pressable>
                      <Pressable
                        onPress={() => removeEntry(item.key)}
                        style={[styles.deleteBtn, { backgroundColor: c.softDanger, borderColor: c.softDangerBorder }]}
                        accessibilityLabel="حذف من القائمة"
                      >
                        <AppIcon name="delete-outline" size={18} color={c.danger} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))}

              <View style={{ ...flexRow, justifyContent: 'flex-end', paddingTop: spacing.xs }}>
                <AppButton
                  title={printing ? 'جاري التجهيز...' : `طباعة ${numberText(totalLabels)} ملصق`}
                  leftIcon="print"
                  onPress={() => void handlePrint()}
                  loading={printing}
                  style={{ minWidth: 200 }}
                />
              </View>
            </View>
          )}
        </View>
      </AppCard>

      {expandedPreview.length > 0 ? (
        <AppCard>
          <View style={styles.sectionGap}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardTitle}>معاينة الملصقات الحرارية</Text>
              <AppBadge label={sizeConfig.label} tone="info" />
            </View>
            <View style={styles.previewStage}>
              {expandedPreview.map((item) => (
                <View key={item.previewKey} style={[styles.labelPreview, { width: sizeConfig.cardWidth }]}>
                  {showName ? (
                    <Text style={styles.labelName} numberOfLines={1}>{item.name}</Text>
                  ) : null}
                  {showBarcodeGraphic ? (
                    <View style={styles.barcodeGraphicWrap}>
                      <BarcodeGraphicPreview
                        value={item.barcode}
                        maxWidth={sizeConfig.cardWidth - spacing.lg}
                        lineColor={c.darkNavy}
                        backgroundColor={c.surface}
                      />
                    </View>
                  ) : null}
                  {showBarcodeNumber ? (
                    <Text style={[styles.labelCode, textLtr]} numberOfLines={1}>{item.barcode}</Text>
                  ) : null}
                  {showPrice && item.price != null && !Number.isNaN(Number(item.price)) ? (
                    <Text style={styles.labelPrice}>{money(Number(item.price))}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        </AppCard>
      ) : null}
    </View>
  );

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.getParent?.()?.navigate('ProductsTab', { screen: 'ProductsHome' });
  };

  return (
    <AppScreen title="طباعة الباركود" noHeader scroll={false}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ModuleHeader
          eyebrow="الكتالوج · الملصقات الحرارية"
          title="طباعة الباركود"
          subtitle="تجهيز ومعاينة وطباعة ملصقات باركود المنتجات ووحدات البيع"
          onBack={handleBack}
          compact
          stats={[
            { label: 'أصناف محددة', value: numberText(selected.length) },
            { label: 'إجمالي الملصقات', value: numberText(totalLabels), tone: totalLabels > 0 ? 'success' : 'default' },
            { label: 'مقاس الملصق', value: sizeConfig.label },
          ]}
          actions={
            selected.length > 0 ? (
              <AppButton
                title={printing ? 'جاري التجهيز...' : `طباعة ${numberText(totalLabels)} ملصق`}
                leftIcon="print"
                size="sm"
                onPress={() => void handlePrint()}
                loading={printing}
              />
            ) : undefined
          }
        />
        <View style={isTablet ? styles.tabletGrid : styles.phoneStack}>
          {controlsColumn}
          {queueAndPreviewColumn}
        </View>
      </ScrollView>
    </AppScreen>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    scrollContent: {
      gap: spacing.lg,
      paddingBottom: spacing.xxxl,
    },
    tabletGrid: {
      ...flexRow,
      alignItems: 'flex-start',
      gap: spacing.lg,
    },
    phoneStack: {
      gap: spacing.lg,
    },
    col: {
      flex: 1,
      minWidth: 0,
      gap: spacing.lg,
    },
    cardHeaderRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    cardTitle: {
      ...textStart,
      color: c.text,
      fontSize: typography.h3,
      fontFamily: fonts.bold,
    },
    sectionGap: {
      gap: spacing.sm,
    },
    loadingRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    hintText: {
      color: c.textMuted,
      fontSize: typography.small,
      fontFamily: fonts.regular,
    },
    resultsList: {
      gap: spacing.xs,
      maxHeight: 280,
    },
    resultBlock: {
      gap: spacing.xs,
    },
    resultRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      padding: spacing.sm,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
    },
    resultRowDisabled: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: c.surfaceMuted,
      opacity: 0.7,
    },
    resultMeta: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    resultName: {
      ...textStart,
      color: c.text,
      fontSize: typography.small,
      fontFamily: fonts.bold,
    },
    resultCode: {
      color: c.textMuted,
      fontSize: typography.micro,
      fontFamily: fonts.medium,
      writingDirection: appWritingDirection,
    },
    resultAction: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
    },
    resultPrice: {
      color: c.primary,
      fontSize: typography.small,
      fontFamily: fonts.bold,
    },
    fieldLabel: {
      ...textStart,
      color: c.textMuted,
      fontSize: typography.small,
      fontFamily: fonts.bold,
    },
    sizeRow: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    sizePill: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
    },
    sizePillActive: {
      borderColor: c.primary,
      backgroundColor: c.softPrimary,
    },
    sizeText: {
      color: c.textMuted,
      fontSize: typography.small,
      fontFamily: fonts.medium,
    },
    sizeTextActive: {
      color: c.primary,
      fontFamily: fonts.bold,
    },
    queueCard: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
    },
    queueTopRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    queueControlsRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.borderSubtle,
    },
    stepper: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
    },
    stepBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copiesInput: {
      width: 64,
    },
    deleteBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewStage: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
    },
    labelPreview: {
      padding: spacing.sm,
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: c.borderStrong,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    barcodeGraphicWrap: {
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      paddingVertical: 2,
    },
    labelName: {
      color: c.text,
      fontSize: typography.micro,
      fontFamily: fonts.bold,
      textAlign: 'center',
    },
    labelCode: {
      color: c.textMuted,
      fontSize: 10,
      fontFamily: fonts.medium,
    },
    labelPrice: {
      color: c.primary,
      fontSize: typography.small,
      fontFamily: fonts.bold,
      textAlign: 'center',
    },
  });
}
