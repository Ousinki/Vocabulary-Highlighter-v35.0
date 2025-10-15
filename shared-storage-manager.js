// 共享存储管理器 - 统一的数据存储和管理
// 用于在 content script, popup, options 页面之间共享

class SharedStorageManager {
  constructor() {
    // 主数据键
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

      // 调试：检查所有可能的存储键
      console.log('[StorageManager] 开始加载数据...');

      // 尝试多个可能的键名（处理历史数据兼容性问题）
      const possibleKeys = [this.dataKey, 'vocabulary_data', 'vocabularyData'];
      let data = null;
      let foundKey = null;

      // 首先尝试从 sync storage 加载
      for (const key of possibleKeys) {
        const syncResult = await chrome.storage.sync.get([key]);
        if (syncResult[key] && Array.isArray(syncResult[key]) && syncResult[key].length > 0) {
          data = syncResult[key];
          foundKey = `sync:${key}`;
          console.log(`[StorageManager] 从sync storage加载数据，键: ${key}, 数量: ${data.length}`);
          break;
        }
      }

      // 如果 sync storage 没有数据，尝试 local storage
      if (!data) {
        for (const key of possibleKeys) {
          const localResult = await chrome.storage.local.get([key]);
          if (localResult[key] && Array.isArray(localResult[key]) && localResult[key].length > 0) {
            data = localResult[key];
            foundKey = `local:${key}`;
            console.log(`[StorageManager] 从local storage加载数据，键: ${key}, 数量: ${data.length}`);

            // 如果从 local storage 找到数据，尝试同步到 sync storage
            try {
              await this.syncToSyncStorage(data);
              console.log(`[StorageManager] 已将数据同步到sync storage`);
            } catch (error) {
              console.warn('[StorageManager] 同步到sync storage失败:', error);
            }
            break;
          }
        }
      }

      // 如果仍然没有数据，检查完整的存储内容用于调试
      if (!data) {
        console.log('[StorageManager] 未找到数据，调试存储内容:');
        const allSync = await chrome.storage.sync.get(null);
        const allLocal = await chrome.storage.local.get(null);
        console.log('Sync storage 全部内容:', allSync);
        console.log('Local storage 全部内容:', allLocal);
      }

      data = data || [];

      // 更新缓存
      this.cache = data;
      this.cacheTimestamp = Date.now();

      console.log(`[StorageManager] 最终加载了 ${data.length} 条词汇数据 (来源: ${foundKey || '无'})`);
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

      // 保存到 local storage（快速访问）
      await chrome.storage.local.set({
        [this.dataKey]: data,
        last_updated: timestamp
      });

      // 尝试保存到 sync storage（跨设备同步）
      try {
        await this.syncToSyncStorage(data);
      } catch (error) {
        console.warn('[StorageManager] 保存到sync storage失败，仅保存到local storage:', error);
      }

      // 更新缓存
      this.cache = data;
      this.cacheTimestamp = Date.now();

      // 定期备份（不是每次都备份，避免性能问题）
      if (!skipBackup) {
        await this.createBackup(data);
      }

      // 通知其他页面数据已更新
      this.notifyDataUpdate(data);

      console.log(`[StorageManager] 保存了 ${data.length} 条词汇数据`);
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
   * 同步数据到 sync storage（处理容量限制）
   * @param {Array} data - 要同步的数据
   */
  async syncToSyncStorage(data) {
    try {
      const dataString = JSON.stringify(data);
      const dataSize = new Blob([dataString]).size;

      // Chrome sync storage 限制为 102KB
      const SYNC_QUOTA_BYTES = 100 * 1024; // 留2KB缓冲

      if (dataSize <= SYNC_QUOTA_BYTES) {
        // 数据小于限制，直接保存
        await chrome.storage.sync.set({
          [this.dataKey]: data,
          last_sync: Date.now()
        });
        console.log(`[StorageManager] 已同步 ${data.length} 条数据到云端 (${Math.round(dataSize/1024)}KB)`);
      } else {
        // 数据过大，只同步最近的词汇
        const sortedData = [...data].sort((a, b) =>
          new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0)
        );

        let syncData = [];
        let currentSize = 0;
        const itemOverhead = 50; // 每个项目的JSON开销估算

        for (const item of sortedData) {
          const itemSize = JSON.stringify(item).length + itemOverhead;
          if (currentSize + itemSize > SYNC_QUOTA_BYTES) break;

          syncData.push(item);
          currentSize += itemSize;
        }

        await chrome.storage.sync.set({
          [this.dataKey]: syncData,
          last_sync: Date.now(),
          sync_partial: true,
          total_count: data.length
        });

        console.log(`[StorageManager] 数据过大，已同步最近的 ${syncData.length}/${data.length} 条数据到云端 (${Math.round(currentSize/1024)}KB)`);
      }
    } catch (error) {
      if (error.message && error.message.includes('QUOTA_BYTES')) {
        console.warn('[StorageManager] Sync storage容量不足，跳过云端同步');
      } else {
        throw error;
      }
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
      console.log('[StorageManager] 尝试从备份恢复数据...');

      // 尝试从主备份键恢复
      const result = await chrome.storage.local.get([this.backupKey]);
      let backupData = result[this.backupKey];

      if (backupData && Array.isArray(backupData) && backupData.length > 0) {
        console.warn('[StorageManager] 从备份恢复数据，恢复', backupData.length, '条记录');
        // 恢复到主数据
        await chrome.storage.local.set({ [this.dataKey]: backupData });
        return backupData;
      }

      // 如果主备份为空，尝试寻找任何历史数据
      console.log('[StorageManager] 主备份为空，搜索历史数据...');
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
            console.warn(`[StorageManager] 从历史数据恢复: ${key}, ${data.length} 条记录`);
            // 恢复到主数据
            await chrome.storage.local.set({ [this.dataKey]: data });
            return data;
          }
        }
      }

      console.log('[StorageManager] 未找到可恢复的备份数据');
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

      // 获取sync storage信息
      let syncInfo = { synced: false, syncedItems: 0, syncStatus: '未同步' };
      try {
        const syncResult = await chrome.storage.sync.get([this.dataKey, 'last_sync', 'sync_partial', 'total_count']);
        if (syncResult[this.dataKey]) {
          syncInfo.synced = true;
          syncInfo.syncedItems = syncResult[this.dataKey].length;
          syncInfo.lastSync = syncResult.last_sync ?
            new Date(syncResult.last_sync).toLocaleString('zh-CN') : '未知';

          if (syncResult.sync_partial) {
            syncInfo.syncStatus = `部分同步 (${syncInfo.syncedItems}/${syncResult.total_count || data.length})`;
          } else {
            syncInfo.syncStatus = syncInfo.syncedItems === data.length ? '完全同步' : '部分同步';
          }
        }
      } catch (error) {
        syncInfo.syncStatus = '同步失败';
      }

      return {
        totalItems: data.length,
        lastBackup: lastBackup ? new Date(lastBackup).toLocaleString('zh-CN') : '从未备份',
        storageSize: this.formatBytes(dataSize),
        storageSizeBytes: dataSize,
        syncInfo: syncInfo
      };
    } catch (error) {
      console.error('[StorageManager] 获取统计失败:', error);
      return {
        totalItems: 0,
        lastBackup: '未知',
        storageSize: '0 B',
        storageSizeBytes: 0,
        syncInfo: { synced: false, syncedItems: 0, syncStatus: '获取失败' }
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
    // 检查是否在支持 chrome.tabs 的环境中（background/popup/options）
    // content script 中不支持 chrome.tabs API
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
      try {
        // 通知所有标签页
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, {
              action: 'dataUpdated',
              terms: data
            }).catch((error) => {
              // 忽略无法发送消息的标签页（如chrome://页面）
              if (error.message && error.message.includes('Extension context invalidated')) {
                console.debug('[StorageManager] 扩展上下文已失效，跳过消息发送');
              }
            });
          });
        });
      } catch (error) {
        // 在 content script 中会失败，这是正常的
        if (error.message && error.message.includes('Extension context invalidated')) {
          console.debug('[StorageManager] 扩展上下文已失效，无法使用 chrome.tabs API');
        } else {
          console.debug('[StorageManager] 无法使用 chrome.tabs API，可能在 content script 中');
        }
      }
    }

    // 使用 storage change event 作为备用通知机制
    // 这样即使在 content script 中也能通知其他页面
    try {
      chrome.storage.local.set({
        'data_update_trigger': Date.now()
      });
    } catch (error) {
      if (error.message && error.message.includes('Extension context invalidated')) {
        console.debug('[StorageManager] 扩展上下文已失效，无法触发存储更新事件');
      } else {
        console.debug('[StorageManager] 无法触发存储更新事件:', error);
      }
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
