/**
 * /employees staff tab must open HR employees (/mcp/employees), not settings Users.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../..');
const navMap = readFileSync(join(root, 'navigation/sidebarNavMap.ts'), 'utf8');
const moreStack = readFileSync(join(root, 'navigation/MoreStack.tsx'), 'utf8');
const api = readFileSync(join(root, 'api/employees.ts'), 'utf8');
const form = readFileSync(join(root, 'screens/employees/EmployeeFormScreen.tsx'), 'utf8');

assert.match(navMap, /'\/employees':\s*\{\s*kind:\s*'more',\s*screen:\s*'Employees'/);
assert.match(navMap, /'\/employees\?tab=access':\s*\{\s*kind:\s*'more',\s*screen:\s*'Users'/);
assert.match(moreStack, /name="Employees"/);
assert.match(moreStack, /name="EmployeeForm"/);
assert.match(api, /\/mcp\/employees/);
assert.match(form, /base_salary/);
assert.match(form, /late_deduction_per_minute/);
assert.match(form, /absence_deduction_amount/);
assert.match(form, /buildEmployeeCreatePayload/);

console.log('employeesRouteParityContract.spec.ts: ok');
