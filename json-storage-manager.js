class JsonStorageManager {
  constructor() {
    this.filePath = 'vocabulary-data.json';
  }

  // 从chrome.storage.local加载数据
  async loadFromStorage() {
    try {
      const response = await chrome.runtime.sendMessage({ 
        action: 'loadJsonData',
        filePath: this.filePath 
      });
      
      if (response && response.success) {
        console.log('从chrome.storage.local加载数据成功:', response.data);
        return response.data || [];
      } else {
        console.log('数据不存在或无法访问，返回空数组');
        return [];
      }
    } catch (error) {
      console.error('从chrome.storage.local加载数据失败:', error);
      return [];
    }
  }

  // 保存数据到chrome.storage.local并同步到本地文件
  async saveToStorage(data) {
    try {
      console.log('🔍 JsonStorageManager.saveToStorage 被调用，数据:', data);
      
      // 保存到Chrome存储
      const response = await chrome.runtime.sendMessage({ 
        action: 'saveJsonData',
        filePath: this.filePath,
        data: data 
      });
      
      if (response && response.success) {
        console.log('🔍 数据保存到chrome.storage.local成功');
        
        // 同步到本地文件
        await this.syncToLocalFile(data);
        
        return true;
      } else {
        console.error('保存到chrome.storage.local失败:', response ? response.error : 'No response');
        return false;
      }
    } catch (error) {
      console.error('保存到chrome.storage.local失败:', error);
      return false;
    }
  }

  // 同步数据到本地JSON文件
  async syncToLocalFile(data) {
    try {
      const response = await chrome.runtime.sendMessage({ 
        action: 'syncToLocalFile',
        filePath: this.filePath,
        data: data 
      });
      
      if (response && response.success) {
        console.log('✅ 数据已同步到本地文件:', this.filePath);
      } else {
        console.warn('⚠️ 同步到本地文件失败:', response ? response.error : 'No response');
      }
    } catch (error) {
      console.warn('⚠️ 同步到本地文件时出错:', error);
    }
  }

  // 从备份恢复数据
  async restoreFromBackup() {
    try {
      // 尝试从chrome.storage.local重新加载数据
      const data = await this.loadFromStorage();
      if (data && data.length > 0) {
        console.log('从chrome.storage.local恢复数据成功，恢复', data.length, '条记录');
        return data;
      }
      return [];
    } catch (error) {
      console.error('从chrome.storage.local恢复数据失败:', error);
      return [];
    }
  }

  // 检查并恢复数据
  async checkAndRestore() {
    try {
      const data = await this.loadFromStorage();
      
      // 如果数据为空，尝试恢复
      if (!data || data.length === 0) {
        console.log('数据为空，尝试从chrome.storage.local恢复...');
        return await this.restoreFromBackup();
      }
      
      return data;
    } catch (error) {
      console.error('检查并恢复数据失败:', error);
      return [];
    }
  }

  // 获取存储统计信息
  async getStorageStats() {
    try {
      const data = await this.loadFromStorage();
      return {
        totalItems: data.length,
        lastModified: new Date().toISOString(),
        storageType: 'chrome.storage.local'
      };
    } catch (error) {
      console.error('获取存储统计信息失败:', error);
      return {
        totalItems: 0,
        lastModified: null,
        storageType: 'chrome.storage.local'
      };
    }
  }

  // 清空存储
  async clearStorage() {
    try {
      // 保存空数组到chrome.storage.local
      await this.saveToStorage([]);
      console.log('chrome.storage.local已清空');
      return true;
    } catch (error) {
      console.error('清空chrome.storage.local失败:', error);
      return false;
    }
  }
}
