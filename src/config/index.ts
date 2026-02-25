import dotenv from 'dotenv';

dotenv.config();

export const config = {
  // 邮箱配置
  email: {
    protocol: process.env.EMAIL_PROTOCOL || 'imap',
    host: process.env.EMAIL_HOST || '',
    port: parseInt(process.env.EMAIL_PORT || '993', 10),
    username: process.env.EMAIL_USERNAME || '',
    password: process.env.EMAIL_PASSWORD || '',
    ssl: process.env.EMAIL_SSL === 'true',
    inboxFolder: process.env.EMAIL_INBOX_FOLDER || 'INBOX',
    pollInterval: parseInt(process.env.EMAIL_POLL_INTERVAL || '300', 10) * 1000,
  },

  // 大模型配置
  llm: {
    provider: process.env.LLM_PROVIDER || 'doubao',
    baseUrl: process.env.LLM_BASE_URL || '',
    apiKey: process.env.LLM_API_KEY || '',
    modelName: process.env.LLM_MODEL_NAME || 'doubao-pro-4k',
    temperature: parseFloat(process.env.LLM_TEMPERATURE || '0.1'),
    timeout: parseInt(process.env.LLM_TIMEOUT || '30', 10) * 1000,
  },

  // 飞书配置
  feishu: {
    appId: process.env.FEISHU_APP_ID || '',
    appSecret: process.env.FEISHU_APP_SECRET || '',
    bitableToken: process.env.FEISHU_BITABLE_TOKEN || '',
    tableId: process.env.FEISHU_TABLE_ID || '',
    baseUrl: process.env.FEISHU_BASE_URL || 'https://open.feishu.cn',
  },

  // 岗位管理配置
  jobManager: {
    masterBitableToken: process.env.JOB_MASTER_BITABLE_TOKEN || '',
    masterTableId: process.env.JOB_MASTER_TABLE_ID || '',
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
  'FEISHU_APP_ID',
  'FEISHU_APP_SECRET',
  'FEISHU_BITABLE_TOKEN',
  'FEISHU_TABLE_ID',
];

const missingVars = requiredEnvVars.filter(
  (envVar) => !process.env[envVar]
);

if (missingVars.length > 0 && config.app.nodeEnv !== 'test') {
  console.warn(`警告：以下环境变量未配置：${missingVars.join(', ')}`);
}

export type Config = typeof config;
export default config;
