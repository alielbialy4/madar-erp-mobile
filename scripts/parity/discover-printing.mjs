#!/usr/bin/env node

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const mobileRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const outputFile = path.join(mobileRoot, 'tools/parity/output/MADAR-MOBILE-PRINTER-CONFIGURATION-MATRIX.json');
const backendRoot = path.resolve(process.env.MADAR_BACKEND_DIR || '/Volumes/UGREEN/ERP/madar-back');
const webRoot = path.resolve(process.env.MADAR_WEB_DIR || '/Volumes/UGREEN/ERP/front');
const require = createRequire(import.meta.url);
const ts = require('typescript');
const args = process.argv.slice(2);
const write = args.includes('--write');
const check = args.includes('--check');
if (write === check) {
  console.error('Choose exactly one of --write or --check.');
  process.exit(2);
}

function git(root, ...args) {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim(); }
  catch { return null; }
}

function sha(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sourceLocation(file, node) {
  const { line } = file.source.getLineAndCharacterOfPosition(node.getStart(file.source));
  return `${file.rel}:${line + 1}`;
}

function listFiles(root, prefixes, extensions = ['.ts', '.tsx', '.js', '.jsx']) {
  const files = [];
  const skipped = new Set(['node_modules', '.git', 'build', 'dist', 'coverage', 'Pods']);
  const visit = (dir) => {
    let children;
    try { children = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const child of children) {
      if (child.isDirectory() && skipped.has(child.name)) continue;
      const fullPath = path.join(dir, child.name);
      if (child.isDirectory()) visit(fullPath);
      else if (extensions.includes(path.extname(child.name))) files.push(fullPath);
    }
  };
  for (const prefix of prefixes) visit(path.join(root, prefix));
  return [...new Set(files)].sort();
}

function parseFile(root, filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const ext = path.extname(filePath);
  const kind = ext === '.tsx' ? ts.ScriptKind.TSX : ext === '.jsx' ? ts.ScriptKind.JSX : ext === '.js' ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  return {
    fullPath: filePath,
    rel: path.relative(root, filePath).split(path.sep).join('/'),
    text,
    source: ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, kind),
  };
}

const mobileFiles = listFiles(mobileRoot, ['src', 'modules']).map((file) => parseFile(mobileRoot, file));
const webFiles = listFiles(webRoot, ['src']).map((file) => parseFile(webRoot, file));
const mobileByRel = new Map(mobileFiles.map((file) => [file.rel, file]));
const webByRel = new Map(webFiles.map((file) => [file.rel, file]));

function makeProgram(root, roots) {
  return ts.createProgram(roots, {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    allowJs: true,
    baseUrl: root,
  });
}

const mobileTypePath = path.join(mobileRoot, 'src/types/printing.ts');
const mobileFormPath = path.join(mobileRoot, 'src/screens/settings/PrinterProfileFormScreen.tsx');
const mobileProfilePath = path.join(mobileRoot, 'src/services/printing/printerProfiles.ts');
const mobileOptionsPath = path.join(mobileRoot, 'src/constants/printerFormOptions.ts');
const webApiPath = path.join(webRoot, 'src/api/kitchenPrinters.ts');
const webSettingsTypePath = path.join(webRoot, 'src/pages/Branches/settings/branchSettingsForm.types.ts');
const webSettingsFormPath = path.join(webRoot, 'src/pages/Branches/settings/BranchPrintSettingsTab.tsx');
const webKitchenFormPath = path.join(webRoot, 'src/pages/Branches/BranchKitchenPrintersSection.tsx');
const mobileProgram = makeProgram(mobileRoot, [mobileTypePath]);
const mobileChecker = mobileProgram.getTypeChecker();
const webProgram = makeProgram(webRoot, [webApiPath, webSettingsTypePath]);
const webChecker = webProgram.getTypeChecker();

function findTypeAlias(program, name) {
  for (const source of program.getSourceFiles()) {
    const declaration = source.statements.find((statement) => ts.isTypeAliasDeclaration(statement) && statement.name.text === name)
      ?? source.statements.find((statement) => ts.isInterfaceDeclaration(statement) && statement.name.text === name);
    if (declaration) return declaration;
  }
  return null;
}

