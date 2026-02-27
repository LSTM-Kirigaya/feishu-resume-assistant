import dotenv from 'dotenv';
import { parseBitableUrl } from '../utils/bitable-url-parser';

dotenv.config();

// 解析多维表格 URL
let bitableInfo;
try {
  if (process.env.FEISHU_BITABLE_URL) {
    bitableInfo = parseBitableUrl(process.env.FEISHU_BITABLE_URL);
  }
} catch (error) {
  console.warn(`⚠️  多维表格 URL 解析失败：${error}`);
}

export const config = {
  // 邮箱配置（IMAP 收件 + SMTP 发件）
  email: {
    protocol: process.env.EMAIL_PROTOCOL || 'imap',
    host: process.env.EMAIL_HOST || '',
    port: parseInt(process.env.EMAIL_PORT || '993', 10),
    username: process.env.EMAIL_USERNAME || '',
    password: process.env.EMAIL_PASSWORD || '',
    ssl: process.env.EMAIL_SSL === 'true',
    inboxFolder: process.env.EMAIL_INBOX_FOLDER || 'INBOX',
    pollInterval: parseInt(process.env.EMAIL_POLL_INTERVAL || '300', 10) * 1000,
    // SMTP 发件（QQ 邮箱：smtp.qq.com:465）
    smtpHost: process.env.EMAIL_SMTP_HOST || (process.env.EMAIL_HOST?.replace(/^imap\./, 'smtp.') || 'smtp.qq.com'),
    smtpPort: parseInt(process.env.EMAIL_SMTP_PORT || '465', 10),
  },

  // 大模型配置
  llm: {
    provider: process.env.LLM_PROVIDER || 'deepseek',
    baseUrl: process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1',
    apiKey: process.env.LLM_API_KEY || '',
    modelName: process.env.LLM_MODEL_NAME || 'deepseek-chat',
    temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.1'),
    timeout: parseInt(process.env.LLM_TIMEOUT || '30', 10) * 1000,
  },

  // 飞书配置（自动从 URL 中提取）
  feishu: {
    appId: process.env.FEISHU_APP_ID || '',
    appSecret: process.env.FEISHU_APP_SECRET || '',
    bitableToken: bitableInfo?.bitableToken || '',
    tableId: bitableInfo?.tableId || '',
    viewId: bitableInfo?.viewId || '',
    baseUrl: bitableInfo?.baseUrl || '',
    accessUrl: bitableInfo?.accessUrl || '',
    url: process.env.FEISHU_BITABLE_URL || '',
    // 预约会议：日历 ID（可选，不配置则无法创建日程；可从飞书获取主日历 API 获取）
    calendarId: process.env.FEISHU_CALENDAR_ID || '',
  },

  // 应用配置
  app: {
    nodeEnv: process.env.NODE_ENV || 'development',
    logLevel: process.env.LOG_LEVEL || 'debug',
    logDir: process.env.LOG_DIR || './logs',
  },

  // PDF 解析配置
  pdf: {
    supportedFormats: (process.env.SUPPORTED_FORMATS || '.pdf,.doc,.docx').split(','),
    maxAttachmentSize: parseInt(process.env.MAX_ATTACHMENT_SIZE || '10485760', 10),
  },

  // 重试配置
  retry: {
    maxAttempts: parseInt(process.env.MAX_RETRY_ATTEMPTS || '3', 10),
    delayMs: parseInt(process.env.RETRY_DELAY_MS || '1000', 10),
  },
};

// 验证必要配置
const requiredEnvVars = [
  'EMAIL_HOST',
  'EMAIL_USERNAME',
  'EMAIL_PASSWORD',
  'LLM_API_KEY',
  'FEISHU_BITABLE_URL',
];

const missingVars = requiredEnvVars.filter(
  (envVar) => !process.env[envVar]
);

if (missingVars.length > 0 && config.app.nodeEnv !== 'test') {
  console.warn(`⚠️  以下环境变量未配置：${missingVars.join(', ')}`);
  console.warn('');
  console.warn('💡 提示：');
  console.warn('  FEISHU_BITABLE_URL: 复制飞书多维表格的完整 URL 即可');
  console.warn('  示例：https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh?table=tbl1BraGdrws4Y47');
  console.warn('');
}

export type Config = typeof config;
export default config;
