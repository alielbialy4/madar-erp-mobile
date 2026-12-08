#!/usr/bin/env node

import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { normalizeFormKey } from './key-path.mjs';

const mobileRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const outputRoot = path.join(mobileRoot, 'tools/parity/output');
const require = createRequire(import.meta.url);
const ts = require('typescript');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
};
const write = args.includes('--write');
const check = args.includes('--check');
const fetch = args.includes('--fetch');
if (write === check) {
  console.error('Choose exactly one of --write or --check.');
  process.exit(2);
}

const roots = {
  backend: path.resolve(option('--backend', process.env.MADAR_BACKEND_DIR || '/Volumes/UGREEN/ERP/madar-back')),
  web: path.resolve(option('--web', process.env.MADAR_WEB_DIR || '/Volumes/UGREEN/ERP/front')),
  mobile: path.resolve(option('--mobile', process.env.MADAR_MOBILE_DIR || mobileRoot)),
};
const matrixNames = [
  'MADAR-MOBILE-FEATURE-PARITY-MATRIX.json',
  'MADAR-MOBILE-FIELD-PARITY-MATRIX.json',
  'MADAR-MOBILE-API-CONTRACT-MATRIX.json',
  'MADAR-MOBILE-CONDITIONAL-FIELD-MATRIX.json',
  'MADAR-MOBILE-PERMISSION-PARITY-MATRIX.json',
  'MADAR-MOBILE-DATA-PRESERVATION-TESTS.json',
  'MADAR-MOBILE-PLATFORM-DRIFT-REGISTER.json',
  'MADAR-MOBILE-DEFECT-REGISTER.json',
];

function git(root, ...cmd) {
  return execFileSync('git', cmd, { cwd: root, encoding: 'utf8' }).trim();
}

function gitState(root) {
  const head = git(root, 'rev-parse', 'HEAD');
  let originMain = null;
  try { originMain = git(root, 'rev-parse', 'refs/remotes/origin/main'); } catch { /* unconfigured source */ }
  let branch = null;
  try { branch = git(root, 'branch', '--show-current'); } catch { /* detached source */ }
  return {
    head,
    originMain,
    branch,
    aheadBehindOriginMain: originMain ? git(root, 'rev-list', '--left-right', '--count', `HEAD...${originMain}`).split(/\s+/).map(Number) : null,
  };
}

for (const [name, root] of Object.entries(roots)) {
  if (!fs.existsSync(path.join(root, '.git')) && !fs.existsSync(path.join(root, '.git/HEAD'))) {
    console.error(`${name} repository not found at ${root}`);
    process.exit(2);
  }
}
if (fetch) {
  for (const name of ['backend', 'web', 'mobile']) {
    const result = spawnSync('git', ['fetch', '--quiet', 'origin', 'main'], { cwd: roots[name], encoding: 'utf8' });
    if (result.status !== 0) {
      console.error(`Could not fetch ${name} origin/main: ${result.stderr || result.error || 'unknown error'}`);
      process.exit(2);
    }
  }
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function sourceFingerprints(root, prefixes) {
  const listed = git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
  const selected = listed.filter((file) => prefixes.some((prefix) => file === prefix || file.startsWith(`${prefix}/`)));
  return Object.fromEntries(selected.map((file) => {
    const fullPath = path.join(root, file);
    try { return [file, sha256(fs.readFileSync(fullPath))]; } catch { return [file, 'MISSING']; }
  }));
}

const fingerprintRoots = {
  backend: ['routes', 'app/Http/Controllers', 'app/Http/Requests', 'app/Http/Resources', 'app/Models', 'app/Services', 'app/Support', 'app/Policies', 'database/migrations'],
  web: ['src/api', 'src/pages', 'src/Pages', 'src/Routes', 'src/Components', 'src/components', 'src/services', 'src/hooks', 'src/locales', 'src/constants', 'src/schemas', 'src/validation', 'src/store', 'src/features'],
  mobile: ['src/api', 'src/types', 'src/screens', 'src/components', 'src/hooks', 'src/navigation', 'src/store', 'src/services', 'src/constants', 'src/utils', 'src/i18n', 'modules', 'android', 'ios', 'scripts/parity', 'App.tsx', 'app.config.js', 'package.json', 'package-lock.json'],
};
const fingerprints = Object.fromEntries(Object.entries(roots).map(([name, root]) => [name, sourceFingerprints(root, fingerprintRoots[name])]));
const repositoryStates = Object.fromEntries(Object.entries(roots).map(([name, root]) => [name, gitState(root)]));
const sourceShas = Object.fromEntries(Object.entries(roots).map(([name, root]) => {
  const state = repositoryStates[name];
  const relevantStatus = git(root, 'status', '--porcelain', '--untracked-files=all');
  const dirtySourceFiles = relevantStatus.split('\n').filter(Boolean).map((line) => line.slice(3).replace(/^"|"$/g, ''))
    .filter((file) => fingerprintRoots[name].some((prefix) => file === prefix || file.startsWith(`${prefix}/`)));
  let sourceSnapshotSha = state.head;
  try {
    const scoped = git(root, 'log', '-1', '--format=%H', 'HEAD', '--', ...fingerprintRoots[name]);
    if (scoped) sourceSnapshotSha = scoped;
  } catch { /* an empty source history falls back to the repository HEAD */ }
  return [name, { head: sourceSnapshotSha, sourceFilesDirty: dirtySourceFiles.length > 0, dirtySourceFiles }];
}));
const mainReadiness = Object.fromEntries(Object.entries(sourceShas).map(([name, state]) => [name, {
  onMain: repositoryStates[name].branch === 'main',
  inSyncWithOriginMain: Array.isArray(repositoryStates[name].aheadBehindOriginMain) && repositoryStates[name].aheadBehindOriginMain[0] === 0 && repositoryStates[name].aheadBehindOriginMain[1] === 0,
  sourceFilesClean: !state.sourceFilesDirty,
}]));
const mainReadinessFailures = Object.entries(mainReadiness).filter(([, state]) => !state.onMain || !state.inSyncWithOriginMain || !state.sourceFilesClean).map(([name]) => name);
const exactTestedShas = {
  backend: repositoryStates.backend.head,
  web: repositoryStates.web.head,
  mobile: sourceShas.mobile.head,
  mobileMeaning: 'Mobile source-snapshot SHA; generated evidence-only commits do not change the tested code snapshot',
};
const evidenceIsCurrent = (previous) => ['backend', 'web', 'mobile'].every((name) =>
  previous?.[name]?.head === sourceShas[name].head && !sourceShas[name].sourceFilesDirty,
);

function listFiles(root, prefixes, extensions = ['.ts', '.tsx', '.js', '.jsx']) {
  const files = [];
  const skip = new Set(['node_modules', '.git', 'build', 'dist', 'coverage', 'Pods']);
  const visit = (dir) => {
    let children;
    try { children = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const child of children) {
      if (child.isDirectory() && skip.has(child.name)) continue;
      const full = path.join(dir, child.name);
      if (child.isDirectory()) visit(full);
      else if (extensions.includes(path.extname(child.name))) files.push(full);
    }
  };
  for (const prefix of prefixes) visit(path.join(root, prefix));
  return [...new Set(files)].sort();
}

function parseTsFiles(root, prefixes) {
  return listFiles(root, prefixes).map((file) => {
    const text = fs.readFileSync(file, 'utf8');
    const extension = path.extname(file);
    const scriptKind = extension === '.tsx' ? ts.ScriptKind.TSX
      : extension === '.jsx' ? ts.ScriptKind.JSX
        : extension === '.js' ? ts.ScriptKind.JS
          : ts.ScriptKind.TS;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind);
    return { file, text, source, rel: path.relative(root, file).split(path.sep).join('/') };
  });
}

const webTs = parseTsFiles(roots.web, ['src/api', 'src/pages', 'src/Pages', 'src/Routes', 'src/Components', 'src/components', 'src/services', 'src/hooks', 'src/store', 'src/constants', 'src/schemas', 'src/validation', 'src/features']);
const mobileTs = parseTsFiles(roots.mobile, ['src/api', 'src/services', 'src/screens', 'src/components', 'src/hooks', 'src/navigation', 'src/store', 'src/constants', 'src/types', 'src/utils']);

function lineOf(node, source) {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

function literalText(node, source) {
  if (!node) return null;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map((span) => `\${${span.expression.getText(source)}}${span.literal.text}`).join('');
  }
  return null;
}

function expressionText(node, source) {
  return node ? node.getText(source).replace(/\s+/g, ' ').trim() : '';
}

function normalizeRoute(route) {
  return route
    .replace(/\$\{[^}]+\}/g, ':param')
    .replace(/\{[^}]+\}/g, ':param')
    .replace(/:[A-Za-z_$][\w$]*/g, ':param')
    .replace(/\/+$/, '') || '/';
}

function propName(node, source) {
  if (!node) return null;
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return node.text;
  if (ts.isComputedPropertyName(node)) return literalText(node.expression, source);
  return null;
}

function collectObjectKeys(node, source, prefix = '', dynamic = []) {
  const keys = [];
  if (!node || !ts.isObjectLiteralExpression(node)) return { keys, dynamic: ['request object is not a static object literal'] };
  for (const property of node.properties) {
    if (ts.isSpreadAssignment(property)) {
      dynamic.push(`spread ${expressionText(property.expression, source)} at line ${lineOf(property, source)}`);
      continue;
    }
    if (!ts.isPropertyAssignment(property)) continue;
    const name = propName(property.name, source);
    if (!name) {
      dynamic.push(`computed request key at line ${lineOf(property, source)}`);
      continue;
    }
    const key = prefix ? `${prefix}.${name}` : name;
    keys.push(key);
    if (ts.isObjectLiteralExpression(property.initializer)) {
      keys.push(...collectObjectKeys(property.initializer, source, key, dynamic).keys);
    }
  }
  return { keys: [...new Set(keys)], dynamic };
}