function getUnionMetadata(type) {
  const members = type.isUnion() ? type.types : [type];
  const allowed = members
    .filter((member) => (member.flags & ts.TypeFlags.StringLiteral) || (member.flags & ts.TypeFlags.NumberLiteral))
    .map((member) => member.value);
  return {
    nullable: members.some((member) => (member.flags & ts.TypeFlags.Null) !== 0),
    undefinedPossible: members.some((member) => (member.flags & ts.TypeFlags.Undefined) !== 0),
    allowedValues: allowed.length ? allowed : null,
  };
}

function extractTypeFields(program, checker, typeName, sourceRoot) {
  const declaration = findTypeAlias(program, typeName);
  if (!declaration) return { declaration: null, fields: [] };
  const rootType = checker.getTypeAtLocation(declaration.name);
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
      const metadata = getUnionMetadata(propertyType);
      const isOptional = (symbol.flags & ts.SymbolFlags.Optional) !== 0;
      const location = `${path.relative(sourceRoot, at.getSourceFile().fileName).split(path.sep).join('/')}:${at.getSourceFile().getLineAndCharacterOfPosition(at.getStart()).line + 1}`;
      fields.push({
        keyPath,
        type: checker.typeToString(propertyType, at, ts.TypeFormatFlags.NoTruncation),
        required: !isOptional,
        optional: isOptional,
        nullable: metadata.nullable,
        undefinedPossible: metadata.undefinedPossible || isOptional,
        allowedValues: metadata.allowedValues,
        source: location,
      });
      const structural = propertyType.isUnion() ? propertyType.types.find((member) => (member.flags & ts.TypeFlags.Object) !== 0) : propertyType;
      if (structural && (structural.flags & ts.TypeFlags.Object) !== 0 && !checker.isArrayType(structural) && !checker.isTupleType(structural)) {
        const nested = checker.getPropertiesOfType(structural);
        if (nested.length && depth < 2) flatten(structural, keyPath, depth + 1);
      }
    }
  };
  flatten(rootType);
  return { declaration, fields };
}

function propertyName(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return node.text;
  if (ts.isComputedPropertyName(node) && ts.isStringLiteralLike(node.expression)) return node.expression.text;
  return null;
}

function objectProperties(node) {
  if (!node || !ts.isObjectLiteralExpression(node)) return [];
  return node.properties.flatMap((property) => {
    if (!ts.isPropertyAssignment(property) && !ts.isMethodDeclaration(property)) return [];
    const name = propertyName(property.name);
    if (!name) return [];
    return [{ key: name, expression: property.initializer?.getText(property.getSourceFile()).replace(/\s+/g, ' ').trim() ?? null, line: property.getSourceFile().getLineAndCharacterOfPosition(property.getStart()).line + 1 }];
  });
}

function findVariableObject(file, name) {
  let found = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name && node.initializer && ts.isObjectLiteralExpression(node.initializer)) found = node.initializer;
    ts.forEachChild(node, visit);
  };
  if (file) visit(file.source);
  return found;
}

function findFunctionInitializer(file, name) {
  let found = null;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name) found = node.initializer;
    ts.forEachChild(node, visit);
  };
  if (file) visit(file.source);
  return found;
}

function readUseStateDefaults(file) {
  const values = new Map();
  if (!file) return values;
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name) && node.initializer && ts.isCallExpression(node.initializer)) {
      const first = node.name.elements[0];
      if (first && ts.isBindingElement(first) && ts.isIdentifier(first.name) && node.initializer.arguments[0]) {
        values.set(first.name.text, node.initializer.arguments[0].getText(file.source).replace(/\s+/g, ' ').trim());
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file.source);
  return values;
}

const formFile = mobileByRel.get('src/screens/settings/PrinterProfileFormScreen.tsx');
const profileFile = mobileByRel.get('src/services/printing/printerProfiles.ts');
const optionsFile = mobileByRel.get('src/constants/printerFormOptions.ts');
const formStates = readUseStateDefaults(formFile);
const formStateMap = {
  id: 'draftId', name: 'name', role: 'role', connection_type: 'connectionType', paper_width: 'paperWidth', branch_id: 'branchId',
  ip: 'ip', port: 'port', bluetoothAddress: 'bluetoothAddress', airprintName: null, mode: 'mode', encoding: 'encoding',
  code_page_preset: 'codePagePreset', code_page_table: ['cp864Table', 'cp720Table', 'w1256Table'],
  'code_page_table.cp864': 'cp864Table', 'code_page_table.cp720': 'cp720Table', 'code_page_table.windows1256': 'w1256Table',
  characters_per_line: 'charsPerLine', cut_paper: 'cutPaper', enabled: 'enabled', owner: null, test_evidence: null,
};
const hiddenOrSystemManaged = new Set(['id', 'branch_id', 'owner', 'test_evidence', 'airprintName']);
const advancedFields = new Set(['mode', 'encoding', 'code_page_preset', 'code_page_table', 'characters_per_line', 'cut_paper']);

