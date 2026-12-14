<?php

declare(strict_types=1);

use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\Stmt;
use PhpParser\NodeTraverser;
use PhpParser\NodeVisitorAbstract;
use PhpParser\ParserFactory;
use PhpParser\PrettyPrinter\Standard;

$backend = realpath($argv[1] ?? '');
if ($backend === false || ! is_file($backend.'/vendor/autoload.php')) {
    fwrite(STDERR, "Backend path must contain vendor/autoload.php\n");
    exit(2);
}
require $backend.'/vendor/autoload.php';

$parser = (new ParserFactory())->createForNewestSupportedVersion();
$printer = new Standard();

function parseFile(string $path, $parser): array
{
    $code = file_get_contents($path);
    if ($code === false) {
        return [];
    }
    try {
        return $parser->parse($code) ?? [];
    } catch (Throwable $error) {
        return ['_parse_error' => $error->getMessage()];
    }
}

function nodeName($node): string
{
    if ($node instanceof Node\Identifier) return $node->toString();
    if ($node instanceof Node\Name) return $node->toString();
    if ($node instanceof Node\Scalar\String_) return $node->value;
    return '';
}

function scalarValue($node): ?string
{
    if ($node instanceof Node\Scalar\String_) return $node->value;
    if ($node instanceof Node\Scalar\LNumber || $node instanceof Node\Scalar\DNumber) return (string) $node->value;
    return null;
}

function arrayStrings($node): array
{
    if (! $node instanceof Expr\Array_) return [];
    $values = [];
    foreach ($node->items as $item) {
        if ($item === null) continue;
        $value = scalarValue($item->value);
        if ($value !== null) $values[] = $value;
    }
    return $values;
}

function middlewareValues($node, $printer): array
{
    if (! $node instanceof Expr\Array_) return [];
    $values = [];
    foreach ($node->items as $item) {
        if ($item === null) continue;
        $value = scalarValue($item->value);
        if ($value !== null) $values[] = $value;
        elseif ($item->value instanceof Expr\ClassConstFetch) $values[] = $printer->prettyPrintExpr($item->value);
    }
    return $values;
}

function walk($node, callable $visit): void
{
    if (is_array($node)) {
        foreach ($node as $item) walk($item, $visit);
        return;
    }
    if (! $node instanceof Node) return;
    $visit($node);
    foreach ($node->getSubNodeNames() as $name) {
        $child = $node->$name;
        if (is_array($child)) {
            foreach ($child as $item) walk($item, $visit);
        } else {
            walk($child, $visit);
        }
    }
}

function routeChainMetadata($node, $printer): array
{
    $middleware = [];
    $prefix = '';
    $dynamic = [];
    while ($node instanceof Expr\MethodCall) {
        $name = nodeName($node->name);
        $arg = $node->args[0]->value ?? null;
        if ($name === 'middleware') {
            if ($arg instanceof Expr\Array_) $middleware = array_merge($middleware, middlewareValues($arg, $printer));
            elseif (($value = scalarValue($arg)) !== null) $middleware[] = $value;
            else $dynamic[] = 'middleware at line '.$node->getStartLine();
        } elseif ($name === 'prefix') {
            $prefixValue = scalarValue($arg);
            if ($prefixValue !== null) $prefix = $prefixValue.$prefix;
            else $dynamic[] = 'route prefix at line '.$node->getStartLine();
        }
        $node = $node->var;
    }
    if ($node instanceof Expr\StaticCall) {
        $name = nodeName($node->name);
        $arg = $node->args[0]->value ?? null;
        if ($name === 'middleware') {
            if ($arg instanceof Expr\Array_) $middleware = array_merge($middleware, middlewareValues($arg, $printer));
            elseif (($value = scalarValue($arg)) !== null) $middleware[] = $value;
            else $dynamic[] = 'middleware at line '.$node->getStartLine();
        } elseif ($name === 'prefix') {
            $prefixValue = scalarValue($arg);
            if ($prefixValue !== null) $prefix = $prefixValue.$prefix;
            else $dynamic[] = 'route prefix at line '.$node->getStartLine();
        }
    }
    return [$middleware, $prefix, $dynamic];
}

