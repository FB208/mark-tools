/** 工作台模块注册项 */
export interface WorkbenchModuleItem {
  id: string;
  name: string;
  group: 'service' | 'system';
  badge: string;
  status: string;
  icon: 'mail' | 'key' | 'users';
  href?: string;
  endpoint?: string;
  verifyEndpoint?: string;
  adminOnly?: boolean;
}

/**
 * 工作台功能注册清单（低耦合：新增或淘汰功能仅在此增删配置）
 * V1 仅包含已实现的底座能力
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
