// V34.0: Optimized version with shared modules
let vocabTooltip = null;
let highlightTimeout = null;
let hideTooltipTimeout = null;
let activeMark = null;

// 使用共享的存储管理器（在 shared-storage-manager.js 中定义）
const storageManager = window.storageManager;

// Ruby Annotation Manager
class RubyAnnotationManager {
  constructor() {
    this.isHidden = false;
    this.isPositionSwapped = false;
    this.annotationsLoaded = false;
    this.annotations = [];
    this.init();
  }

  init() {
    // 监听来自background script的消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      switch (request.action) {
        case 'addOrEditRubyAnnotation':
          const selection1 = window.getSelection();
          const selectedText1 = selection1.toString().trim();
          
          if (selectedText1) {
            // 有选中文本时，添加/修改注释
            this.addOrEditRubyAnnotation();
          } else {
            // 没有选中文本时，切换显示
            this.toggleVisibility();
          }
          sendResponse({ success: true });
          break;
        case 'toggleRubyVisibility':
          this.toggleVisibility();
          sendResponse({ success: true });
          break;
        case 'toggleRubyPosition':
          const selection2 = window.getSelection();
          const selectedText2 = selection2.toString().trim();
          
          if (selectedText2) {
            // 有选中文本时，打开悬浮窗选择关联文本
            handleOpenWordPicker();
          } else {
            // 没有选中文本时，切换位置
            this.togglePosition();
          }
          sendResponse({ success: true });
          break;
        case 'getRubyState':
          sendResponse({
            isHidden: this.isHidden,
            isPositionSwapped: this.isPositionSwapped
          });
          break;
        case 'reloadRubyAnnotations':
          this.annotationsLoaded = false;
          this.loadAnnotationsFromDatabase();
          sendResponse({ success: true });
          break;
        case 'forceReloadAnnotations':
          this.forceReloadAnnotations();
          sendResponse({ success: true });
          break;
        case 'open-word-picker':
          handleOpenWordPicker();
          sendResponse({ success: true });
          break;
        case 'updateRubyStyle':
          if (request.text && request.style) {
            this.updateRubyStyle(request.text, request.style);
          }
          sendResponse({ success: true });
          break;
        case 'updateHighlightStyle':
          logger.debug('RubyManager', '收到updateHighlightStyle消息:', request);
          if (request.text && request.newStyle) {
            this.updateHighlightStyle(request.text, request.newStyle);
          }
          sendResponse({ success: true });
          break;
        case 'dataUpdated':
          logger.info('RubyManager', '收到dataUpdated消息，开始实时更新网页注释...');
          this.handleDataUpdate(request.terms);
          sendResponse({ success: true });
          break;
        default:
          // 对于不处理的消息，不调用sendResponse
          break;
      }
    });

    // 监听快捷键
    document.addEventListener('keydown', (e) => {
      logger.debug('KeyEvent', '按键事件:', {
        key: e.key,
        altKey: e.altKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey
      });

      // Opt+Q - 添加注释或切换显示
      if (e.altKey && e.key === 'q') {
        logger.debug('KeyEvent', '检测到 Opt+Q 快捷键');
        e.preventDefault();
        const selection3 = window.getSelection();
        const selectedText3 = selection3.toString().trim();

        if (selectedText3) {
          // 有选中文本时，添加/修改注释
          this.addOrEditRubyAnnotation();
        } else {
          // 没有选中文本时，切换显示
          this.toggleVisibility();
        }
      }
      // Opt+W - 切换位置（没选中文本时）或悬浮窗选择关联文本（选中文本时）
      if (e.altKey && e.key === 'w') {
        logger.debug('KeyEvent', '检测到 Opt+W 快捷键');
        e.preventDefault();
        const selection4 = window.getSelection();
        const selectedText4 = selection4.toString().trim();

        if (selectedText4) {
          // 有选中文本时，打开悬浮窗选择关联文本
          handleOpenWordPicker();
        } else {
          // 没有选中文本时，切换位置
          this.togglePosition();
        }
      }

    });

    // 延迟加载注释
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => {
          this.loadAnnotationsFromDatabase();
        }, 500);
      });
    } else {
      setTimeout(() => {
        this.loadAnnotationsFromDatabase();
      }, 300);
    }

    // 监听页面完全加载完成事件
    window.addEventListener('load', () => {
      logger.info('RubyManager', '页面完全加载完成，重新加载注释...');
      setTimeout(() => {
        this.forceReloadAnnotations();
      }, 1000);
    });

    // 添加额外的重试机制，在页面加载后多次尝试应用注释
    let retryCount = 0;
    const maxRetries = 3;
    const retryInterval = 2000; // 2秒

    const retryApplyAnnotations = () => {
      if (retryCount < maxRetries && this.annotations && this.annotations.length > 0) {
        logger.debug('RubyManager', `重试应用注释 (${retryCount + 1}/${maxRetries})...`);
        this.retryApplyStoredAnnotations();
        retryCount++;
        setTimeout(retryApplyAnnotations, retryInterval);
      }
    };

    // 在页面加载完成后开始重试
    setTimeout(retryApplyAnnotations, 3000);

    // 监听页面内容变化，重新应用注释（优化版 - 使用防抖）
    let mutationDebounceTimer = null;
    const observer = new MutationObserver((mutations) => {
      // 防抖处理，避免频繁触发
      clearTimeout(mutationDebounceTimer);
      mutationDebounceTimer = setTimeout(() => {
        let shouldReload = false;

        for (const mutation of mutations) {
          if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
            // 检查是否有新的文本节点被添加
            for (const node of mutation.addedNodes) {
              if (node.nodeType === Node.TEXT_NODE ||
                  (node.nodeType === Node.ELEMENT_NODE && node.textContent.trim())) {
                shouldReload = true;
                break;
              }
            }
          }
          if (shouldReload) break;
        }

        if (shouldReload && this.annotationsLoaded) {
          this.reloadAnnotations();
        }
      }, APP_CONFIG.OBSERVER_DEBOUNCE);
    });

    // 开始观察页面变化
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    // 页面卸载时清理资源（防止内存泄漏）
    window.addEventListener('beforeunload', () => {
      observer.disconnect();
      clearTimeout(mutationDebounceTimer);
      if (retryCount < maxRetries) {
        clearTimeout(retryApplyAnnotations);
      }
    });
  }

  addOrEditRubyAnnotation() {
    const selection = window.getSelection();
    if (selection.rangeCount === 0) {
      this.showNotification('请先选中要添加上标的文本', 'warning');
      return;
    }

    const range = selection.getRangeAt(0);
    const selectedText = selection.toString().trim();
    
    if (!selectedText) {
      this.showNotification('请先选中要添加上标的文本', 'warning');
      return;
    }

    // 检查是否已经包含ruby标签
    const rubyElement = this.findRubyElement(range);
    
    if (rubyElement) {
      // 如果选中了ruby元素，则编辑
      this.editRubyAnnotation(rubyElement);
    } else {
      // 如果没有选中ruby元素，则添加新的
      this.addRubyAnnotation(range, selectedText);
    }
  }

  async addRubyAnnotation(range, selectedText) {
    // 弹出输入框让用户输入上标内容
    const annotation = prompt('请输入上标注释内容:', '');
    if (annotation === null) return; // 用户取消

    if (!annotation.trim()) {
      this.showNotification('上标内容不能为空', 'warning');
      return;
    }

    // 创建ruby标签
    const rubyElement = document.createElement('ruby');
    rubyElement.setAttribute('data-original-text', selectedText);
    
    // 添加默认样式类（无样式）
    const defaultStyle = 'none';
    rubyElement.classList.add(defaultStyle);
    
    // 添加原文文本
    rubyElement.appendChild(document.createTextNode(selectedText));
    
    // 创建rt元素
    const rtElement = document.createElement('rt');
    rtElement.textContent = annotation;
    rubyElement.appendChild(rtElement);
    
    // 应用内联样式确保上标正确显示
    this.updateElementInlineStyle(rubyElement, defaultStyle);

    logger.debug('RubyAnnotation', '创建的ruby元素:', rubyElement);
    logger.debug('RubyAnnotation', '创建的rt元素:', rtElement);
    
    if (this.isHidden) {
      rubyElement.classList.add('hidden');
    }

    // 替换选中的文本
    range.deleteContents();
    range.insertNode(rubyElement);

    // 清除选择
    window.getSelection().removeAllRanges();

    // 保存到存储
    try {
      await this.saveAnnotation(selectedText, annotation, rubyElement);
      this.showNotification('上标注释添加成功', 'success');
    } catch (error) {
      logger.error('RubyAnnotation', '保存注释失败:', error);
      this.showNotification('注释保存失败: ' + error.message, 'error');
    }
  }

  async editRubyAnnotation(rubyElement) {
    // 获取当前注释内容
    const rtElement = rubyElement.querySelector('rt');
    const currentAnnotation = rtElement ? rtElement.textContent : '';
    
    // 弹出输入框让用户修改注释内容
    const newAnnotation = prompt('请输入新的上标注释内容:', currentAnnotation);
    if (newAnnotation === null) return; // 用户取消

    if (!newAnnotation.trim()) {
      this.showNotification('上标内容不能为空', 'warning');
      return;
    }

    // 获取原始文本内容
    let originalText = '';
    for (let child of rubyElement.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        originalText += child.textContent;
      } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'RT') {
        originalText += child.textContent;
      }
    }
    originalText = originalText.replace(/\s+/g, ' ').trim();

    // 更新注释内容
    if (rtElement) {
      rtElement.textContent = newAnnotation;
    } else {
      // 如果没有rt元素，创建一个
      const rt = document.createElement('rt');
      rt.textContent = newAnnotation;
      rubyElement.appendChild(rt);
    }
    
    // 清除选择
    window.getSelection().removeAllRanges();
    
    // 更新存储
    await this.updateAnnotation(originalText, newAnnotation);
    
    this.showNotification('上标注释已修改', 'success');
  }

  toggleVisibility() {
    this.isHidden = !this.isHidden;

    const rubyElements = document.querySelectorAll('ruby[data-original-text]');
    rubyElements.forEach(element => {
      if (this.isHidden) {
        element.classList.add('hidden');
        // 完全移除内联样式属性，让CSS规则生效
        element.removeAttribute('style');
        // 强制设置ruby元素为inline，确保原文可见
        element.style.setProperty('display', 'inline', 'important');
        element.style.setProperty('visibility', 'visible', 'important');
      } else {
        element.classList.remove('hidden');
        // 恢复显示时，重新应用位置互换逻辑
        this.applyPositionSwap(element);
      }
    });

    this.showNotification(
      this.isHidden ? '上标已隐藏（原文仍可见）' : '上标已显示',
      'info'
    );
  }

  // 应用位置互换逻辑到单个元素
  applyPositionSwap(element) {
    const originalText = element.getAttribute('data-original-text');
    const rtElement = element.querySelector('rt');

    if (!originalText || !rtElement) return;

    const annotation = rtElement.textContent;
    // 获取当前的样式类
    const currentStyle = Array.from(element.classList).find(cls => cls.startsWith('highlight-')) || 'none';

    if (this.isPositionSwapped) {
      // 互换模式：重新构建HTML结构
      element.classList.add('position-swapped');
      element.innerHTML = '';

      // 创建rt元素（注释变成原文位置）
      const newRtElement = document.createElement('rt');
      newRtElement.textContent = annotation;
      newRtElement.classList.add('rt-as-original');
      element.appendChild(newRtElement);

      // 创建span元素（原文变成上标）
      const spanElement = document.createElement('span');
      spanElement.textContent = originalText;
      spanElement.className = 'original-as-rt';
      element.appendChild(spanElement);

    } else {
      // 正常模式：恢复原始结构
      element.classList.remove('position-swapped');
      element.innerHTML = '';

      // 添加原文文本
      element.appendChild(document.createTextNode(originalText));

      // 创建rt元素
      const newRtElement = document.createElement('rt');
      newRtElement.textContent = annotation;
      element.appendChild(newRtElement);

      // 确保data-original-text属性仍然存在
      element.setAttribute('data-original-text', originalText);

      // 重新应用样式类
      if (currentStyle !== 'none') {
        element.classList.add(currentStyle);
      }

      // 重新应用内联样式确保ruby元素正确显示
      this.updateElementInlineStyle(element, currentStyle);
    }
  }

  // 获取元素的字体样式
  getFontStyles(element) {
    const computedStyle = window.getComputedStyle(element);
    return {
      fontFamily: computedStyle.fontFamily,
      fontSize: computedStyle.fontSize,
      fontWeight: computedStyle.fontWeight,
      fontStyle: computedStyle.fontStyle,
      color: computedStyle.color,
      lineHeight: computedStyle.lineHeight,
      letterSpacing: computedStyle.letterSpacing,
      textDecoration: computedStyle.textDecoration,
      textTransform: computedStyle.textTransform
    };
  }

  // 应用字体样式到元素
  applyFontStyles(element, styles) {
    Object.keys(styles).forEach(property => {
      if (styles[property] && styles[property] !== 'normal' && styles[property] !== 'none') {
        element.style[property] = styles[property];
      }
    });
  }

  togglePosition() {
    logger.debug('RubyPosition', 'togglePosition 被调用，当前状态:', this.isPositionSwapped);
    this.isPositionSwapped = !this.isPositionSwapped;
    logger.debug('RubyPosition', 'togglePosition 新状态:', this.isPositionSwapped);
    
    // 找到所有ruby元素
    const rubyElements = document.querySelectorAll('ruby[data-original-text]');
    
    rubyElements.forEach(element => {
      this.applyPositionSwap(element);
    });

    this.showNotification(
      this.isPositionSwapped ? '位置已互换（原文变上标，注释变原文）' : '位置已恢复（原文正常，注释上标）',
      'info'
    );
  }

  findRubyElement(range) {
    let node = range.startContainer;
    
    // 如果选中的就是ruby元素
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'RUBY') {
      return node;
    }
    
    // 向上查找ruby父元素
    while (node && node !== document.body) {
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'RUBY') {
        return node;
      }
      node = node.parentNode;
    }
    
    return null;
  }

  // 从数据库加载注释并应用到页面
  async loadAnnotationsFromDatabase() {
    // 防止重复加载
    if (this.annotationsLoaded) {
      logger.debug('RubyManager', '注释已经加载过，跳过重复加载');
      return;
    }

    try {
      logger.info('RubyManager', '正在从本地存储加载注释...');
      await this.loadFromLocalStorage();
    } catch (error) {
      logger.error('RubyManager', '从本地存储加载注释失败:', error);
    }
  }

  // 强制重新加载注释（用于页面重新加载后）
  async forceReloadAnnotations() {
    logger.debug('RubyManager', '强制重新加载注释...');
    this.annotationsLoaded = false;
    await this.loadAnnotationsFromDatabase();
  }

  // 从本地存储加载注释
  async loadFromLocalStorage() {
    try {
      logger.debug('StorageManager', '开始从本地存储加载注释...');
      // 使用存储管理器检查并恢复数据
      const annotations = await storageManager.checkAndRestore();

      if (annotations.length > 0) {
        logger.info('StorageManager', `从本地存储加载 ${annotations.length} 条注释`);
        let appliedCount = 0;

        // 先存储所有注释到实例变量中，用于后续的文本匹配
        this.annotations = annotations;

        // 按单词长度从长到短排序，优先处理更长的单词
        const sortedAnnotations = [...annotations].sort((a, b) => {
          const textA = a.term_plain || a.term || a.text || '';
          const textB = b.term_plain || b.term || b.text || '';
          return textB.length - textA.length;
        });

        for (const annotation of sortedAnnotations) {
          // 兼容不同的数据结构
          const text = annotation.term_plain || annotation.term || annotation.text || '';
          const ruby = annotation.note || annotation.ruby || '';
          const style = annotation.style || 'none';

          if (!text || !ruby) {
            logger.warn('StorageManager', `跳过无效的注释数据:`, annotation);
            continue;
          }

          // 放宽文本存在性检查，让注释尝试应用
          const textExists = this.checkTextExistsInPage(text);
          logger.debug('TextMatch', `检查文本 "${text}" 在页面中的存在性: ${textExists ? '存在' : '不存在'}`);

          // 即使文本不存在，也尝试应用注释（可能页面还在加载中）
          logger.debug('RubyApply', `尝试应用本地存储注释: "${text}" -> "${ruby}" (样式: ${style})`);
          const success = await this.applyAnnotationToPage(text, ruby, style);
          if (success) {
            appliedCount++;
            logger.debug('RubyApply', `✅ 成功应用本地存储注释: "${text}" -> "${ruby}" (样式: ${style})`);
          } else {
            logger.debug('RubyApply', `❌ 未能应用本地存储注释: "${text}" -> "${ruby}" (样式: ${style})`);
          }
        }
        logger.info('StorageManager', `本地存储注释应用完成，成功应用 ${appliedCount}/${annotations.length} 条`);

        // 如果当前处于隐藏状态，需要应用隐藏样式到所有ruby元素
        if (this.isHidden) {
          logger.debug('RubyVisibility', '当前处于隐藏状态，应用隐藏样式到所有ruby元素');
          const rubyElements = document.querySelectorAll('ruby');
          rubyElements.forEach(element => {
            element.classList.add('hidden');
          });
          logger.debug('RubyVisibility', `✅ 已为 ${rubyElements.length} 个ruby元素应用隐藏样式`);
        }

        // 标记为已加载
        this.annotationsLoaded = true;
      } else {
        logger.info('StorageManager', '本地存储中没有注释');
        this.annotations = [];
        this.annotationsLoaded = true;
      }
    } catch (localError) {
      logger.error('StorageManager', '本地存储加载失败:', localError);
      this.annotations = [];
      this.annotationsLoaded = true;
    }
  }

  // 重新加载注释（用于页面内容变化后）
  async reloadAnnotations() {
    logger.debug('RubyManager', '重新加载注释...');
    this.annotationsLoaded = false;
    await this.loadAnnotationsFromDatabase();
  }

  // 重试应用存储的注释
  async retryApplyStoredAnnotations() {
    if (!this.annotations || this.annotations.length === 0) {
      logger.debug('RubyManager', '没有存储的注释需要重试应用');
      return;
    }

    logger.debug('RubyManager', `重试应用 ${this.annotations.length} 条存储的注释...`);
    let appliedCount = 0;

    for (const annotation of this.annotations) {
      const text = annotation.term_plain || annotation.term || annotation.text || '';
      const ruby = annotation.note || annotation.ruby || '';
      const style = annotation.style || 'none';

      if (!text || !ruby) {
        continue;
      }

      // 检查文本是否现在存在于页面中
      const textExists = this.checkTextExistsInPage(text);
      if (textExists) {
        logger.debug('RubyRetry', `重试应用注释: "${text}" -> "${ruby}" (样式: ${style})`);
        const success = await this.applyAnnotationToPage(text, ruby, style);
        if (success) {
          appliedCount++;
          logger.debug('RubyRetry', `✅ 重试成功应用注释: "${text}" -> "${ruby}" (样式: ${style})`);
        }
      }
    }

    logger.debug('RubyManager', `重试完成，成功应用 ${appliedCount} 条注释`);
  }

  // 检查文本是否存在于页面中
  checkTextExistsInPage(text) {
    try {
      // 简化文本匹配，移除多余的空白字符
      const cleanText = text.replace(/\s+/g, ' ').trim().toLowerCase();
      const pageText = document.body.textContent.replace(/\s+/g, ' ').trim().toLowerCase();

      logger.debug('TextCheck', `检查文本存在性: "${text}" -> "${cleanText}"`);
      logger.debug('TextCheck', `📄 页面文本长度: ${pageText.length}`);

      const exists = pageText.includes(cleanText);
      logger.debug('TextCheck', `✅ 文本存在性检查结果: ${exists ? '存在' : '不存在'}`);

      return exists;
    } catch (error) {
      logger.error('TextCheck', '检查文本存在性时出错:', error);
      // 如果检查失败，默认返回true，让注释尝试应用
      return true;
    }
  }

  // 更新Ruby注释样式
  async updateRubyStyle(text, newStyle) {
    try {
      logger.debug('StyleUpdate', `更新Ruby注释样式: "${text}" -> ${newStyle}`);

      // 查找页面中所有匹配的ruby元素
      const rubyElements = document.querySelectorAll('ruby');
      let updatedCount = 0;

      for (const ruby of rubyElements) {
        const rubyText = ruby.textContent.replace(/\s+/g, ' ').trim();
        if (rubyText.includes(text)) {
          // 移除所有现有的高亮样式类
          ruby.classList.remove(
            'highlight-yellow-bg',
            'highlight-green-text',
            'highlight-yellow-text',
            'highlight-red-text',
            'highlight-purple-underline',
            'highlight-blue-bg'
          );

          // 添加新的样式类
          if (newStyle && newStyle !== 'none') {
            ruby.classList.add(newStyle);
          }

          updatedCount++;
        }
      }

      logger.info('StyleUpdate', `✅ 已更新 ${updatedCount} 个Ruby注释的样式`);
    } catch (error) {
      logger.error('StyleUpdate', '更新Ruby注释样式失败:', error);
    }
  }

  // 更新高亮样式
  async updateHighlightStyle(text, newStyle) {
    try {
      logger.debug('HighlightStyle', `更新高亮样式: "${text}" -> ${newStyle}`);
      logger.debug('HighlightStyle', `搜索文本: "${text}"`);

      // 查找页面中所有可能的高亮元素
      const selectors = [
        '.temp-link-highlight',
        '.vocabulary-highlight',
        'mark.vocab-highlight',
        'ruby',
        'mark[class*="highlight-"]'
      ];

      const highlightElements = document.querySelectorAll(selectors.join(', '));
      let updatedCount = 0;

      logger.debug('HighlightStyle', `找到 ${highlightElements.length} 个高亮元素`);
      logger.debug('HighlightStyle', `使用的选择器: ${selectors.join(', ')}`);

      // 调试：列出所有找到的元素
      if (logger.shouldLog('debug', 'HighlightStyle')) {
        highlightElements.forEach((element, index) => {
          const elementText = element.textContent.trim();
          const dataTerm = element.dataset.term || element.dataset.termPlain || element.dataset.originalText;
          logger.debug('HighlightStyle', `元素 ${index + 1}: "${elementText}" (data: ${dataTerm}) [${element.tagName}]`);
        });
      }

      for (const element of highlightElements) {
        const elementText = element.textContent.trim();
        const dataTerm = element.dataset.term || element.dataset.termPlain || element.dataset.originalText;

        logger.debug('HighlightStyle', `检查元素: "${elementText}" (data-term: ${dataTerm})`);

        // 更宽松的匹配条件 - 检查文本内容和各种data属性
        const isMatch = elementText === text ||
                       dataTerm === text ||
                       elementText.toLowerCase() === text.toLowerCase() ||
                       (dataTerm && dataTerm.toLowerCase() === text.toLowerCase());

        if (isMatch) {

          logger.debug('HighlightStyle', `✅ 匹配到元素: "${elementText}"`);

          // 移除所有现有的高亮样式类
          element.classList.remove(
            'highlight-yellow-bg',
            'highlight-green-text',
            'highlight-yellow-text',
            'highlight-red-text',
            'highlight-purple-underline',
            'highlight-blue-bg'
          );

          // 添加新的样式类
          if (newStyle && newStyle !== 'none') {
            element.classList.add(newStyle);
            logger.debug('HighlightStyle', `✅ 添加样式类: ${newStyle}`);
          } else if (newStyle === 'none') {
            logger.debug('HighlightStyle', `✅ 移除所有样式类`);
          }

          // 更新内联样式（如果有的话）
          this.updateElementInlineStyle(element, newStyle);

          updatedCount++;
        }
      }

      logger.info('HighlightStyle', `✅ 已更新 ${updatedCount} 个高亮元素的样式`);

      // 如果没有找到任何元素，尝试重新加载注释
      if (updatedCount === 0) {
        logger.warn('HighlightStyle', '没有找到匹配的元素，尝试重新加载注释...');
        this.forceReloadAnnotations();
      }

    } catch (error) {
      logger.error('HighlightStyle', '更新高亮样式失败:', error);
    }
  }

  // 处理数据更新 - 实时更新网页上的注释
  async handleDataUpdate(updatedTerms) {
    try {
      logger.info('DataUpdate', '开始处理数据更新，更新词汇数量:', updatedTerms ? updatedTerms.length : 0);

      if (!updatedTerms || updatedTerms.length === 0) {
        logger.warn('DataUpdate', '没有更新的词汇数据，清除所有现有注释');
        this.clearAllRubyAnnotations();
        this.annotations = [];
        this.annotationsLoaded = false;
        return;
      }

      // 更新本地存储的注释数据
      this.annotations = updatedTerms;

      // 清除所有现有的ruby注释
      this.clearAllRubyAnnotations();

      // 按单词长度从长到短排序，优先处理更长的单词
      const sortedTerms = [...updatedTerms].sort((a, b) => {
        const textA = a.term_plain || a.term || a.text || '';
        const textB = b.term_plain || b.term || b.text || '';
        return textB.length - textA.length;
      });

      // 重新应用所有注释
      let appliedCount = 0;
      for (const annotation of sortedTerms) {
        const text = annotation.term_plain || annotation.term || annotation.text || '';
        const ruby = annotation.note || annotation.ruby || '';
        const style = annotation.style || 'none';

        if (!text || !ruby) {
          logger.warn('DataUpdate', `跳过无效的注释数据:`, annotation);
          continue;
        }

        logger.debug('DataUpdate', `重新应用注释: "${text}" -> "${ruby}" (样式: ${style})`);
        const success = await this.applyAnnotationToPage(text, ruby, style);
        if (success) {
          appliedCount++;
          logger.debug('DataUpdate', `✅ 成功重新应用注释: "${text}" -> "${ruby}"`);
        } else {
          logger.debug('DataUpdate', `❌ 未能重新应用注释: "${text}" -> "${ruby}"`);
        }
      }

      // 如果当前处于隐藏状态，需要应用隐藏样式到所有ruby元素
      if (this.isHidden) {
        logger.debug('DataUpdate', '当前处于隐藏状态，应用隐藏样式到所有ruby元素');
        const rubyElements = document.querySelectorAll('ruby');
        rubyElements.forEach(element => {
          element.classList.add('hidden');
        });
      }

      // 如果当前处于位置交换状态，需要重新应用位置交换
      if (this.isPositionSwapped) {
        logger.debug('DataUpdate', '当前处于位置交换状态，重新应用位置交换');
        this.togglePosition(); // 这会重新切换位置
        this.togglePosition(); // 再次切换回到交换状态
      }

      logger.info('DataUpdate', `✅ 数据更新完成，成功应用 ${appliedCount}/${updatedTerms.length} 条注释`);
      this.annotationsLoaded = true;

      // 显示更新通知
      this.showNotification(`已实时更新 ${appliedCount} 个上标注释`, 'success');

    } catch (error) {
      logger.error('DataUpdate', '处理数据更新失败:', error);
      this.showNotification('实时更新失败: ' + error.message, 'error');
    }
  }

  // 更新元素的内联样式（使用 StyleManager）
  updateElementInlineStyle(element, style) {
    // 使用 StyleManager 应用样式
    StyleManager.applyStyle(element, style);

    // 对于 ruby 元素的特殊处理
    if (element.tagName === 'RUBY') {
      // 如果元素有 hidden 类，让 CSS 处理显示逻辑
      if (element.classList.contains('hidden')) {
        return;
      }

      // 确保 ruby 元素的基础样式正确
      if (style !== 'none') {
        Object.assign(element.style, RUBY_BASE_STYLES);
      }
    }
  }

  // 在页面中应用注释（优化版 - 使用 TreeWalker）
  async applyAnnotationToPage(text, ruby, style = 'none') {
    try {
      // 检查是否已经存在相同的ruby注释
      const existingRuby = document.querySelector(`ruby[data-original-text="${CSS.escape(text)}"]`);
      if (existingRuby) {
        return true;
      }

      // 使用优化的 TreeWalker 方法
      const success = this.applyAnnotationOptimized(text, ruby, style);

      // 如果当前处于隐藏状态，应用隐藏样式
      if (success && this.isHidden) {
        requestAnimationFrame(() => {
          const rubyElements = document.querySelectorAll(`ruby[data-original-text="${CSS.escape(text)}"]`);
          rubyElements.forEach(element => element.classList.add('hidden'));
        });
      }

      return success;
    } catch (error) {
      console.error('[RubyManager] 应用注释时出错:', error);
      return false;
    }
  }

  // 优化的注释应用方法（使用 TreeWalker API）
  applyAnnotationOptimized(text, ruby, style = 'none') {
    const textLower = text.toLowerCase();

    // 使用 TreeWalker 快速遍历文本节点
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          // 跳过特殊元素 - 文本节点需要检查父元素
          const parentElement = node.parentElement;
          if (parentElement && parentElement.closest(SELECTORS.SKIP_ELEMENTS)) {
            return NodeFilter.FILTER_REJECT;
          }

          // 快速文本匹配
          const nodeTextLower = node.textContent.toLowerCase();
          if (!nodeTextLower.includes(textLower)) {
            return NodeFilter.FILTER_REJECT;
          }

          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    // 收集需要处理的节点
    const nodesToProcess = [];
    let node;
    while (node = walker.nextNode()) {
      nodesToProcess.push(node);
    }

    if (nodesToProcess.length === 0) {
      return false;
    }

    // 批量处理节点，减少重排重绘
    let processedCount = 0;
    requestAnimationFrame(() => {
      nodesToProcess.forEach(textNode => {
        if (this.replaceTextWithRuby(textNode, text, ruby, style)) {
          processedCount++;
        }
      });
    });

    return nodesToProcess.length > 0;
  }

  // 清除所有现有的ruby注释
  clearAllRubyAnnotations() {
    console.log('🧹 清除所有现有的ruby注释...');
    const rubyElements = document.querySelectorAll('ruby');
    let clearedCount = 0;
    
    rubyElements.forEach(ruby => {
      const parent = ruby.parentNode;
      if (parent) {
        // 只获取ruby标签内的主文本内容，不包括rt标签内的注释
        let textContent = '';
        
        // 遍历ruby元素的直接子节点，只获取文本节点和rt标签外的内容
        for (const child of ruby.childNodes) {
          if (child.nodeType === Node.TEXT_NODE) {
            textContent += child.textContent;
          } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'RT') {
            textContent += child.textContent;
          }
        }
        
        // 清理文本内容
        textContent = textContent.replace(/\s+/g, ' ').trim();
        
        // 创建文本节点替换ruby元素
        const textNode = document.createTextNode(textContent);
        parent.replaceChild(textNode, ruby);
        
        // 合并相邻的文本节点
        parent.normalize();
        clearedCount++;
      }
    });
    
    console.log(`✅ 清除了 ${clearedCount} 个ruby注释`);
  }

  // 安全地替换文本节点为ruby元素
  replaceTextWithRuby(textNode, text, ruby, style = 'none') {
    try {
      console.log(`开始替换文本节点: "${text}" -> "${ruby}" (样式: ${style})`);

      const parent = textNode.parentNode;
      if (!parent) {
        console.log('❌ 文本节点没有父节点');
        return false;
      }

      // 检查父节点是否已经是ruby元素，避免重复处理
      if (parent.tagName === 'RUBY' || parent.closest('ruby')) {
        console.log('⚠️ 文本节点已在ruby元素内，跳过处理');
        return false;
      }

      const textContent = textNode.textContent;
      console.log(`原始文本内容: "${textContent}"`);

      // 使用单词边界匹配，避免匹配到单词的一部分
      // 例如: "load" 不应该匹配到 "download" 中的 "load"
      const textLower = text.toLowerCase();
      const textContentLower = textContent.toLowerCase();

      // 找到所有匹配的位置（使用单词边界检查）
      const matches = [];
      let index = 0;

      while ((index = textContentLower.indexOf(textLower, index)) !== -1) {
        const matchEnd = index + text.length;

        // 检查是否是完整的单词匹配
        // 检查前面是否是单词边界（空格、标点或字符串开头）
        const charBefore = index > 0 ? textContent[index - 1] : ' ';
        const isStartBoundary = /[\s\W]|^/.test(charBefore);

        // 检查后面是否是单词边界（空格、标点或字符串结尾）
        const charAfter = matchEnd < textContent.length ? textContent[matchEnd] : ' ';
        const isEndBoundary = /[\s\W]|$/.test(charAfter);

        // 只有当前后都是单词边界时，才认为是有效匹配
        if (isStartBoundary && isEndBoundary) {
          matches.push({
            start: index,
            end: matchEnd,
            originalText: textContent.substring(index, matchEnd)
          });
        } else {
          console.log(`⚠️ 跳过非完整单词匹配: "${textContent.substring(index, matchEnd)}" 在 "${textContent}"`);
        }

        index += text.length;
      }

      console.log(`找到 ${matches.length} 个有效匹配项:`, matches);

      if (matches.length === 0) {
        console.log('❌ 文本不包含目标字符串或只有部分匹配');
        return false;
      }

      // 创建文档片段
      const fragment = document.createDocumentFragment();

      let lastIndex = 0;

      // 遍历所有匹配项
      matches.forEach((match, index) => {
        // 添加匹配前的文本
        if (match.start > lastIndex) {
          const beforeText = textContent.substring(lastIndex, match.start);
          if (beforeText) {
            fragment.appendChild(document.createTextNode(beforeText));
            console.log(`添加匹配前文本: "${beforeText}"`);
          }
        }

        // 创建ruby元素
        const rubyElement = document.createElement('ruby');
        rubyElement.setAttribute('data-original-text', match.originalText);
        rubyElement.classList.add(style); // 添加样式类
        rubyElement.appendChild(document.createTextNode(match.originalText));

        const rtElement = document.createElement('rt');
        rtElement.textContent = ruby;
        rubyElement.appendChild(rtElement);

        // 应用内联样式确保上标正确显示
        this.updateElementInlineStyle(rubyElement, style);

        console.log('applyAnnotationToPage创建的ruby元素:', rubyElement);
        console.log('applyAnnotationToPage创建的rt元素:', rtElement);

        // 如果当前处于隐藏状态，添加hidden类
        if (this.isHidden) {
          rubyElement.classList.add('hidden');
        }

        fragment.appendChild(rubyElement);
        console.log(`创建ruby元素 ${index + 1}: "${match.originalText}" -> "${ruby}" (样式: ${style})`);

        lastIndex = match.end;
      });

      // 添加最后一个匹配后的文本
      if (lastIndex < textContent.length) {
        const afterText = textContent.substring(lastIndex);
        if (afterText) {
          fragment.appendChild(document.createTextNode(afterText));
          console.log(`添加匹配后文本: "${afterText}"`);
        }
      }

      // 替换原文本节点
      parent.replaceChild(fragment, textNode);
      console.log('✅ 文本节点替换成功');
      return true;
    } catch (error) {
      console.error('❌ 替换文本节点失败:', error);
      return false;
    }
  }

  // 存储相关方法
  async saveAnnotation(text, ruby, selectedElement = null) {
    return this.handleStorageOperation('create', text, ruby);
  }

  async updateAnnotation(text, ruby) {
    return this.handleStorageOperation('update', text, ruby);
  }

  async deleteAnnotation(text) {
    return this.handleStorageOperation('delete', text);
  }

  // 统一的存储操作方法
  async handleStorageOperation(operation, text, ruby = null) {
    try {
      console.log(`开始执行本地存储操作: ${operation}`, { text, ruby });
      
      // 使用存储管理器加载数据
      const annotations = await storageManager.loadFromStorage();
      
      switch (operation) {
        case 'create':
          // 检查是否已存在相同文本的注释
          const existingIndex = annotations.findIndex(ann => ann.text === text);
          let annotation;
          
          if (existingIndex !== -1) {
            // 更新现有注释
            annotations[existingIndex].ruby = ruby;
            annotations[existingIndex].term = text;        // 更新 term 字段
            annotations[existingIndex].term_plain = text;  // 更新 term_plain 字段
            annotations[existingIndex].note = ruby;        // 更新 note 字段
            annotations[existingIndex].updated_at = new Date().toISOString();
            annotation = annotations[existingIndex];
            console.log('已更新本地存储中的注释:', annotation);
            // 更新操作保存到Chrome存储
            await storageManager.saveToStorage(annotations);
          } else {
            // 创建新注释
            annotation = {
              id: Date.now() + Math.random(),
              text: text,
              ruby: ruby,
              term: text,        // 添加 term 字段
              term_plain: text,  // 添加 term_plain 字段
              note: ruby,        // 添加 note 字段
              style: 'none', // 添加默认样式（无样式）
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            };
            annotations.push(annotation);
            console.log('已保存到本地存储:', annotation);
            // 创建操作保存到Chrome存储
            await storageManager.saveToStorage(annotations);
          }
          break;
          
        case 'update':
          const index = annotations.findIndex(ann => ann.text === text);
          if (index !== -1) {
            annotations[index].ruby = ruby;
            annotations[index].term = text;        // 更新 term 字段
            annotations[index].term_plain = text;  // 更新 term_plain 字段
            annotations[index].note = ruby;        // 更新 note 字段
            await storageManager.saveToStorage(annotations);
            console.log('已更新本地存储');
          }
          break;
          
        case 'delete':
          const filteredAnnotations = annotations.filter(ann => ann.text !== text);
          await storageManager.saveToStorage(filteredAnnotations);
          console.log('已从本地存储删除');
          break;
      }
    } catch (localError) {
      console.error('本地存储操作失败:', localError);
    }
  }

  showNotification(message, type = 'info') {
    // 创建通知元素
    const notification = document.createElement('div');
    notification.className = `ruby-notification ${type}`;
    notification.textContent = message;
    
    // 添加样式
    Object.assign(notification.style, {
      position: 'fixed',
      top: '20px',
      right: '20px',
      padding: '10px 15px',
      borderRadius: '4px',
      color: 'white',
      fontSize: '14px',
      zIndex: '10000',
      maxWidth: '300px',
      wordWrap: 'break-word',
      boxShadow: '0 2px 10px rgba(0,0,0,0.2)',
      transition: 'all 0.3s ease'
    });

    // 根据类型设置背景色
    const colors = {
      success: '#4CAF50',
      warning: '#FF9800',
      error: '#F44336',
      info: '#2196F3'
    };
    notification.style.backgroundColor = colors[type] || colors.info;

    document.body.appendChild(notification);

    // 3秒后自动移除
    setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transform = 'translateX(100%)';
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 300);
    }, 3000);
  }
}

