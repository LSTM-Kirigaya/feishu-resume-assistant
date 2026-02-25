/**
 * 配置模块测试
 */

import { config } from '../../src/config';

describe('Config', () => {
  it('should have email configuration', () => {
    expect(config.email).toBeDefined();
    expect(typeof config.email.protocol).toBe('string');
    expect(typeof config.email.host).toBe('string');
  });

  it('should have LLM configuration', () => {
    expect(config.llm).toBeDefined();
    expect(typeof config.llm.provider).toBe('string');
    expect(typeof config.llm.modelName).toBe('string');
  });

  it('should have Feishu configuration', () => {
    expect(config.feishu).toBeDefined();
    expect(typeof config.feishu.appId).toBe('string');
    expect(typeof config.feishu.appSecret).toBe('string');
  });

  it('should have app configuration', () => {
    expect(config.app).toBeDefined();
    expect(typeof config.app.nodeEnv).toBe('string');
    expect(typeof config.app.logLevel).toBe('string');
  });

  it('should have PDF configuration', () => {
    expect(config.pdf).toBeDefined();
    expect(Array.isArray(config.pdf.supportedFormats)).toBe(true);
    expect(typeof config.pdf.maxAttachmentSize).toBe('number');
  });

  it('should have retry configuration', () => {
    expect(config.retry).toBeDefined();
    expect(typeof config.retry.maxAttempts).toBe('number');
    expect(typeof config.retry.delayMs).toBe('number');
  });
});
