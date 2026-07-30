'use client';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Static export serves every /<section>/[id] URL from a pre-rendered
// "placeholder" shell (see firebase.json rewrites), so useParams() reports
// "placeholder" instead of the real id. The browser URL is the only reliable
// source, readable after mount. Drop-in replacement: returns { id } like
// useParams(), or {} until the id is known — callers must guard on params.id.
export function useRouteParams(section) {
  const [params, setParams] = useState({});
  const pathname = usePathname();

  useEffect(() => {
    const parts = window.location.pathname.split('/').filter(Boolean);
    const i = parts.indexOf(section);
    const id = i !== -1 ? parts[i + 1] : undefined;
    if (id && id !== 'placeholder') {
      setParams({ id: decodeURIComponent(id) });
    }
  }, [section, pathname]);

  return params;
}
