/**
 * 飞书多维表格 URL 解析工具
 * 
 * 从用户输入的完整 URL 中自动提取 Bitable Token 和 Table ID
 */

export interface BitableUrlInfo {
  /** 完整的 URL */
  url: string;
  /** 多维表格 Token (app_token) */
  bitableToken: string;
  /** 数据表 ID */
  tableId?: string;
  /** 视图 ID */
  viewId?: string;
  /** 基础 URL */
  baseUrl: string;
  /** 访问 URL */
  accessUrl: string;
}

/**
 * 解析飞书多维表格 URL
 * 
 * 支持的 URL 格式：
 * 1. https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh?table=tbl1BraGdrws4Y47&view=vewxjx9LTa
 * 2. https://bcnkfk6ai293.feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh
 * 3. https://feishu.cn/base/DQM2bgAKGagm8IsEqZrcfI4tnHh?table=tbl1BraGdrws4Y47
 * 
 * @param url 用户输入的完整 URL
 * @returns 解析后的信息
 */
export function parseBitableUrl(url: string): BitableUrlInfo {
  if (!url) {
    throw new Error('URL 不能为空');
  }

  // 去除首尾空格
  url = url.trim();

  // 解析 URL
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch (error) {
    throw new Error(`无效的 URL 格式：${url}`);
  }

  // 提取 pathname 中的 bitable token
  // URL 格式：/base/{bitableToken}
  const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
  const baseIndex = pathParts.indexOf('base');
  
  if (baseIndex === -1 || baseIndex + 1 >= pathParts.length) {
    throw new Error('URL 格式不正确，应包含 /base/{bitableToken}');
  }

  const bitableToken = pathParts[baseIndex + 1];

  if (!bitableToken) {
    throw new Error('未找到多维表格 Token');
  }

  // 从查询参数中提取 table_id 和 view_id
  const tableId = parsedUrl.searchParams.get('table') || undefined;
  const viewId = parsedUrl.searchParams.get('view') || undefined;

  // 构建基础 URL
  const baseUrl = `${parsedUrl.protocol}//${parsedUrl.host}/base/${bitableToken}`;

  // 构建访问 URL（包含 table 参数）
  const accessUrl = tableId 
    ? `${baseUrl}?table=${tableId}${viewId ? `&view=${viewId}` : ''}`
    : baseUrl;

  return {
    url,
    bitableToken,
    tableId,
    viewId,
    baseUrl,
    accessUrl,
  };
}

/**
 * 从环境变量中解析多维表格配置
 * 
 * @returns 解析后的信息
 */
export function getBitableConfigFromEnv(): BitableUrlInfo {
  const url = process.env.FEISHU_BITABLE_URL;
  
  if (!url) {
    throw new Error('请在 .env 文件中配置 FEISHU_BITABLE_URL');
  }

  return parseBitableUrl(url);
}

/**
 * 验证并格式化 URL
 * 
 * @param url 用户输入的 URL
 * @returns 格式化后的 URL
 */
export function formatBitableUrl(url: string): string {
  const info = parseBitableUrl(url);
  return info.accessUrl;
}
