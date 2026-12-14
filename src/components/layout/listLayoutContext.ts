import { createContext, useContext } from 'react';

const ListLayoutInsetContext = createContext(false);

export const ListLayoutInsetProvider = ListLayoutInsetContext.Provider;

export function useListLayoutInset(): boolean {
  return useContext(ListLayoutInsetContext);
}
