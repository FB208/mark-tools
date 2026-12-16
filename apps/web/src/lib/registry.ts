/** 工作台使用功能注册项 */
export interface WorkbenchModuleItem {
  id: string;
  name: string;
  status: string;
  icon: 'mail' | 'activity' | 'sparkles';
  href?: string;
  endpoint?: string;
  verifyEndpoint?: string;
  serviceKeys?: string[];
}

/**
 * 工作台功能注册清单（仅放面向用户的使用功能；新增或淘汰功能仅在此增删配置）
 */
export const WORKBENCH_MODULES: WorkbenchModuleItem[] = [
  {
    id: 'email-code',
    name: '邮件验证码',
    status: '运行中',
    icon: 'mail',
    endpoint: 'POST /api/v1/email/code/send',
    verifyEndpoint: 'POST /api/v1/email/code/verify',
    serviceKeys: ['email_send'],
  },
  {
    id: 'bwg-traffic',
    name: '搬瓦工流量',
    status: '运行中',
    icon: 'activity',
    href: '/app/bwg',
    serviceKeys: ['bwg_api', 'email_send'],
  },
  {
    id: 'humanize',
    name: '去AI味儿',
    status: '运行中',
    icon: 'sparkles',
    href: '/app/humanize',
    endpoint: 'POST /api/v1/humanize',
    serviceKeys: ['humanize_text'],
  },
];
