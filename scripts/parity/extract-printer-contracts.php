<?php

declare(strict_types=1);

use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\Stmt;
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

function parseNodes(string $path, $parser): array
{
    try {
        return $parser->parse((string) file_get_contents($path)) ?? [];
    } catch (Throwable $error) {
        return ['_parse_error' => $error->getMessage()];
    }
}

function walkNodes($node, callable $visit): void
{
    if (is_array($node)) {
        foreach ($node as $child) walkNodes($child, $visit);
        return;
    }
    if (! $node instanceof Node) return;
    $visit($node);
    foreach ($node->getSubNodeNames() as $name) {
        $child = $node->$name;
        if (is_array($child)) {
            foreach ($child as $item) walkNodes($item, $visit);
        } else {
            walkNodes($child, $visit);
        }
    }
}

function nodeKey($node): ?string
{
    if ($node instanceof Node\Scalar\String_) return $node->value;
    if ($node instanceof Node\Scalar\LNumber) return (string) $node->value;
    if ($node instanceof Node\Identifier) return $node->toString();
    return null;
}

function ruleRows($array, $printer): array
{
    if (! $array instanceof Expr\Array_) return [];
    $rows = [];
    foreach ($array->items as $item) {
        if ($item === null) continue;
        $key = nodeKey($item->key);
        if ($key === null) continue;
        $rows[] = [
            'key' => $key,
            'rules' => $printer->prettyPrintExpr($item->value),
            'nestedKeys' => $item->value instanceof Expr\Array_
                ? array_values(array_filter(array_map(static fn ($child) => nodeKey($child?->key), $item->value->items)))
                : [],
            'line' => $item->getStartLine(),
        ];
    }
    return $rows;
}

$controllers = [
    'KitchenPrinterController.php' => 'app/Http/Controllers/KitchenPrinterController.php',
    'KitchenRoutingController.php' => 'app/Http/Controllers/KitchenRoutingController.php',
    'KitchenPrintJobController.php' => 'app/Http/Controllers/KitchenPrintJobController.php',
    'BranchController.php' => 'app/Http/Controllers/BranchController.php',
];
$validation = [];
$parseErrors = [];
foreach ($controllers as $name => $relative) {
    $nodes = parseNodes($backend.'/'.$relative, $parser);
    if (isset($nodes['_parse_error'])) {
        $parseErrors[] = ['source' => $relative, 'error' => $nodes['_parse_error']];
        continue;
    }
    walkNodes($nodes, function ($node) use (&$validation, $name, $relative, $printer): void {
        if (! $node instanceof Stmt\ClassMethod) return;
        $methodName = $node->name->toString();
        walkNodes($node->stmts ?? [], function ($child) use (&$validation, $name, $relative, $methodName, $printer): void {
            if (! $child instanceof Expr\MethodCall || ! ($child->name instanceof Node\Identifier) || $child->name->toString() !== 'validate') return;
            $array = $child->args[0]->value ?? null;
            if (! $array instanceof Expr\Array_) return;
            $validation[] = [
                'controller' => str_replace('.php', '', $name),
                'method' => $methodName,
                'source' => $relative.':'.$child->getStartLine(),
                'fields' => ruleRows($array, $printer),
            ];
        });
    });
}

$resourcePath = $backend.'/app/Http/Resources/KitchenPrinterResource.php';
$resourceNodes = parseNodes($resourcePath, $parser);
$resourceFields = [];
if (isset($resourceNodes['_parse_error'])) {
    $parseErrors[] = ['source' => 'app/Http/Resources/KitchenPrinterResource.php', 'error' => $resourceNodes['_parse_error']];
} else {
    walkNodes($resourceNodes, function ($node) use (&$resourceFields, $printer): void {
        if (! $node instanceof Stmt\ClassMethod || $node->name->toString() !== 'toArray') return;
        foreach ($node->stmts ?? [] as $statement) {
            if (! $statement instanceof Stmt\Return_ || ! $statement->expr instanceof Expr\Array_) continue;
            $resourceFields = ruleRows($statement->expr, $printer);
            foreach ($statement->expr->items as $item) {
                if ($item === null || nodeKey($item->key) !== 'branch') continue;
                walkNodes($item->value, function ($nested) use (&$resourceFields, $printer): void {
                    if (! $nested instanceof Stmt\Return_ || ! $nested->expr instanceof Expr\Array_) return;
                    foreach (ruleRows($nested->expr, $printer) as $row) {
                        $row['key'] = 'branch.'.$row['key'];
                        $resourceFields[] = $row;
                    }
                });
            }
        }
    });
}

echo json_encode([
    'validationMethods' => $validation,
    'kitchenPrinterResource' => $resourceFields,
    'unresolved' => [
        'Middleware and UserBranchAccess behavior, conditional validation effects, observer/service persistence, and runtime response transformations require controlled Backend execution.',
        'KitchenPrinter records describe branch routing metadata; Mobile PrinterProfile connection credentials are local-only and are not a Backend DTO.',
    ],
    'parseErrors' => $parseErrors,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
