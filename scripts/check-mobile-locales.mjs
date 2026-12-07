import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const componentPath = path.join(root, 'src/components/shifts/CloseShiftSheet.tsx');
const sourceText = fs.readFileSync(componentPath, 'utf8');
const source = ts.createSourceFile(componentPath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const keys = new Set();

function visit(node) {
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't') {
    const first = node.arguments[0];
    if (first && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first))) keys.add(first.text);
  }
  ts.forEachChild(node, visit);
}

visit(source);
if (keys.size === 0) throw new Error('No literal translation keys found in CloseShiftSheet.tsx');

const missing = [];
for (const locale of ['en', 'ar', 'fr']) {
  const localePath = path.join(root, 'src/i18n/locales', `${locale}.json`);
  const values = JSON.parse(fs.readFileSync(localePath, 'utf8'));
  for (const key of keys) {
    if (typeof values[key] !== 'string' || values[key].trim() === '') missing.push(`${locale}: ${key}`);
  }
}

if (missing.length) {
  throw new Error(`Missing Mobile translations:\n${missing.join('\n')}`);
}

console.log(`Mobile shift-close translation coverage passed for ${keys.size} literal key(s) in en/ar/fr.`);
