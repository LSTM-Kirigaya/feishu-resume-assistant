/**
 * 飞书简历助手 - 入口文件
 * 
 * 基于 AI 的自动化简历处理系统
 * 通过大模型智能识别邮箱中的简历投递邮件
 * 自动提取求职者信息并结构化存储至飞书多维表格
 */

import dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

import { logger } from './utils/logger';
import { emailService, EmailMessage } from './services/email';
import { resumeProcessor } from './services/resume-processor';
import { config } from './config';
import { startFeishuBot } from './services/feishu-bot';

// 全局错误处理
process.on('uncaughtException', (err) => {
  logger.error(`未捕获的异常：${err.message}`);
  console.error(err);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error(`未处理的 Promise 拒绝：${reason}`);
  console.error(reason);
});

// 主函数
async function main() {
  logger.info('========================================');
  logger.info('飞书简历助手启动中...');
  logger.info('========================================');
  logger.info(`邮箱服务器：${config.email.host}:${config.email.port}`);
  logger.info(`邮箱账号：${config.email.username}`);
  logger.info(`轮询间隔：${config.email.pollInterval / 1000}秒`);
  logger.info(`飞书表格：${config.feishu.tableId}`);
  logger.info('========================================\n');

  let feishuBotWsClient: ReturnType<typeof startFeishuBot> = null;

  try {
    // 0. 启动飞书机器人长连接（若已配置 APP_ID/APP_SECRET）
    if (config.feishu.appId && config.feishu.appSecret) {
      logger.info('步骤 0: 启动飞书机器人长连接...');
      feishuBotWsClient = startFeishuBot();
      if (feishuBotWsClient) logger.info('✅ 飞书机器人已就绪，可私聊上传 PDF 简历\n');
    }

    // 1. 连接邮箱
    logger.info('步骤 1: 连接邮箱服务器...');
    await emailService.connect();
    logger.info('✅ 邮箱连接成功\n');

    // 2. 注册邮件处理事件
    logger.info('步骤 2: 注册邮件处理事件...');
    emailService.on('newEmail', async (email: EmailMessage) => {
      logger.info(`\n📧 收到新邮件：${email.subject}`);
      logger.info(`   发件人：${email.from}`);
      logger.info(`   时间：${email.date}`);
      logger.info(`   附件：${email.attachments.length} 个`);

      // 处理简历
      const result = await resumeProcessor.processEmail(email);

      if (result.isResume) {
        logger.info(`\n✅ 简历处理完成`);
        logger.info(`   置信度：${(result.confidence * 100).toFixed(1)}%`);
        logger.info(`   原因：${result.reason}`);
        
        if (result.resumeData) {
          logger.info(`   姓名：${result.resumeData.name}`);
          logger.info(`   邮箱：${result.resumeData.email}`);
          logger.info(`   电话：${result.resumeData.phone || '-'}`);
          logger.info(`   岗位：${result.resumeData.position || '-'}`);
        }
        
        if (result.feishuRecordId) {
          logger.info(`   飞书记录 ID: ${result.feishuRecordId}`);
          const table = result.matchedTable;
          const link = table
            ? `https://bcnkfk6ai293.feishu.cn/base/${table.appToken}?table=${table.tableId}`
            : `https://bcnkfk6ai293.feishu.cn/base/${config.feishu.bitableToken}?table=${config.feishu.tableId}`;
          logger.info(`   查看数据：${link}`);
        }
      } else {
        logger.info(`\n⏭️  跳过非简历邮件`);
        logger.info(`   原因：${result.reason}`);
      }

      logger.info('\n----------------------------------------\n');
    });

    // 3. 注册简历处理事件
    resumeProcessor.on('resumeProcessed', (data) => {
      logger.info(`📊 简历处理事件触发`);
      logger.info(`   候选人：${data.resume.name}`);
      logger.info(`   飞书记录：${data.feishuRecordId || '未写入'}`);
    });

    // 4. 开始轮询邮件
    logger.info('步骤 3: 开始轮询邮件...\n');
    await emailService.startPolling();

    logger.info('✅ 系统初始化完成');
    logger.info('\n========================================');
    logger.info('🎉 飞书简历助手已就绪！');
    logger.info('========================================');
    logger.info('\n现在可以向以下邮箱发送简历进行测试：');
    logger.info(`📧 ${config.email.username}`);
    logger.info('\n系统会自动：');
    logger.info('  1. 检测新邮件');
    logger.info('  2. 判断是否为简历投递');
    logger.info('  3. 提取简历结构化信息');
    logger.info('  4. 写入飞书多维表格');
    if (feishuBotWsClient) {
      logger.info('\n📱 飞书机器人：在飞书中搜索并私聊本应用，上传 PDF 简历可自动录入多维表格');
    }
    logger.info('\n按 Ctrl+C 停止服务\n');

  } catch (error) {
    logger.error(`启动失败：${error}`);
    console.error(error);
    process.exit(1);
  }
}

// 优雅关闭
process.on('SIGINT', async () => {
  logger.info('\n\n正在关闭服务...');
  await emailService.disconnect();
  resumeProcessor.clearProcessedRecords();
  logger.info('服务已关闭');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('收到 SIGTERM 信号，正在关闭...');
  await emailService.disconnect();
  process.exit(0);
});

// 定期清理已处理记录（每 1 小时）
setInterval(() => {
  resumeProcessor.clearProcessedRecords();
}, 60 * 60 * 1000);

// 启动
main().catch(console.error);
