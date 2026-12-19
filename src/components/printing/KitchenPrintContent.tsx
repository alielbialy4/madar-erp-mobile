import { designColors } from '@/constants/colors';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { PrintText as Text } from '@/components/printing/PrintText';
import { PrintOrderHero, PrintReprintBanner } from '@/components/printing/PrintThermalPrimitives';
import { dotsForPaper } from '@/services/printing/escposRaster';
import { scaleKitchenCssPx, clampPrintFontSize } from '@/services/printing/printTypography';
import { receiptRasterFontBoost } from '@/constants/receiptPrintTokens';
import type { KitchenTicketPayload, PaperWidth } from '@/types/printing';
import { kitchenPrintLabels } from '@/constants/printLabels';
import { thermalPaddingPx } from '@/constants/printThermalLayout';
import { appContentDirection, appTextAlignStart } from '@/constants/layout';
import {
  resolveKitchenItemModifierLines,
  resolveKitchenOrderRef,
  resolveKitchenOrderType,
  resolveKitchenPurposeBanner,
} from './kitchenTicketFormat';

type Props = {
  payload: KitchenTicketPayload;
  paperWidth: PaperWidth;
  fontSizePx?: number;
};

export function KitchenPrintContent({ payload, paperWidth, fontSizePx }: Props) {
  const width = dotsForPaper(paperWidth);
  const padding = thermalPaddingPx(paperWidth);
  const baseFs = clampPrintFontSize(fontSizePx, 'kitchen');
  const boost = receiptRasterFontBoost(paperWidth);
  const scaled = (base: number) => Math.round(scaleKitchenCssPx(base, baseFs) * boost * 10) / 10;

  const fsOrderHero = scaled(26);
  const fsHeroLabel = scaled(11.5);
  const fsStation = scaled(16);
  const fsItem = scaled(16.5);
  const fsMod = scaled(13);
  const fsMeta = scaled(12);
  const fsFooter = scaled(10.5);

  const stationTitle =
    payload.ticket_type === 'bar' ? kitchenPrintLabels.bar : kitchenPrintLabels.kitchen;
  const purposeBanner = resolveKitchenPurposeBanner(payload);
  const orderRef = resolveKitchenOrderRef(payload);
  const orderTypeLabel = resolveKitchenOrderType(payload);
  const invoice = payload.invoice_number?.trim() ?? '';
  const tableName = payload.table_name?.trim() ?? '';

  return (
    <View style={[styles.root, { width, padding }]}>
      {purposeBanner ? (
        <PrintReprintBanner text={`*** ${purposeBanner} ***`} fontSize={fsStation} />
      ) : null}

      {orderRef ? (
        <PrintOrderHero
          label={kitchenPrintLabels.orderNumber}
          value={`#${orderRef}`}
          labelFontSize={fsHeroLabel}
          valueFontSize={fsOrderHero}
        />
      ) : null}

      <View style={styles.stationRow}>
        <View style={styles.stationPill}>
          <Text style={[styles.stationText, { fontSize: fsStation, lineHeight: fsStation * 1.25 }]}>
            {stationTitle}
          </Text>
        </View>
        <Text style={[styles.orderTypeText, { fontSize: fsStation, lineHeight: fsStation * 1.25 }]}>
          {orderTypeLabel}
        </Text>
      </View>

      {tableName ? (
        <View style={styles.tableHighlight}>
          <Text style={[styles.tableText, { fontSize: fsItem, lineHeight: fsItem * 1.25 }]}>
            {kitchenPrintLabels.table}: {tableName}
          </Text>
        </View>
      ) : null}

      <View style={styles.metaBlock}>
        {payload.store_name ? (
          <Text style={[styles.metaBold, { fontSize: fsMeta, lineHeight: fsMeta * 1.3 }]}>
            {payload.store_name}
          </Text>
        ) : null}
        {payload.route_label ? (
          <Text style={[styles.meta, { fontSize: fsMeta, lineHeight: fsMeta * 1.3 }]}>
            {kitchenPrintLabels.route}: {payload.route_label}
          </Text>
        ) : null}
        {payload.date ? (
          <Text style={[styles.meta, { fontSize: fsMeta, lineHeight: fsMeta * 1.3 }]}>
            {payload.date}
          </Text>
        ) : null}
        {payload.cashier_name ? (
          <Text style={[styles.meta, { fontSize: fsMeta, lineHeight: fsMeta * 1.3 }]}>
            {kitchenPrintLabels.cashier}: {payload.cashier_name}
          </Text>
        ) : null}
        {invoice ? (
          <Text style={[styles.meta, { fontSize: fsMeta, lineHeight: fsMeta * 1.3 }]} numeric>
            {kitchenPrintLabels.invoiceNumber}: {invoice}
          </Text>
        ) : null}
      </View>

      {payload.kitchen_notes?.trim() ? (
        <View style={styles.kitchenNotesBox}>
          <Text style={[styles.kitchenNotes, { fontSize: fsMod, lineHeight: fsMod * 1.3 }]}>
            {kitchenPrintLabels.kitchenNotes}: {payload.kitchen_notes.trim()}
          </Text>
        </View>
      ) : null}

      <View style={styles.heavyDivider} />

      {payload.items.map((item, idx) => {
        const modifiers = resolveKitchenItemModifierLines(item);
        return (
          <View
            key={`${item.name}-${idx}`}
            style={[
              styles.itemBlock,
              idx < payload.items.length - 1 ? styles.itemBlockBorder : null,
            ]}
          >
            <View style={styles.itemHeaderRow}>
              <Text style={[styles.itemQty, { fontSize: fsItem, lineHeight: fsItem * 1.25 }]} numeric>
                {item.quantity} ×
              </Text>
              <Text style={[styles.itemName, { fontSize: fsItem, lineHeight: fsItem * 1.25 }]}>
                {item.name}
              </Text>
            </View>

            {item.category_name ? (
              <Text style={[styles.itemCategory, { fontSize: fsFooter, lineHeight: fsFooter * 1.25 }]}>
                {item.category_name}
              </Text>
            ) : null}

            {modifiers.map((mod, mIdx) => (
              <Text
                key={`${idx}-m-${mIdx}`}
                style={[styles.itemMod, { fontSize: fsMod, lineHeight: fsMod * 1.28 }]}
              >
                + {mod}
              </Text>
            ))}

            {item.notes?.trim() ? (
              <View style={styles.itemNoteBox}>
                <Text style={[styles.itemNoteText, { fontSize: fsMod, lineHeight: fsMod * 1.28 }]}>
                  {kitchenPrintLabels.itemNote}: {item.notes.trim()}
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}

      <View style={styles.footerBlock}>
        {payload.system_ref ? (
          <Text style={[styles.footerText, { fontSize: fsFooter, lineHeight: fsFooter * 1.3 }]}>
            {kitchenPrintLabels.systemRef}: #{payload.system_ref}
          </Text>
        ) : null}
        <Text style={[styles.footerText, { fontSize: fsFooter, lineHeight: fsFooter * 1.3 }]}>
          {kitchenPrintLabels.developerFooter}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: designColors.white,
    ...appContentDirection,
  },
  stationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  stationPill: {
    borderWidth: 2,
    borderColor: designColors.black,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  stationText: {
    color: designColors.black,
    fontWeight: '900',
  },
  orderTypeText: {
    color: designColors.black,
    fontWeight: '900',
  },
  tableHighlight: {
    borderTopWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: designColors.black,
    paddingVertical: 5,
    marginBottom: 8,
    alignItems: 'center',
  },
  tableText: {
    color: designColors.black,
    fontWeight: '900',
    textAlign: 'center',
  },
  metaBlock: {
    marginBottom: 6,
    gap: 2,
  },
  metaBold: {
    color: designColors.black,
    fontWeight: '800',
    textAlign: appTextAlignStart,
  },
  meta: {
    color: designColors.black,
    fontWeight: '700',
    textAlign: appTextAlignStart,
  },
  kitchenNotesBox: {
    borderWidth: 2,
    borderColor: designColors.black,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginVertical: 6,
  },
  kitchenNotes: {
    color: designColors.black,
    fontWeight: '800',
    textAlign: appTextAlignStart,
  },
  heavyDivider: {
    height: 3,
    backgroundColor: designColors.black,
    marginVertical: 8,
  },
  itemBlock: {
    paddingVertical: 8,
  },
  itemBlockBorder: {
    borderBottomWidth: 1.5,
    borderBottomColor: designColors.black,
  },
  itemHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemQty: {
    color: designColors.black,
    fontWeight: '900',
  },
  itemName: {
    color: designColors.black,
    fontWeight: '900',
    flex: 1,
    textAlign: appTextAlignStart,
  },
  itemCategory: {
    color: designColors.black,
    fontWeight: '500',
    paddingStart: 14,
    marginTop: 2,
    textAlign: appTextAlignStart,
  },
  itemMod: {
    color: designColors.black,
    fontWeight: '700',
    paddingStart: 14,
    marginTop: 3,
    textAlign: appTextAlignStart,
  },
  itemNoteBox: {
    marginTop: 5,
    marginStart: 14,
    borderStartWidth: 3,
    borderStartColor: designColors.black,
    paddingStart: 8,
    paddingVertical: 2,
  },
  itemNoteText: {
    color: designColors.black,
    fontWeight: '800',
    textAlign: appTextAlignStart,
  },
  footerBlock: {
    marginTop: 10,
    paddingTop: 8,
    paddingBottom: 14,
    borderTopWidth: 2,
    borderTopColor: designColors.black,
    alignItems: 'center',
    gap: 3,
  },
  footerText: {
    color: designColors.black,
    fontWeight: '700',
    textAlign: 'center',
  },
});
