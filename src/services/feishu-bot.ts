/**
 * 飞书机器人 - 长连接事件订阅
 *
 * 通过 WebSocket 长连接接收飞书消息事件，支持：
 * - 单聊/群聊中上传 PDF 简历，自动解析并写入多维表格
 * - 群聊 @ 机器人：录入多个 PDF、为候选人预约会议
 */

import * as lark from '@larksuiteoapi/node-sdk';
import * as path from 'path';
import { config } from '../config';
import { logger } from '../utils/logger';
import { feishuService } from './feishu';
import { resumePipeline } from './resume-pipeline';
import { sendInterviewReminder } from './email-sender';

const SUPPORTED_EXT = ['.pdf'];
const MAX_FILE_SIZE = config.pdf.maxAttachmentSize;

/** 指令类型 */
type BotCommand = 'batch_start' | 'batch_done' | 'help' | 'schedule_meeting' | 'none';

/** 匹配用户指令（支持中文、简写） */
function matchCommand(text: string): BotCommand {
  const t = text.trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return 'none';
  if (/^(为|帮|给|替).*预约|预约.*面试|安排面试/.test(t)) return 'schedule_meeting';
  if (/录入|提交简历|批量|开始录入|hr录入/.test(t)) return 'batch_start';
  if (/^(完成|结束|好了|没了|就这些)$/.test(t)) return 'batch_done';
  if (/^(help|帮助|怎么用|使用方法|指令)$/.test(t)) return 'help';
  return 'none';
}

/** 从文本中提取被预约的候选人姓名，如 "为张三预约" "帮黄哲龙预约会议" "预约黄哲龙的面试" */
function extractCandidateNameFromSchedule(text: string): string | null {
  const m =
    text.match(/(?:为|帮|给|替)([^\s@，。！？、]+?)(?:预约|安排|面试|会议)/) ||
    text.match(/预约([^\s@，。！？、]+?)(?:的)?(?:面试|会议)/) ||
    text.match(/(?:给|为)([^\s@，。！？、]+?)安排面试/);
  return m ? m[1].trim() : null;
}

/** 每会话的批量录入统计（chat_id -> { count, lastAt }） */
const batchStats = new Map<string, { count: number; lastAt: number }>();
const BATCH_IDLE_MS = 10 * 60 * 1000; // 10 分钟无活动则重置统计

function getAndUpdateBatchCount(chatId: string): number {
  const now = Date.now();
  const cur = batchStats.get(chatId);
  if (!cur) {
    batchStats.set(chatId, { count: 1, lastAt: now });
    return 1;
  }
  if (now - cur.lastAt > BATCH_IDLE_MS) {
    batchStats.set(chatId, { count: 1, lastAt: now });
    return 1;
  }
  cur.count += 1;
  cur.lastAt = now;
  return cur.count;
}

function getAndClearBatchCount(chatId: string): number {
  const cur = batchStats.get(chatId);
  batchStats.delete(chatId);
  return cur?.count ?? 0;
}

/** 消息事件 payload 结构（长连接/Webhook 可能带 event 包装） */
interface ImMessageReceiveData {
  message?: {
    message_id: string;
    chat_id: string;
    chat_type: string;
    content: string;
    message_type: string;
    root_id?: string;
    parent_id?: string;
  };
  event?: {
    message?: {
      message_id: string;
      chat_id: string;
      chat_type: string;
      content: string;
      message_type: string;
      root_id?: string;
      parent_id?: string;
    };
    sender?: { sender_id?: { open_id?: string; user_id?: string } };
  };
  sender?: {
    sender_id?: { open_id?: string; user_id?: string };
    sender_type?: string;
  };
}

/** 从 content 中解析单个 file_key */
function parseFileFromContent(
  messageType: string,
  contentStr: string
): { fileKey: string; fileName: string } | null {
  const all = parseAllFilesFromContent(messageType, contentStr);
  return all.length > 0 ? all[0] : null;
}

/** 从 content 中解析所有 file（支持 post 中多个文件） */
function parseAllFilesFromContent(
  messageType: string,
  contentStr: string
): Array<{ fileKey: string; fileName: string }> {
  const out: Array<{ fileKey: string; fileName: string }> = [];
  try {
    const content = JSON.parse(contentStr || '{}');
    if (messageType === 'file' && content.file_key) {
      out.push({
        fileKey: content.file_key,
        fileName: content.file_name || 'resume.pdf',
      });
    }
    if (messageType === 'post' && content.content) {
      const parts = Array.isArray(content.content) ? content.content : [];
      for (const part of parts) {
        if (part.tag === 'file' && part.file_key) {
          out.push({
            fileKey: part.file_key,
            fileName: part.file_name || 'resume.pdf',
          });
        }
      }
    }
  } catch {
    // ignore
  }
  return out;
}

