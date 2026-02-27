/**
 * 飞书群通知工具
 * 构建简历入库通知消息并发送到招聘群
 */

import { config } from '../config';
import { feishuService } from '../services/feishu';

export interface ResumeNotificationPayload {
  name: string;
  position?: string;
  matchedTable?: { appToken: string; tableId: string; tableName: string };
}

const RECRUITMENT_GROUP_CHAT_ID =
  process.env.FEISHU_GROUP_CHAT_ID || 'oc_ebd78151370a65323ac99367a115a087';

/**
 * 构建多维表格访问链接
 */
export function buildBitableLink(appToken: string, tableId: string): string {
  const base = (config.feishu.baseUrl || '').split('?')[0]
    || `https://bcnkfk6ai293.feishu.cn/base/${appToken}`;
  return `${base}?table=${tableId}`;
}

/**
 * 拟定简历入库通知消息（简洁格式）
 */
export function formatResumeNotification(payload: ResumeNotificationPayload): string {
  const name = payload.name || '未知';
  const typeLabel = payload.position || '未提取';

  if (!payload.matchedTable) {
    return `【新增简历】\n姓名：${name}\n类型：${typeLabel}\n\n⚠️ 未找到匹配的数据表，未录入飞书。`;
  }

  const link = buildBitableLink(
    payload.matchedTable.appToken,
    payload.matchedTable.tableId
  );

  return `【新增简历】\n姓名：${name}\n类型：${typeLabel}\n\n${link}`;
}

/**
 * 向招聘群发送简历入库通知
 */
export async function sendResumeNotification(payload: ResumeNotificationPayload): Promise<void> {
  const message = formatResumeNotification(payload);
  await feishuService.sendMessage(message, RECRUITMENT_GROUP_CHAT_ID, 'chat_id');
}
