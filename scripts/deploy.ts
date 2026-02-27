#!/usr/bin/env npx ts-node
/**
 * 飞书简历助手 - 部署脚本
 *
 * 功能：
 * 1. 构建项目 (npm run build)
 * 2. 打包 dist、package.json、package-lock.json、.env、node_modules 为 tar.gz
 * 3. 上传到指定服务器的指定路径
 *
 * 使用方式：
 *   npm run deploy                    # 使用 .env 中的 DEPLOY_* 配置
 *   npm run deploy -- --host=xxx      # 命令行覆盖
 */

import * as fs from 'fs';
import * as path from 'path';
import * as cp from 'child_process';
import { promisify } from 'util';
import * as tar from 'tar';

const exec = promisify(cp.exec);
const mkdir = promisify(fs.mkdir);
const copyFile = promisify(fs.copyFile);
const readdir = promisify(fs.readdir);
const stat = promisify(fs.stat);
const access = promisify(fs.access);

const ROOT = path.resolve(__dirname, '..');
const STAGE_DIR = path.join(ROOT, '.deploy-stage');
const ARCHIVE_NAME = `feishu-resume-assistant-${Date.now()}.tar.gz`;
const ARCHIVE_PATH = path.join(ROOT, ARCHIVE_NAME);

async function loadEnv(): Promise<Record<string, string>> {
  try {
    const dotenv = await import('dotenv');
    const envPath = path.join(ROOT, '.env');
    if (fs.existsSync(envPath)) {
      const parsed = dotenv.config({ path: envPath }).parsed || {};
      return { ...process.env, ...parsed } as Record<string, string>;
    }
  } catch {
    // dotenv 可能未安装或加载失败，使用 process.env
  }
  return { ...process.env } as Record<string, string>;
}

async function copyDirRecursive(src: string, dest: string): Promise<void> {
  await mkdir(dest, { recursive: true });
  const entries = await readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDirRecursive(srcPath, destPath);
    } else {
      await mkdir(path.dirname(destPath), { recursive: true });
      await copyFile(srcPath, destPath);
    }
  }
}

async function stepBuild(): Promise<void> {
  console.log('\n📦 步骤 1/4: 构建项目...');
  const { stdout, stderr } = await exec('npm run build', { cwd: ROOT });
  if (stdout) console.log(stdout);
  if (stderr) console.error(stderr);
  const distPath = path.join(ROOT, 'dist');
  try {
    await access(distPath);
  } catch {
    throw new Error('构建失败：dist 目录未生成');
  }
  console.log('✅ 构建完成\n');
}

async function stepStage(env: Record<string, string>): Promise<void> {
  console.log('📁 步骤 2/4: 准备部署目录...');

  if (fs.existsSync(STAGE_DIR)) {
    fs.rmSync(STAGE_DIR, { recursive: true });
  }
  await mkdir(STAGE_DIR, { recursive: true });

  const copy = async (from: string, to?: string) => {
    const dest = to ? path.join(STAGE_DIR, to) : path.join(STAGE_DIR, path.basename(from));
    const srcPath = path.join(ROOT, from);
    try {
      await access(srcPath);
    } catch {
      throw new Error(`必需文件不存在: ${from}`);
    }
    const st = await stat(srcPath);
    if (st.isDirectory()) {
      await copyDirRecursive(srcPath, dest);
    } else {
      await mkdir(path.dirname(dest), { recursive: true });
      await copyFile(srcPath, dest);
    }
  };

  await copy('dist');
  await copy('package.json');
  await copy('package-lock.json');

  const envPath = path.join(ROOT, '.env');
  if (fs.existsSync(envPath)) {
    await copyFile(envPath, path.join(STAGE_DIR, '.env'));
    console.log('   ✓ 已包含 .env');
  } else {
    throw new Error('.env 文件不存在，请先配置环境变量');
  }

  console.log('   ✓ 安装生产依赖...');
  await exec('npm ci --omit=dev', { cwd: STAGE_DIR });
  console.log('✅ 部署目录准备完成\n');
}