function buildProfileAnalysis(file) {
  let spreadOriginal = false;
  const writes = new Map();
  const conditions = [];
  const addWrite = (key, node, branchConditions, valueExpression = null) => {
    if (!writes.has(key)) writes.set(key, []);
    writes.get(key).push({
      source: sourceLocation(file, node),
      expression: valueExpression ?? node.getText(file.source).replace(/\s+/g, ' ').trim(),
      conditions: branchConditions,
    });
  };
  const visit = (node, branchConditions = []) => {
    if (ts.isIfStatement(node)) {
      const condition = node.expression.getText(file.source).replace(/\s+/g, ' ').trim();
      conditions.push({ kind: 'if', condition, source: sourceLocation(file, node) });
      visit(node.thenStatement, [...branchConditions, condition]);
      if (node.elseStatement) visit(node.elseStatement, [...branchConditions, `else(${condition})`]);
      return;
    }
    if (ts.isConditionalExpression(node)) {
      const condition = node.condition.getText(file.source).replace(/\s+/g, ' ').trim();
      conditions.push({ kind: 'ternary', condition, source: sourceLocation(file, node) });
      visit(node.whenTrue, [...branchConditions, condition]);
      visit(node.whenFalse, [...branchConditions, `else(${condition})`]);
      return;
    }
    if (ts.isSpreadAssignment(node) && node.expression.getText(file.source).includes('original')) spreadOriginal = true;
    if (ts.isPropertyAssignment(node)) {
      const key = propertyName(node.name);
      if (key) {
        const expression = node.initializer.getText(file.source).replace(/\s+/g, ' ').trim();
        addWrite(key, node, branchConditions, expression);
      }
    }
    if (ts.isShorthandPropertyAssignment(node)) addWrite(node.name.text, node, branchConditions, node.name.text);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left) && ts.isIdentifier(node.left.expression) && node.left.expression.text === 'payload') {
      addWrite(node.left.name.text, node, branchConditions, node.right.getText(file.source).replace(/\s+/g, ' ').trim());
    }
    ts.forEachChild(node, (child) => visit(child, branchConditions));
  };
  const initializer = findFunctionInitializer(file, 'buildProfile');
  if (initializer) visit(initializer);
  return { spreadOriginal, writes, conditions };
}

function findReferences(files, keyPath) {
  const rootKey = keyPath.split('.')[0];
  const tailKey = keyPath.split('.').at(-1);
  const refs = [];
  for (const file of files) {
    const visit = (node) => {
      if ((ts.isPropertyAccessExpression(node) || ts.isPropertyAssignment(node) || ts.isPropertySignature(node) || ts.isMethodDeclaration(node))
        && node.name?.text === tailKey) refs.push(sourceLocation(file, node));
      if ((ts.isPropertyAssignment(node) || ts.isPropertySignature(node)) && propertyName(node.name) === rootKey && rootKey === tailKey) refs.push(sourceLocation(file, node));
      ts.forEachChild(node, visit);
    };
    visit(file.source);
  }
  return [...new Set(refs)].sort();
}

