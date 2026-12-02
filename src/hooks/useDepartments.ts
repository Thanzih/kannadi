import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { DEPARTMENTS } from '../constants/departments';

export function useDepartments() {
  const [departments, setDepartments] = useState<string[]>([...DEPARTMENTS]);

  useEffect(() => {
    let isMounted = true;

    supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'departments')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!isMounted || error || !data) return;
        if (Array.isArray(data.value)) {
          const valid = data.value.filter(
            (item): item is string => typeof item === 'string' && item.trim().length > 0
          );
          if (valid.length > 0) {
            setDepartments(valid);
          }
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return departments;
}