function routeAction($node, $printer): array
{
    if (! $node instanceof Expr\Array_ || count($node->items) < 2) return ['controller' => null, 'method' => null];
    $controller = $node->items[0]->value ?? null;
    $method = $node->items[1]->value ?? null;
    $controllerName = $controller instanceof Expr\ClassConstFetch
        ? nodeName($controller->class)
        : (scalarValue($controller) ?? null);
    return ['controller' => $controllerName, 'method' => scalarValue($method)];
}

function routeRows(array $nodes, $printer): array
{
    $routes = [];
    $dynamic = [];
    $verbs = ['get', 'post', 'put', 'patch', 'delete', 'options', 'any', 'match', 'resource', 'apiResource'];

    $visit = function ($node, array $middleware = [], string $prefix = '') use (&$visit, &$routes, &$dynamic, $printer, $verbs): void {
        if (! $node instanceof Node) return;
        if ($node instanceof Expr\MethodCall && nodeName($node->name) === 'group') {
            [$moreMiddleware, $morePrefix, $groupDynamic] = routeChainMetadata($node->var, $printer);
            $dynamic = array_merge($dynamic, $groupDynamic);
            $closure = $node->args[0]->value ?? null;
            if ($closure instanceof Expr\Closure) {
                foreach ($closure->stmts as $statement) {
                    $visit($statement, array_merge($middleware, $moreMiddleware), $prefix.$morePrefix);
                }
            } elseif ($closure instanceof Expr\ArrowFunction) {
                $visit($closure->expr, array_merge($middleware, $moreMiddleware), $prefix.$morePrefix);
            }
            return;
        }

        if ($node instanceof Expr\StaticCall && strtolower(nodeName($node->name)) !== ''
            && in_array(strtolower(nodeName($node->name)), array_map('strtolower', $verbs), true)
            && strtolower(nodeName($node->class)) === 'route') {
            $verb = strtoupper(nodeName($node->name));
            $path = scalarValue($node->args[0]->value ?? null);
            if ($path === null) {
                $dynamic[] = 'dynamic route path at line '.$node->getStartLine();
            } else {
                $action = routeAction($node->args[1]->value ?? null, $printer);
                $routes[] = [
                    'method' => $verb,
                    'path' => $prefix.$path,
                    'controller' => $action['controller'],
                    'action' => $action['method'],
                    'middleware' => array_values(array_unique($middleware)),
                    'source' => 'routes/api.php:'.$node->getStartLine(),
                ];
            }
        }

        foreach ($node->getSubNodeNames() as $name) {
            $child = $node->$name;
            if (is_array($child)) {
                foreach ($child as $item) $visit($item, $middleware, $prefix);
            } else {
                $visit($child, $middleware, $prefix);
            }
        }
    };

    foreach ($nodes as $node) $visit($node);
    return [$routes, array_values(array_unique($dynamic))];
}

function scalarArrayPaths($node, string $prefix = ''): array
{
    if (! $node instanceof Expr\Array_) return [];
    $out = [];
    foreach ($node->items as $item) {
        if ($item === null || $item->key === null) continue;
        $key = scalarValue($item->key);
        if ($key === null) continue;
        $path = $prefix === '' ? $key : $prefix.'.'.$key;
        $out[] = ['path' => $path, 'line' => $item->getStartLine()];
        if ($item->value instanceof Expr\Array_) {
            $out = array_merge($out, scalarArrayPaths($item->value, $path));
        }
    }
    return $out;
}

