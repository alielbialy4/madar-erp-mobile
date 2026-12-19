import { designColors } from '@/constants/colors';
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { PrintText as Text } from '@/components/printing/PrintText';
import { useReceiptCaptureLite } from '@/components/printing/receiptCaptureLite';
import { useReceiptLineHeight } from '@/components/printing/receiptPrintLayout';
import { textLtr } from '@/constants/layout';

type MetaRowProps = {
  label: string;
  value?: string | null;
  valueLtr?: boolean;
  fontSize: number;
};

export function PrintMetaRow({ label, value, valueLtr, fontSize }: MetaRowProps) {
  const lineHeight = useReceiptLineHeight();
  if (!value?.trim()) return null;
  return (
    <View style={styles.metaRow}>
      <Text style={[styles.metaLabel, { fontSize, lineHeight: fontSize * lineHeight }]}>
        {label}
      </Text>
      <Text
        style={[styles.metaValue, { fontSize, lineHeight: fontSize * lineHeight }]}
        numeric={valueLtr}
      >
        {value}
      </Text>
    </View>
  );
}

type OrderHeroProps = {
  label: string;
  value: string;
  labelFontSize?: number;
  valueFontSize?: number;
  /** @deprecated Prefer labelFontSize + valueFontSize (kitchen tickets). */
  fontSize?: number;
};

export function PrintOrderHero({ label, value, labelFontSize, valueFontSize, fontSize }: OrderHeroProps) {
  const lineHeight = useReceiptLineHeight();
  const captureLite = useReceiptCaptureLite();
  const labelFs = labelFontSize ?? (fontSize != null ? fontSize * 0.85 : 10);
  const valueFs = valueFontSize ?? (fontSize != null ? fontSize * 1.5 : 21);
  return (
    <View style={[styles.orderHero, captureLite ? styles.orderHeroLite : null]}>
      <Text
        style={[
          styles.orderHeroLabel,
          { fontSize: labelFs, lineHeight: labelFs * lineHeight },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.orderHeroValue,
          { fontSize: valueFs, lineHeight: valueFs * 1.1 },
          captureLite ? styles.orderHeroValueLite : null,
        ]}
        numeric
      >
        {value}
      </Text>
    </View>
  );
}

type TotalRowProps = {
  label: string;
  value: string;
  fontSize: number;
  bold?: boolean;
  negative?: boolean;
};

export function PrintTotalRow({ label, value, fontSize, bold, negative }: TotalRowProps) {
  const lineHeight = useReceiptLineHeight();
  return (
    <View style={styles.totalRow}>
      <Text
        style={[
          styles.totalLabel,
          { fontSize, lineHeight: fontSize * lineHeight },
          bold ? styles.bold : null,
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.totalValue,
          { fontSize, lineHeight: fontSize * lineHeight },
          bold ? styles.bold : null,
        ]}
        numeric
      >
        {negative ? `-${value}` : value}
      </Text>
    </View>
  );
}

type GrandTotalProps = {
  label: string;
  value: string;
  fontSize: number;
};

export function PrintGrandTotalBox({ label, value, fontSize }: GrandTotalProps) {
  const captureLite = useReceiptCaptureLite();
  return (
    <View style={[styles.grandTotalBox, captureLite ? styles.grandTotalBoxLite : null]}>
      <PrintTotalRow label={label} value={value} fontSize={fontSize} bold />
    </View>
  );
}

export function PrintSectionDivider() {
  return <View style={styles.divider} />;
}

type SectionTitleProps = {
  title: string;
  fontSize: number;
};

export function PrintSectionTitle({ title, fontSize }: SectionTitleProps) {
  const lineHeight = useReceiptLineHeight();
  return (
    <Text
      style={[
        styles.sectionTitle,
        { fontSize, lineHeight: fontSize * lineHeight },
      ]}
    >
      {title}
    </Text>
  );
}

type LogoProps = {
  uri: string | null;
  maxWidth?: number;
  maxHeight?: number;
  onLoad?: () => void;
  onError?: () => void;
};

export function PrintLogo({ uri, maxWidth = 100, maxHeight = 48, onLoad, onError }: LogoProps) {
  if (!uri) return null;
  return (
    <View style={styles.logoWrap}>
      <Image
        source={{ uri }}
        style={{ width: maxWidth, height: maxHeight }}
        resizeMode="contain"
        onLoad={onLoad}
        onError={onError}
      />
    </View>
  );
}

type DocumentTitleProps = {
  title: string;
  fontSize: number;
};

export function PrintDocumentTitle({ title, fontSize }: DocumentTitleProps) {
  const lineHeight = useReceiptLineHeight();
  const captureLite = useReceiptCaptureLite();
  return (
    <View style={[styles.documentTitle, captureLite ? styles.documentTitleLite : null]}>
      <Text
        style={[
          styles.documentTitleText,
          { fontSize, lineHeight: fontSize * lineHeight },
        ]}
      >
        {title}
      </Text>
    </View>
  );
}

type ReprintBannerProps = {
  text: string;
  fontSize: number;
};

export function PrintReprintBanner({ text, fontSize }: ReprintBannerProps) {
  const lineHeight = useReceiptLineHeight();
  const captureLite = useReceiptCaptureLite();
  return (
    <View style={[styles.reprintBanner, captureLite ? styles.reprintBannerLite : null]}>
      <Text
        style={[
          styles.reprintText,
          { fontSize, lineHeight: fontSize * lineHeight },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 4,
  },
  metaLabel: {
    color: designColors.black,
    fontWeight: '500',
  },
  metaValue: {
    color: designColors.black,
    fontWeight: '700',
    maxWidth: '68%',
    ...textLtr,
  },
  orderHero: {
    borderWidth: 2.5,
    borderColor: designColors.black,
    borderRadius: 6,
    backgroundColor: designColors.white,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  orderHeroLite: {
    borderRadius: 0,
    backgroundColor: designColors.white,
  },
  orderHeroLabel: {
    color: designColors.black,
    fontWeight: '700',
    marginBottom: 2,
  },
  orderHeroValue: {
    color: designColors.black,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  orderHeroValueLite: {
    letterSpacing: 0.5,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 4,
  },
  totalLabel: {
    color: designColors.black,
    fontWeight: '700',
    flex: 1,
  },
  totalValue: {
    color: designColors.black,
    fontWeight: '700',
    ...textLtr,
  },
  bold: {
    fontWeight: '900',
  },
  grandTotalBox: {
    borderTopWidth: 2.5,
    borderBottomWidth: 2.5,
    borderColor: designColors.black,
    paddingVertical: 8,
    paddingHorizontal: 2,
    marginTop: 6,
    marginBottom: 6,
  },
  grandTotalBoxLite: {
    borderRadius: 0,
  },
  divider: {
    height: 2,
    backgroundColor: designColors.black,
    marginVertical: 8,
  },
  sectionTitle: {
    color: designColors.black,
    fontWeight: '800',
    marginBottom: 4,
    textAlign: 'center',
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 6,
  },
  documentTitle: {
    alignSelf: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  documentTitleLite: {
    borderRadius: 0,
  },
  documentTitleText: {
    color: designColors.black,
    fontWeight: '800',
  },
  reprintBanner: {
    borderWidth: 2,
    borderColor: designColors.black,
    paddingVertical: 5,
    paddingHorizontal: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  reprintBannerLite: {
    borderStyle: 'solid',
  },
  reprintText: {
    color: designColors.black,
    fontWeight: '900',
  },
});
