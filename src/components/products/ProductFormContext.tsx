import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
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

type RegistryValue = {
  registerForm: (id: symbol, form: ProductFormState) => void;
  unregisterForm: (id: symbol) => void;
};

const ProductFormStateContext = createContext<ProductFormState | null>(null);
const ProductFormRegistryContext = createContext<RegistryValue | null>(null);

export function ProductFormProvider({ children }: { children: React.ReactNode }) {
  const orderRef = useRef<symbol[]>([]);
  const formsRef = useRef<Map<symbol, ProductFormState>>(new Map());
  const [, bump] = useState(0);

  const registerForm = useCallback((id: symbol, form: ProductFormState) => {
    const prev = formsRef.current.get(id);
    if (prev === form && formsRef.current.has(id)) return;
    if (!formsRef.current.has(id)) orderRef.current.push(id);
    formsRef.current.set(id, form);
    bump((n) => n + 1);
  }, []);

  const unregisterForm = useCallback((id: symbol) => {
    formsRef.current.delete(id);
    orderRef.current = orderRef.current.filter((x) => x !== id);
    bump((n) => n + 1);
  }, []);

  const activeId = orderRef.current[orderRef.current.length - 1];
  const form = activeId != null ? (formsRef.current.get(activeId) ?? null) : null;

  const registry = useMemo(
    () => ({ registerForm, unregisterForm }),
    [registerForm, unregisterForm],
  );

  return (
    <ProductFormRegistryContext.Provider value={registry}>
      <ProductFormStateContext.Provider value={form}>{children}</ProductFormStateContext.Provider>
    </ProductFormRegistryContext.Provider>
  );
}

export function useProductFormContext(): ProductFormState {
  const form = useContext(ProductFormStateContext);
  if (!form) {
    throw new Error('لا يوجد نموذج منتج نشط — افتح نموذج المنتج أولاً');
  }
  return form;
}

export function useOptionalProductFormContext(): ProductFormState | null {
  return useContext(ProductFormStateContext);
}

export function useRegisterProductForm(form: ProductFormState) {
  const registry = useContext(ProductFormRegistryContext);
  const idRef = useRef(Symbol('product-form'));

  React.useEffect(() => {
    if (!registry) return;
    const id = idRef.current;
    return () => registry.unregisterForm(id);
  }, [registry]);

  React.useEffect(() => {
    if (!registry) return;
    registry.registerForm(idRef.current, form);
  }, [registry, form]);
}
