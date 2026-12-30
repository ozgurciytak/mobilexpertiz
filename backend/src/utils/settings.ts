import { prisma } from '../lib/prisma';

export const SETTING_DEFAULTS: Record<string, number> = {
  subscription_fee: 1500,
  pre_expertise_fee: 2000,
  detailed_expertise_fee: 5000,
  expert_payout_pre: 1500,
  expert_payout_detailed: 3500
};

export const getNumberSetting = async (key: string): Promise<number> => {
  const setting = await prisma.systemSetting.findUnique({ where: { key } });
  const parsed = parseFloat(setting?.value || '');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : (SETTING_DEFAULTS[key] ?? 0);
};

export const getPayoutSettingKey = (requestType: string): string =>
  requestType === 'DETAILED' ? 'expert_payout_detailed' : 'expert_payout_pre';

export const getFeeSettingKey = (requestType: string): string =>
  requestType === 'DETAILED' ? 'detailed_expertise_fee' : 'pre_expertise_fee';