function memberPath(node, source) {
  if (!node) return null;
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node)) {
    const left = memberPath(node.expression, source);
    return left ? `${left}.${node.name.text}` : null;
  }
  if (ts.isElementAccessExpression(node)) {
    const left = memberPath(node.expression, source);
    const right = literalText(node.argumentExpression, source);
    return left && right ? `${left}.${right}` : left ? `${left}[*]` : null;
  }
  return null;
}

function collectMemberPaths(node, source, out = new Set()) {
  if (!node) return out;
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
    const value = memberPath(node, source);
    if (value) out.add(value);
  }
  ts.forEachChild(node, (child) => collectMemberPaths(child, source, out));
  return out;
}

function ancestorsConditions(node, source) {
  const conditions = [];
  let current = node.parent;
  while (current) {
    if (ts.isConditionalExpression(current)) {
      if (current.whenTrue === node || current.whenTrue.pos <= node.pos && current.whenTrue.end >= node.end) {
        conditions.push(expressionText(current.condition, source));
      } else if (current.whenFalse === node || current.whenFalse.pos <= node.pos && current.whenFalse.end >= node.end) {
        conditions.push(`not (${expressionText(current.condition, source)})`);
      }
    }
    if (ts.isJsxExpression(current) && current.expression && ts.isBinaryExpression(current.expression)
      && current.expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      conditions.push(expressionText(current.expression.left, source));
    }
    if (ts.isCallExpression(current) && ts.isPropertyAccessExpression(current.expression)
      && current.expression.name.text === 'map') {
      conditions.push(`dynamic array mapping at ${lineOf(current, source)} (item-dependent fields)`);
    }
    current = current.parent;
  }
  return [...new Set(conditions)].reverse();
}

function apiAnalysis(files, client) {
  const services = [];
  const appendKeys = [];
  const requestObjects = [];
  const forms = [];
  const permissions = [];
  const featureFlags = [];
  const navigation = [];
  const stores = [];
  const validationSchemas = [];
  const responseNormalizers = [];
  const localizationKeys = [];
  const unresolved = [];
  const types = {};

  for (const { file, source, rel } of files) {
    const apiFile = /(^|\/)api\//i.test(rel) || /\/api\//i.test(file);
    const formFile = /(Form|form|Modal|Screen)\.(tsx|ts)$/.test(rel);
    const isStore = /(^|\/)store\//i.test(rel);

    function visit(node) {
      if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
        const exported = node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
        const typeName = node.name.text;
        const body = ts.isInterfaceDeclaration(node) ? node : ts.isTypeLiteralNode(node.type) ? node.type : null;
        if (exported && body && (client === 'mobile' ? /Product|RawMaterial|ProductUnit|ProductRecipe/.test(typeName) : /Product|RawMaterial|ProductUnit|ProductRecipe/.test(typeName))) {
          types[typeName] = types[typeName] || [];
          for (const member of body.members) {
            if (ts.isPropertySignature(member)) {
              const name = propName(member.name, source);
              if (name) types[typeName].push({ keyPath: name, type: member.type?.getText(source) ?? 'unknown', optional: Boolean(member.questionToken), source: `${rel}:${lineOf(member, source)}` });
            }
          }
        }
      }

      if (apiFile && ts.isCallExpression(node)) {
        const expression = node.expression;
        const method = ts.isPropertyAccessExpression(expression) ? expression.name.text : ts.isIdentifier(expression) ? expression.text : '';
        const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete', 'del', 'postMultipart', 'putMultipart']);
        const first = node.arguments[0];
        const route = literalText(first, source);
        if (httpMethods.has(method) && route) {
          const canonicalMethod = method.toLowerCase().includes('post') ? (method.toLowerCase() === 'post' || method.toLowerCase() === 'postmultipart' ? 'POST' : 'POST')
            : method.toLowerCase().includes('put') ? 'PUT'
              : method.toLowerCase() === 'patch' ? 'PATCH'
                : method.toLowerCase() === 'delete' || method.toLowerCase() === 'del' ? 'DELETE' : 'GET';
          services.push({ method: canonicalMethod, path: route, normalizedPath: normalizeRoute(route), source: `${rel}:${lineOf(node, source)}`, dynamicPath: /\$\{/.test(route) });
          if (node.arguments[1]) {
            const payload = node.arguments[1];
            if (ts.isObjectLiteralExpression(payload)) {
              const object = collectObjectKeys(payload, source);
              requestObjects.push({ method: canonicalMethod, path: route, keys: object.keys, dynamic: object.dynamic, source: `${rel}:${lineOf(payload, source)}` });
              unresolved.push(...object.dynamic.map((item) => `${rel}: ${item}`));
            } else if (!ts.isIdentifier(payload) && !ts.isPropertyAccessExpression(payload)) {
              const dynamicKeys = collectMemberPaths(payload, source);
              requestObjects.push({ method: canonicalMethod, path: route, keys: [...dynamicKeys], dynamic: ['request builder expression requires evaluation'], source: `${rel}:${lineOf(payload, source)}` });
              unresolved.push(`${rel}:${lineOf(payload, source)} request builder expression requires runtime capture`);
            } else {
              requestObjects.push({ method: canonicalMethod, path: route, keys: [], dynamic: [`payload variable ${expressionText(payload, source)} resolved through its builder`], source: `${rel}:${lineOf(payload, source)}` });
            }
          }
        }

        const methodName = ts.isPropertyAccessExpression(expression) ? expression.name.text : '';
        if (methodName === 'append' && node.arguments.length >= 2) {
          const key = literalText(node.arguments[0], source);
          if (key !== null) appendKeys.push({ key, normalizedKey: normalizeFormKey(key), source: `${rel}:${lineOf(node, source)}`, valueExpression: expressionText(node.arguments[1], source) });
          else unresolved.push(`${rel}:${lineOf(node, source)} dynamic FormData key requires runtime enumeration`);
        }

        if (ts.isIdentifier(expression) && /permission/i.test(expression.text)) {
          for (const argument of node.arguments) {
            const value = literalText(argument, source);
            if (value) permissions.push({ permission: value, source: `${rel}:${lineOf(node, source)}`, guard: expression.text });
          }
        }
        if ((ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression)) && /feature|flag/i.test(expression.getText(source))) {
          for (const argument of node.arguments) {
            const value = literalText(argument, source);
            if (value) featureFlags.push({ flag: value, source: `${rel}:${lineOf(node, source)}`, guard: expression.getText(source) });
          }
        }
      }

      if (ts.isCallExpression(node)) {
        const callText = node.expression.getText(source);
        const callEnd = callText.split('.').at(-1);
        if (['object', 'shape'].includes(callEnd) && node.arguments[0] && ts.isObjectLiteralExpression(node.arguments[0])) {
          const schema = collectObjectKeys(node.arguments[0], source);
          validationSchemas.push({ source: `${rel}:${lineOf(node, source)}`, constructor: callText, fields: schema.keys.map((key) => {
            const leaf = key.split('.').at(-1);
            const property = node.arguments[0].properties.find((item) => propName(item.name, source) === leaf);
            return { keyPath: key, expression: property && ts.isPropertyAssignment(property) ? expressionText(property.initializer, source) : 'UNRESOLVED' };
          }), dynamic: schema.dynamic });
          unresolved.push(...schema.dynamic.map((item) => `${rel}: ${item}`));
        }
        if (/^t$|\.t$|translate|\.i18n\.t/.test(callText)) {
          const key = literalText(node.arguments[0], source);
          if (key) localizationKeys.push({ key, source: `${rel}:${lineOf(node, source)}` });
          else if (node.arguments[0]) unresolved.push(`${rel}:${lineOf(node, source)} dynamic localization key requires runtime expansion`);
        }
      }

      if (ts.isFunctionDeclaration(node) && node.name && /normaliz|parse|unwrap|mapResponse/i.test(node.name.text)) {
        const returnedKeys = new Set();
        if (node.body) {
          const collectReturns = (child) => {
            if (ts.isReturnStatement(child) && child.expression && ts.isObjectLiteralExpression(child.expression)) {
              collectObjectKeys(child.expression, source).keys.forEach((key) => returnedKeys.add(key));
            }
            ts.forEachChild(child, collectReturns);
          };
          collectReturns(node.body);
        }
        responseNormalizers.push({ name: node.name.text, outputKeys: [...returnedKeys], source: `${rel}:${lineOf(node, source)}` });
      }

      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && /normaliz|parse|unwrap|mapResponse/i.test(node.name.text)) {
        const returnedKeys = new Set();
        const collectReturns = (child) => {
          if (ts.isObjectLiteralExpression(child)) collectObjectKeys(child, source).keys.forEach((key) => returnedKeys.add(key));
          ts.forEachChild(child, collectReturns);
        };
        collectReturns(node.initializer);
        responseNormalizers.push({ name: node.name.text, outputKeys: [...returnedKeys], source: `${rel}:${lineOf(node, source)}` });
      }

      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(source);
        const attributes = node.attributes.properties;
        const props = {};
        for (const attr of attributes) {
          if (!ts.isJsxAttribute(attr)) continue;
          const name = attr.name.getText(source);
          const value = attr.initializer && ts.isStringLiteral(attr.initializer)
            ? attr.initializer.text
            : attr.initializer && ts.isJsxExpression(attr.initializer) ? attr.initializer.expression : undefined;
          if (typeof value === 'string' || value) props[name] = value;
        }
        const isField = /^(TextInput|Switch|Checkbox|Input|Select|.*Input|.*Select|.*Picker|BarcodesEditor|UnitsEditor|OpeningStockEditor|ProductInventoryModeCards|ProductRecipeBuilder|ProductOptionGroupsEditor)$/.test(tag)
          || Object.hasOwn(props, 'name') || Object.hasOwn(props, 'fieldName');
        if (isField && formFile) {
          const bindPaths = ['value', 'checked', 'onChange', 'onChangeText', 'onValueChange', 'name', 'fieldName']
            .flatMap((key) => props[key] && typeof props[key] !== 'string' ? [...collectMemberPaths(props[key], source)] : []);
          const text = Object.fromEntries(Object.entries(props).map(([key, value]) => [key, typeof value === 'string' ? value : expressionText(value, source)]));
          forms.push({
            form: rel.replace(/\.(tsx|ts)$/, ''),
            field: props.name && typeof props.name === 'string' ? props.name : props.fieldName && typeof props.fieldName === 'string' ? props.fieldName : bindPaths[0] || `${tag}@${lineOf(node, source)}`,
            component: tag,
            label: typeof props.label === 'string' ? props.label : typeof props.title === 'string' ? props.title : null,
            boundStatePaths: [...new Set(bindPaths)],
            props: text,
            conditions: ancestorsConditions(node, source),
            source: `${rel}:${lineOf(node, source)}`,
            client,
          });
          if (tag === 'UnitsEditor' || tag === 'OpeningStockEditor' || tag === 'ProductRecipeBuilder' || tag === 'ProductOptionGroupsEditor') {
            unresolved.push(`${rel}:${lineOf(node, source)} ${tag} generates repeating or nested field keys; review its row builder and runtime payload`);
          }
        }

        if (/\.Screen$/.test(tag) || tag === 'Route') {
          const getLiteralProp = (key) => {
            const attribute = attributes.find((item) => ts.isJsxAttribute(item) && item.name.getText(source) === key);
            return attribute?.initializer && ts.isStringLiteral(attribute.initializer) ? attribute.initializer.text : null;
          };
          const routeName = getLiteralProp('name');
          const routePath = getLiteralProp('path');
          if (routeName || routePath) navigation.push({ routeName, routePath, component: getLiteralProp('component'), source: `${rel}:${lineOf(node, source)}`, client });
        }
      }

      if (isStore && ts.isCallExpression(node)) {
        const callName = node.expression.getText(source);
        if (/\b(create|createStore|persist)\b/.test(callName)) stores.push({ file: rel, constructor: callName, line: lineOf(node, source) });
      }

      if (ts.isSpreadAssignment(node) && (apiFile || formFile)) {
        unresolved.push(`${rel}:${lineOf(node, source)} object spread ${expressionText(node.expression, source)} may add request fields`);
      }
      ts.forEachChild(node, visit);
    }

    visit(source);
  }

  const uniqueBy = (values, keyFn) => [...new Map(values.map((value) => [keyFn(value), value])).values()];
  return {
    services: uniqueBy(services, (v) => `${v.method} ${v.path} ${v.source}`),
    appendKeys: uniqueBy(appendKeys, (v) => `${v.normalizedKey} ${v.source}`),
    requestObjects,
    forms: uniqueBy(forms, (v) => `${v.form}|${v.field}|${v.source}`),
    permissions: uniqueBy(permissions, (v) => `${v.permission}|${v.source}`),
    featureFlags: uniqueBy(featureFlags, (v) => `${v.flag}|${v.source}`),
    navigation: uniqueBy(navigation, (v) => `${v.routeName}|${v.routePath}|${v.source}`),
    stores: uniqueBy(stores, (v) => `${v.file}|${v.line}`),
    validationSchemas: uniqueBy(validationSchemas, (v) => `${v.source}|${v.constructor}`),
    responseNormalizers: uniqueBy(responseNormalizers, (v) => `${v.name}|${v.source}`),
    localizationKeys: uniqueBy(localizationKeys, (v) => `${v.key}|${v.source}`),
    types: Object.fromEntries(Object.entries(types).map(([key, value]) => [key, uniqueBy(value, (v) => v.keyPath)])),
    unresolved: [...new Set(unresolved)],
  };
}

