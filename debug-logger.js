// 调试工具 - 用于控制调试日志输出

class DebugLogger {
  constructor() {
    // 从配置或环境变量读取调试模式
    // 在生产环境中设置为 false
    this.enabled = false; // 设置为 true 启用调试日志

    // 日志级别优先级（数字越高级别越高）
    this.levelPriority = {
      debug: 0,
      info: 1,
      warn: 2,
      error: 3
    };

    // 当前日志级别（只显示此级别及以上的日志）
    this.currentLevel = 'debug';

    // 日志级别
    this.levels = {
      ERROR: 'error',
      WARN: 'warn',
      INFO: 'info',
      DEBUG: 'debug'
    };

    // 模块过滤器（只显示指定模块的日志）
    this.moduleFilters = new Set();

    // 日志历史（保留最近的日志）
    this.logHistory = [];
    this.maxHistorySize = 100;

    // 性能监控
    this.performanceMarks = new Map();

    // 初始化时尝试从存储中读取设置
    this.loadSettings();
  }

  /**
   * 从存储中加载设置
   */
  async loadSettings() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        const result = await chrome.storage.local.get(['debuggerSettings']);
        if (result.debuggerSettings) {
          this.enabled = result.debuggerSettings.enabled || false;
          this.currentLevel = result.debuggerSettings.level || 'debug';
          this.moduleFilters = new Set(result.debuggerSettings.modules || []);
        }
      }
    } catch (error) {
      // 忽略加载失败，使用默认设置
    }
  }

  /**
   * 保存设置到存储
   */
  async saveSettings() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage) {
        await chrome.storage.local.set({
          debuggerSettings: {
            enabled: this.enabled,
            level: this.currentLevel,
            modules: Array.from(this.moduleFilters)
          }
        });
      }
    } catch (error) {
      // 忽略保存失败
    }
  }

  /**
   * 启用调试模式
   */
  enable() {
    this.enabled = true;
    this.saveSettings();
    this.info('DebugLogger', '调试模式已启用');
  }

  /**
   * 禁用调试模式
   */
  disable() {
    this.info('DebugLogger', '调试模式已禁用');
    this.enabled = false;
    this.saveSettings();
  }

  /**
   * 检查是否启用调试
   */
  isEnabled() {
    return this.enabled;
  }

  /**
   * 设置日志级别
   * @param {string} level - 日志级别 (debug, info, warn, error)
   */
  setLevel(level) {
    if (level in this.levelPriority) {
      this.currentLevel = level;
      this.saveSettings();
      this.info('DebugLogger', `日志级别设置为: ${level}`);
    }
  }

  /**
   * 添加模块过滤器
   * @param {string} module - 模块名
   */
  addModuleFilter(module) {
    this.moduleFilters.add(module);
    this.saveSettings();
    this.info('DebugLogger', `已添加模块过滤器: ${module}`);
  }

  /**
   * 移除模块过滤器
   * @param {string} module - 模块名
   */
  removeModuleFilter(module) {
    this.moduleFilters.delete(module);
    this.saveSettings();
    this.info('DebugLogger', `已移除模块过滤器: ${module}`);
  }

  /**
   * 清除所有模块过滤器
   */
  clearModuleFilters() {
    this.moduleFilters.clear();
    this.saveSettings();
    this.info('DebugLogger', '已清除所有模块过滤器');
  }

  /**
   * 检查是否应该输出日志
   * @param {string} level - 日志级别
   * @param {string} context - 上下文/模块名
   * @returns {boolean}
   */
  shouldLog(level, context) {
    if (!this.enabled) return false;

    // 检查日志级别
    const currentPriority = this.levelPriority[this.currentLevel];
    const messagePriority = this.levelPriority[level];
    if (messagePriority < currentPriority) return false;

    // 检查模块过滤器
    if (this.moduleFilters.size > 0 && !this.moduleFilters.has(context)) {
      return false;
    }

    return true;
  }

  /**
   * 添加日志到历史记录
   * @param {string} level - 日志级别
   * @param {string} context - 上下文
   * @param {Array} args - 参数
   */
  addToHistory(level, context, args) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      context,
      message: args.map(arg =>
        typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
      ).join(' ')
    };

    this.logHistory.push(logEntry);
    if (this.logHistory.length > this.maxHistorySize) {
      this.logHistory.shift();
    }
  }

  /**
   * 错误日志（总是显示）
   */
  error(context, ...args) {
    // 错误日志总是显示，无论调试模式是否开启
    console.error(`[${context}]`, ...args);
    this.addToHistory('error', context, args);
  }

  /**
   * 警告日志（总是显示）
   */
  warn(context, ...args) {
    // 警告日志总是显示，无论调试模式是否开启
    console.warn(`[${context}]`, ...args);
    this.addToHistory('warn', context, args);
  }

  /**
   * 信息日志（仅调试模式）
   */
  info(context, ...args) {
    if (this.shouldLog('info', context)) {
      console.log(`[${context}]`, ...args);
    }
    this.addToHistory('info', context, args);
  }

  /**
   * 调试日志（仅调试模式）
   */
  debug(context, ...args) {
    if (this.shouldLog('debug', context)) {
      console.log(`[DEBUG][${context}]`, ...args);
    }
    this.addToHistory('debug', context, args);
  }

  /**
   * 性能测量开始
   */
  timeStart(label) {
    if (this.enabled) {
      const startTime = performance.now();
      this.performanceMarks.set(label, startTime);
      console.time(label);
    }
  }

  /**
   * 性能测量结束
   */
  timeEnd(label) {
    if (this.enabled) {
      const startTime = this.performanceMarks.get(label);
      if (startTime) {
        const endTime = performance.now();
        const duration = endTime - startTime;
        this.performanceMarks.delete(label);
        console.timeEnd(label);
        this.info('Performance', `${label}: ${duration.toFixed(2)}ms`);
        return duration;
      }
    }
    return 0;
  }

  /**
   * 表格显示（仅调试模式）
   */
  table(context, data) {
    if (this.shouldLog('debug', context)) {
      console.log(`[${context}]`);
      console.table(data);
    }
  }

  /**
   * 分组日志开始
   */
  group(context, label) {
    if (this.shouldLog('info', context)) {
      console.group(`[${context}] ${label}`);
    }
  }

  /**
   * 分组日志结束
   */
  groupEnd() {
    if (this.enabled) {
      console.groupEnd();
    }
  }

  /**
   * 获取日志历史
   * @param {number} limit - 限制条数
   * @returns {Array} 日志历史
   */
  getHistory(limit = 50) {
    return this.logHistory.slice(-limit);
  }

  /**
   * 清除日志历史
   */
  clearHistory() {
    this.logHistory = [];
    this.info('DebugLogger', '日志历史已清除');
  }

  /**
   * 导出日志历史为 JSON
   * @returns {string} JSON 字符串
   */
  exportHistory() {
    const exportData = {
      timestamp: new Date().toISOString(),
      settings: {
        enabled: this.enabled,
        level: this.currentLevel,
        modules: Array.from(this.moduleFilters)
      },
      logs: this.logHistory
    };
    return JSON.stringify(exportData, null, 2);
  }

  /**
   * 获取调试器状态信息
   * @returns {Object} 状态信息
   */
  getStatus() {
    return {
      enabled: this.enabled,
      level: this.currentLevel,
      modules: Array.from(this.moduleFilters),
      historyCount: this.logHistory.length,
      activeMarks: Array.from(this.performanceMarks.keys())
    };
  }

  /**
   * 控制台命令：快速启用调试
   */
  enableDebug() {
    this.enable();
    this.setLevel('debug');
    this.clearModuleFilters();
    console.log('🐛 调试模式已启用，显示所有日志');
  }

  /**
   * 控制台命令：启用生产模式
   */
  enableProduction() {
    this.disable();
    console.log('🚀 生产模式已启用，只显示错误和警告');
  }

  /**
   * 控制台命令：显示帮助信息
   */
  help() {
    console.log(`
🐛 调试日志器帮助
================

基本命令:
  logger.enable()           - 启用调试模式
  logger.disable()          - 禁用调试模式
  logger.enableDebug()      - 快速启用完整调试
  logger.enableProduction() - 启用生产模式

日志级别:
  logger.setLevel('debug')  - 显示所有日志
  logger.setLevel('info')   - 显示 info, warn, error
  logger.setLevel('warn')   - 显示 warn, error
  logger.setLevel('error')  - 只显示 error

模块过滤:
  logger.addModuleFilter('RubyManager')    - 只显示指定模块
  logger.removeModuleFilter('RubyManager') - 移除模块过滤
  logger.clearModuleFilters()              - 清除所有过滤

历史记录:
  logger.getHistory()       - 获取日志历史
  logger.clearHistory()     - 清除历史记录
  logger.exportHistory()    - 导出历史记录

状态信息:
  logger.getStatus()        - 获取当前状态
  logger.help()             - 显示此帮助信息

使用示例:
  logger.debug('MyModule', '这是调试信息', {data: 'value'});
  logger.info('MyModule', '这是普通信息');
  logger.warn('MyModule', '这是警告信息');
  logger.error('MyModule', '这是错误信息');
    `);
  }
}

// 创建全局调试器实例
const logger = new DebugLogger();

// 导出到全局作用域
if (typeof window !== 'undefined') {
  window.logger = logger;
}

// 支持模块导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DebugLogger;
}
