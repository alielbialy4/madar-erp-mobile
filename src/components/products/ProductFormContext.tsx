import React, { createContext, useContext, useRef, useState, useSyncExternalStore } from 'react';
import type { ProductFormState } from '@/hooks/useProductForm';

export type ProductFormSectionKey =
  | 'basics'
  | 'pricing'
  | 'inventory'
  | 'advanced'
  | 'rawDetails'
  | 'recipe'
  | 'modifiers'
  | 'extra';

export type ProductFormValidationError = {
  message: string;
  sectionKey: ProductFormSectionKey;
};

export class ProductFormStore {
  private readonly order: symbol[] = [];
  private readonly forms = new Map<symbol, ProductFormState>();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => {
    const activeId = this.order[this.order.length - 1];
    return activeId == null ? null : (this.forms.get(activeId) ?? null);
  };

  registerForm = (id: symbol, form: ProductFormState) => {
    if (!this.forms.has(id)) this.order.push(id);
    if (this.forms.get(id) === form) return;
    this.forms.set(id, form);
    this.notify();
  };

  unregisterForm = (id: symbol) => {
    if (!this.forms.delete(id)) return;
    const index = this.order.indexOf(id);
    if (index !== -1) this.order.splice(index, 1);
    this.notify();
  };

  private notify() {
    this.listeners.forEach((listener) => listener());
  }
}

const ProductFormContext = createContext<ProductFormStore | null>(null);

export function ProductFormProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(() => new ProductFormStore());

  return <ProductFormContext.Provider value={store}>{children}</ProductFormContext.Provider>;
}

export function useProductFormContext(): ProductFormState {
  const ctx = useContext(ProductFormContext);
  if (!ctx) {
    throw new Error('لا يوجد نموذج منتج نشط — افتح نموذج المنتج أولاً');
  }
  const form = useSyncExternalStore(ctx.subscribe, ctx.getSnapshot, ctx.getSnapshot);
  if (!form) {
    throw new Error('لا يوجد نموذج منتج نشط — افتح نموذج المنتج أولاً');
  }
  return form;
}

export function useOptionalProductFormContext(): ProductFormState | null {
  const ctx = useContext(ProductFormContext);
  return useSyncExternalStore(ctx?.subscribe ?? emptySubscribe, ctx?.getSnapshot ?? emptySnapshot, ctx?.getSnapshot ?? emptySnapshot);
}

const emptySubscribe = () => () => {};
const emptySnapshot = () => null;

export function useRegisterProductForm(form: ProductFormState) {
  const ctx = useContext(ProductFormContext);
  const idRef = useRef(Symbol('product-form'));

  React.useEffect(() => {
    if (!ctx) return;
    const id = idRef.current;
    return () => ctx.unregisterForm(id);
  }, [ctx]);

  React.useEffect(() => {
    if (!ctx) return;
    ctx.registerForm(idRef.current, form);
  }, [ctx, form]);
}
