import React from 'react';
import { Platform, StyleSheet, Text as RNText, TextProps, TextStyle } from 'react-native';
import { appWritingDirection, textAlignEnd, textAlignStart, textCenter, textLtr } from '@/constants/layout';
import { resolveTajawalFontFromFlat } from '@/constants/fonts';
import { useTu } from '@/i18n/useTu';

type TextAlignProp = 'start' | 'end' | 'center';

type AppTextProps = TextProps & {
  numeric?: boolean;
  align?: TextAlignProp;
  /** When true (default), translate string children via locale dictionary. */
  translate?: boolean;
};

const DIR_RTL: TextStyle = { writingDirection: 'rtl' };
const DIR_LTR: TextStyle = { writingDirection: 'ltr' };
const DIR_AUTO: TextStyle = { writingDirection: 'auto' };

function directionStyle(dir: TextStyle['writingDirection']): TextStyle {
  if (dir === 'ltr') return DIR_LTR;
  if (dir === 'rtl') return DIR_RTL;
  return DIR_AUTO;
}

function alignmentForProp(align: TextAlignProp): TextStyle {
  switch (align) {
    case 'center':
      return textCenter;
    case 'end':
      return textAlignEnd;
    default:
      return textAlignStart;
  }
}

function translateNode(
  node: React.ReactNode,
  tx: (s: string) => string,
  enabled: boolean,
): React.ReactNode {
  if (!enabled || node == null || typeof node === 'boolean') return node;
  if (typeof node === 'string') return tx(node);
  if (typeof node === 'number') return node;
  if (Array.isArray(node)) {
    return node.map((child, index) => (
      <React.Fragment key={index}>{translateNode(child, tx, enabled)}</React.Fragment>
    ));
  }
  return node;
}

function renderResolvedText(
  props: Omit<AppTextProps, 'translate' | 'children'>,
  content: React.ReactNode,
) {
  const { style, numeric, align, ...rest } = props;
  // PERF-005: Single StyleSheet.flatten pass + reused static direction objects.
  const flat = style != null ? (StyleSheet.flatten(style) as TextStyle | undefined) : undefined;
  const fontStyle = resolveTajawalFontFromFlat(flat);

  const writingDirection =
    flat?.writingDirection ?? (numeric ? 'ltr' : appWritingDirection);

  let trailingStyle: TextStyle | undefined;
  if (align != null) {
    trailingStyle = alignmentForProp(align);
  } else if (numeric) {
    trailingStyle = flat?.textAlign == null ? textLtr : undefined;
  } else if (
    flat?.textAlign !== 'center' &&
    flat?.textAlign !== 'left' &&
    flat?.textAlign !== 'right'
  ) {
    trailingStyle = textAlignStart;
  }

  const webNumericAttrs =
    Platform.OS === 'web' && numeric
      ? ({ dataSet: { numeric: 'true' } } as TextProps)
      : undefined;

  return (
    <RNText
      {...rest}
      {...webNumericAttrs}
      style={
        trailingStyle
          ? [fontStyle, directionStyle(writingDirection), trailingStyle]
          : [fontStyle, directionStyle(writingDirection)]
      }
    >
      {content}
    </RNText>
  );
}

function TranslatedAppText({ children, ...props }: AppTextProps) {
  const tx = useTu();
  const content = translateNode(children, tx, true);
  return renderResolvedText(props, content);
}

/**
 * PERF-005: Fast-path AppText skips useTu()/useTranslation() subscription completely
 * whenever translate={false}, numeric={true}, or children is a number/null.
 */
export function AppText({ translate = true, numeric, children, ...props }: AppTextProps) {
  if (!translate || numeric || children == null || typeof children === 'number' || typeof children === 'boolean') {
    return renderResolvedText({ ...props, numeric }, children);
  }
  return (
    <TranslatedAppText {...props} numeric={numeric}>
      {children}
    </TranslatedAppText>
  );
}

export const Text = AppText;

export { fonts as appFonts } from '@/constants/fonts';
