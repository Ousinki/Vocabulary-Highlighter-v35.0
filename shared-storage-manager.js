// 共享存储管理器 - 统一的数据存储和管理
// 用于在 content script, popup, options 页面之间共享

class SharedStorageManager {
  constructor() {
    // 主数据键 - 使用 local storage
    this.dataKey = 'vocabularyData';
    // 备份键（用于数据恢复）
    this.backupKey = 'vocabularyData_backup';
    // 最后备份时间
    this.lastBackupKey = 'last_backup_time';
    // 内存缓存
    this.cache = null;
    this.cacheTimestamp = 0;
    this.cacheDuration = 5000; // 5秒缓存有效期
  }

  /**
   * 从 Chrome 存储加载数据
   * @returns {Promise<Array>} 词汇数据数组
   */
  async loadFromStorage() {
    try {
      // 检查缓存是否有效
      if (this.cache && (Date.now() - this.cacheTimestamp < this.cacheDuration)) {
        return this.cache;
      }

      // 开始加载数据

      let data = null;
      let foundKey = null;

      // 优先从 local storage 加载数据
      try {
        const localResult = await chrome.storage.local.get([this.dataKey]);
        if (localResult[this.dataKey] && Array.isArray(localResult[this.dataKey])) {
          data = localResult[this.dataKey];
          foundKey = `local:${this.dataKey}`;
          // 从local storage加载数据
        }
      } catch (error) {
        console.warn('[StorageManager] Local storage 加载失败:', error);
      }

      // 兼容性检查 - 检查旧的存储键或sync storage中的数据
      if (!data || data.length === 0) {
        // 检查兼容性存储键
        const compatibilityKeys = ['vocabulary_data', 'vocabularyData'];

        // 检查 local storage 中的旧键
        for (const key of compatibilityKeys) {
          const localResult = await chrome.storage.local.get([key]);
          if (localResult[key] && Array.isArray(localResult[key]) && localResult[key].length > 0) {
            data = localResult[key];
            foundKey = `local:${key}`;
            // 从兼容键恢复数据

            // 迁移到新键
            await chrome.storage.local.set({ [this.dataKey]: data });
            // 数据已迁移到新键
            break;
          }
        }

        // 检查 sync storage 中的数据（一次性迁移）
        if (!data || data.length === 0) {
          try {
            const syncResult = await chrome.storage.sync.get([this.dataKey, ...compatibilityKeys]);

            for (const key of [this.dataKey, ...compatibilityKeys]) {
              if (syncResult[key] && Array.isArray(syncResult[key]) && syncResult[key].length > 0) {
                data = syncResult[key];
                foundKey = `sync:${key}`;
                // 从sync storage迁移数据

                // 迁移到 local storage
                await chrome.storage.local.set({ [this.dataKey]: data });
                // 数据已从云端迁移到本地存储
                break;
              }
            }
          } catch (error) {
            console.warn('[StorageManager] Sync storage 检查失败:', error);
          }
        }
      }

      data = data || [];

      // 更新缓存
      this.cache = data;
      this.cacheTimestamp = Date.now();

      // 最终加载了词汇数据
      return data;
    } catch (error) {
      console.error('[StorageManager] 加载数据失败:', error);

      // 检查是否为扩展上下文失效错误
      if (error.message && error.message.includes('Extension context invalidated')) {
        console.warn('[StorageManager] 扩展上下文已失效，请重新加载页面');
        return this.cache || []; // 返回缓存数据或空数组
      }

      // 尝试从备份恢复
      return this.restoreFromBackup();
    }
  }

  /**
   * 保存数据到 Chrome 存储
   * @param {Array} data - 要保存的数据
   * @param {boolean} skipBackup - 是否跳过备份（默认false）
   * @returns {Promise<boolean>} 保存是否成功
   */
  async saveToStorage(data, skipBackup = false) {
    try {
      // 数据验证
      if (!Array.isArray(data)) {
        throw new Error('数据必须是数组类型');
      }

      const timestamp = Date.now();

      // 先清除缓存，确保下次读取时使用最新数据
      this.clearCache();

      // 开始保存数据到本地存储

      // 保存到 local storage
      await chrome.storage.local.set({
        [this.dataKey]: data,
        last_updated: timestamp
      });

      // 立即验证保存是否成功
      const verifyResult = await chrome.storage.local.get([this.dataKey]);
      if (!verifyResult[this.dataKey] || verifyResult[this.dataKey].length !== data.length) {
        throw new Error('Local storage保存验证失败');
      }

      // 数据已保存到local storage

      // 更新缓存
      this.cache = data;
      this.cacheTimestamp = Date.now();

      // 定期备份
      if (!skipBackup) {
        await this.createBackup(data);
      }

      // 通知其他页面数据已更新
      this.notifyDataUpdate(data);

      // 保存完成
      return true;
    } catch (error) {
      console.error('[StorageManager] 保存数据失败:', error);

      // 检查是否为扩展上下文失效错误
      if (error.message && error.message.includes('Extension context invalidated')) {
        console.warn('[StorageManager] 扩展上下文已失效，数据可能未保存');
        // 即使保存失败，也更新本地缓存，以免数据丢失
        this.cache = data;
        this.cacheTimestamp = Date.now();
      }

      return false;
    }
  }

