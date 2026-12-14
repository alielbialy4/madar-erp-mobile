import assert from 'node:assert/strict';
import { ProductFormStore } from './ProductFormContext';
import type { ProductFormState } from '@/hooks/useProductForm';

function form(label: string): ProductFormState {
  return { name: label } as unknown as ProductFormState;
}

const store = new ProductFormStore();
const parentId = Symbol('parent-form');
const nestedId = Symbol('nested-form');
const parentForm = form('parent');
const nestedForm = form('nested');
let notifications = 0;
const unsubscribe = store.subscribe(() => {
  notifications += 1;
});

assert.equal(store.getSnapshot(), null);

store.registerForm(parentId, parentForm);
assert.equal(store.getSnapshot(), parentForm);
assert.equal(notifications, 1);

store.registerForm(parentId, parentForm);
assert.equal(notifications, 1, 'registering the same snapshot does not notify again');

store.registerForm(nestedId, nestedForm);
assert.equal(store.getSnapshot(), nestedForm, 'the most recently registered nested form is active');

store.unregisterForm(nestedId);
assert.equal(store.getSnapshot(), parentForm, 'unregistering the nested form restores its parent');

store.unregisterForm(parentId);
assert.equal(store.getSnapshot(), null);
assert.equal(notifications, 4);

unsubscribe();
store.registerForm(parentId, parentForm);
assert.equal(notifications, 4, 'unsubscribed consumers are not notified');

console.log('ProductFormContext.spec.ts: OK');
