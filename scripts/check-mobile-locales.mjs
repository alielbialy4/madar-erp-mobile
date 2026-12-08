import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sourcePaths = [
  'src/components/shifts/CloseShiftSheet.tsx',
  'src/screens/settings/PrinterProfileFormScreen.tsx',
  'src/screens/settings/PrinterProfilesScreen.tsx',
  'src/screens/settings/PrintQueueScreen.tsx',
].map((relative) => path.join(root, relative));
const keys = new Set();

function visit(node) {
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') {
    const first = node.arguments[0];
    if (first && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first))) keys.add(first.text);
  }
  ts.forEachChild(node, visit);
}

const missing = [];
for (const componentPath of sourcePaths) {
  const sourceText = fs.readFileSync(componentPath, 'utf8');
  const kind = componentPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(componentPath, sourceText, ts.ScriptTarget.Latest, true, kind);
  visit(source);
}
if (keys.size === 0) throw new Error('No literal translation keys found in checked Mobile screens');

const localeData = new Map();
for (const locale of ['en', 'ar', 'fr']) {
  const localePath = path.join(root, 'src/i18n/locales', `${locale}.json`);
  const values = JSON.parse(fs.readFileSync(localePath, 'utf8'));
  localeData.set(locale, values);
  for (const key of keys) {
    if (typeof values[key] !== 'string' || values[key].trim() === '') missing.push(`${locale}: ${key}`);
  }
}

const printerNamespaces = ['printerSetup.', 'printerManagement.', 'printQueue.', 'printerTroubleshooting.'];
const basePrinterKeys = Object.keys(localeData.get('en')).filter((key) => printerNamespaces.some((prefix) => key.startsWith(prefix))).sort();
for (const locale of ['ar', 'fr']) {
  const values = localeData.get(locale);
  const localePrinterKeys = Object.keys(values).filter((key) => printerNamespaces.some((prefix) => key.startsWith(prefix))).sort();
  for (const key of basePrinterKeys) {
    if (!localePrinterKeys.includes(key)) missing.push(`${locale}: missing printer key ${key}`);
  }
  for (const key of localePrinterKeys) {
    if (!basePrinterKeys.includes(key)) missing.push(`${locale}: extra printer key ${key}`);
  }
}

if (missing.length) {
  throw new Error(`Missing Mobile translations:\n${missing.join('\n')}`);
}

console.log(`Mobile checked-screen translation coverage passed for ${keys.size} literal key(s) and ${basePrinterKeys.length} complete printer namespace key(s) in en/ar/fr.`);