function extractRuleArrays(array $nodes, string $relativePath, $printer): array
{
    $classes = [];
    walk($nodes, function ($node) use (&$classes, $relativePath, $printer): void {
        if (! $node instanceof Stmt\ClassLike || $node->name === null) return;
        $className = $node->name->toString();
        foreach ($node->stmts as $method) {
            if (! $method instanceof Stmt\ClassMethod || $method->name->toString() !== 'rules') continue;
            walk($method->stmts ?? [], function ($child) use (&$classes, $className, $relativePath, $printer): void {
                if (! $child instanceof Stmt\Return_ || ! $child->expr instanceof Expr\Array_) return;
                foreach ($child->expr->items as $item) {
                    if ($item === null) continue;
                    $key = scalarValue($item->key);
                    if ($key === null) continue;
                    $raw = $item->value instanceof Node\Scalar\String_
                        ? $item->value->value
                        : $printer->prettyPrintExpr($item->value);
                    $literal = $item->value instanceof Node\Scalar\String_;
                    $parts = preg_split('/[|,]/', $raw) ?: [];
                    $ruleNames = array_values(array_filter(array_map(static fn ($part) => trim(explode(':', trim($part), 2)[0]), $parts)));
                    $min = $max = $precision = null;
                    $allowed = null;
                    foreach ($parts as $part) {
                        $part = trim($part);
                        if (preg_match('/^(min|max|decimal):(.+)$/', $part, $match)) {
                            if ($match[1] === 'min') $min = $match[2];
                            if ($match[1] === 'max') $max = $match[2];
                            if ($match[1] === 'decimal') $precision = $match[2];
                        }
                        if (str_starts_with($part, 'in:')) $allowed = explode(',', substr($part, 3));
                    }
                    $types = array_intersect($ruleNames, ['string', 'integer', 'numeric', 'boolean', 'array', 'date', 'uuid', 'image', 'file']);
                    $classes[$className][] = [
                        'keyPath' => $key,
                        'rawRules' => $raw,
                        'ruleNames' => $ruleNames,
                        'type' => count($types) === 1 ? reset($types) : (count($types) > 1 ? array_values($types) : 'unknown'),
                        'required' => in_array('required', $ruleNames, true),
                        'requiredWhen' => array_values(array_filter($ruleNames, static fn ($rule) => str_starts_with($rule, 'required_'))),
                        'sometimes' => in_array('sometimes', $ruleNames, true),
                        'nullable' => in_array('nullable', $ruleNames, true),
                        'min' => $min,
                        'max' => $max,
                        'numericPrecision' => $precision,
                        'allowedValues' => $allowed,
                        'dynamicRuleExpression' => ! $literal,
                        'source' => $relativePath.':'.$item->getStartLine(),
                    ];
                }
            });
        }
    });
    return $classes;
}

function extractModelFillable(array $nodes): array
{
    $fillable = [];
    walk($nodes, function ($node) use (&$fillable): void {
        if (! $node instanceof Stmt\PropertyProperty || $node->name->toString() !== 'fillable') return;
        $fillable = array_merge($fillable, arrayStrings($node->default));
    });
    return array_values(array_unique($fillable));
}

function extractArrayFields(array $nodes, $printer): array
{
    $fields = [];
    walk($nodes, function ($node) use (&$fields, $printer): void {
        if (! $node instanceof Stmt\ClassMethod || $node->name->toString() !== 'toArray') return;
        walk($node->stmts ?? [], function ($child) use (&$fields): void {
            if (! $child instanceof Expr\Array_) return;
            $fields = array_merge($fields, scalarArrayPaths($child));
        });
    });
    $unique = [];
    foreach ($fields as $field) $unique[$field['path']] = $field;
    return array_values($unique);
}

$routeAst = parseFile($backend.'/routes/api.php', $parser);
[$routes, $routeUnresolved] = routeRows(is_array($routeAst) ? $routeAst : [], $printer);

