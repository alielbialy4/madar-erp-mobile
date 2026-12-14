#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(import.meta.url);
const ts = require('typescript');
const manifestPath = path.join(root, 'tools/parity/output/MADAR-MOBILE-PRINTER-CONFIGURATION-MATRIX.json');
const typePath = path.join(root, 'src/types/printing.ts');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const program = ts.createProgram([typePath], {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  strict: true,
  skipLibCheck: true,
  noEmit: true,
});
const checker = program.getTypeChecker();
const typeFile = program.getSourceFile(typePath);
const failures = [];

function findDeclaration(name) {
  return typeFile?.statements.find((statement) =>
    (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) && statement.name.text === name,
  ) ?? null;
}

function literalMetadata(type) {
  const members = type.isUnion() ? type.types : [type];
  const allowedValues = members
    .filter((member) => (member.flags & ts.TypeFlags.StringLiteral) || (member.flags & ts.TypeFlags.NumberLiteral))
    .map((member) => member.value);
  return {
    nullable: members.some((member) => (member.flags & ts.TypeFlags.Null) !== 0),
    undefinedPossible: members.some((member) => (member.flags & ts.TypeFlags.Undefined) !== 0),
    allowedValues: allowedValues.length ? allowedValues : null,
  };
}

function extractFields(typeName) {
  const declaration = findDeclaration(typeName);
  if (!declaration) return [];
  const fields = [];
  const seen = new Set();
  const flatten = (type, prefix = '', depth = 0) => {
    if (depth > 2) return;
    for (const symbol of checker.getPropertiesOfType(type)) {
      const name = symbol.getName();
      if (name.startsWith('__')) continue;
      const keyPath = prefix ? `${prefix}.${name}` : name;
      if (seen.has(keyPath)) continue;
      seen.add(keyPath);
      const at = symbol.valueDeclaration ?? symbol.declarations?.[0] ?? declaration;
      const propertyType = checker.getTypeOfSymbolAtLocation(symbol, at);
      const metadata = literalMetadata(propertyType);
      const optional = (symbol.flags & ts.SymbolFlags.Optional) !== 0;
      fields.push({
        keyPath,
        type: checker.typeToString(propertyType, at, ts.TypeFormatFlags.NoTruncation),
        required: !optional,
        optional,
        nullable: metadata.nullable,
        undefinedPossible: metadata.undefinedPossible || optional,
        allowedValues: metadata.allowedValues,
      });
      const structural = propertyType.isUnion()
        ? propertyType.types.find((member) => (member.flags & ts.TypeFlags.Object) !== 0)
        : propertyType;
      if (structural && (structural.flags & ts.TypeFlags.Object) !== 0 && !checker.isArrayType(structural) && !checker.isTupleType(structural)) {
        const nested = checker.getPropertiesOfType(structural);
        if (nested.length && depth < 2) flatten(structural, keyPath, depth + 1);
      }
    }
  };
  flatten(checker.getTypeAtLocation(declaration.name));
  return fields;
}

for (const [typeName, manifestSection] of [
  ['PrinterProfile', manifest.mobilePrinterProfile],
  ['PrintJobRecord', manifest.mobilePrintJob],
]) {
  const actual = extractFields(typeName);
  const expected = manifestSection?.fields ?? [];
  const actualByPath = new Map(actual.map((field) => [field.keyPath, field]));
  const expectedByPath = new Map(expected.map((field) => [field.keyPath, field]));
  for (const key of actualByPath.keys()) if (!expectedByPath.has(key)) failures.push(`${typeName}: manifest missing ${key}`);
  for (const key of expectedByPath.keys()) if (!actualByPath.has(key)) failures.push(`${typeName}: manifest has stale field ${key}`);
  for (const [key, field] of actualByPath) {
    const recorded = expectedByPath.get(key);
    if (!recorded) continue;
    for (const property of ['type', 'required', 'optional', 'nullable', 'undefinedPossible', 'allowedValues']) {
      if (JSON.stringify(field[property]) !== JSON.stringify(recorded[property])) {
        failures.push(`${typeName}.${key}: ${property} differs (manifest ${JSON.stringify(recorded[property])}; source ${JSON.stringify(field[property])})`);
      }
    }
  }
}

if (failures.length) {
  console.error('Printer mobile field inventory is stale:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Printer mobile field inventory is current (${manifest.mobilePrinterProfile.fields.length} profile fields; ${manifest.mobilePrintJob.fields.length} print-job fields).`);
