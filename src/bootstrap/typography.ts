/**
 * Apply MADAR Unified Tajawal Typography across all prose, controls, inputs,
 * financial values, and numeric metrics.
 * Direction defaults follow APP_IS_RTL (ar → rtl, en/fr → ltr).
 */
import { Platform, Text, TextInput, type TextStyle } from 'react-native';
import { APP_IS_RTL } from '@/bootstrap/rtl';
import { textAlignStart } from '@/constants/layout';
import { fonts, resolveTajawalFontOnly } from '@/constants/fonts';
import { typography } from '@/constants/typography';

let directionDefaultsApplied = false;
let fontsApplied = false;

const WEB_FONT_FAMILY =
  "'Tajawal', Tajawal_500Medium, Tajawal_400Regular, Tajawal_700Bold, sans-serif";
const WEB_FONT_ID = 'madar-signature-typography-global';

type WithDefaultProps = { defaultProps?: { style?: TextStyle } };
const T = Text as typeof Text & WithDefaultProps;
const I = TextInput as typeof TextInput & WithDefaultProps;

function defaultDirectionTextStyle(): TextStyle {
  return {
    writingDirection: APP_IS_RTL ? 'rtl' : 'ltr',
    textAlign: textAlignStart.textAlign,
  };
}

function applyWebTypography() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;

  document.documentElement.style.fontFamily = WEB_FONT_FAMILY;
  document.body.style.fontFamily = WEB_FONT_FAMILY;
  const root = document.getElementById('root');
  if (root) root.style.fontFamily = WEB_FONT_FAMILY;

  let style = document.getElementById(WEB_FONT_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = WEB_FONT_ID;
    document.head.appendChild(style);
  }
  style.textContent = `
    html, body, #root {
      font-family: ${WEB_FONT_FAMILY};
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    input, textarea, select, button {
      font-family: ${WEB_FONT_FAMILY};
    }
    input:focus-visible, textarea:focus-visible, select:focus-visible, [role="button"]:focus-visible, button:focus-visible {
      outline: 2px solid var(--madar-focus-ring, rgba(22, 119, 237, 0.7));
      outline-offset: 2px;
    }
    [data-numeric="true"] {
      direction: ltr;
      unicode-bidi: isolate;
      font-variant-numeric: tabular-nums lining-nums;
    }
  `;
}

export function applyEarlyRtlDefaults() {
  applyWebTypography();
  if (directionDefaultsApplied) return;
  directionDefaultsApplied = true;

  const dirStyle = defaultDirectionTextStyle();
  T.defaultProps = { ...(T.defaultProps ?? {}), style: dirStyle };
  I.defaultProps = { ...(I.defaultProps ?? {}), style: { ...dirStyle, fontSize: typography.body } };
}

export function applyGlobalTypography() {
  applyEarlyRtlDefaults();
  applyWebTypography();
  if (fontsApplied) return;
  fontsApplied = true;

  const defaultText: TextStyle = {
    ...resolveTajawalFontOnly(defaultDirectionTextStyle()),
  };
  const defaultInput: TextStyle = {
    ...resolveTajawalFontOnly({ fontSize: typography.body, ...defaultDirectionTextStyle() }, fonts.medium),
  };

  T.defaultProps = { ...(T.defaultProps ?? {}), style: defaultText };
  I.defaultProps = { ...(I.defaultProps ?? {}), style: defaultInput };
}