async function stepPack(): Promise<void> {
  console.log('🗜️  步骤 3/4: 压缩打包...');
  await tar.create(
    {
      gzip: true,
      file: ARCHIVE_PATH,
      cwd: STAGE_DIR,
      portable: true,
    },
    ['.']
  );
  const size = (await stat(ARCHIVE_PATH)).size;
  const sizeMB = (size / 1024 / 1024).toFixed(2);
  console.log(`✅ 打包完成: ${path.basename(ARCHIVE_PATH)} (${sizeMB} MB)\n`);
}

async function stepUpload(
  host: string,
  user: string,
  destPath: string,
  key?: string,
  port?: number
): Promise<void> {
  console.log('🚀 步骤 4/4: 上传到服务器...');
  const sshPort = port || 22;
  const scpOpts = key ? `-i "${key}"` : '';
  const target = `${user}@${host}:${destPath}`;
  const cmd = `scp ${scpOpts} -P ${sshPort} "${ARCHIVE_PATH}" "${target}"`;
  try {
    await exec(cmd);
  } catch (e: unknown) {
    const err = e as { stderr?: string };
    throw new Error(`上传失败: ${err.stderr || String(e)}\n提示: 请确认 DEPLOY_* 配置正确，且 SSH 可免密登录或已配置密钥`);
  }
  console.log(`✅ 已上传到 ${host}:${destPath}\n`);
}

async function cleanup(): Promise<void> {
  if (fs.existsSync(STAGE_DIR)) {
    fs.rmSync(STAGE_DIR, { recursive: true });
    console.log('🧹 已清理临时目录');
  }
}

function parseArgs(): Partial<{
  host: string;
  user: string;
  path: string;
  key: string;
  port: number;
  noUpload: boolean;
}> {
  const args: Record<string, string | number | boolean> = {};
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--') && arg.includes('=')) {
      const [k, v] = arg.slice(2).split('=');
      args[k] = /^\d+$/.test(v) ? parseInt(v, 10) : v;
    } else if (arg === '--no-upload') {
      args.noUpload = true;
    }
  }
  return args as any;
}

async function main(): Promise<void> {
  console.log('========================================');
  console.log('飞书简历助手 - 部署');
  console.log('========================================');

  const env = await loadEnv();
  const args = parseArgs();

  const host = (args.host as string) || env.DEPLOY_HOST;
  const user = (args.user as string) || env.DEPLOY_USER || 'root';
  const destPath = (args.path as string) || env.DEPLOY_PATH;
  const key = (args.key as string) || env.DEPLOY_SSH_KEY || undefined;
  const port = (args.port as number) || parseInt(env.DEPLOY_SSH_PORT || '22', 10);
  const noUpload = args.noUpload === true;

  try {
    await stepBuild();
    await stepStage(env);

    await stepPack();

    if (noUpload) {
      console.log('⏭️  跳过上传 (--no-upload)');
      console.log(`📄 压缩包位置: ${ARCHIVE_PATH}`);
    } else if (!host || !destPath) {
      console.log('⚠️  未配置 DEPLOY_HOST 或 DEPLOY_PATH，跳过上传');
      console.log('   可在 .env 中设置: DEPLOY_HOST, DEPLOY_USER, DEPLOY_PATH');
      console.log(`📄 压缩包位置: ${ARCHIVE_PATH}`);
    } else {
      await stepUpload(host, user, destPath, key, port);
    }

    if (fs.existsSync(ARCHIVE_PATH) && !noUpload && host && destPath) {
      fs.unlinkSync(ARCHIVE_PATH);
      console.log('🧹 已删除本地压缩包');
    }
  } catch (err) {
    console.error('\n❌ 部署失败:', (err as Error).message);
    process.exit(1);
  } finally {
    await cleanup();
  }

  console.log('========================================');
  console.log('部署流程结束');
  console.log('========================================\n');
}

main();
