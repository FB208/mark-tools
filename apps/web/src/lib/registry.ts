/** 工作台模块注册项 */
export interface WorkbenchModuleItem {
  id: string;
  name: string;
  group: 'service' | 'system';
  badge: string;
  status: string;
  icon: 'mail' | 'key' | 'users' | 'activity' | 'billing' | 'points';
  href?: string;
  endpoint?: string;
  verifyEndpoint?: string;
  serviceKeys?: string[];
  adminOnly?: boolean;
}

/**
 * 工作台功能注册清单（低耦合：新增或淘汰功能仅在此增删配置）
 */
export const WORKBENCH_MODULES: WorkbenchModuleItem[] = [
  {
    id: 'email-code',
    name: '邮件验证码',
    group: 'service',
    badge: 'API',
    status: '运行中',
    icon: 'mail',
    endpoint: 'POST /api/v1/email/code/send',
    verifyEndpoint: 'POST /api/v1/email/code/verify',
    serviceKeys: ['email_send'],
  },
  {
    id: 'bwg-traffic',
    name: '搬瓦工流量',
    group: 'service',
    badge: '监控',
    status: '运行中',
    icon: 'activity',
    href: '/app/bwg',
    serviceKeys: ['bwg_api', 'email_send'],
  },
  {
    id: 'api-keys',
    name: 'API Key',
    group: 'system',
    badge: '鉴权',
    status: '管理',
    icon: 'key',
    href: '/app/keys',
  },
  {
    id: 'points',
    name: '点数流水',
    group: 'system',
    badge: '账单',
    status: '明细',
    icon: 'points',
    href: '/app/points',
  },
  {
    id: 'billing',
    name: '计费管理',
    group: 'system',
    badge: '管理员',
    status: '定价',
    icon: 'billing',
    href: '/app/billing',
    adminOnly: true,
  },
  {
    id: 'users',
    name: '用户管理',
    group: 'system',
    badge: '管理员',
    status: '后台',
    icon: 'users',
    href: '/app/users',
    adminOnly: true,
  },
];