  /**
   * 创建数据备份
   * @param {Array} data - 要备份的数据
   */
  async createBackup(data) {
    try {
      const now = Date.now();
      const lastBackup = await this.getLastBackupTime();

      // 只在距离上次备份超过1分钟时才创建新备份
      if (now - lastBackup > 60000) {
        await chrome.storage.local.set({
          [this.backupKey]: data,
          [this.lastBackupKey]: now
        });
      }
    } catch (error) {
      console.error('[StorageManager] 创建备份失败:', error);
    }
  }

  /**
   * 从备份恢复数据
   * @returns {Promise<Array>} 恢复的数据
   */
  async restoreFromBackup() {
    try {
      // 尝试从备份恢复数据

      // 尝试从主备份键恢复
      const result = await chrome.storage.local.get([this.backupKey]);
      let backupData = result[this.backupKey];

      if (backupData && Array.isArray(backupData) && backupData.length > 0) {
        // 从备份恢复数据
        // 恢复到主数据
        await chrome.storage.local.set({ [this.dataKey]: backupData });
        return backupData;
      }

      // 如果主备份为空，尝试寻找任何历史数据
      // 主备份为空，搜索历史数据
      const allLocal = await chrome.storage.local.get(null);

      // 查找可能包含词汇数据的键
      const dataKeys = Object.keys(allLocal).filter(key =>
        key.includes('vocabul') || key.includes('term') || key.includes('word')
      );

      for (const key of dataKeys) {
        const data = allLocal[key];
        if (Array.isArray(data) && data.length > 0) {
          // 检查是否看起来像词汇数据
          const sample = data[0];
          if (sample && (sample.term || sample.ruby || sample.text)) {
            // 从历史数据恢复
            // 恢复到主数据
            await chrome.storage.local.set({ [this.dataKey]: data });
            return data;
          }
        }
      }

      // 未找到可恢复的备份数据
      return [];
    } catch (error) {
      console.error('[StorageManager] 从备份恢复失败:', error);
      return [];
    }
  }

  /**
   * 检查并恢复数据（用于初始化）
   * @returns {Promise<Array>} 数据数组
   */
  async checkAndRestore() {
    try {
      const data = await this.loadFromStorage();

      // 如果数据为空，尝试从备份恢复
      if (!data || data.length === 0) {
        return await this.restoreFromBackup();
      }

      return data;
    } catch (error) {
      console.error('[StorageManager] 检查恢复失败:', error);
      return [];
    }
  }

