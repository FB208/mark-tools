import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ServiceCostItem } from '@mark-tools/shared';
import { apiRequest } from '@/lib/api';

/** 查询全部服务实时点数计费配置并提供按 serviceKey 查找的 Map */
export function useServiceCosts() {
  const query = useQuery({
    queryKey: ['points', 'costs'],
    staleTime: 60_000,
    queryFn: () => apiRequest<{ items: ServiceCostItem[] }>('/api/points/costs'),
  });

  const items = query.data?.items ?? [];
  const costMap = useMemo(() => {
    const map = new Map<string, ServiceCostItem>();
    for (const item of items) {
      map.set(item.serviceKey, item);
    }
    return map;
  }, [items]);

  return { ...query, items, costMap };
}
