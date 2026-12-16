import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AiModelItem, ServiceCostItem } from '@mark-tools/shared';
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

/** 查询全部 AI 模型及基础定价（管理员接口） */
export function useAiModels() {
  const query = useQuery({
    queryKey: ['admin', 'points', 'models'],
    staleTime: 60_000,
    queryFn: () => apiRequest<{ items: AiModelItem[] }>('/api/admin/points/models'),
  });

  const items = query.data?.items ?? [];
  const modelMap = useMemo(() => {
    const map = new Map<string, AiModelItem>();
    for (const item of items) {
      map.set(item.model, item);
    }
    return map;
  }, [items]);

  return { ...query, items, modelMap };
}
