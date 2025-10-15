// 存储管理器 - 处理JSON文件存储
class StorageManager {
  constructor() {
    this.dataKey = 'ruby_annotations';
    this.backupKey = 'ruby_annotations_backup';
    this.lastBackupKey = 'last_backup_time';
  }

  // 从chrome.storage.local加载数据
  async loadFromStorage() {
    try {
      const result = await chrome.storage.local.get([this.dataKey]);
      return result[this.dataKey] || [];
    } catch (error) {
      console.error('从存储加载数据失败:', error);
      return [];
    }
  }

  // 保存数据到chrome.storage.local
  async saveToStorage(data) {
    try {
      await chrome.storage.local.set({ [this.dataKey]: data });
      // 同时保存备份
      await chrome.storage.local.set({ [this.backupKey]: data });
      await chrome.storage.local.set({ [this.lastBackupKey]: Date.now() });
      return true;
    } catch (error) {
      console.error('保存数据到存储失败:', error);
      return false;
    }
  }

  // 从备份恢复数据
  async restoreFromBackup() {
    try {
      const result = await chrome.storage.local.get([this.backupKey]);
      const backupData = result[this.backupKey];
      if (backupData && backupData.length > 0) {
        await chrome.storage.local.set({ [this.dataKey]: backupData });
        console.log('从备份恢复数据成功，恢复', backupData.length, '条记录');
        return backupData;
      }
      return [];
    } catch (error) {
      console.error('从备份恢复数据失败:', error);
      return [];
    }
  }

  // 检查是否需要恢复数据
  async checkAndRestore() {
    try {
      const result = await chrome.storage.local.get([this.dataKey, this.backupKey]);
      const currentData = result[this.dataKey] || [];
      const backupData = result[this.backupKey] || [];
      
      // 如果当前数据为空但有备份数据，则恢复
      if (currentData.length === 0 && backupData.length > 0) {
        console.log('检测到数据丢失，正在从备份恢复...');
        return await this.restoreFromBackup();
      }
      
      return currentData;
    } catch (error) {
      console.error('检查数据恢复失败:', error);
      return [];
    }
  }

  // 导出数据为JSON字符串
  exportToJSON(data) {
    try {
      return JSON.stringify(data, null, 2);
    } catch (error) {
      console.error('导出JSON失败:', error);
      return '[]';
    }
  }

  // 从JSON字符串导入数据
  importFromJSON(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      if (Array.isArray(data)) {
        return data;
      }
      return [];
    } catch (error) {
      console.error('导入JSON失败:', error);
      return [];
    }
  }

  // 下载JSON文件
  downloadJSON(data, filename = 'vocabulary-backup.json') {
    try {
      const jsonString = this.exportToJSON(data);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      return true;
    } catch (error) {
      console.error('下载JSON文件失败:', error);
      return false;
    }
  }

  // 获取存储统计信息
  async getStorageStats() {
    try {
      const result = await chrome.storage.local.get([this.dataKey, this.lastBackupKey]);
      const data = result[this.dataKey] || [];
      const lastBackup = result[this.lastBackupKey] || 0;
      
      return {
        totalItems: data.length,
        lastBackup: lastBackup ? new Date(lastBackup).toLocaleString() : '从未备份',
        storageSize: JSON.stringify(data).length
      };
    } catch (error) {
      console.error('获取存储统计失败:', error);
      return {
        totalItems: 0,
        lastBackup: '未知',
        storageSize: 0
      };
    }
  }
}

// 创建全局存储管理器实例
window.storageManager = new StorageManager();