function detectPrintingReferences(files) {
  return files.flatMap((file) => {
    const triggers = new Set();
    const visit = (node) => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
        const specifier = node.moduleSpecifier.text;
        if (/print|printer|kitchen.?routing/i.test(specifier)) triggers.add(`module:${specifier}`);
      }
      if (ts.isIdentifier(node) && /^(printEngine|PrinterProfile|PrintJobRecord|PrintJobType|PrinterRole|PrinterConnectionType|PaperWidth)$/.test(node.text)) {
        triggers.add(`contract:${node.text}`);
      }
      if ((ts.isCallExpression(node) || ts.isPropertyAccessExpression(node)) && /^(print|printer|kitchenPrint|receiptPrint)/i.test(node.expression?.name?.text ?? node.name?.text ?? '')) {
        triggers.add(`operation:${node.expression?.name?.text ?? node.name?.text}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(file.source);
    return triggers.size ? [{ path: file.rel, triggers: [...triggers].sort() }] : [];
  });
}

function fileEvidence(root, relative) {
  const fullPath = path.join(root, relative);
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) return null;
  return { path: relative, sha256: sha(fs.readFileSync(fullPath)) };
}

function enrichFields(fields, sourceFiles, serviceDefaults, formAnalysis) {
  return fields.map((field) => {
    const rootKey = field.keyPath.split('.')[0];
    const stateBinding = formStateMap[field.keyPath] ?? (field.keyPath.includes('.') ? null : formStateMap[rootKey]);
    const states = Array.isArray(stateBinding) ? stateBinding : stateBinding ? [stateBinding] : [];
    const topLevelWrite = formAnalysis.writes.get(rootKey) ?? [];
    const nestedSuffix = field.keyPath.split('.').at(-1);
    const formWrites = field.keyPath.includes('.')
      ? topLevelWrite.filter((write) => write.expression.includes(nestedSuffix))
      : topLevelWrite;
    const fieldName = field.keyPath.split('.').at(-1);
    const controlKind = hiddenOrSystemManaged.has(field.keyPath) || hiddenOrSystemManaged.has(rootKey)
      ? 'system-managed-or-hidden'
      : advancedFields.has(rootKey)
        ? 'advanced-settings'
        : rootKey === 'port'
          ? 'guided-setup-optional-advanced-detail'
          : 'guided-setup';
    const references = findReferences(sourceFiles, field.keyPath);
    return {
      ...field,
      fieldId: `printer-profile.${field.keyPath}`,
      formState: states,
      formInitialValues: states.map((state) => ({ state, expression: formStates.get(state) ?? null })),
      guidedControlDisposition: controlKind,
      includedInFormBuilder: formWrites.length > 0,
      formBuilderWrites: formWrites,
      originalSpreadOnEdit: Boolean(formAnalysis.spreadOriginal),
      existingRecordPreservedWhenFormOmitsField: Boolean(formAnalysis.spreadOriginal && formWrites.length === 0),
      serviceDefaultExpression: serviceDefaults.get(field.keyPath) ?? serviceDefaults.get(rootKey) ?? null,
      sourceReferences: references.slice(0, 40),
      omittedReferenceCount: Math.max(0, references.length - 40),
      discoveryLimitations: fieldName === 'airprintName'
        ? ['No editable control was found; existing value is carried through the saved-profile merge. Confirm runtime AirPrint selection semantics on iOS.']
        : [],
    };
  });
}

function fieldsForWebType(typeName) {
  const { fields } = extractTypeFields(webProgram, webChecker, typeName, webRoot);
  return fields;
}

function webBranchPrintProperties(file) {
  const keys = new Map();
  if (!file) return [];
  const isPrintingSetting = (key) => /printer|print_|receipt|kitchen_ticket|shift_close/i.test(key);
  const add = (key, node, kind) => {
    if (!isPrintingSetting(key)) return;
    const current = keys.get(key) ?? { key, interactions: [] };
    current.interactions.push({ kind, source: sourceLocation(file, node) });
    keys.set(key, current);
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'settingsForm') add(node.name.text, node, 'read');
    if (ts.isPropertyAssignment(node)) add(propertyName(node.name) ?? '', node, 'write-or-payload');
    ts.forEachChild(node, visit);
  };
  visit(file.source);
  return [...keys.values()].map((entry) => ({ ...entry, interactions: [...new Map(entry.interactions.map((row) => [`${row.kind}:${row.source}`, row])).values()] })).sort((a, b) => a.key.localeCompare(b.key));
}

function readBackendContracts() {
  const extractor = path.join(mobileRoot, 'scripts/parity/extract-printer-contracts.php');
  const output = execFileSync('php', [extractor, backendRoot], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return JSON.parse(output);
}

const profileFields = extractTypeFields(mobileProgram, mobileChecker, 'PrinterProfile', mobileRoot).fields;
const jobFields = extractTypeFields(mobileProgram, mobileChecker, 'PrintJobRecord', mobileRoot).fields;
const serviceDefaults = new Map(objectProperties(findVariableObject(profileFile, 'profile')).map(({ key, expression }) => [key, expression]));
const profileAnalysis = buildProfileAnalysis(formFile);
const mobilePrintingReferences = detectPrintingReferences(mobileFiles);
const webPrintingReferences = detectPrintingReferences(webFiles);
const mobilePrintingReferencePaths = new Set(mobilePrintingReferences.map((row) => row.path));
const printerReferenceFiles = mobileFiles.filter((file) =>
  mobilePrintingReferencePaths.has(file.rel) || file.rel === 'src/types/printing.ts' ||
  file.rel.startsWith('src/services/printing/') || file.rel.startsWith('src/components/printing/'),
);
const printerFields = enrichFields(profileFields, printerReferenceFiles, serviceDefaults, profileAnalysis);
const printJobFields = jobFields.map((field) => ({ ...field, sourceReferences: findReferences(printerReferenceFiles, field.keyPath).slice(0, 40) }));
const connectionFunction = findFunctionInitializer(optionsFile, 'connectionOptionsForPlatform');
let connectionCandidatesExpression = null;
if (connectionFunction) {
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'candidates' && node.initializer) connectionCandidatesExpression = node.initializer.getText(optionsFile.source).replace(/\s+/g, ' ').trim();
    ts.forEachChild(node, visit);
  };
  visit(connectionFunction);
}

const backendContracts = readBackendContracts();
const apiMatrixPath = path.join(mobileRoot, 'tools/parity/output/MADAR-MOBILE-API-CONTRACT-MATRIX.json');
let broadApiMatrix = null;
try { broadApiMatrix = JSON.parse(fs.readFileSync(apiMatrixPath, 'utf8')); } catch { /* broad parity discovery writes this file first */ }
const backendRoutes = (broadApiMatrix?.routes ?? []).filter((route) =>
  ['KitchenPrinterController', 'KitchenRoutingController', 'KitchenPrintJobController', 'KitchenPrintWorkerController'].includes(route.controller),
);

const webApiTypeInventory = ['KitchenPrinterPayload', 'KitchenPrinter', 'UpdateRoutingPayload'].map((name) => ({ type: name, fields: fieldsForWebType(name) }));
const webBranchSettingsFile = webByRel.get('src/pages/Branches/settings/BranchPrintSettingsTab.tsx');
const webBranchKeys = webBranchPrintProperties(webBranchSettingsFile);
const webSettingsTypeFields = fieldsForWebType('SettingsJsonForm').filter((field) => /printer|print_|receipt|kitchen_ticket|shift_close/i.test(field.keyPath));
const nativePrinterFiles = listFiles(mobileRoot, ['modules/madar-thermal-printer/android'], ['.kt', '.java', '.xml', '.gradle']).map((file) => ({
  path: path.relative(mobileRoot, file).split(path.sep).join('/'),
  sha256: sha(fs.readFileSync(file)),
}));
const configurationFiles = [
  'app.json', 'app.config.js', 'package.json', 'package-lock.json', 'eas.json',
  'modules/madar-thermal-printer/expo-module.config.json', 'modules/madar-thermal-printer/package.json',
  'modules/madar-thermal-printer/android/build.gradle',
].map((relative) => fileEvidence(mobileRoot, relative)).filter(Boolean);

const mobileSourceFiles = [...new Set([
  mobileTypePath, mobileFormPath, mobileProfilePath, mobileOptionsPath,
  path.join(mobileRoot, 'src/services/printing/printEngine.ts'),
  path.join(mobileRoot, 'src/services/printing/printQueue.ts'),
  path.join(mobileRoot, 'src/services/printing/branchPrintBinding.ts'),
  path.join(mobileRoot, 'src/services/printing/printerScope.ts'),
  path.join(mobileRoot, 'src/services/offline/kitchenRouting.ts'),
  path.join(mobileRoot, 'src/screens/settings/PrintQueueScreen.tsx'),
  path.join(mobileRoot, 'src/screens/settings/PrinterProfilesScreen.tsx'),
  ...mobilePrintingReferences.map((row) => path.join(mobileRoot, row.path)),
])].filter((file) => fs.existsSync(file)).sort();
const mobileInputPaths = [...new Set([
  ...mobileSourceFiles.map((file) => path.relative(mobileRoot, file).split(path.sep).join('/')),
  ...nativePrinterFiles.map((file) => file.path),
  ...configurationFiles.map((file) => file.path),
])].sort();
const mobileSourceSnapshotSha = git(mobileRoot, 'log', '-1', '--format=%H', 'HEAD', '--', ...mobileInputPaths)
  || git(mobileRoot, 'rev-parse', 'HEAD');
const webSourceFiles = [...new Set([
  webApiPath, webSettingsTypePath, webSettingsFormPath, webKitchenFormPath,
  path.join(webRoot, 'src/pages/Branches/BranchKitchenRoutingSection.tsx'),
  ...webPrintingReferences.map((row) => path.join(webRoot, row.path)),
])].filter((file) => fs.existsSync(file)).sort();
const backendSourceFiles = [
  'routes/api.php', 'app/Http/Controllers/KitchenPrinterController.php', 'app/Http/Resources/KitchenPrinterResource.php',
  'app/Http/Controllers/KitchenRoutingController.php', 'app/Http/Controllers/KitchenPrintJobController.php',
  'app/Http/Controllers/KitchenPrintWorkerController.php', 'app/Http/Controllers/BranchController.php',
  'app/Services/Security/UserBranchAccess.php',
];
const expoConfig = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'app.json'), 'utf8')).expo;
const sources = {
  backend: {
    repository: 'https://github.com/alielbialy4/madar-back',
    path: backendRoot,
    head: git(backendRoot, 'rev-parse', 'HEAD'),
    files: backendSourceFiles.map((file) => ({ path: file, sha256: sha(fs.readFileSync(path.join(backendRoot, file))) })),
  },
  web: {
    repository: 'https://github.com/alielbialy4/erp-front',
    path: webRoot,
    head: git(webRoot, 'rev-parse', 'HEAD'),
    files: webSourceFiles.map((file) => ({ path: file, sha256: sha(fs.readFileSync(file)) })),
  },
  mobile: {
    repository: 'https://github.com/alielbialy4/madar-erp-mobile',
    path: mobileRoot,
    head: mobileSourceSnapshotSha,
    shaMeaning: 'Latest commit touching a Mobile source/configuration input in this matrix; evidence-only commits do not invalidate the snapshot.',
    sourceInputPaths: mobileInputPaths,
    sourceDigest: sha(mobileSourceFiles.map((file) => `${path.relative(mobileRoot, file)}\0${fs.readFileSync(file)}`).join('\0')),
    files: mobileSourceFiles.map((file) => ({ path: path.relative(mobileRoot, file).split(path.sep).join('/'), sha256: sha(fs.readFileSync(file)) })),
  },
};

function compareStringKeys(expected, actual) {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return {
    aligned: [...expectedSet].filter((key) => actualSet.has(key)).sort(),
    missingFromClient: [...expectedSet].filter((key) => !actualSet.has(key)).sort(),
    extraInClient: [...actualSet].filter((key) => !expectedSet.has(key)).sort(),
  };
}

const kitchenValidation = backendContracts.validationMethods.filter((method) => method.controller === 'KitchenPrinterController');
const storeRules = kitchenValidation.find((method) => method.method === 'validatePayload')?.fields ?? [];
const webPayloadKeys = webApiTypeInventory.find((row) => row.type === 'KitchenPrinterPayload')?.fields.map((field) => field.keyPath) ?? [];
const backendRequestKeys = storeRules.map((field) => field.key);
const kitchenPayloadComparison = compareStringKeys(backendRequestKeys, webPayloadKeys);
const responseFields = backendContracts.kitchenPrinterResource.map((field) => field.key);
const webResponseKeys = webApiTypeInventory.find((row) => row.type === 'KitchenPrinter')?.fields
  .filter((field) => !field.keyPath.includes('.') || field.keyPath.startsWith('branch.'))
  .map((field) => field.keyPath) ?? [];
const kitchenResponseComparison = compareStringKeys(responseFields, webResponseKeys);

const manifest = {
  schemaVersion: 1,
  feature: 'printer-configuration-and-management',
  status: 'PARTIAL',
  sourceShas: sources,
  rediscoveredScope: {
    discoveryMethod: 'TypeScript compiler API AST reference discovery across the entire Mobile and Web src trees; explicit PHP-Parser backend controller/resource extraction; native Kotlin/XML file inventory with SHA-256 fingerprints.',
    mobilePrintingReferences,
    webPrintingReferences,
    nativePrinterFiles,
    configurationFiles,
    nativeProjectPresence: {
      androidDirectory: fs.existsSync(path.join(mobileRoot, 'android')),
      iosDirectory: fs.existsSync(path.join(mobileRoot, 'ios')),
      expoManagedConfig: true,
      expoDevelopmentClientPlugin: (expoConfig.plugins ?? []).some((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) === 'expo-dev-client'),
      supportsTablet: expoConfig.ios?.supportsTablet ?? false,
      iosDeploymentTarget: expoConfig.ios?.deploymentTarget ?? null,
      androidPermissionsDeclared: expoConfig.android?.permissions ?? [],
      androidKeyboardLayoutMode: expoConfig.android?.softwareKeyboardLayoutMode ?? null,
    },
    astCoverageLimitations: [
      'Indirect imports and dynamically composed navigation or feature flags may not be linked to a printing workflow; check the full feature/API matrices and phase-specific runtime register.',
      'Native Kotlin source is fingerprinted and listed, not semantically parsed; review native printer behavior separately before changing it.',
      'Only AST-visible source references are automatically identified; dynamic runtime behavior remains explicitly unresolved below.',
    ],
  },
  mobilePrinterProfile: {
    authority: 'Device-local native transport configuration; not a Backend persistence DTO.',
    operation: 'local-upsert-and-explicit-legacy-claim',
    typeLocation: 'src/types/printing.ts',
    formLocation: 'src/screens/settings/PrinterProfileFormScreen.tsx',
    serialization: {
      editObjectStartsWithOriginal: profileAnalysis.spreadOriginal,
      explicitBuilderKeys: [...profileAnalysis.writes.keys()].sort(),
      defaultsLocation: 'src/services/printing/printerProfiles.ts:upsertPrinterProfile',
      undefinedSemantics: 'Undefined/omitted values keep existing fields; explicit null clears nullable connection fields; empty text is validated or trimmed according to the field.',
      hiddenUnknownFieldBehavior: 'Existing object spread plus upsert merge preserves unknown stored properties; the type inventory cannot enumerate future untyped keys.',
      testDoesNotPersistDraft: true,
      saveOccursAfterFinalStep: true,
    },
    formConditionalBranches: profileAnalysis.conditions.slice(0, 100),
    omittedConditionalBranchCount: Math.max(0, profileAnalysis.conditions.length - 100),
    fields: printerFields,
    connectionOptionsExpression: connectionCandidatesExpression,
    platformCapabilitySource: 'src/services/printing/printerCapabilities.ts:getConnectionCapability',
    dynamicRuntimeItems: [
      'Platform connection selection is statically conditional on React Native Platform.OS; verify each candidate in actual iOS and Android builds.',
      'Android Bluetooth paired-device visibility and permission outcomes depend on OS version, pairing, and runtime grant state.',
      'AirPrint selection and paper output depend on the native system picker and physical printer; a successful picker invocation is not physical confirmation.',
      'Native network availability, local network permission behavior, firmware behavior, and paper output cannot be proved by AST extraction.',
      'Unrecognized forward-compatible profile fields are retained by object spreads but cannot be inventoried until a future type/source reveals them.',
    ],
  },
  mobilePrintJob: {
    typeLocation: 'src/types/printing.ts:PrintJobRecord',
    storageScope: 'tenant + installation + employee; each job snapshots branch_id, target profile ID, and payload_snapshot.',
    uncertainDelivery: 'Stale printing becomes failed. Retry requires explicit duplicate-output confirmation and matching branch execution context.',
    fields: printJobFields,
    dynamicRuntimeItems: [
      'Native transport delivery cannot prove physical exactly-once output.',
      'The queue payload is sensitive and is scoped to the authenticated employee, tenant, installation, and authorized branch.',
    ],
  },
  webAndBackendKitchenPrinterContract: {
    interpretation: 'Server kitchen-printer routing metadata is a separate contract from a Mobile device-local PrinterProfile.',
    backendRoutes: backendRoutes.map((route) => ({ method: route.method, path: route.path, controller: route.controller, action: route.action, middleware: route.middleware, source: route.source })),
    backendValidationMethods: kitchenValidation,
    backendResponseFields: backendContracts.kitchenPrinterResource,
    webDtoTypes: webApiTypeInventory,
    requestFieldComparison: kitchenPayloadComparison,
    responseFieldComparison: kitchenResponseComparison,
    confirmedDiscrepancies: [
      {
        status: 'REQUEST MISMATCH',
        keyPath: 'branch_id',
        operation: 'kitchen-printer-create',
        details: 'Web KitchenPrinterPayload marks branch_id optional, while Backend store validation requires a branch UUID. The Web create builder supplies it from the selected branch.',
        source: ['src/api/kitchenPrinters.ts', 'src/pages/Branches/BranchKitchenPrintersSection.tsx', 'app/Http/Controllers/KitchenPrinterController.php'],
      },
      {
        status: 'REQUEST MISMATCH',
        keyPath: 'branch_id',
        operation: 'kitchen-printer-update',
        details: 'The Web update DTO permits branch_id, but Backend update deliberately unsets it and locks branch ownership. The current edit builder omits it.',
        source: ['src/api/kitchenPrinters.ts', 'app/Http/Controllers/KitchenPrinterController.php'],
      },
    ],
    dynamicRuntimeItems: backendContracts.unresolved,
  },
  webBranchPrintingSettings: {
    formSource: 'src/pages/Branches/settings/BranchPrintSettingsTab.tsx',
    typeSource: 'src/pages/Branches/settings/branchSettingsForm.types.ts:SettingsJsonForm',
    fields: webSettingsTypeFields,
    observedInteractions: webBranchKeys,
    backendValidationReferences: backendContracts.validationMethods
      .filter((method) => method.controller === 'BranchController')
      .flatMap((method) => method.fields.filter((field) => /^settings\./.test(field.key)).map((field) => ({ ...field, source: method.source, method: method.method }))),
    runtimeStatus: 'NOT TESTED: no isolated Web session or live native client execution was available for create/edit/persistence comparison.',
  },
  parityEvidence: {
    staticDiscovery: 'TypeScript compiler API extraction of Mobile profile/job types, source references, form state/defaults, builder writes, conditional branches, Web kitchen DTOs, and print settings. PHP-Parser extraction of Backend validation arrays and KitchenPrinterResource keys. Existing parity API matrix supplies expanded Backend routes.',
    runtime: 'NOT TESTED: no native simulator/device or authorized physical printer was available. Backend and Web static contracts were read at their recorded main SHAs.',
    unresolved: [
      'Actual Mobile request/response comparison for Web-managed KitchenPrinter CRUD and branch kitchen routing.',
      'Persisted Mobile profile edits through the rendered Android/iOS UI, including null, zero, false, empty-string, and omission transitions.',
      'Legacy queue/profile upgrade and interrupted process recovery on actual AsyncStorage/SecureStore implementations.',
      'Permission behavior for cashier, branch-restricted, and global-view users in native sessions.',
      'Arabic, English, French, light/dark, compact phone, tablet, rotation, keyboard, and safe-area acceptance.',
      'Physical TCP, Bluetooth, AirPrint, 58/80 mm, cut, Arabic, and duplicate-output acceptance.',
    ],
  },
};

const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
if (write) {
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, serialized);
  console.log(`Wrote ${path.relative(mobileRoot, outputFile)} (${printerFields.length} printer-profile fields, ${printJobFields.length} job fields, ${kitchenValidation.length} Backend validation methods).`);
} else {
  if (!fs.existsSync(outputFile)) {
    console.error(`Missing ${path.relative(mobileRoot, outputFile)}; run npm run parity:printing:discover.`);
    process.exit(1);
  }
  const current = fs.readFileSync(outputFile, 'utf8');
  if (current !== serialized) {
    console.error(`Stale printer contract inventory: ${path.relative(mobileRoot, outputFile)}. Run npm run parity:printing:discover and review new fields/conditions.`);
    process.exit(1);
  }
  console.log(`Printer contract inventory current (${printerFields.length} printer-profile fields, ${printJobFields.length} job fields).`);
}