const web = apiAnalysis(webTs, 'web');
const mobile = apiAnalysis(mobileTs, 'mobile');

function localeInventory(root, directories) {
  const files = [];
  for (const dir of directories) {
    const full = path.join(root, dir);
    let entries = [];
    try { entries = fs.readdirSync(full, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json') || entry.name === 'mobile-overlay.json') continue;
      const file = path.join(full, entry.name);
      try {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
        const keys = new Set();
        const collect = (value, prefix = '') => {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return;
          for (const [key, child] of Object.entries(value)) {
            const fullKey = prefix ? `${prefix}.${key}` : key;
            if (child && typeof child === 'object' && !Array.isArray(child)) collect(child, fullKey);
            else keys.add(fullKey);
          }
        };
        collect(parsed);
        files.push({ locale: path.basename(entry.name, '.json'), source: path.relative(root, file).split(path.sep).join('/'), keys });
      } catch (error) {
        files.push({ locale: path.basename(entry.name, '.json'), source: path.relative(root, file).split(path.sep).join('/'), keys: new Set(), error: error.message });
      }
    }
  }
  return files;
}

const webLocales = localeInventory(roots.web, ['src/locales']);
const mobileLocales = localeInventory(roots.mobile, ['src/i18n/locales']);
const localizationInventory = {
  web: {
    localeFiles: webLocales.map(({ locale, source, error }) => ({ locale, source, parseError: error ?? null })),
    usedKeys: web.localizationKeys,
    missingByLocale: Object.fromEntries(webLocales.map((locale) => [locale.locale, web.localizationKeys.filter((item) => !locale.keys.has(item.key)).map((item) => ({ key: item.key, source: item.source }))])),
  },
  mobile: {
    localeFiles: mobileLocales.map(({ locale, source, error }) => ({ locale, source, parseError: error ?? null })),
    usedKeys: mobile.localizationKeys,
    missingByLocale: Object.fromEntries(mobileLocales.map((locale) => [locale.locale, mobile.localizationKeys.filter((item) => !locale.keys.has(item.key)).map((item) => ({ key: item.key, source: item.source }))])),
  },
  crossPlatformKeyNames: { shared: web.localizationKeys.filter((item) => mobile.localizationKeys.some((candidate) => candidate.key === item.key)), webOnly: web.localizationKeys.filter((item) => !mobile.localizationKeys.some((candidate) => candidate.key === item.key)), mobileOnly: mobile.localizationKeys.filter((item) => !web.localizationKeys.some((candidate) => candidate.key === item.key)) },
  unresolved: 'Interpolation, plural/context forms, dynamically constructed keys, and the UI-selected language require runtime locale checks.',
};

const php = spawnSync('php', [path.join(mobileRoot, 'scripts/parity/extract-backend.php'), roots.backend], { encoding: 'utf8' });
if (php.status !== 0) {
  console.error(php.stderr || `PHP AST extraction exited ${php.status}`);
  process.exit(2);
}
let backend;
try { backend = JSON.parse(php.stdout); } catch (error) {
  console.error(`Could not decode PHP AST output: ${error.message}`);
  process.exit(2);
}

const ruleMap = new Map((backend.product.requestRules || []).map((rule) => [rule.keyPath, rule]));
const productRoutes = backend.routes.filter((route) => /(^|\/)products(?:\/|$)/.test(route.path));
const apiRouteSet = (analysis) => new Set(analysis.services.map((service) => `${service.method} ${service.normalizedPath}`));
const webRoutes = apiRouteSet(web);
const mobileRoutes = apiRouteSet(mobile);
const responseFields = new Set((backend.product.responseFields || []).map((field) => field.path.split('.')[0]));
const productWebTypes = new Set([...(web.types.ProductData || []), ...(web.types.Product || [])].map((item) => item.keyPath));
const productMobileTypes = new Set([...(mobile.types.ProductPayload || []), ...(mobile.types.Product || [])].map((item) => item.keyPath));
const webSerialized = new Set(web.appendKeys.map((item) => item.normalizedKey));
const mobileSerialized = new Set(mobile.appendKeys.map((item) => item.normalizedKey));
const fieldStatus = (field, hasWeb, hasMobile) => hasWeb && hasMobile ? 'NOT TESTED' : !hasMobile ? 'MISSING FIELD' : 'PARTIAL';

function keyCovered(key, typeKeys, serializedKeys) {
  if (typeKeys.has(key) || serializedKeys.has(key)) return true;
  const root = key.split('.')[0].replace(/\[.*$/, '');
  if (typeKeys.has(root)) {
    if (key.includes('.*.') || key.endsWith('.*')) return serializedKeys.has(key) || serializedKeys.has(`${root}.*`) || key === 'specs.*' && serializedKeys.has('specs.*');
    return true;
  }
  return [...serializedKeys].some((candidate) => candidate === key || candidate.endsWith('.*') && key.startsWith(candidate.slice(0, -1)));
}

const requestKeys = new Set((backend.product.requestRules || []).map((rule) => rule.keyPath));
const appendPatterns = new Set([...webSerialized, ...mobileSerialized]);
const discoveredProductKeys = new Set([...requestKeys, ...productWebTypes, ...productMobileTypes, ...appendPatterns].filter((key) => /^(name|barcode|barcodes|description|category_id|brand|cost_price|selling_price|min_stock_alert|inventory_mode|product_role|is_sellable|is_purchasable|is_recipe_ingredient|track_inventory|track_expiry|track_batch|preferred_supplier_id|default_warehouse_id|storage_type|default_shelf_life_days|specs|image|active|featured|is_promotional|promotional_price|promotional_start_date|promotional_end_date|units|opening_stock|option_groups|recipes)/.test(key)));

const sourceRef = (files, match) => files.filter((item) => match.test(item.rel)).map((item) => item.rel);
const mobileProductFiles = sourceRef(mobileTs, /(?:products\.ts|formData\.ts|ProductForm|useProductForm|productRawMaterialSpecs)/i);
const webProductFiles = sourceRef(webTs, /(?:api\/products\.ts|Products\/components\/(?:ProductFormFields|CreateModal|UpdateModal))/i);
const backendProductFiles = ['routes/api.php', 'app/Http/Requests/ProductRequest.php', 'app/Http/Resources/ProductResource.php', 'app/Models/Product.php', 'app/Http/Controllers/ProductController.php'];

const previousFieldMatrix = readJson('MADAR-MOBILE-FIELD-PARITY-MATRIX.json', { fields: [] });
const detectedFieldAliases = [...(previousFieldMatrix.detectedFieldAliases || [])];
const existingField = (previousFieldMatrix.fields || []).map((item) => {
  const oldPath = item.fieldId || item.requestKeyPath;
  if (typeof oldPath !== 'string') return item;
  const canonicalPath = normalizeFormKey(oldPath);
  if (canonicalPath === oldPath) return item;
  const oldId = item.id;
  const canonicalId = typeof oldId === 'string' ? oldId.replace(oldPath, canonicalPath) : oldId;
  detectedFieldAliases.push({
    observedPath: oldPath,
    canonicalPath,
    priorRecordId: oldId,
    canonicalRecordId: canonicalId,
    resolution: 'Static path normalization alias; retained as alias evidence and merged into the canonical field record.',
  });
  return {
    ...item,
    id: canonicalId,
    fieldId: canonicalPath,
    requestKeyPath: item.requestKeyPath ? normalizeFormKey(item.requestKeyPath) : item.requestKeyPath,
    responseKeyPath: item.responseKeyPath ? normalizeFormKey(item.responseKeyPath) : item.responseKeyPath,
  };
});
const uniqueDetectedFieldAliases = [...new Map(
  detectedFieldAliases.map((item) => [`${item.observedPath}=>${item.canonicalPath}`, item]),
).values()];
const existingFieldById = new Map(existingField.map((item) => [item.id, item]));
const fields = [...discoveredProductKeys].sort().map((key) => {
  const rule = ruleMap.get(key) || ruleMap.get(key.replace(/\.\*\./g, '.*.')) || null;
  const webPresent = keyCovered(key, productWebTypes, webSerialized);
  const mobilePresent = keyCovered(key, productMobileTypes, mobileSerialized);
  const parentPath = key.split('.')[0];
  const responsePath = responseFields.has(parentPath) ? key : null;
  const previous = existingFieldById.get(`products.update.${key}`) || {};
  const status = evidenceIsCurrent(previousFieldMatrix.sourceShas) && previous.status
    ? previous.status
    : fieldStatus(key, webPresent, mobilePresent);
  const dbField = (backend.product.fillable || []).includes(parentPath);
  const isMoney = /(?:price|cost|amount|total)/i.test(key);
  const isInventory = /(?:stock|inventory|units|warehouse|batch|expiry)/i.test(key);
  return {
    ...previous,
    id: `products.update.${key}`,
    featureId: 'products',
    operationId: 'products.update',
    formId: key.startsWith('specs') || ['storage_type', 'preferred_supplier_id', 'default_warehouse_id', 'default_shelf_life_days', 'track_batch'].includes(key) ? 'raw-material-edit' : 'product-edit',
    fieldId: key,
    requestKeyPath: key,
    responseKeyPath: responsePath,
    authoritativeSource: rule?.source || (key === 'units' ? 'app/Http/Requests/ProductRequest.php' : 'app/Http/Requests/ProductRequest.php (wildcard or parent rule)') ,
    webSource: webPresent ? webProductFiles : [],
    mobileSource: mobilePresent ? mobileProductFiles : [],
    backendValidation: rule ? {
      rawRules: rule.rawRules,
      type: rule.type,
      required: rule.required,
      requiredWhen: rule.requiredWhen,
      optional: rule.sometimes || !rule.required,
      nullable: rule.nullable,
      defaultValue: 'UNRESOLVED (no static backend default rule)',
      enumValues: rule.allowedValues ?? 'UNRESOLVED (dynamic enum rule or no enum)',
      precision: rule.numericPrecision ?? 'UNRESOLVED (no decimal precision rule)',
      minimum: rule.min ?? 'UNRESOLVED',
      maximum: rule.max ?? 'UNRESOLVED',
      dynamicRuleExpression: rule.dynamicRuleExpression,
    } : { status: 'UNRESOLVED (no literal rule mapped to this nested key)' },
    webPresence: { contractType: webPresent, serializer: keyCovered(key, new Set(), webSerialized), fieldSourceFiles: webProductFiles },
    mobilePresence: { contractType: mobilePresent, serializer: keyCovered(key, new Set(), mobileSerialized), fieldSourceFiles: mobileProductFiles },
    conditionalInclusion: key === 'specs.*' ? 'dynamic key iteration over specs object' : 'UNRESOLVED unless sourced from the conditional-field matrix',
    conditionalExclusion: key.startsWith('option_groups') || key.startsWith('recipes') || key.startsWith('opening_stock') ? 'mode-dependent builder rules require runtime confirmation' : 'UNRESOLVED',
    createBehavior: key === 'units' ? 'required array in ProductRequest; default/base-unit behavior requires runtime confirmation' : 'See ProductRequest rule; client defaults require field discovery',
    updateBehavior: key === 'units' ? 'optional on update; omitted preserves units in backend controller' : 'HTTP PUT; omitted request keys are not automatically equivalent to null',
    patchBehavior: 'No product PATCH route was discovered',
    clearingBehavior: key.startsWith('specs.') || ['storage_type', 'preferred_supplier_id', 'default_warehouse_id', 'default_shelf_life_days'].includes(key) ? 'Explicit null/empty serialization is field-specific; see regression and dynamic rule' : 'UNRESOLVED',
    serializationBehavior: { web: webPresent ? 'static request contract discovered; dynamic FormData fields separately flagged' : 'not statically discovered', mobile: mobilePresent ? 'static request contract discovered; dynamic FormData fields separately flagged' : 'not statically discovered' },
    persistence: dbField ? `Product::$fillable includes ${parentPath}` : 'Nested relationship, JSON, derived, or controller-managed persistence; inspect ProductController and migrations',
    historicalSnapshotBehavior: 'Product changes can affect future pricing/inventory workflows; historical snapshot effects not runtime-verified',
    financialEffect: isMoney ? 'Pricing or cost field; downstream report and snapshot effects require verification' : 'No direct field-level financial effect established',
    inventoryEffect: isInventory ? 'Inventory or unit field; stock and conversion effects require verification' : 'No direct field-level inventory effect established',
    permissionRequirement: 'manage_products (backend product CRUD route)',
    discrepancy: evidenceIsCurrent(previousFieldMatrix.sourceShas) && previous.discrepancy
      ? previous.discrepancy
      : (webPresent && mobilePresent ? 'Static presence only; no cross-client runtime equivalence evidence' : `Static key coverage differs: web=${webPresent}, mobile=${mobilePresent}`),
    financialRisk: previous.financialRisk || (isMoney ? 'MEDIUM: future sale/cost calculations may change' : 'UNRESOLVED'),
    inventoryRisk: previous.inventoryRisk || (isInventory ? 'MEDIUM: inventory balances or unit conversion may change' : 'UNRESOLVED'),
    securityRisk: previous.securityRisk || (['preferred_supplier_id', 'default_warehouse_id'].includes(key) ? 'Related entity scope and access must remain backend-authorized' : 'UNRESOLVED'),
    requiredCorrection: previous.requiredCorrection || 'Compare request, response, backend validation, and persistence for this key before claiming parity',
    requiredRegression: previous.requiredRegression || 'Create/edit/null/zero/false/empty-array/omitted-key cases, plus unrelated-field preservation',
    nativeEvidence: previous.nativeEvidence || 'BLOCKED: no native runtime evidence recorded',
    assignedPhase: previous.assignedPhase || 'Phase 01 discovery; implementation assigned after field impact review',
    exactTestedShas,
    status,
  };
});

const genericContractFields = backend.routes.flatMap((route) => {
  if (route.method === 'PUT' && /^\/products\/\{/.test(route.path)) return [];
  const action = route.controller && route.action ? backend.controllerActions[`${route.controller}@${route.action}`] : null;
  const requestName = action?.requestClass?.split('\\').pop();
  if (!requestName) return [];
  const rules = backend.validation[requestName] || [];
  const normalizedPath = normalizeRoute(route.path);
  const webCalls = web.services.filter((service) => service.method === route.method && service.normalizedPath === normalizedPath);
  const mobileCalls = mobile.services.filter((service) => service.method === route.method && service.normalizedPath === normalizedPath);
  const webCandidates = web.requestObjects.filter((candidate) => candidate.method === route.method && normalizeRoute(candidate.path) === normalizedPath);
  const mobileCandidates = mobile.requestObjects.filter((candidate) => candidate.method === route.method && normalizeRoute(candidate.path) === normalizedPath);
  const priorById = new Map(existingField.map((item) => [item.id, item]));
  return rules.map((rule) => {
    const id = `${route.method} ${route.path}::${rule.keyPath}`;
  const storedPrevious = priorById.get(id) || {};
  const previous = evidenceIsCurrent(previousFieldMatrix.sourceShas) ? storedPrevious : {};
    const clientPresence = (candidates, property) => {
      const known = candidates.some((candidate) => candidate.keys.includes(rule.keyPath));
      const dynamic = candidates.length === 0 || candidates.some((candidate) => candidate.dynamic?.length);
      if (known) return 'STATICALLY_PRESENT';
      if (dynamic) return 'UNRESOLVED';
      return 'STATICALLY_ABSENT';
    };
    const webPresence = clientPresence(webCandidates, 'web');
    const mobilePresence = clientPresence(mobileCandidates, 'mobile');
    const confirmedMissing = webPresence === 'STATICALLY_ABSENT' || mobilePresence === 'STATICALLY_ABSENT';
    return {
      ...previous,
      id,
      featureId: route.path.split('/').filter(Boolean)[0] || 'root',
      operationId: `${route.method} ${route.path}`,
      formId: route.method === 'POST' ? `${route.path.split('/').filter(Boolean)[0]}-create` : `${route.path.split('/').filter(Boolean)[0]}-edit`,
      fieldId: rule.keyPath,
      requestKeyPath: rule.keyPath,
      responseKeyPath: null,
      authoritativeSource: rule.source,
      webSource: webCalls.map((item) => item.source),
      mobileSource: mobileCalls.map((item) => item.source),
      backendValidation: {
        rawRules: rule.rawRules,
        type: rule.type,
        required: rule.required,
        requiredWhen: rule.requiredWhen,
        optional: rule.sometimes || !rule.required,
        nullable: rule.nullable,
        defaultValue: 'UNRESOLVED (no static default extracted)',
        enumValues: rule.allowedValues ?? 'UNRESOLVED (dynamic enum or no enum)',
        precision: rule.numericPrecision ?? 'UNRESOLVED',
        minimum: rule.min ?? 'UNRESOLVED',
        maximum: rule.max ?? 'UNRESOLVED',
        dynamicRuleExpression: rule.dynamicRuleExpression,
      },
      webPresence: { status: webPresence, requestObjectCandidates: webCandidates },
      mobilePresence: { status: mobilePresence, requestObjectCandidates: mobileCandidates },
      conditionalInclusion: rule.requiredWhen.length ? rule.requiredWhen : 'UNRESOLVED',
      conditionalExclusion: 'UNRESOLVED: runtime state and client builder conditions require execution',
      createBehavior: route.method === 'POST' ? 'Create request; backend rule shown above; effects require runtime verification' : 'Not a create operation',
      updateBehavior: ['PUT', 'PATCH'].includes(route.method) ? 'Omitted/null/empty behavior must be established from controller implementation' : 'Not an update operation',
      patchBehavior: route.method === 'PATCH' ? 'PATCH semantics not inferred from method name' : 'No matching PATCH operation',
      clearingBehavior: 'UNRESOLVED; distinguish omitted, null, empty string, zero, false and empty collection',
      serializationBehavior: { web: webPresence, mobile: mobilePresence },
      persistence: 'UNRESOLVED: inspect controller, domain service, model and database schema',
      historicalSnapshotBehavior: 'UNRESOLVED',
      financialEffect: 'UNRESOLVED: phase review required',
      inventoryEffect: 'UNRESOLVED: phase review required',
      permissionRequirement: route.middleware.filter((item) => /auth|permission|feature|plan|branch/i.test(item)),
      discrepancy: previous.discrepancy || (confirmedMissing ? `Static request object omits this validated field: web=${webPresence}, mobile=${mobilePresence}` : 'Client payload is passed through a dynamic builder; runtime capture and explicit mapping are required'),
      financialRisk: previous.financialRisk || 'UNRESOLVED',
      inventoryRisk: previous.inventoryRisk || 'UNRESOLVED',
      securityRisk: previous.securityRisk || 'UNRESOLVED',
      requiredCorrection: previous.requiredCorrection || 'Map this validated field to both client form and serializer or record why it is not applicable',
      requiredRegression: previous.requiredRegression || 'Test required/optional, null/empty/zero/false, conditional states, and persisted effect',
      nativeEvidence: previous.nativeEvidence || 'BLOCKED until native workflow evidence is recorded',
      assignedPhase: previous.assignedPhase || 'UNASSIGNED: phase triage required',
      exactTestedShas,
      status: previous.status || (confirmedMissing ? 'MISSING FIELD' : 'NOT TESTED'),
    };
  });
});

function readJson(name, fallback = null) {
  try { return JSON.parse(fs.readFileSync(path.join(outputRoot, name), 'utf8')); } catch { return fallback; }
}

function mergeOldMissing(current, previous, idField, idFn, description) {
  const ids = new Set(current.map(idFn));
  return [...current, ...previous.filter((item) => !ids.has(idFn(item))).map((item) => ({
    ...item,
    status: item.status || 'BLOCKED',
    discrepancy: item.discrepancy || description,
  }))];
}

const previousFeatureMatrix = readJson('MADAR-MOBILE-FEATURE-PARITY-MATRIX.json', { features: [] });
const previousFeature = previousFeatureMatrix.features || [];
const previousFeatureById = new Map(previousFeature.map((item) => [item.id, item]));
const features = backend.routes.map((route) => {
  const normalized = normalizeRoute(route.path);
  const id = `${route.method} ${route.path}`;
  const key = `${route.method} ${normalized}`;
  const webPresent = webRoutes.has(key);
  const mobilePresent = mobileRoutes.has(key);
  const storedPrevious = previousFeatureById.get(id) || {};
  const previous = evidenceIsCurrent(previousFeatureMatrix.sourceShas) ? storedPrevious : {};
  return {
    ...previous,
    id,
    featureId: route.path.split('/').filter(Boolean)[0] || 'root',
    backendRoute: route,
    webServiceSource: web.services.filter((item) => item.normalizedPath === normalized && item.method === route.method).map((item) => item.source),
    mobileServiceSource: mobile.services.filter((item) => item.normalizedPath === normalized && item.method === route.method).map((item) => item.source),
    webApiPresent: webPresent,
    mobileApiPresent: mobilePresent,
    formInventory: /products/.test(route.path) ? ['product-create', 'product-edit', 'raw-material-create', 'raw-material-edit'].map((formId) => ({ formId, sourceFiles: formId.startsWith('raw-material') ? mobileProductFiles : webProductFiles })) : [],
    navigationInventory: 'See MADAR-MOBILE-CONDITIONAL-FIELD-MATRIX and navigation AST inventory',
    permissionInventory: route.middleware.filter((middleware) => /auth|permission|feature/i.test(middleware)),
    stateStoreInventory: mobile.stores.map((item) => item.file),
    status: previous.status || (webPresent && mobilePresent ? 'NOT TESTED' : 'PARTIAL'),
    discrepancy: previous.discrepancy || (webPresent && mobilePresent ? 'Static route coverage only; request/response/runtime parity remains untested' : `Missing client API service match: web=${webPresent}, mobile=${mobilePresent}`),
    financialRisk: 'Product costs, prices, promotions and historical sale snapshots require independent checks',
    inventoryRisk: 'Units, stock tracking, opening stock, warehouses and recipe effects require independent checks',
    securityRisk: 'Backend requires auth, branch scope and manage_products on CRUD routes',
    assignedPhase: 'Phase 01 vertical slice and later module phases after rediscovery',
    exactTestedShas,
  };
});

const apiContracts = backend.routes.map((route) => {
  const normalized = normalizeRoute(route.path);
  const key = `${route.method} ${normalized}`;
  const action = route.controller && route.action ? backend.controllerActions[`${route.controller}@${route.action}`] : null;
  const requestName = action?.requestClass?.split('\\').pop();
  const rules = requestName ? backend.validation[requestName] || [] : [];
  return {
    id: `${route.method} ${route.path}`,
    method: route.method,
    path: route.path,
    normalizedPath: normalized,
    controller: route.controller,
    action: route.action,
    authorization: route.middleware,
    requestClass: action?.requestClass ?? null,
    validationFields: rules,
    responseResourceCandidates: action?.responseResources ?? [],
    webServices: web.services.filter((service) => service.method === route.method && service.normalizedPath === normalized),
    mobileServices: mobile.services.filter((service) => service.method === route.method && service.normalizedPath === normalized),
    requestObjectCandidates: [...web.requestObjects, ...mobile.requestObjects].filter((candidate) => candidate.method === route.method && normalizeRoute(candidate.path) === normalized),
    unresolved: [
      ...((action?.hasInlineValidation) ? ['Controller uses inline Request::validate rules; parser output is not yet linked to this operation'] : []),
      ...((action && !requestName && route.method !== 'GET' && route.method !== 'DELETE') ? ['No dedicated FormRequest class statically resolved for a mutating operation'] : []),
      ...((route.path.includes('*')) ? ['Wildcard route requires runtime resolution'] : []),
    ],
    status: 'NOT TESTED',
    exactTestedShas,
  };
});

const permissionMatrix = backend.routes.map((route) => {
  const featureId = route.path.split('/').filter(Boolean)[0] || 'root';
  const singular = featureId.replace(/ies$/i, 'y').replace(/s$/i, '');
  const featureNeedles = [...new Set([featureId.toLowerCase(), singular.toLowerCase()])].filter((token) => token.length >= 3);
  const belongsToFeature = (value) => featureNeedles.some((token) => String(value || '').toLowerCase().includes(token));
  return {
    id: `${route.method} ${route.path}`,
    featureId,
    operationId: `${route.method} ${route.path}`,
    backendRequirements: route.middleware.filter((middleware) => /auth|permission|feature|plan|branch/i.test(middleware)),
    webGuards: web.permissions.filter((item) => belongsToFeature(item.source)),
    mobileGuards: mobile.permissions.filter((item) => belongsToFeature(item.source)),
    mobileNavigation: mobile.navigation.filter((item) => belongsToFeature(`${item.routeName || ''} ${item.routePath || ''}`)),
    status: 'NOT TESTED',
    discrepancy: 'Route-scoped static guards are an AST-derived candidate; dynamic policy, per-user effective permission, and feature entitlements require runtime checks',
    source: route.source,
    exactTestedShas,
  };
});

const conditionalRows = [...web.forms, ...mobile.forms].map((field) => ({
  id: `${field.client}.${field.form}.${field.field}.${field.source}`,
  featureId: /product/i.test(field.form) ? 'products' : field.form.split('/').filter(Boolean)[1] || 'unclassified',
  formId: field.form,
  fieldId: field.field,
  component: field.component,
  label: field.label,
  boundStatePaths: field.boundStatePaths,
  conditions: field.conditions,
  requestKeyPath: null,
  dynamicGenerator: /Editor|Builder/.test(field.component),
  backendRuleReference: 'UNRESOLVED until a field-to-request mapping is explicitly established',
  sourceLocation: field.source,
  client: field.client,
  status: field.conditions.length ? 'PARTIAL' : 'NOT TESTED',
  discrepancy: field.conditions.length ? 'Condition discovered statically; execute all branches and inspect serialized request keys' : 'Default visibility only; feature/permission/branch conditions may exist upstream',
  assignedPhase: 'Phase 01 discovery; acceptance expands from rediscovered fields',
  exactTestedShas,
}));

const previousDataMatrix = readJson('MADAR-MOBILE-DATA-PRESERVATION-TESTS.json', { tests: [] });
const previousData = previousDataMatrix.tests || [];
const updateRoutes = backend.routes.filter((route) => ['PUT', 'PATCH'].includes(route.method));
const previousDataById = new Map(previousData.map((item) => [item.id, item]));
const dataTests = updateRoutes.map((route) => {
  const id = `${route.method} ${route.path}`;
  const storedPrevious = previousDataById.get(id) || {};
  const previous = evidenceIsCurrent(previousDataMatrix.sourceShas) ? storedPrevious : {};
  const product = /\/products\//.test(route.path) || route.path === '/products/:param';
  return {
    ...previous,
    id,
    featureId: route.path.split('/').filter(Boolean)[0] || 'root',
    operationId: id,
    entity: route.path.split('/').filter(Boolean)[0] || 'unknown',
    webSource: web.services.filter((item) => item.method === route.method && item.normalizedPath === normalizeRoute(route.path)).map((item) => item.source),
    mobileSource: mobile.services.filter((item) => item.method === route.method && item.normalizedPath === normalizeRoute(route.path)).map((item) => item.source),
    authoritativeSource: route.source,
    status: previous.status || 'NOT TESTED',
    scenario: previous.scenario || [
      `Create a fully configured ${product ? 'product/raw-material' : 'entity'} through Web with distinctive valid values for every applicable field.`,
      'Open the same record in Mobile; change exactly one visible field and save through the native UI.',
      'Reload through Web and compare every unrelated property against the pre-edit snapshot.',
      'Read authoritative persistence independently and verify financial, inventory, report, and history effects where applicable.',
      'Exercise omitted key, explicit null, empty string, zero, false, empty array, and unchanged existing value separately.',
    ],
    destructiveMethodSemantics: 'Must be established from route/controller behavior; HTTP PUT name alone does not prove replacement semantics',
    isolatedFixtureRequired: true,
    environmentalStatus: 'BLOCKED until an explicitly identified disposable QA tenant/API and native device are available',
    financialRisk: 'Inspect ledger, cost, price snapshots and reports as applicable',
    inventoryRisk: 'Inspect balances, conversions, warehouses and movement history as applicable',
    requiredEvidence: ['Web pre-edit snapshot', 'Mobile outgoing request', 'Backend validation response', 'Web post-edit reload', 'independent persisted record', 'native platform and device'],
    exactTestedShas,
  };
});
dataTests.push({
  id: 'LOCAL printer profiles and print-job preservation',
  featureId: 'printing',
  operationId: 'local-profile-upsert-and-legacy-claim',
  entity: 'device-local-printer-profiles-and-user-scoped-print-jobs',
  webSource: [],
  mobileSource: ['src/services/printing/printerProfiles.ts', 'src/services/printing/printQueue.ts', 'src/services/printing/printerScope.ts', 'src/services/printing/legacyPrinterRecovery.ts'],
  authoritativeSource: 'Mobile local storage contract; Backend KitchenPrinter is separate branch-scoped routing metadata.',
  status: 'PARTIAL',
  scenario: [
    'Seed distinctive TCP text/raster, Bluetooth, AirPrint, shared, branch-specific, disabled, custom Arabic/code-page, and unknown fields; change only the profile name through Mobile and compare every omitted property.',
    'Change only paper width and role/branch settings; verify custom port, character width, encoding, cut flag, enabled value, profile ID, and shared scope are preserved.',
    'Switch same-tenant employee, branch-restricted user, another tenant, and return to the original tenant; verify profile/job visibility follows the ownership matrix.',
    'Claim ambiguous legacy profiles/jobs only after manager confirmation; repeat and interrupt the claim; verify source data and payload snapshots remain and no output occurs.',
    'Run the same cases through a real Android/iOS installation and inspect durable storage after logout, process termination, and authentication expiry.',
  ],
  destructiveMethodSemantics: 'Device-local merge semantics: omitted/undefined profile keys preserve existing values; explicit null clears nullable connection fields; deactivation retains the profile and queue references.',
  isolatedFixtureRequired: true,
  environmentalStatus: 'PARTIAL: isolated storage-stub regressions pass; native AsyncStorage/SecureStore and Web-created profile comparison are blocked.',
  financialRisk: 'Low direct effect; queue retry must preserve historical receipt payload and sale identity and cannot replay sale/payment/inventory effects.',
  inventoryRisk: 'Low direct effect; missing or duplicate kitchen tickets remain an operational risk.',
  requiredEvidence: ['Profile and queue regression results', 'native account/branch switching', 'durable store before/after snapshots', 'authorized printer output when available', 'independent business transaction identity check'],
  exactTestedShas,
});

const previousDrift = readJson('MADAR-MOBILE-PLATFORM-DRIFT-REGISTER.json', {});
const changedFiles = Array.isArray(previousDrift.changedFiles) ? [...previousDrift.changedFiles] : [];
const newlyChangedFiles = [];
for (const name of ['backend', 'web', 'mobile']) {
  const old = previousDrift.sourceFingerprints?.[name] || {};
  const current = fingerprints[name];
  const names = new Set([...Object.keys(old), ...Object.keys(current)]);
  for (const file of names) {
    if (old[file] !== undefined && current[file] !== undefined && old[file] !== current[file]) {
      newlyChangedFiles.push({ platform: name, path: file, previousFingerprint: old[file], currentFingerprint: current[file], affectedModule: file.split('/').slice(0, 3).join('/'), phase: 'UNASSIGNED: phase-specific impact review required', criticality: /payment|sale|refund|inventory|auth|permission|offline|sync|pos|shift|financial|ledger|pricing|checkout|cost|charge/i.test(file) ? 'REVIEW IMMEDIATELY' : 'REVIEW', status: 'NEW SOURCE DRIFT' });
    } else if (old[file] === undefined && previousDrift.sourceFingerprints) {
      newlyChangedFiles.push({ platform: name, path: file, currentFingerprint: current[file], affectedModule: file.split('/').slice(0, 3).join('/'), phase: 'UNASSIGNED: newly discovered source', criticality: 'REVIEW', status: 'NEW SOURCE FILE' });
    } else if (old[file] !== undefined && current[file] === undefined) {
      newlyChangedFiles.push({ platform: name, path: file, previousFingerprint: old[file], affectedModule: file.split('/').slice(0, 3).join('/'), phase: 'UNASSIGNED: source removal impact review required', criticality: /payment|sale|refund|inventory|auth|permission|offline|sync|pos|shift|financial|ledger|pricing|checkout|cost|charge/i.test(file) ? 'REVIEW IMMEDIATELY' : 'REVIEW', status: 'SOURCE REMOVED' });
    }
  }
}
for (const change of newlyChangedFiles) {
  const alreadyRecorded = changedFiles.some((record) =>
    record.platform === change.platform && record.path === change.path &&
    (record.previousFingerprint ?? null) === (change.previousFingerprint ?? null) &&
    (record.currentFingerprint ?? null) === (change.currentFingerprint ?? null) && record.status === change.status,
  );
  if (!alreadyRecorded) changedFiles.push(change);
}
const driftRegister = {
  schemaVersion: 1,
  sourceShas,
  sourceFingerprints: fingerprints,
  changedFiles,
  routeCoverage: { backend: backend.routes.length, web: web.services.length, mobile: mobile.services.length },
  unresolved: [...new Set([...backend.unresolved, ...web.unresolved, ...mobile.unresolved])],
  driftPolicy: 'Any route, request, response, permission, feature-flag, financial, inventory, localization, or form-source fingerprint change triggers a rediscovery and phase-impact review. Counts above are derived during each run.',
};

const knownDefects = [
  {
    id: 'PRODUCT-EDIT-RAW-SPECS-PRESERVATION-001',
    featureId: 'products',
    operationId: 'products.update',
    formId: 'raw-material-edit',
    fieldId: 'specs.*',
    requestKeyPath: 'specs.*',
    responseKeyPath: 'specs',
    authoritativeSource: 'app/Http/Requests/ProductRequest.php and app/Http/Controllers/ProductController.php::update',
    webSource: webProductFiles,
    mobileSource: mobileProductFiles,
    status: 'PARTIAL',
    discrepancy: 'Mobile rebuilt the specs map from its visible fields while the Backend replaced the stored specs object. Any other valid spec key was silently lost. The focused correction preserves unedited keys and serializes explicit null/zero; Web/native persistence remains unverified.',
    financialRisk: 'Low direct effect; product attributes can inform procurement and reports.',
    inventoryRisk: 'Low direct effect; shelf-life and expiry metadata can affect handling.',
    securityRisk: 'Backend manage_products authorization remains authoritative.',
    requiredCorrection: 'Implemented preservation of unedited spec keys and explicit clears for Mobile-owned spec and raw-material fields.',
    requiredRegression: 'src/utils/productRawMaterialSpecs.spec.ts plus Web-created record edit-preservation scenario.',
    nativeEvidence: 'BLOCKED: no Android device or available iOS simulator discovered.',
    assignedPhase: 'Phase 01 vertical slice',
    exactTestedShas,
  },
  {
    id: 'PRODUCT-UNIT-SELLING-PRICE-PARITY-001',
    featureId: 'products',
    operationId: 'products.update',
    formId: 'product-create-and-edit',
    fieldId: 'units.*.selling_price',
    requestKeyPath: 'units.*.selling_price',
    responseKeyPath: 'units.*.selling_price',
    authoritativeSource: 'app/Http/Requests/ProductRequest.php units.*.selling_price and ProductController::update unit upsert',
    webSource: webProductFiles,
    mobileSource: mobileProductFiles,
    status: 'PARTIAL',
    discrepancy: 'Web exposes and serializes optional non-base unit selling prices. Mobile previously omitted the field. Mobile now hydrates, edits and serializes it; persisted backend and native outcomes remain unverified.',
    financialRisk: 'HIGH: alternate-unit sale totals can use this price.',
    inventoryRisk: 'MEDIUM: alternate-unit quantity conversions must remain correct.',
    securityRisk: 'Backend manage_products authorization remains authoritative.',
    requiredCorrection: 'Implemented non-base unit price input, zero/blank distinction, two-decimal client validation and request serialization.',
    requiredRegression: 'src/utils/productRawMaterialSpecs.spec.ts covers zero, empty, negative and precision boundaries; add isolated Web/Mobile persisted edit proof.',
    nativeEvidence: 'BLOCKED: no Android device or available iOS simulator discovered.',
    assignedPhase: 'Phase 01 vertical slice',
    exactTestedShas,
  },
  {
    id: 'OFFLINE-SIGNED-SERVICE-CHARGE-SNAPSHOT-001',
    featureId: 'pos-offline-sync',
    operationId: 'POST /sync/offline-orders',
    formId: 'pos-checkout',
    fieldId: 'service_charge_policy_snapshot',
    requestKeyPath: 'service_charge_policy_snapshot',
    responseKeyPath: 'service_charge_policy_snapshot',
    authoritativeSource: 'app/Http/Controllers/Api/SyncController.php::pullPosData and pushOfflineOrders; app/Services/Offline/ServiceChargePricingSnapshotService.php',
    webSource: ['src/store/posStore.ts (signed snapshot retained on queued receipt)'],
    mobileSource: ['src/types/api.ts::PosCatalog', 'src/store/posStore.ts::applyCatalogToState', 'src/services/offline/offlineCheckout.ts::saveOfflinePosOrder', 'src/utils/serviceChargePolicySnapshot.ts'],
    status: 'PARTIAL',
    discrepancy: 'Mobile now retains the server-signed token in POS catalog state and stamps it only onto the immutable offline receipt; online sales remain unchanged. Client unit coverage passes, but token expiry, shift/branch binding, server verification, settings drift, retry identity, persisted financial/inventory effects, and native queue execution remain unverified. Historical recovery remains disabled.',
    financialRisk: 'HIGH: legitimate offline sales can remain unposted after service-charge settings drift; Backend fails closed rather than repricing.',
    inventoryRisk: 'MEDIUM: an unposted sale also delays authoritative inventory consumption.',
    securityRisk: 'Historical recovery requires manager authorization and a globally disabled-by-default feature flag; do not enable it to hide the gap.',
    requiredCorrection: 'Verify the newly implemented token propagation against Backend signed-snapshot cases for expiration, shift/branch mismatch, settings drift, missing token, retry identity, and exact-one-sale/inventory effects. Keep historical recovery disabled unless separately approved.',
    requiredRegression: 'Isolated Web/Mobile fixtures for verified token, expired/invalid token, branch/shift mismatch, settings drift, missing token, preserved retry identity, and exact-one-sale/inventory effects.',
    nativeEvidence: 'BLOCKED: no Android/iOS runtime or disposable QA tenant available.',
    assignedPhase: 'Phase 01 critical follow-up; offline parity claim blocked until corrected and runtime verified.',
    exactTestedShas,
  },
  {
    id: 'OFFLINE-STRUCTURED-CONFLICT-QUARANTINE-001',
    featureId: 'pos-offline-sync',
    operationId: 'POST /sync/offline-orders',
    formId: 'failed-offline-orders',
    fieldId: 'code / allowed_actions',
    requestKeyPath: null,
    responseKeyPath: 'code,allowed_actions',
    authoritativeSource: 'app/Support/OfflineSyncConflictException.php::toArray and app/Http/Controllers/Api/SyncController.php::pushOfflineOrders',
    webSource: ['src/services/offlineSyncConflictPolicy.ts', 'src/store/posStore.ts (structured conflict quarantine)'],
    mobileSource: ['src/services/sync/syncEngine.ts', 'src/services/offline/posOrders.ts'],
    status: 'PARTIAL',
    discrepancy: 'Mobile now persists Backend conflict code/allowed actions and keeps conflicts blocked unless retry_unchanged is explicitly permitted. Manual review/reconciliation UX remains absent; failed queue rows are retained.',
    financialRisk: 'HIGH: divergent receipt identities must not be blindly retried or silently discarded.',
    inventoryRisk: 'HIGH: a conflict can represent a sale already posted under a different local receipt snapshot.',
    securityRisk: 'Only Backend-provided allowed actions authorize unchanged retry; operator recovery endpoints remain Backend-authorized.',
    requiredCorrection: 'Add a review/quarantine UI with diagnostic export and audited, permission-gated recovery after source rediscovery; retain local/server identity evidence.',
    requiredRegression: 'Conflict without retry action stays queued and is excluded from periodic/manual retry; retry_unchanged conflicts remain retryable; no queue deletion before server proof.',
    nativeEvidence: 'BLOCKED: no Android/iOS runtime available.',
    assignedPhase: 'Phase 01 safety containment; full recovery workflow remains unassigned and must be rediscovered.',
    exactTestedShas,
  },
  {
    id: 'OFFLINE-SESSION-QUEUE-OWNER-ISOLATION-001',
    featureId: 'offline-sync',
    operationId: 'logout/login and offline queue display/sync',
    formId: null,
    fieldId: 'owner_user_id / owner_tenant_slug',
    requestKeyPath: 'owner_user_id,owner_tenant_slug (local metadata only)',
    responseKeyPath: null,
    authoritativeSource: 'Mobile local storage lifecycle and signed-in session identity; Backend authorization remains authoritative when queued requests are eventually sent.',
    webSource: ['src/services/session/clearLocalSessionData.ts equivalent flows represented in Web offline receipt ownership and reconcile logic'],
    mobileSource: ['src/services/session/clearLocalSessionData.ts', 'src/services/offline/posOrders.ts', 'src/services/offline/queue.ts', 'src/services/offline/tableOps.ts', 'src/utils/offlineOwnership.ts'],
    status: 'PARTIAL',
    discrepancy: 'Session cleanup previously removed pending sale, mutation, and table-operation queues. Mobile now preserves those keys and stamps new rows with user/tenant ownership; queue display and automatic sync fail closed for foreign or unowned records. Legacy POS rows may use cashier_id only when both row and active session are unscoped; tenantless legacy rows remain retained but parked under a tenant-scoped session. Native logout/login/re-auth lifecycle and AsyncStorage failure paths are not exercised.',
    financialRisk: 'HIGH: deleting a legitimate pending receipt loses an offline sale; sending another user tenant’s row can create a cross-session financial action.',
    inventoryRisk: 'HIGH: pending POS sales affect stock only after authoritative posting.',
    securityRisk: 'HIGH: owner and normalized tenant must match before disclosure or synchronization; ownerless legacy rows remain parked.',
    requiredCorrection: 'Retain fail-closed ownership and run native logout/re-auth, cross-tenant same-user, same-tenant different-user, restart, and storage-failure scenarios before release.',
    requiredRegression: 'src/utils/offlineOwnership.spec.ts and src/utils/sessionStoragePolicy.spec.ts; add AsyncStorage-backed lifecycle coverage when native integration harness is available.',
    nativeEvidence: 'BLOCKED: no Android/iOS runtime or disposable QA tenant available.',
    assignedPhase: 'Phase 01 containment; release acceptance remains blocked.',
    exactTestedShas,
  },
  {
    id: 'PRINT-SESSION-CLEANUP-PROFILE-QUEUE-RETENTION-001',
    featureId: 'printing',
    operationId: 'logout/login and printer configuration retention',
    formId: 'printer-management',
    fieldId: 'printerProfiles / printJobsQueue',
    requestKeyPath: null,
    responseKeyPath: null,
    authoritativeSource: 'Mobile app-local persistence and session cleanup behavior.',
    webSource: [],
    mobileSource: ['src/services/session/clearLocalSessionData.ts', 'src/services/storage/keys.ts', 'src/services/printing/printerProfiles.ts', 'src/services/printing/printQueue.ts'],
    status: 'PARTIAL',
    discrepancy: 'Phase 02 adds tenant/device profile scope, tenant/device/employee queue and diagnostics scope, branch snapshots/guards, explicit confirmed legacy claims, and preservation tests. Native AsyncStorage/SecureStore, logout/account switching, process interruption, and physical printer behavior remain unverified.',
    financialRisk: 'LOW direct effect; receipt payload privacy and duplicate output still require native queue lifecycle and printer verification.',
    inventoryRisk: 'LOW direct effect; an incorrectly routed or duplicated kitchen ticket remains an operational risk.',
    securityRisk: 'MEDIUM: owner and branch checks are implemented and storage-stub tested; effective per-user authorization and cross-tenant behavior require real native sessions.',
    requiredCorrection: 'Phase 02 implementation is in place: profiles use tenant/device scope; jobs and diagnostics add employee scope; legacy rows require explicit manager confirmation and are never auto-printed. Complete native account/branch-switch, durable-store upgrade, and active-worker interruption checks before release.',
    requiredRegression: 'src/services/printing/printerProfiles.spec.ts; src/services/printing/printQueue.spec.ts; src/services/printing/printerExecutionSnapshot.spec.ts; native logout/relogin, tenant/user/branch switch, app-termination, and authorized-printer cases.',
    nativeEvidence: 'BLOCKED: isolated QA tenant exists, but Android SDK/device, full Xcode/iOS Simulator, native UI session, and authorized QA printer are unavailable.',
    assignedPhase: 'Phase 02; native ownership and physical printer acceptance remain open.',
    exactTestedShas,
  },
  {
    id: 'FIN1-SHIFT-CLOSE-DEFERRED-BOOK1-WARNING-001',
    featureId: 'shift-close-financial-reconciliation',
    operationId: 'POST /shifts/{id}/close',
    formId: 'close-shift',
    fieldId: 'book1_adjustment_deferred',
    requestKeyPath: null,
    responseKeyPath: 'data.book1_adjustment_deferred',
    authoritativeSource: 'app/Http/Controllers/ShiftController.php close response and app/Services/ShiftService.php FIN-1 reconciliation status',
    webSource: ['src/pages/POS/components/CloseShiftModal.tsx'],
    mobileSource: ['src/api/shifts.ts::ShiftCloseResponseData', 'src/components/shifts/CloseShiftSheet.tsx'],
    status: 'PARTIAL',
    discrepancy: 'Mobile previously ignored the Backend deferred-adjustment response. It now shows a localized warning after a successful close when book1_adjustment_deferred is true. Ledger/report outcome and native presentation are not verified in Mobile.',
    financialRisk: 'HIGH: user must not mistake deferred financial reconciliation for a posted variance adjustment.',
    inventoryRisk: 'LOW direct inventory effect.',
    securityRisk: 'Backend shift permissions and ledger reconciliation remain authoritative.',
    requiredCorrection: 'Verify the warning and unchanged Backend ledger/report effects against FIN-1 legacy, ownership-unproven, and verified-close cases on a native QA environment.',
    requiredRegression: 'Response-type regression and Web-supported close fixtures; add native component workflow coverage when harness is available.',
    nativeEvidence: 'BLOCKED: no Android/iOS runtime or isolated financial QA tenant available.',
    assignedPhase: 'Phase 01 financial-risk containment; runtime proof blocked.',
    exactTestedShas,
  },
];
const previousDefects = readJson('MADAR-MOBILE-DEFECT-REGISTER.json', { defects: [] }).defects || [];
const knownDefectIds = new Set(knownDefects.map((item) => item.id));
const defects = [
  ...previousDefects.filter((item) => !knownDefectIds.has(item.id)),
  ...knownDefects.map((item) => ({ ...(previousDefects.find((old) => old.id === item.id) || {}), ...item })),
];

const allUnresolved = [...new Set([
  ...backend.unresolved,
  ...web.unresolved,
  ...mobile.unresolved,
  'Backend app/Services, app/Support, and app/Policies are fingerprinted for drift, but service-layer side effects and effective authorization are not semantically extracted; review changed classes and verify runtime behavior.',
  'Dynamic Laravel policies, implicit model casts, observer/service side effects and database migrations require backend runtime confirmation.',
  'Runtime HTTP headers, validation messages, response normalization, offline retries and persisted effects are not statically provable.',
  'Conditional form branches dependent on permissions, tenant/branch settings, feature flags, product types, units, warehouses and payment methods require scenario execution.',
])];

const outputs = {
  'MADAR-MOBILE-FEATURE-PARITY-MATRIX.json': { schemaVersion: 1, sourceShas, discovery: 'AST-discovered Backend product routes matched to Web/Mobile API services; dynamic and runtime coverage is explicitly unresolved. Local printing profiles and jobs are tracked as a separate device-local feature.', features: mergeOldMissing([...features, {
    id: 'LOCAL printer setup, management, and queue', featureId: 'printing', backendRoute: null,
    webServiceSource: [], mobileServiceSource: ['src/screens/settings/PrinterProfileFormScreen.tsx', 'src/screens/settings/PrinterProfilesScreen.tsx', 'src/screens/settings/PrintQueueScreen.tsx', 'src/services/printing/printerProfiles.ts', 'src/services/printing/printQueue.ts'],
    webApiPresent: false, mobileApiPresent: false,
    formInventory: ['Typed profile fields and detected conditional form branches are inventoried in MADAR-MOBILE-PRINTER-CONFIGURATION-MATRIX.json'],
    navigationInventory: ['SettingsScreen -> PrinterProfiles -> PrinterProfileForm / PrintQueue / PrinterDiagnostics'],
    permissionInventory: ['manage_branches OR manage_settings for local profile management'], stateStoreInventory: ['src/store/printStore.ts', 'src/store/authStore.ts', 'src/store/branchStore.ts'],
    status: 'PARTIAL', discrepancy: 'Six-step setup and explicit tenant/device/branch/user ownership are implemented with automated storage-stub regressions; native UI, durable-store lifecycle, Web/Mobile runtime comparison, and physical printing remain blocked.',
    financialRisk: 'No sale or payment is created by setup; retry preserves the original transaction identity. Live financial and inventory effects remain unverified.',
    inventoryRisk: 'A missing or duplicated kitchen print could affect operations; uncertain delivery is not automatically replayed.',
    securityRisk: 'Profiles are tenant/device scoped; jobs and diagnostics add employee scope. Effective permissions and cross-tenant behavior still require real-session QA.',
    assignedPhase: 'Phase 02; native and physical acceptance remain open.', exactTestedShas,
  }], previousFeature, 'id', (item) => item.id, 'Previously discovered route not present in the latest static scan; review source change and retain history.') },
  'MADAR-MOBILE-FIELD-PARITY-MATRIX.json': { schemaVersion: 1, sourceShas, discovery: 'Backend FormRequest rule arrays parsed with nikic/PHP-Parser; TypeScript API DTOs, call arguments, and FormData append keys parsed with the TypeScript compiler API. Client payload variables and nested runtime-generated keys remain unresolved until exact source-to-request mapping is established.', detectedFieldAliases: uniqueDetectedFieldAliases, fields: mergeOldMissing([...fields, ...genericContractFields], existingField, 'id', (item) => item.id, 'Previously discovered key absent from current scan; review rename, deletion, alias, or dynamic generation.') },
  'MADAR-MOBILE-API-CONTRACT-MATRIX.json': { schemaVersion: 1, sourceShas, backendRoutes: backend.routes, webServices: web.services, mobileServices: mobile.services, backendValidationByFormRequest: backend.validation, backendControllerActions: backend.controllerActions, responseResourceFields: backend.resources, mobileResponseTypes: mobile.types, webResponseTypes: web.types, webValidationSchemas: web.validationSchemas, mobileValidationSchemas: mobile.validationSchemas, webResponseNormalizers: web.responseNormalizers, mobileResponseNormalizers: mobile.responseNormalizers, unresolved: allUnresolved, status: 'PARTIAL' },
  'MADAR-MOBILE-CONDITIONAL-FIELD-MATRIX.json': { schemaVersion: 1, sourceShas, fields: conditionalRows, navigation: mobile.navigation, webRoutes: web.navigation, featureFlags: [...web.featureFlags, ...mobile.featureFlags], localizationInventory, unresolved: allUnresolved },
  'MADAR-MOBILE-PERMISSION-PARITY-MATRIX.json': { schemaVersion: 1, sourceShas, operations: [...permissionMatrix, {
    id: 'LOCAL printer profile management', featureId: 'printing', operationId: 'local-profile-create-edit-disable-and-legacy-claim',
    backendRequirements: [], webGuards: [], mobileGuards: ['manage_branches OR manage_settings via hasPermission and assertCanManagePrinterProfiles'],
    mobileNavigation: ['PrinterProfiles', 'PrinterProfileForm'], status: 'PARTIAL',
    discrepancy: 'Static guard and storage-stub permission denial are verified; effective role, branch, global-view, and feature entitlement behavior requires native session execution.',
    source: 'src/services/printing/printerScope.ts::assertCanManagePrinterProfiles', exactTestedShas,
  }], discoveredMobilePermissionCalls: mobile.permissions, discoveredWebPermissionCalls: web.permissions, unresolved: 'Effective per-user permissions and plan/feature entitlement behavior require runtime verification.' },
  'MADAR-MOBILE-DATA-PRESERVATION-TESTS.json': { schemaVersion: 1, sourceShas, tests: mergeOldMissing(dataTests, previousData, 'id', (item) => item.id, 'Previously discovered update operation not present after scan; review route deletion or source parser coverage.') },
  'MADAR-MOBILE-PLATFORM-DRIFT-REGISTER.json': driftRegister,
  'MADAR-MOBILE-DEFECT-REGISTER.json': { schemaVersion: 1, sourceShas, defects, unresolved: allUnresolved },
};

const failures = [];
for (const name of matrixNames) {
  const destination = path.join(outputRoot, name);
  const content = `${JSON.stringify(outputs[name], null, 2)}\n`;
  if (write) {
    fs.mkdirSync(outputRoot, { recursive: true });
    fs.writeFileSync(destination, content);
  } else {
    let existing = '';
    try { existing = fs.readFileSync(destination, 'utf8'); } catch { /* missing baseline is drift */ }
    if (existing.trim() !== content.trim()) failures.push(name);
  }
}

const count = (value) => Object.keys(value).length;
console.log(JSON.stringify({
  mode: write ? 'discover/write' : 'check/read-only',
  repositoryShas: Object.fromEntries(Object.entries(repositoryStates).map(([name, state]) => [name, { head: state.head, originMain: state.originMain, branch: state.branch }])),
  sourceShas,
  derived: {
    backendRoutes: backend.routes.length,
    webApiServices: web.services.length,
    mobileApiServices: mobile.services.length,
    productValidationKeys: (backend.product.requestRules || []).length,
    productFieldRows: fields.length,
    conditionalFormFields: conditionalRows.length,
    updateOperations: updateRoutes.length,
    unresolved: allUnresolved.length,
    platformSourceFileCounts: Object.fromEntries(Object.entries(fingerprints).map(([key, value]) => [key, count(value)])),
  },
  changedFilesSincePreviousScan: changedFiles.length,
  mainReadiness,
  staleMatrices: failures,
  status: failures.length ? 'DRIFT: regenerate matrices and review new discoveries' : mainReadinessFailures.length ? `SOURCE STATE NOT READY: ${mainReadinessFailures.join(', ')}` : 'STRUCTURE CURRENT; runtime parity remains PARTIAL until evidence is recorded',
}, null, 2));

if (check && (failures.length || mainReadinessFailures.length)) process.exit(1);
