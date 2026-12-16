import { useState } from 'react';
import { Activity, ArrowUpRight, Mail, Sparkles } from 'lucide-react';
import type { ServiceCostItem } from '@mark-tools/shared';
import { useServiceCosts } from '@/lib/use-points';
import { WORKBENCH_MODULES, type WorkbenchModuleItem } from '@/lib/registry';
import type { NavKey } from './TopNav';
import { PricingBadge } from '@/components/PricingBadge';
import {
  ServiceIntegrationDialog,
  type ServiceIntegrationDoc,
} from '@/components/ServiceIntegrationDialog';

const ICON_MAP = {
  mail: Mail,
  activity: Activity,
  sparkles: Sparkles,
};

const HREF_TO_NAV: Record<string, NavKey> = {
  '/app/bwg': 'bwg',
  '/app/humanize': 'humanize',
};

const EMAIL_CODE_INTEGRATION_DOC: ServiceIntegrationDoc = {
  title: '邮件验证码',
  serviceKeys: ['email_send'],
  restApis: [
    {
      title: '发送验证码',
      method: 'POST',
      path: '/api/v1/email/code/send',
      params: [
        {
          name: 'email',
          type: 'string',
          required: true,
          description: '接收 6 位数字验证码的邮箱地址（同邮箱 60 秒频控，验证码 5 分钟有效）',
        },
      ],
      requestExample: { email: 'user@example.com' },
      responseExample: { sent: true, expiresIn: 300 },
      responseFields: [
        { name: 'sent', type: 'boolean', description: '是否发送成功' },
        { name: 'expiresIn', type: 'number', description: '验证码有效期（秒）' },
      ],
    },
    {
      title: '核验验证码',
      method: 'POST',
      path: '/api/v1/email/code/verify',
      params: [
        { name: 'email', type: 'string', required: true, description: '此前接收验证码的邮箱地址' },
        {
          name: 'code',
          type: 'string',
          required: true,
          description: '6 位数字验证码（核验成功后立即销毁，一次性有效）',
        },
      ],
      requestExample: { email: 'user@example.com', code: '123456' },
      responseExample: { valid: true },
      responseFields: [{ name: 'valid', type: 'boolean', description: '验证码是否核验通过' }],
    },
  ],
};

interface WorkbenchViewProps {
  search: string;
  onNavigate: (key: NavKey) => void;
}

/** 工作台首页内容视图（仅展示面向用户的使用功能） */
export function WorkbenchView({ search, onNavigate }: WorkbenchViewProps) {
  const { costMap } = useServiceCosts();
  const [emailGuideOpen, setEmailGuideOpen] = useState(false);

  const keyword = search.trim().toLowerCase();
  const visibleModules = WORKBENCH_MODULES.filter((m) => {
    if (!keyword) return true;
    return m.name.toLowerCase().includes(keyword) || (m.endpoint?.toLowerCase().includes(keyword) ?? false);
  });

  const handleCardClick = (item: WorkbenchModuleItem) => {
    if (item.href) {
      const targetKey = HREF_TO_NAV[item.href];
      if (targetKey) {
        onNavigate(targetKey);
        return;
      }
      window.location.href = item.href;
      return;
    }
    if (item.id === 'email-code') {
      setEmailGuideOpen(true);
    }
  };

  return (
    <>
      <main className="max-w-5xl w-full mx-auto px-6 pt-4 pb-12 space-y-6 flex-1">
        {visibleModules.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">工作台</h2>
              <span className="text-xs text-[#707e76]">{visibleModules.length} 项功能</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleModules.map((item, idx) => {
                const Icon = ICON_MAP[item.icon];
                const pricingItems = (item.serviceKeys ?? [])
                  .map((k) => costMap.get(k))
                  .filter((v): v is ServiceCostItem => Boolean(v));
                return (
                  <div
                    key={item.id}
                    onClick={() => handleCardClick(item)}
                    style={{ ['--i' as string]: idx }}
                    className="stagger-item relative hover:z-20 mt-surface mt-card-interactive rounded-2xl p-[18px] cursor-pointer flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="mt-card-icon w-10 h-10 rounded-xl bg-[#e8f1ec] text-[#0d6637] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="text-[15px] font-semibold text-[#0e1913] flex items-center gap-2">
                          <span>{item.name}</span>
                          <span className="text-xs font-normal px-2 py-0.5 rounded-md bg-[#e3eae4] text-[#0d6637]">
                            {item.status}
                          </span>
                        </div>
                        {item.endpoint && (
                          <div className="text-xs font-mono text-[#707e76] truncate">{item.endpoint}</div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PricingBadge items={pricingItems} align="right" />
                      <ArrowUpRight className="mt-card-arrow w-4 h-4 text-[#707e76]" />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {visibleModules.length === 0 && (
          <div className="mt-surface rounded-2xl p-10 text-center text-xs text-[#707e76]">
            无匹配功能
          </div>
        )}
      </main>

      <ServiceIntegrationDialog
        open={emailGuideOpen}
        doc={EMAIL_CODE_INTEGRATION_DOC}
        onClose={() => setEmailGuideOpen(false)}
        onNavigateKeys={() => onNavigate('keys')}
      />
    </>
  );
}
