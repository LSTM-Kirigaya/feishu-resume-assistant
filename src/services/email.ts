/**
 * 邮箱服务
 * 通过 IMAP 协议连接邮箱服务器，轮询新邮件
 */

import * as Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';
import * as fs from 'fs';
import * as path from 'path';
import { EventEmitter } from 'events';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface EmailMessage {
  id: string;
  subject: string;
  from: string;
  to: string;
  date: Date;
  body: string;
  htmlBody?: string;
  attachments: EmailAttachment[];
  isRead: boolean;
}

export interface EmailAttachment {
  filename: string;
  mimeType: string;
  size: number;
  content?: Buffer;
}

export interface EmailConfig {
  protocol: 'imap' | 'pop3';
  host: string;
  port: number;
  username: string;
  password: string;
  ssl: boolean;
  inboxFolder: string;
  pollInterval: number;
}

/**
 * 邮箱服务类
 */
export class EmailService extends EventEmitter {
  private config: EmailConfig;
  private imap: Imap | null = null;
  private seenUids: Set<string> = new Set();
  private isRunning: boolean = false;
  private pollTimer: NodeJS.Timeout | null = null;

  constructor() {
    super();
    this.config = {
      protocol: config.email.protocol as 'imap' | 'pop3',
      host: config.email.host,
      port: config.email.port,
      username: config.email.username,
      password: config.email.password,
      ssl: config.email.ssl,
      inboxFolder: config.email.inboxFolder,
      pollInterval: config.email.pollInterval,
    };
  }

  /**
   * 连接邮箱服务器
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      logger.info(`正在连接邮箱服务器：${this.config.host}:${this.config.port}`);

      const imapConfig: Imap.Config = {
        user: this.config.username,
        password: this.config.password,
        host: this.config.host,
        port: this.config.port,
        tls: this.config.ssl,
        tlsOptions: { rejectUnauthorized: false },
      };

      this.imap = new Imap(imapConfig);

      this.imap.once('ready', () => {
        logger.info('邮箱连接成功');
        resolve();
      });

      this.imap.once('error', (err) => {
        logger.error(`邮箱连接失败：${err.message}`);
        reject(err);
      });

      this.imap.once('end', () => {
        logger.warn('邮箱连接已关闭');
      });

      this.imap.connect();
    });
  }

  /**
   * 开始轮询邮件
   */
  async startPolling(): Promise<void> {
    if (this.isRunning) {
      logger.warn('邮箱轮询已在运行');
      return;
    }

    this.isRunning = true;
    logger.info(`开始轮询邮件，间隔：${this.config.pollInterval / 1000}秒`);

    // 先获取已读邮件的 UID，避免处理历史邮件
    await this.markExistingEmailsAsSeen();

    // 开始轮询
    this.pollTimer = setInterval(() => {
      this.fetchNewEmails().catch((err) => {
        logger.error(`轮询邮件失败：${err.message}`);
      });
    }, this.config.pollInterval);

    // 立即执行一次
    this.fetchNewEmails().catch((err) => {
      logger.error(`首次轮询邮件失败：${err.message}`);
    });
  }