$validation = [];
$parseErrors = [];
$requestFiles = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($backend.'/app/Http/Requests'));
foreach ($requestFiles as $file) {
    if (! $file->isFile() || $file->getExtension() !== 'php') continue;
    $relative = substr($file->getPathname(), strlen($backend) + 1);
    $nodes = parseFile($file->getPathname(), $parser);
    if (isset($nodes['_parse_error'])) {
        $parseErrors[] = ['source' => $relative, 'error' => $nodes['_parse_error']];
        continue;
    }
    $validation = array_merge_recursive($validation, extractRuleArrays($nodes, $relative, $printer));
}

$resourceFields = [];
$resourceFiles = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($backend.'/app/Http/Resources'));
foreach ($resourceFiles as $file) {
    if (! $file->isFile() || $file->getExtension() !== 'php') continue;
    $relative = substr($file->getPathname(), strlen($backend) + 1);
    $nodes = parseFile($file->getPathname(), $parser);
    if (isset($nodes['_parse_error'])) {
        $parseErrors[] = ['source' => $relative, 'error' => $nodes['_parse_error']];
        continue;
    }
    $class = pathinfo($file->getFilename(), PATHINFO_FILENAME);
    $resourceFields[$class] = extractArrayFields($nodes, $printer);
}

$modelAst = parseFile($backend.'/app/Models/Product.php', $parser);
$productFillable = extractModelFillable(is_array($modelAst) ? $modelAst : []);
$productResourceAst = parseFile($backend.'/app/Http/Resources/ProductResource.php', $parser);
$productResponseFields = extractArrayFields(is_array($productResourceAst) ? $productResourceAst : [], $printer);

$controllerActions = [];
$controllerFiles = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($backend.'/app/Http/Controllers'));
foreach ($controllerFiles as $file) {
    if (! $file->isFile() || $file->getExtension() !== 'php') continue;
    $nodes = parseFile($file->getPathname(), $parser);
    if (isset($nodes['_parse_error'])) continue;
    walk($nodes, function ($node) use (&$controllerActions, $printer, $backend, $file): void {
        if (! $node instanceof Stmt\ClassLike || $node->name === null) return;
        foreach ($node->stmts as $method) {
            if (! $method instanceof Stmt\ClassMethod) continue;
            $requestClass = null;
            foreach ($method->params as $param) {
                if ($param->var instanceof Expr\Variable && $param->var->name === 'request' && $param->type instanceof Node\Name) {
                    $requestClass = $param->type->toString();
                }
            }
            $resourceClasses = [];
            $inlineValidation = false;
            walk($method->stmts ?? [], function ($child) use (&$resourceClasses, &$inlineValidation): void {
                if ($child instanceof Expr\New_ && $child->class instanceof Node\Name) {
                    $name = $child->class->toString();
                    if (str_ends_with($name, 'Resource')) $resourceClasses[] = $name;
                }
                if ($child instanceof Expr\MethodCall && nodeName($child->name) === 'validate') $inlineValidation = true;
            });
            $controllerActions[$node->name->toString().'@'.$method->name->toString()] = [
                'requestClass' => $requestClass,
                'responseResources' => array_values(array_unique($resourceClasses)),
                'hasInlineValidation' => $inlineValidation,
                'source' => substr($file->getPathname(), strlen($backend) + 1).':'.$method->getStartLine(),
            ];
        }
    });
}

echo json_encode([
    'routes' => $routes,
    'validation' => $validation,
    'controllerActions' => $controllerActions,
    'resources' => $resourceFields,
    'product' => [
        'fillable' => $productFillable,
        'responseFields' => $productResponseFields,
        'requestRules' => $validation['ProductRequest'] ?? [],
    ],
    'unresolved' => array_values(array_unique(array_merge(
        $routeUnresolved,
        ['Laravel middleware expansion, authorization policies, DB side effects, and condition-dependent validation require runtime confirmation.'],
        array_map(static fn ($e) => 'PHP parse failure: '.$e['source'], $parseErrors),
    ))),
    'parseErrors' => $parseErrors,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