// 初始化Ruby注释管理器
const rubyManager = new RubyAnnotationManager();

function createTooltip() {
    if (vocabTooltip) return;
    
    vocabTooltip = document.createElement('div');
    vocabTooltip.id = 'vocab-tooltip';
    vocabTooltip.className = 'vocab-tooltip';
    
    // 设置最高层级，确保不被其他插件遮挡
    Object.assign(vocabTooltip.style, {
        position: 'fixed',
        zIndex: '2147483647', // 最大z-index值
        backgroundColor: 'white',
        border: '1px solid #ccc',
        borderRadius: '8px',
        padding: '12px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
        maxWidth: '300px',
        minWidth: '200px',
        fontSize: '14px',
        lineHeight: '1.4',
        fontFamily: 'Arial, sans-serif',
        display: 'none',
        pointerEvents: 'auto'
    });
    
    document.body.appendChild(vocabTooltip);
}

function enableTooltipEditing(noteContainer, originalNote) {
    const currentTermPlain = activeMark.dataset.termPlain;
    if (!currentTermPlain) return;

    vocabTooltip.classList.add('is-editing');
    const initialHeight = Math.max(noteContainer.clientHeight, 100);
    const initialWidth = noteContainer.clientWidth;
    noteContainer.innerHTML = '';

    const textarea = document.createElement('textarea');
    textarea.className = 'tooltip-editor';
    textarea.value = originalNote;
    noteContainer.appendChild(textarea);

    textarea.style.minHeight = `${initialHeight}px`;
    textarea.style.width = `${initialWidth}px`;
    textarea.style.height = `${initialHeight}px`;
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);

    const hint = document.createElement('div');
    hint.className = 'tooltip-editor-hint';
    hint.textContent = 'Enter to Save, Shift+Enter for Newline';
    noteContainer.appendChild(hint);

    const saveChanges = async (andClose = false) => {
        if (!document.body.contains(textarea)) return;

        const newNote = textarea.value;
        document.removeEventListener('mousedown', handleClickOutside);
        resizeObserver.disconnect();

        // 使用统一的存储管理器更新注释
        try {
            const annotations = await storageManager.loadFromStorage();
            const termIndex = annotations.findIndex(t => t.term_plain === currentTermPlain);
            if (termIndex > -1) {
                annotations[termIndex].note = newNote;
                annotations[termIndex].updated_at = new Date().toISOString();
                await storageManager.saveToStorage(annotations);
                activeMark.dataset.note = newNote;
                if (andClose) {
                    hideTooltip();
                } else {
                    vocabTooltip.classList.remove('is-editing');
                    showTooltip({ target: activeMark });
                }
            } else {
                if (andClose) hideTooltip();
            }
        } catch (error) {
            console.error('更新注释失败:', error);
            if (andClose) hideTooltip();
        }
    };

    const cancelEditing = () => {
        document.removeEventListener('mousedown', handleClickOutside);
        resizeObserver.disconnect();
        vocabTooltip.classList.remove('is-editing');
        showTooltip({ target: activeMark });
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            e.stopPropagation();
            saveChanges(false);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            cancelEditing();
        }
    };

    let isResizing = false;
    const resizeObserver = new ResizeObserver(() => {
        isResizing = true;
        setTimeout(() => isResizing = false, 100);
    });
    resizeObserver.observe(textarea);

    const handleClickOutside = (e) => {
        if (isResizing) return;
        if (!vocabTooltip.contains(e.target)) {
            // 点击悬浮窗外时自动保存并关闭
            saveChanges(true);
            // 确保立即关闭 UI，防止异步存储导致延迟
            document.removeEventListener('mousedown', handleClickOutside);
            resizeObserver.disconnect();
            vocabTooltip.classList.remove('is-editing');
            hideTooltip();
        }
    };

    textarea.addEventListener('keydown', handleKeyDown);
    setTimeout(() => { document.addEventListener('mousedown', handleClickOutside); }, 0);
}

