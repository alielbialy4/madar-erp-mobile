import { useEffect, useState } from 'react';
import { customersAPI, type CustomerPhoneLookupCustomer } from '@/api/customers';
import { extractData } from '@/utils/data';

export type CustomerPhoneMatch = {
  kind: 'exact' | 'similar';
  customer: CustomerPhoneLookupCustomer;
};

/** Debounced tenant-wide duplicate check shared by customer create and edit forms. */
export function useCustomerPhoneLookup(
  rawPhone: string,
  enabled: boolean,
  excludeCustomerId?: number | string | null,
): CustomerPhoneMatch | null {
  const [result, setResult] = useState<{ key: string; match: CustomerPhoneMatch | null } | null>(null);
  const phone = rawPhone.trim();
  const key = `${enabled ? 'open' : 'closed'}:${phone}:${excludeCustomerId == null ? '' : String(excludeCustomerId)}`;

  useEffect(() => {
    let active = true;
    if (!enabled || phone.length < 4) {
      return () => { active = false; };
    }

    const timer = setTimeout(() => {
      void customersAPI.lookupForPos(phone)
        .then((response) => {
          if (!active) return;
          const data = extractData(response);
          const customers = (data?.customers ?? []).filter((customer) => (
            excludeCustomerId == null || String(customer.id) !== String(excludeCustomerId)
          ));
          const customer = customers[0];
          if (!customer) {
            setResult({ key, match: null });
            return;
          }
          setResult({ key, match: { kind: data?.exact_match ? 'exact' : 'similar', customer } });
        })
        .catch(() => {
          if (active) setResult({ key, match: null });
        });
    }, 400);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [enabled, excludeCustomerId, key, phone]);

  return result?.key === key ? result.match : null;
}
