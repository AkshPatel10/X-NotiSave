import { useEffect, useRef, useState } from 'react';

import { notificationArchiveService } from '@/services/notificationArchiveService';

export function useAppIcons(packageNames: string[]) {
  const [iconsByPackage, setIconsByPackage] = useState<Record<string, string | null>>({});
  const requestedRef = useRef<Set<string>>(new Set());

  const packageKey = Array.from(new Set(packageNames)).sort().join('|');

  useEffect(() => {
    if (!packageKey) return;
    let active = true;
    const uniquePackages = packageKey.split('|').filter(Boolean);

    const missing = uniquePackages.filter((pkg) => !requestedRef.current.has(pkg));
    if (missing.length === 0) return;

    missing.forEach((pkg) => requestedRef.current.add(pkg));

    void Promise.all(
      missing.map(async (pkg) => {
        const uri = await notificationArchiveService.getAppIcon(pkg);
        return [pkg, uri] as const;
      }),
    ).then((entries) => {
      if (!active) return;
      setIconsByPackage((prev) => {
        const next = { ...prev };
        for (const [pkg, uri] of entries) {
          next[pkg] = uri;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [packageKey]);

  return iconsByPackage;
}