  /**
   * 停止轮询
   */
  stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.isRunning = false;
    logger.info('邮箱轮询已停止');
  }

  /**
   * 断开连接
   */
  async disconnect(): Promise<void> {
    this.stopPolling();

    return new Promise((resolve) => {
      if (this.imap) {
        this.imap.end();
        this.imap = null;
      }
      resolve();
    });
  }

  /**
   * 标记现有邮件为已读
   */
  private async markExistingEmailsAsSeen(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.imap) {
        reject(new Error('IMAP 未连接'));
        return;
      }

      this.imap.openBox(this.config.inboxFolder, false, (err, box) => {
        if (err) {
          reject(err);
          return;
        }

        // 搜索所有邮件
        this.imap!.search(['ALL'], (err, results) => {
          if (err) {
            reject(err);
            return;
          }

          if (!results || results.length === 0) {
            resolve();
            return;
          }

          // 获取所有邮件的 UID
          results.forEach((uid) => {
            this.seenUids.add(uid.toString());
          });

          logger.info(`已标记 ${results.length} 封现有邮件为已读`);
          resolve();
        });
      });
    });
  }

  /**
   * 获取新邮件
   */
  private async fetchNewEmails(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.imap) {
        reject(new Error('IMAP 未连接'));
        return;
      }

      this.imap.openBox(this.config.inboxFolder, false, (err, box) => {
        if (err) {
          reject(err);
          return;
        }

        // 搜索未读邮件
        this.imap!.search(['UNSEEN'], (err, results) => {
          if (err) {
            reject(err);
            return;
          }

          if (!results || results.length === 0) {
            resolve();
            return;
          }

          logger.debug(`发现 ${results.length} 封新邮件`);

          // 获取每封邮件的内容
          const fetch = this.imap!.fetch(results, {
            bodies: '',
            struct: true,
            markSeen: true, // 标记为已读
          });

          let processedCount = 0;

          fetch.on('message', (msg, seqno) => {
            const attributes: any = {};
            let emailBuffer: Buffer[] = [];

            msg.on('body', (stream, info) => {
              stream.on('data', (chunk) => {
                emailBuffer.push(chunk);
              });

              stream.once('end', async () => {
                try {
                  const emailContent = Buffer.concat(emailBuffer);
                  const parsed = await simpleParser(emailContent);
                  
                  const email: EmailMessage = {
                    id: info.uid.toString(),
                    subject: parsed.subject || '',
                    from: parsed.from?.text || '',
                    to: parsed.to?.text || '',
                    date: parsed.date || new Date(),
                    body: parsed.text || '',
                    htmlBody: parsed.html || '',
                    attachments: [],
                    isRead: true,
                  };

                  // 处理附件
                  if (parsed.attachments && parsed.attachments.length > 0) {
                    for (const attachment of parsed.attachments) {
                      email.attachments.push({
                        filename: attachment.filename || 'attachment',
                        mimeType: attachment.contentType || 'application/octet-stream',
                        size: attachment.size || 0,
                        content: attachment.content,
                      });
                    }
                  }

                  // 保存附件到临时目录
                  if (email.attachments.length > 0) {
                    await this.saveAttachments(email);
                  }

                  logger.info(`收到新邮件：${email.subject} (from: ${email.from})`);
                  
                  // 触发新邮件事件
                  this.emit('newEmail', email);

                  processedCount++;
                } catch (parseErr) {
                  logger.error(`解析邮件失败：${parseErr}`);
                  processedCount++;
                }
              });
            });

            msg.once('attributes', (attrs) => {
              Object.assign(attributes, attrs);
            });
          });

          fetch.once('error', (err) => {
            logger.error(`获取邮件失败：${err.message}`);
            reject(err);
          });

          fetch.once('end', () => {
            logger.debug(`邮件处理完成，共 ${processedCount} 封`);
            resolve();
          });
        });
      });
    });
  }

  /**
   * 保存附件到临时目录
   */
  private async saveAttachments(email: EmailMessage): Promise<string[]> {
    const tempDir = path.join(process.cwd(), 'temp', 'attachments');
    
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const savedPaths: string[] = [];

    for (const attachment of email.attachments) {
      if (!attachment.content) continue;

      // 生成唯一文件名
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 8);
      const filename = `${timestamp}_${randomStr}_${attachment.filename}`;
      const filePath = path.join(tempDir, filename);

      // 保存文件
      fs.writeFileSync(filePath, attachment.content);
      savedPaths.push(filePath);

      logger.debug(`附件已保存：${filePath}`);
    }

    // 将附件路径添加到邮件对象
    (email as any).attachmentPaths = savedPaths;

    return savedPaths;
  }

  /**
   * 获取未读邮件数量
   */
  async getUnreadCount(): Promise<number> {
    return new Promise((resolve, reject) => {
      if (!this.imap) {
        reject(new Error('IMAP 未连接'));
        return;
      }

      this.imap.openBox(this.config.inboxFolder, false, (err, box) => {
        if (err) {
          reject(err);
          return;
        }

        this.imap!.search(['UNSEEN'], (err, results) => {
          if (err) {
            reject(err);
            return;
          }

          resolve(results ? results.length : 0);
        });
      });
    });
  }
}

export const emailService = new EmailService();
export default emailService;
