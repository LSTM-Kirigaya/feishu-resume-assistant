/**
 * 简历解析管线测试
 * 使用真实简历进行测试
 * 
 * 运行：npx ts-node tests/test-resume-pipeline.ts
 */

import * as path from 'path';
import * as fs from 'fs';
import { ResumePipeline } from '../src/services/resume-pipeline';
import { logger } from '../src/utils/logger';

// 加载 .env
import * as dotenv from 'dotenv';
dotenv.config();

async function main() {
  console.log('=== 简历解析管线测试 ===\n');

  // 真实简历路径
  const realResumePath = path.resolve(__dirname, '../mock/real_resumes/黄哲龙.pdf');
  const emailContentPath = path.resolve(__dirname, '../mock/real_resumes/email_content.txt');

  // 检查文件是否存在
  if (!fs.existsSync(realResumePath)) {
    console.log(`❌ 简历文件不存在：${realResumePath}`);
    process.exit(1);
  }

  // 读取邮件内容
  let emailBody = '你好我对贵公司的岗位很感兴趣，附件里是我的简历';
  if (fs.existsSync(emailContentPath)) {
    emailBody = fs.readFileSync(emailContentPath, 'utf-8');
  }

  console.log('测试文件:');
  console.log(`  PDF: ${realResumePath}`);
  console.log(`  邮件内容：${emailBody.substring(0, 50)}...\n`);

  // 创建管线实例
  const pipeline = new ResumePipeline({
    writeToFeishu: true,  // 设置为 false 可以跳过飞书写入
  });

  console.log('开始解析简历...\n');

  try {
    // 执行解析
    const result = await pipeline.parseFromPdf(
      realResumePath,
      '应聘职位 - 黄哲龙',
      emailBody,
      'zhelonghuang@qq.com'
    );

    if (result.success) {
      console.log('✅ 解析成功!\n');

      // 显示提取的简历信息
      if (result.resume) {
        console.log('📋 提取的简历信息:');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`姓名：${result.resume.name}`);
        console.log(`邮箱：${result.resume.email}`);
        console.log(`电话：${result.resume.phone || '-'}`);
        console.log(`岗位：${result.resume.position}`);
        console.log(`性别：${result.resume.gender || '-'}`);
        console.log(`年龄：${result.resume.age || '-'}`);
        console.log(`现居地：${result.resume.location || '-'}`);
        console.log(`期望薪资：${result.resume.expectedSalary || '-'}`);
        console.log(`到岗时间：${result.resume.availableDate || '-'}`);
        console.log(`自我介绍：${result.resume.selfIntroduction?.substring(0, 100) || '-'}...`);
        console.log(`技能特长：${result.resume.skills?.substring(0, 100) || '-'}...`);
        
        console.log('\n教育背景:');
        result.resume.education.forEach((edu, i) => {
          console.log(`  ${i + 1}. ${edu.school} - ${edu.major} (${edu.degree})`);
        });

        console.log('\n工作经历:');
        result.resume.workExperience.forEach((work, i) => {
          console.log(`  ${i + 1}. ${work.company} - ${work.position}`);
        });

        console.log('\n项目经历:');
        result.resume.projectExperience.forEach((proj, i) => {
          console.log(`  ${i + 1}. ${proj.name} - ${proj.role || '参与者'}`);
        });

        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      }

      // 飞书写入结果
      if (result.feishuRecordId) {
        console.log(`✅ 已写入飞书多维表格`);
        console.log(`   记录 ID: ${result.feishuRecordId}`);
        console.log(`   表格 URL: https://bcnkfk6ai293.feishu.cn/base/${process.env.FEISHU_BITABLE_TOKEN}?table=${process.env.FEISHU_TABLE_ID}\n`);
      } else if (pipeline['options'].writeToFeishu) {
        console.log('⚠️  飞书写入跳过（配置缺失）\n');
      }

      // 保存结构化数据到文件
      const outputPath = path.resolve(__dirname, '../mock/real_resumes/parsed_result.json');
      fs.writeFileSync(outputPath, JSON.stringify({
        resume: result.resume,
        email: result.email,
        feishuRecordId: result.feishuRecordId,
      }, null, 2), 'utf-8');

      console.log(`📄 结构化数据已保存：${outputPath}\n`);

      console.log('🎉 测试完成!\n');
      process.exit(0);
    } else {
      console.log('❌ 解析失败');
      console.log(`错误信息：${result.error}\n`);
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ 测试异常:', error);
    logger.error(`测试异常：${error}`);
    process.exit(1);
  }
}

main().catch(console.error);
