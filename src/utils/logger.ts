/**
 * 日志工具模块
 * 
 * 提供统一的日志记录功能
 */

import * as fs from 'fs';
import * as path from 'path';
import { config } from '../config';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

class Logger {
  private logLevel: LogLevel;
  private logDir: string;

  constructor() {
    this.logLevel = (config.app.logLevel as LogLevel) || 'info';
    this.logDir = config.app.logDir;
    
    // 确保日志目录存在
    this.ensureLogDir();
  }

  private ensureLogDir() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  private getTimestamp(): string {
    return new Date().toISOString();
  }

  private formatMessage(level: LogLevel, message: string): string {
    return `[${this.getTimestamp()}] [${level.toUpperCase()}] ${message}`;
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.logLevel];
  }

  private writeLog(level: LogLevel, message: string) {
    const formattedMessage = this.formatMessage(level, message);
    
    // 输出到控制台
    console.log(formattedMessage);
    
    // 写入日志文件
    const logFile = path.join(
      this.logDir,
      `${new Date().toISOString().split('T')[0]}.log`
    );
    
    fs.appendFileSync(logFile, formattedMessage + '\n');
  }

  debug(message: string): void {
    if (this.shouldLog('debug')) {
      this.writeLog('debug', message);
    }
  }

  info(message: string): void {
    if (this.shouldLog('info')) {
      this.writeLog('info', message);
    }
  }

  warn(message: string): void {
    if (this.shouldLog('warn')) {
      this.writeLog('warn', message);
    }
  }

  error(message: string): void {
    if (this.shouldLog('error')) {
      this.writeLog('error', message);
    }
  }
}

export const logger = new Logger();
export default logger;
