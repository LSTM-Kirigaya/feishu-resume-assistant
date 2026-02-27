/**
 * 邮件发送服务（SMTP）
 * 用于向投递简历的候选人发送自动回复
 */

import nodemailer from 'nodemailer';
import { config } from '../config';
import { logger } from '../utils/logger';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.email.smtpHost,
      port: config.email.smtpPort,
      secure: config.email.smtpPort === 465,
      auth: {
        user: config.email.username,
        pass: config.email.password,
      },
    });
  }
  return transporter;
}

export interface SendReplyOptions {
  to: string;
  originalSubject: string;
  type: 'rejected' | 'success';
  rejectReason?: string;
  candidateName?: string;
}

/**
 * 向候选人发送简历处理结果回复
 */
/** 从 "姓名 <email@x.com>" 格式中提取邮箱地址 */
function extractEmail(addr: string): string {
  const match = addr.match(/<([^>]+)>/);
  return match ? match[1].trim() : addr.trim();
}

export interface SendInterviewReminderOptions {
  to: string;
  candidateName: string;
  meetingTime: string;
  meetingLink: string;
  position?: string;
}

export async function sendInterviewReminder(options: SendInterviewReminderOptions): Promise<boolean> {
  const { to, candidateName, meetingTime, meetingLink, position } = options;
  const toAddr = extractEmail(to);
  if (!toAddr || !toAddr.includes('@')) {
    logger.warn('候选人邮箱无效，跳过面试提醒：' + to);
    return false;
  }
  const fromName = '招聘系统';
  const from = `"${fromName}" <${config.email.username}>`;
  const subject = `面试预约通知 - ${candidateName}`;
  const html = `
<div style="font-family: sans-serif; line-height: 1.6; color: #333;">
  <p>${candidateName}，您好</p>
  <p>您的面试已预约成功，请按时参加。</p>
  <p><strong>面试时间：</strong> ${meetingTime}</p>
  <p><strong>会议链接：</strong> <a href="${meetingLink}">${meetingLink}</a></p>
  ${position ? `<p><strong>应聘岗位：</strong> ${position}</p>` : ''}
  <p>请提前 5 分钟进入会议，祝您面试顺利！</p>
  <p style="color:#888;font-size:12px;margin-top:24px;">本邮件由系统自动发送，请勿直接回复。</p>
</div>
`;
  const text = `${candidateName}，您好。您的面试已预约成功。面试时间：${meetingTime}。会议链接：${meetingLink}。请提前 5 分钟进入会议，祝您面试顺利！`;
  try {
    await getTransporter().sendMail({ from, to: toAddr, subject, text, html });
    logger.info(`已向 ${toAddr} 发送面试提醒`);
    return true;
  } catch (err) {
    logger.error(`发送面试提醒失败：${err}`);
    return false;
  }
}

export async function sendResumeReply(options: SendReplyOptions): Promise<boolean> {
  const { to, originalSubject, type, rejectReason, candidateName } = options;
  const toAddr = extractEmail(to);

  if (!toAddr || !toAddr.includes('@')) {
    logger.warn('发件地址无效，跳过回复');
    return false;
  }

  const fromName = '招聘系统';
  const from = `"${fromName}" <${config.email.username}>`;
  const replySubject = `Re: ${originalSubject}`;

  let html = '';
  let text = '';

  if (type === 'rejected') {
    const greeting = candidateName ? `${candidateName}，您好` : '您好';
    html = `
<div style="font-family: sans-serif; line-height: 1.6; color: #333;">
  <p>${greeting}，</p>
  <p>感谢您投递简历。我们已收到您的简历并完成了初步筛选。</p>
  <p>很抱歉，经过综合评估，您的简历本次未能与我们当前的岗位需求相匹配。</p>
  <p><strong>具体原因：</strong> ${rejectReason || '暂未找到与您简历匹配的招聘岗位'}</p>
  <p>欢迎您继续关注我们的招聘信息，期待未来有机会与您合作。</p>
  <p>祝您求职顺利！</p>
  <p style="color:#888;font-size:12px;margin-top:24px;">本邮件由系统自动发送，请勿直接回复。</p>
</div>
`;
    text = `${greeting}，感谢您投递简历。我们已收到您的简历并完成了初步筛选。很抱歉，经过综合评估，您的简历本次未能与我们当前的岗位需求相匹配。具体原因：${rejectReason || '暂未找到与您简历匹配的招聘岗位'}。欢迎您继续关注我们的招聘信息，期待未来有机会与您合作。祝您求职顺利！`;
  } else {
    const greeting = candidateName ? `${candidateName}，您好` : '您好';
    html = `
<div style="font-family: sans-serif; line-height: 1.6; color: #333;">
  <p>${greeting}，</p>
  <p>感谢您投递简历！</p>
  <p>您的简历已成功录入我们的招聘系统，我们会尽快查阅并安排后续流程。</p>
  <p>请耐心等待我们的通知，如有合适机会我们将与您联系。</p>
  <p>祝您求职顺利！</p>
  <p style="color:#888;font-size:12px;margin-top:24px;">本邮件由系统自动发送，请勿直接回复。</p>
</div>
`;
    text = `${greeting}，感谢您投递简历！您的简历已成功录入我们的招聘系统，我们会尽快查阅并安排后续流程。请耐心等待我们的通知，如有合适机会我们将与您联系。祝您求职顺利！`;
  }

  try {
    const info = await getTransporter().sendMail({
      from,
      to: toAddr,
      subject: replySubject,
      text,
      html,
    });
    logger.info(`已向 ${toAddr} 发送${type === 'rejected' ? '拒绝' : '成功'}回复，messageId: ${info.messageId}`);
    return true;
  } catch (err) {
    logger.error(`发送回复邮件失败：${err}`);
    return false;
  }
}