  /**
   * 获取最后备份时间
   * @returns {Promise<number>} 时间戳
   */
  async getLastBackupTime() {
    try {
      const result = await chrome.storage.local.get([this.lastBackupKey]);
      return result[this.lastBackupKey] || 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * 添加或更新单个词汇
   * @param {Object} term - 词汇对象
   * @returns {Promise<boolean>} 是否成功
   */
  async addOrUpdateTerm(term) {
    try {
      const data = await this.loadFromStorage();
      const index = data.findIndex(t =>
        (t.term_plain || t.term) === (term.term_plain || term.term)
      );

      if (index !== -1) {
        // 更新现有词汇
        data[index] = { ...data[index], ...term, updated_at: new Date().toISOString() };
      } else {
        // 添加新词汇
        term.created_at = new Date().toISOString();
        term.updated_at = new Date().toISOString();
        data.unshift(term);
      }

      return await this.saveToStorage(data);
    } catch (error) {
      console.error('[StorageManager] 添加/更新词汇失败:', error);
      return false;
    }
  }

  /**
   * 删除词汇
   * @param {string} termPlain - 要删除的词汇原文
   * @returns {Promise<boolean>} 是否成功
   */
  async deleteTerm(termPlain) {
    try {
      const data = await this.loadFromStorage();
      const filteredData = data.filter(t =>
        (t.term_plain || t.term) !== termPlain
      );

      return await this.saveToStorage(filteredData);
    } catch (error) {
      console.error('[StorageManager] 删除词汇失败:', error);
      return false;
    }
  }

  /**
   * 批量导入词汇
   * @param {Array} terms - 词汇数组
   * @param {boolean} merge - 是否合并（true）还是替换（false）
   * @returns {Promise<Object>} 导入结果统计
   */
  async importTerms(terms, merge = true) {
    try {
      if (!Array.isArray(terms)) {
        throw new Error('导入数据必须是数组');
      }

      const existingData = merge ? await this.loadFromStorage() : [];
      let addedCount = 0;
      let updatedCount = 0;

      terms.forEach(newTerm => {
        const termPlain = newTerm.term_plain || newTerm.term;
        const existingIndex = existingData.findIndex(t =>
          (t.term_plain || t.term) === termPlain
        );

        if (existingIndex > -1) {
          // 更新现有词汇
          existingData[existingIndex] = {
            ...existingData[existingIndex],
            ...newTerm,
            updated_at: new Date().toISOString()
          };
          updatedCount++;
        } else {
          // 添加新词汇
          existingData.unshift({
            ...newTerm,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          });
          addedCount++;
        }
      });

      const success = await this.saveToStorage(existingData);

      return {
        success,
        addedCount,
        updatedCount,
        totalCount: existingData.length
      };
    } catch (error) {
      console.error('[StorageManager] 批量导入失败:', error);
      return {
        success: false,
        addedCount: 0,
        updatedCount: 0,
        error: error.message
      };
    }
  }

  /**
   * 导出数据为 JSON
   * @returns {Promise<string>} JSON 字符串
   */
  async exportToJSON() {
    try {
      const data = await this.loadFromStorage();
      return JSON.stringify(data, null, 2);
    } catch (error) {
      console.error('[StorageManager] 导出JSON失败:', error);
      return '[]';
    }
  }

  /**
   * 导出数据为 CSV
   * @returns {Promise<string>} CSV 字符串
   */
  async exportToCSV() {
    try {
      const data = await this.loadFromStorage();
      const csvLines = data.map(item => {
        const term = (item.term || '').replace(/,/g, '\\,');
        const note = (item.note || '').replace(/,/g, '\\,');
        return `${term},${note}`;
      });
      return csvLines.join('\n');
    } catch (error) {
      console.error('[StorageManager] 导出CSV失败:', error);
      return '';
    }
  }

  /**
   * 获取存储统计信息
   * @returns {Promise<Object>} 统计信息
   */
  async getStorageStats() {
    try {
      const data = await this.loadFromStorage();
      const lastBackup = await this.getLastBackupTime();
      const dataSize = JSON.stringify(data).length;

      return {
        // 总体信息
        totalItems: data.length,
        lastBackup: lastBackup ? new Date(lastBackup).toLocaleString('zh-CN') : '从未备份',
        totalSize: this.formatBytes(dataSize),
        totalSizeBytes: dataSize,

        // 存储策略信息
        strategy: {
          primary: 'Local Storage (浏览器本地存储)',
          backup: 'JSON 文件导出/导入',
          description: '数据保存在浏览器本地，支持 JSON 备份'
        },

        // 兼容性字段（保持向后兼容）
        storageSize: this.formatBytes(dataSize),
        storageSizeBytes: dataSize
      };
    } catch (error) {
      console.error('[StorageManager] 获取统计失败:', error);
      return {
        totalItems: 0,
        lastBackup: '未知',
        totalSize: '0 B',
        totalSizeBytes: 0,
        strategy: {
          primary: 'Local Storage',
          backup: 'JSON 文件',
          description: '本地存储策略'
        },
        // 兼容性字段
        storageSize: '0 B',
        storageSizeBytes: 0
      };
    }
  }

  /**
   * 格式化字节大小
   * @param {number} bytes - 字节数
   * @returns {string} 格式化后的字符串
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * 清除缓存
   */
  clearCache() {
    this.cache = null;
    this.cacheTimestamp = 0;
  }

  /**
   * 通知其他页面数据已更新
   * @param {Array} data - 更新后的数据
   */
  notifyDataUpdate(data) {
    try {
      // 通知其他页面数据已更新

      // 方法1: 使用 chrome.tabs API 发送消息（适用于popup和options页面）
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, {
              action: 'dataUpdated',
              source: 'storageManager',
              dataLength: data.length,
              timestamp: Date.now()
            }).catch((error) => {
              // 忽略无法发送消息的标签页（如chrome://页面或已关闭的页面）
              if (!error.message?.includes('Extension context invalidated')) {
                console.debug('[StorageManager] 标签页消息发送失败:', tab.id, error.message);
              }
            });
          });
        });
      }

      // 方法2: 使用 chrome.runtime API 发送消息（适用于扩展内部通信）
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage({
          action: 'dataUpdated',
          source: 'storageManager',
          dataLength: data.length,
          timestamp: Date.now()
        }).catch((error) => {
          // runtime消息发送失败是正常的，因为可能没有监听器
          console.debug('[StorageManager] Runtime消息发送失败:', error.message);
        });
      }

      // 方法3: 使用 storage 事件作为备用通知机制
      // 通过写入一个触发键来通知其他页面检查数据更新
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          'data_update_trigger': {
            timestamp: Date.now(),
            dataLength: data.length,
            updateId: Math.random().toString(36).substr(2, 9)
          }
        }).catch((error) => {
          console.debug('[StorageManager] 更新触发器设置失败:', error.message);
        });
      }

      // 数据更新通知已发送
    } catch (error) {
      console.warn('[StorageManager] 发送数据更新通知失败:', error);
    }
  }

  /**
   * 清空所有数据（危险操作）
   * @returns {Promise<boolean>} 是否成功
   */
  async clearAllData() {
    try {
      await chrome.storage.local.remove([this.dataKey, this.backupKey, this.lastBackupKey]);
      this.clearCache();
      return true;
    } catch (error) {
      console.error('[StorageManager] 清空数据失败:', error);
      return false;
    }
  }
}

// 创建全局单例实例
if (typeof window !== 'undefined') {
  window.storageManager = new SharedStorageManager();
}

// 支持作为模块导出（如果环境支持）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SharedStorageManager;
}