/** 创建飞书 API 客户端 */
function createLarkClient(): lark.Client {
  const { appId, appSecret } = config.feishu;
  if (!appId || !appSecret) {
    throw new Error(
      '请配置 FEISHU_APP_ID 和 FEISHU_APP_SECRET（飞书开放平台-应用凭证）'
    );
  }
  return new lark.Client({
    appId,
    appSecret,
    appType: lark.AppType.SelfBuild,
    domain: lark.Domain.Feishu,
    loggerLevel: lark.LoggerLevel.warn,
  });
}

/** 发送文本回复 */
async function replyText(
  client: lark.Client,
  chatId: string,
  text: string
): Promise<void> {
  try {
    await client.im.v1.message.create({
      params: { receive_id_type: 'chat_id' },
      data: {
        receive_id: chatId,
        content: JSON.stringify({ text }),
        msg_type: 'text',
      },
    });
  } catch (err) {
    logger.error(`回复消息失败：${err}`);
  }
}

/**
 * 启动飞书机器人长连接
 */
export function startFeishuBot(): lark.WSClient | null {
  const { appId, appSecret } = config.feishu;
  if (!appId || !appSecret) {
    logger.warn('未配置 FEISHU_APP_ID / FEISHU_APP_SECRET，跳过飞书机器人长连接');
    return null;
  }

  const client = createLarkClient();
  const wsClient = new lark.WSClient({
    appId,
    appSecret,
    loggerLevel: lark.LoggerLevel.info,
  });

  wsClient.start({
    eventDispatcher: new lark.EventDispatcher({}).register({
      'im.message.receive_v1': async (data: ImMessageReceiveData) => {
        // 兼容长连接/Webhook 两种 event 结构：data.message 或 data.event.message
        const message = data.message ?? data.event?.message;
        if (!message) {
          logger.warn('im.message.receive_v1: 无法解析 message，原始 data 键：' + Object.keys(data).join(','));
          return;
        }
        const { message_id, chat_id, content, message_type } = message;
        const sender = data.sender ?? data.event?.sender;
        logger.info(`im.message.receive_v1: chat=${chat_id} type=${message_type} mid=${message_id}`);


        const allFiles = parseAllFilesFromContent(message_type, content);
        const textContent = (() => {
          try {
            if (message_type === 'text') return JSON.parse(content || '{}').text || '';
            if (message_type === 'post') {
              const c = JSON.parse(content || '{}');
              const parts = Array.isArray(c.content) ? c.content : [];
              for (const p of parts) {
                if (p.tag === 'text' && p.text) return (typeof p.text === 'string' ? p.text : p.text?.content) || '';
              }
            }
          } catch {}
          return '';
        })();
        const wantBatchRecord = allFiles.length > 0 && /录入|这些|pdf|简历/.test(textContent.toLowerCase());

        if (allFiles.length === 0) {
          const cmdText = textContent || (message_type === 'text' ? (JSON.parse(content || '{}').text || '') : '');
          if (cmdText) {
            try {
              const cmd = matchCommand(cmdText);
              if (cmd === 'batch_start') {
                await replyText(
                  client,
                  chat_id,
                  '好的！请直接上传 PDF 简历，可连续发送多个文件，我会逐一解析并录入多维表格。\n\n📌 发送「完成」结束本批次。'
                );
              } else if (cmd === 'batch_done') {
                const n = getAndClearBatchCount(chat_id);
                await replyText(
                  client,
                  chat_id,
                  n > 0 ? `本批次结束，共录入 ${n} 份简历。如需继续，请发送「录入」后上传 PDF。` : '好的，如需录入简历请发送「录入」或直接上传 PDF。'
                );
              } else if (cmd === 'schedule_meeting') {
                const name = extractCandidateNameFromSchedule(cmdText);
                if (!name) {
                  await replyText(
                    client,
                    chat_id,
                    '请指定候选人姓名，例如：为张三预约面试、帮黄哲龙预约会议'
                  );
                  return;
                }
                try {
                  await replyText(client, chat_id, `⏳ 正在为「${name}」预约面试，请稍候...`);
                  const record = await feishuService.findRecordByName(name);
                  if (!record) {
                    await replyText(client, chat_id, `❌ 未找到候选人「${name}」，请确认多维表格中已有该记录。`);
                    return;
                  }
                  const calendarId = config.feishu.calendarId || (await feishuService.getPrimaryCalendar());
                  if (!calendarId) {
                    await replyText(
                      client,
                      chat_id,
                      '❌ 未配置日历，无法创建日程。请在 .env 中设置 FEISHU_CALENDAR_ID 或开通日历权限。'
                    );
                    return;
                  }
                  const now = new Date();
                  const tomorrow = new Date(now);
                  tomorrow.setDate(tomorrow.getDate() + 1);
                  tomorrow.setHours(14, 0, 0, 0);
                  const end = new Date(tomorrow);
                  end.setHours(15, 0, 0, 0);
                  const startTs = Math.floor(tomorrow.getTime() / 1000);
                  const endTs = Math.floor(end.getTime() / 1000);
                  const summary = `面试 - ${name}`;
                  const { meetingUrl } = await feishuService.createCalendarEvent(calendarId, {
                    summary,
                    startTime: startTs,
                    endTime: endTs,
                    description: `候选人：${name}，应聘岗位：${record.fields?.['应聘岗位'] || '-'}`,
                  });
                  const meetingLink = meetingUrl || `https://meetings.feishu.cn/`; // 若 API 未返回，使用占位
                  await feishuService.ensureTableFieldsMatchPrd(record.tableId);
                  await feishuService.updateRecordInTable(
                    record.recordId,
                    record.tableId,
                    { '面试会议链接': meetingLink }
                  );
                  const timeStr = `明天 14:00-15:00`;
                  if (record.email) {
                    await sendInterviewReminder({
                      to: record.email,
                      candidateName: name,
                      meetingTime: timeStr,
                      meetingLink,
                      position: record.fields?.['应聘岗位'],
                    });
                  }
                  await replyText(
                    client,
                    chat_id,
                    `✅ 已为「${name}」预约面试\n` +
                      `时间：${timeStr}\n` +
                      `会议链接已写入多维表格，并${record.email ? '已发送邮件提醒' : '（暂无邮箱，未发邮件）'}`
                  );
                } catch (err) {
                  logger.error(`预约会议失败：${err}`);
                  await replyText(
                    client,
                    chat_id,
                    `❌ 预约失败：${err instanceof Error ? err.message : String(err)}`
                  );
                }
              } else if (cmd === 'help') {
                await replyText(
                  client,
                  chat_id,
                  '📄 HR 简历助手 - 指令说明\n\n' +
                  '• 录入 / 批量录入 / 开始录入 / 提交简历 → 开始批量录入，然后上传 PDF\n' +
                  '• 完成 / 结束 → 结束本批次，查看统计\n' +
                  '• 为 XXX 预约面试 / 帮 XXX 预约会议 → 为候选人预约面试并发邮件\n' +
                  '• 直接上传 PDF → 自动解析并录入多维表格\n\n' +
                  '支持一次发送多个 PDF 并说「录入这些 PDF」，逐一处理。'
                );
              }
            } catch {
              // ignore
            }
          }
          return;
        }

        // 有文件：处理 PDF 录入

        const pdfFiles = allFiles.filter((f) => SUPPORTED_EXT.includes(path.extname(f.fileName).toLowerCase()));
        const unsupported = allFiles.filter((f) => !SUPPORTED_EXT.includes(path.extname(f.fileName).toLowerCase()));
        if (pdfFiles.length === 0) {
          await replyText(
            client,
            chat_id,
            unsupported.length > 0
              ? `暂不支持该文件格式，请上传 PDF 简历。`
              : '未检测到 PDF 文件，请上传 PDF 简历。'
          );
          return;
        }

        const emailSubject = '飞书上传';
        const emailFrom = sender?.sender_id?.open_id || 'feishu_user';
        let okCount = 0;
        let failCount = 0;
        const msgs: string[] = [];

        for (let i = 0; i < pdfFiles.length; i++) {
          const { fileKey, fileName } = pdfFiles[i];
          try {
            const batchNum = getAndUpdateBatchCount(chat_id);
            await replyText(
              client,
              chat_id,
              pdfFiles.length > 1
                ? `⏳ 正在解析第 ${i + 1}/${pdfFiles.length} 份简历...`
                : '⏳ 正在解析简历，请稍候...'
            );
            const buf = await feishuService.downloadMessageFile(message_id, fileKey);
            if (buf.length > MAX_FILE_SIZE) {
              msgs.push(`${fileName}：文件过大`);
              failCount++;
              continue;
            }
            const result = await resumePipeline.parseFromPdfBuffer(
              buf,
              emailSubject,
              wantBatchRecord ? `批量录入第${i + 1}份` : '',
              emailFrom
            );
            if (!result.success) {
              msgs.push(`${fileName}：${result.error || '解析失败'}`);
              failCount++;
              continue;
            }
            if (result.skipReason) {
              msgs.push(`${fileName}：跳过 ${result.skipReason}`);
              continue;
            }
            if (result.feishuRecordId && result.resume) {
              okCount++;
              const r = result.resume;
              const table = result.matchedTable;
              const tableLink = table
                ? `${config.feishu.baseUrl || config.feishu.url || ''}?table=${table.tableId}`
                : config.feishu.url || '';
              msgs.push(`✅ ${r.name}（${r.position || '-'}）→ ${tableLink || ''}`);
            } else {
              okCount++;
            }
          } catch (err) {
            failCount++;
            msgs.push(`${fileName}：${err instanceof Error ? err.message : String(err)}`);
          }
        }

        const summary =
          pdfFiles.length > 1
            ? `共 ${pdfFiles.length} 份，成功 ${okCount}，失败 ${failCount}`
            : okCount > 0
              ? '✅ 已录入多维表格'
              : `❌ ${msgs[0] || '处理失败'}`;
        await replyText(
          client,
          chat_id,
          summary + (msgs.length > 0 ? '\n' + msgs.slice(0, 5).join('\n') : '')
        );
      },
    }),
  });

  logger.info('飞书机器人长连接已启动');
  return wsClient;
}