function unhighlight(node) { const parent = node.parentNode; if (!parent) return; const text = document.createTextNode(node.textContent); parent.insertBefore(text, node); parent.removeChild(node); parent.normalize(); }
function getPlainText(text) { return (text || '').replace(/\s+/g, ' ').trim(); }
function highlightWords(terms) {
    if (!terms || terms.length === 0) return;
    
    // 清除现有的高亮
    document.querySelectorAll('.temp-link-highlight').forEach(el => {
        unhighlight(el);
    });
    
    // 应用新的高亮
    highlightWordsInElement(document.body, terms);
}
function showTooltip(event) { 
    if (!vocabTooltip) createTooltip();
    
    const target = event.target || event;
    const rect = target.getBoundingClientRect();
    const note = target.dataset.note;
    
    if (!note) return;
    
    vocabTooltip.innerHTML = `
        <style>
            .tooltip-content {
                position: relative;
            }
            .tooltip-note {
                margin-bottom: 8px;
                word-wrap: break-word;
                white-space: pre-wrap;
            }
            .tooltip-actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
            }
            .tooltip-actions button {
                background: none;
                border: 1px solid #ddd;
                border-radius: 4px;
                padding: 4px 8px;
                cursor: pointer;
                font-size: 12px;
                transition: all 0.2s;
            }
            .tooltip-actions button:hover {
                background: #f5f5f5;
                border-color: #999;
            }
            .edit-btn:hover {
                background: #e3f2fd;
                border-color: #2196f3;
            }
            .close-btn:hover {
                background: #ffebee;
                border-color: #f44336;
            }
        </style>
        <div class="tooltip-content">
            <div class="tooltip-note">${note}</div>
            <div class="tooltip-actions">
                <button class="edit-btn" title="编辑注释">✏️</button>
                <button class="close-btn" title="关闭">✕</button>
            </div>
        </div>
    `;
    
    // 设置位置，确保在视窗内
    const tooltipRect = vocabTooltip.getBoundingClientRect();
    let left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
    let top = rect.bottom + 10;
    
    // 防止超出右边界
    if (left + tooltipRect.width > window.innerWidth) {
        left = window.innerWidth - tooltipRect.width - 10;
    }
    
    // 防止超出左边界
    if (left < 10) {
        left = 10;
    }
    
    // 如果下方空间不够，显示在上方
    if (top + tooltipRect.height > window.innerHeight) {
        top = rect.top - tooltipRect.height - 10;
    }
    
    vocabTooltip.style.left = `${left}px`;
    vocabTooltip.style.top = `${top}px`;
    vocabTooltip.style.display = 'block';
    
    // 添加事件监听器
    const editBtn = vocabTooltip.querySelector('.edit-btn');
    const closeBtn = vocabTooltip.querySelector('.close-btn');
    
    editBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        enableTooltipEditing(vocabTooltip.querySelector('.tooltip-note'), note);
    });
    
    closeBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        hideTooltip();
    });
    
    activeMark = target;
}
function hideTooltip() { 
    if (vocabTooltip) {
        vocabTooltip.style.display = 'none';
        vocabTooltip.innerHTML = '';
    }
    activeMark = null;
}
function highlightWordsInElement(element, terms) {
    if (!element || !terms || terms.length === 0) return;

    const walker = document.createTreeWalker(
        element,
        NodeFilter.SHOW_TEXT,
        {
            acceptNode: (node) => {
                // 跳过已处理的元素 - 文本节点需要检查父元素
                const parentElement = node.parentElement;
                if (parentElement && parentElement.closest('#vocab-tooltip, #vocab-word-picker-modal, .temp-link-highlight')) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        }
    );
    
    const textNodes = [];
    let node;
    while (node = walker.nextNode()) {
        textNodes.push(node);
    }
    
    textNodes.forEach(textNode => {
        terms.forEach(term => {
            const text = term.term_plain || term.term || term.text || '';
            const note = term.note || term.ruby || '';
            
            if (!text || !note) return;
            
            const regex = new RegExp(`\\b${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
            const parent = textNode.parentNode;
            
            if (regex.test(textNode.textContent)) {
                const highlightedHTML = textNode.textContent.replace(regex, (match) => {
                     return `<span class="temp-link-highlight" data-term="${text}" data-term-plain="${text}" data-note="${note}" style="background-color: #28a745; color: white; cursor: pointer; padding: 0.05em 0.8em; border-radius: 3px; display: inline-block; line-height: 1.2;">${match}</span>`;
                });
                
                const wrapper = document.createElement('div');
                wrapper.innerHTML = highlightedHTML;
                
                while (wrapper.firstChild) {
                    parent.insertBefore(wrapper.firstChild, textNode);
                }
                parent.removeChild(textNode);
            }
        });
    });
    
    // 添加点击事件监听器
    element.querySelectorAll('.temp-link-highlight').forEach(highlight => {
        highlight.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            showTooltip({ target: highlight });
        });
    });
}
async function saveSentenceToTerm(anchorWord, sentence) {
  const urlWithFragment = `${location.href.split('#')[0]}#:~:text=${encodeURIComponent(sentence)}`;
  const sentenceAsNote = `"${sentence}" [Link](${urlWithFragment})`;
  const plainAnchorWord = getPlainText(anchorWord);
  
  try {
    const allTerms = await storageManager.loadFromStorage();
    let existingIndex = allTerms.findIndex(t => (t.term_plain || t.term).toLowerCase() === plainAnchorWord.toLowerCase());
    
    if (existingIndex > -1) {
      const itemToUpdate = allTerms.splice(existingIndex, 1)[0];
      const oldNote = itemToUpdate.note || '';
      itemToUpdate.note = oldNote + `\n\n---\n\n` + sentenceAsNote;
      itemToUpdate.timestamp = Date.now();
      allTerms.unshift(itemToUpdate);
    } else {
      const newItem = {
        term: plainAnchorWord,
        term_plain: plainAnchorWord,
        note: sentenceAsNote,
        active: true,
        style: 'none',
        timestamp: Date.now()
      };
      allTerms.unshift(newItem);
    }
    
    await storageManager.saveToStorage(allTerms);
    showToast(`Saved to: "${plainAnchorWord}"`);
    console.log('句子已保存到词汇:', plainAnchorWord);
  } catch (error) {
    console.error('保存句子到词汇失败:', error);
  }
}
function escapeRegex(string) { return string.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'); }
function debounce(func, delay) { return function (...args) { clearTimeout(highlightTimeout); highlightTimeout = setTimeout(() => { func.apply(this, args); }, delay); }; }
// 删除重复的消息监听器 - 已在VocabularyHighlighter类中处理
function handleOpenWordPicker() { 
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    
    if (!selectedText) {
        console.log('没有选中文本');
        showToast('请先选中文本');
        return;
    }
    
    // 创建悬浮窗选择关联文本
    createWordPickerModal(selectedText);
}

// 保存注释到存储
async function saveAnnotation(text, annotation) {
    try {
        // 使用存储管理器保存数据
        const annotations = await storageManager.loadFromStorage();
        
        // 检查是否已存在相同文本的注释
        const existingIndex = annotations.findIndex(ann => ann.text === text);
        
        if (existingIndex !== -1) {
            // 更新现有注释
            annotations[existingIndex].ruby = annotation;
            annotations[existingIndex].term = text;
            annotations[existingIndex].term_plain = text;
            annotations[existingIndex].note = annotation;
            annotations[existingIndex].updated_at = new Date().toISOString();
            console.log('已更新注释:', annotations[existingIndex]);
        } else {
            // 创建新注释
            const newAnnotation = {
                id: Date.now() + Math.random(),
                text: text,
                ruby: annotation,
                term: text,
                term_plain: text,
                note: annotation,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            };
            annotations.push(newAnnotation);
            console.log('已保存新注释:', newAnnotation);
        }
        
        // 保存到存储
        await storageManager.saveToStorage(annotations);
        console.log('注释已保存到Chrome存储');
        
    } catch (error) {
        console.error('保存注释失败:', error);
    }
}
function createWordPickerModal(sentence) {
    // 移除已存在的模态框
    const existingModal = document.getElementById('vocab-word-picker-modal');
    if (existingModal) {
        existingModal.remove();
    }
    
    // 创建模态框
    const modal = document.createElement('div');
    modal.id = 'vocab-word-picker-modal';
    
    // 将句子分割成单词、符号和空格
    const words = sentence.split(/(\s+|[^\w\s])/);
    
    // 创建单词按钮
    const wordButtons = words.map(word => {
        const isWord = /\w/.test(word); // 检查是否包含字母数字
        const isSpace = /^\s+$/.test(word); // 检查是否为空格
        const isSymbol = /^[^\w\s]+$/.test(word); // 检查是否为符号
        
        if (isSpace) {
            return word; // 直接返回空格，不包装在span中
        } else if (isSymbol) {
            return `<span class="word-span-button symbol" data-word="${word}">${word}</span>`;
        }
        return `<span class="word-span-button ${isWord ? 'selectable' : ''}" data-word="${word}">${word}</span>`;
    }).join('');
    
    modal.innerHTML = `
        <style>
            #vocab-word-picker-modal {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: transparent;
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 2147483647;
            }
            .word-picker-container {
                background: white;
                padding: 30px;
                border-radius: 12px;
                max-width: 600px;
                max-height: 80vh;
                overflow-y: auto;
                box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
            }
            .picker-title {
                margin: 0 0 20px 0;
                font-size: 18px;
                color: #333;
            }
            .sentence-container {
                line-height: 2;
                font-size: 16px;
                padding: 15px;
                background: #f5f5f5;
                border-radius: 8px;
            }
            .word-span-button {
                display: inline-block;
                padding: 2px 4px;
                margin: 2px;
                border-radius: 4px;
                transition: all 0.2s;
                border: none;
            }
            .word-span-button.selectable {
                cursor: pointer;
                background: transparent;
                border: none;
            }
            .word-span-button.selectable:hover {
                background: rgba(0, 123, 255, 0.1);
                border: none;
            }
            .word-span-button.selected {
                background: #28a745 !important;
                color: white !important;
                border: none !important;
            }
            .word-span-button.symbol {
                padding: 2px;
                margin: 0 2px;
                background: transparent;
                border: none;
            }
            .confirm-btn {
                padding: 8px 16px;
                background: rgba(40, 167, 69, 0.3);
                color: #666;
                border: 1px solid rgba(40, 167, 69, 0.5);
                border-radius: 4px;
                cursor: pointer;
                transition: all 0.3s;
            }
            .confirm-btn.has-selection {
                background: #28a745;
                color: white;
                border-color: #28a745;
            }
            .annotation-input-container {
                margin: 20px 0;
            }
            .annotation-input {
                width: 100%;
                padding: 10px 12px;
                border: 1px solid #ddd;
                border-radius: 6px;
                font-size: 14px;
                transition: border-color 0.2s;
                box-sizing: border-box;
            }
            .annotation-input:focus {
                outline: none;
                border-color: #28a745;
                box-shadow: 0 0 0 2px rgba(40, 167, 69, 0.1);
            }
            .annotation-input::placeholder {
                color: #999;
            }
        </style>
        <div class="word-picker-container">
            <h3 class="picker-title">选择要添加注释的词汇</h3>
            <div class="sentence-container">
                ${wordButtons}
            </div>
            <div class="annotation-input-container">
                <input type="text" id="annotation-input" class="annotation-input" placeholder="请输入注释内容..." />
            </div>
            <div style="margin-top: 20px; text-align: right;">
                <button id="word-picker-cancel" style="margin-right: 10px; padding: 8px 16px; border: 1px solid #ccc; background: white; border-radius: 4px; cursor: pointer;">取消</button>
                <button id="word-picker-confirm" class="confirm-btn">确认选择</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // 添加事件监听器
    let selectedWords = [];
    
    // 单词选择
    modal.addEventListener('click', (e) => {
        if (e.target.classList.contains('word-span-button') && e.target.classList.contains('selectable')) {
            e.target.classList.toggle('selected');
            const word = e.target.dataset.word;
            if (e.target.classList.contains('selected')) {
                selectedWords.push(word);
            } else {
                selectedWords = selectedWords.filter(w => w !== word);
            }
            
            // 更新确认按钮样式
            const confirmBtn = modal.querySelector('#word-picker-confirm');
            if (selectedWords.length > 0) {
                confirmBtn.classList.add('has-selection');
                // 自动聚焦到输入框
                const annotationInput = modal.querySelector('#annotation-input');
                annotationInput.focus();
            } else {
                confirmBtn.classList.remove('has-selection');
            }
        }
    });
    
    // 添加回车键确认功能
    const annotationInput = modal.querySelector('#annotation-input');
    annotationInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            modal.querySelector('#word-picker-confirm').click();
        }
    });
    
    // 取消按钮
    modal.querySelector('#word-picker-cancel').addEventListener('click', () => {
        modal.remove();
    });
    
    // 确认按钮
    modal.querySelector('#word-picker-confirm').addEventListener('click', () => {
        if (selectedWords.length === 0) {
            showToast('请选择至少一个词汇');
    return;
        }
        
        const selectedText = selectedWords.join(' ');
        const annotationInput = modal.querySelector('#annotation-input');
        const annotation = annotationInput.value.trim();
        
        if (!annotation) {
            showToast('注释内容不能为空');
            annotationInput.focus();
            return;
        }
        
        // 创建ruby标签并添加到页面
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const rubyElement = document.createElement('ruby');
            rubyElement.innerHTML = `${selectedText}<rt>${annotation}</rt>`;
            
            // 添加默认样式类并应用内联样式（无样式）
            const defaultStyle = 'none';
            rubyElement.classList.add(defaultStyle);
            rubyElement.setAttribute('data-original-text', selectedText);
            
            // 应用内联样式确保上标正确显示
            if (window.vocabHighlighter && window.vocabHighlighter.updateElementInlineStyle) {
                window.vocabHighlighter.updateElementInlineStyle(rubyElement, defaultStyle);
            }
            
            // 替换选中的文本
            range.deleteContents();
            range.insertNode(rubyElement);
            
            // 清除选择
            window.getSelection().removeAllRanges();
            
            // 保存到存储
            saveAnnotation(selectedText, annotation);
            showToast('注释已添加');
        }
        
        modal.remove();
    });
    
    // 点击背景关闭
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    // ESC键关闭
    const handleKeydown = (e) => {
        if (e.key === 'Escape') {
            modal.remove();
            document.removeEventListener('keydown', handleKeydown);
        }
    };
    document.addEventListener('keydown', handleKeydown);
}
function showToast(message) { const existingToast = document.getElementById('vocab-toast-notification'); if (existingToast) { existingToast.remove(); } const toast = document.createElement('div'); toast.id = 'vocab-toast-notification'; toast.textContent = message; document.body.appendChild(toast); setTimeout(() => { toast.classList.add('vocab-toast-fade-out'); toast.addEventListener('transitionend', () => toast.remove()); }, 2500); }
// 启用词汇高亮相关的观察器和工具提示
const debouncedHighlight = debounce(() => { 
    chrome.storage.local.get({ ruby_annotations: [] }, (data) => { 
        highlightWords(data.ruby_annotations); 
    }); 
}, 500);

const observer = new MutationObserver(() => { debouncedHighlight(); });

// 初始化
createTooltip();
debouncedHighlight();
observer.observe(document.body, { childList: true, subtree: true });

// 复制时只保留纯文本，避免粘贴到外部编辑器时文字丢失
document.addEventListener('copy', (e) => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    e.clipboardData.setData('text/plain', sel.toString());
    e.preventDefault();
});
