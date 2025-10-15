// 样式配置常量 - 统一管理所有高亮样式
// 避免在多个文件中硬编码样式

/**
 * 高亮样式配置
 * 每个样式包含：
 * - id: 样式唯一标识
 * - name: 显示名称
 * - styles: CSS 样式对象
 * - preview: 预览类名（用于显示在 UI 中）
 */
const HIGHLIGHT_STYLES = {
  none: {
    id: 'none',
    name: '无样式',
    styles: {},
    preview: 'none'
  },
  'highlight-yellow-bg': {
    id: 'highlight-yellow-bg',
    name: '黄色背景',
    styles: {
      backgroundColor: 'rgba(255, 229, 102, 0.8)',
      color: '#333'
    },
    preview: 'highlight-yellow-bg'
  },
  'highlight-green-text': {
    id: 'highlight-green-text',
    name: '绿色文字',
    styles: {
      backgroundColor: 'transparent',
      color: '#4caf50',
      fontWeight: 'bold'
    },
    preview: 'highlight-green-text'
  },
  'highlight-yellow-text': {
    id: 'highlight-yellow-text',
    name: '黄色文字',
    styles: {
      backgroundColor: 'transparent',
      color: '#ff9800',
      fontWeight: 'bold'
    },
    preview: 'highlight-yellow-text'
  },
  'highlight-red-text': {
    id: 'highlight-red-text',
    name: '红色文字',
    styles: {
      backgroundColor: 'transparent',
      color: '#f44336',
      fontWeight: 'bold'
    },
    preview: 'highlight-red-text'
  },
  'highlight-purple-underline': {
    id: 'highlight-purple-underline',
    name: '紫色下划线',
    styles: {
      backgroundColor: 'transparent',
      color: '#9c27b0',
      textDecoration: 'underline'
    },
    preview: 'highlight-purple-underline'
  },
  'highlight-blue-bg': {
    id: 'highlight-blue-bg',
    name: '蓝色背景',
    styles: {
      backgroundColor: 'rgba(33, 150, 243, 0.8)',
      color: 'white'
    },
    preview: 'highlight-blue-bg'
  }
};

/**
 * Ruby 元素的基础样式（适用于所有样式）
 */
const RUBY_BASE_STYLES = {
  display: 'inline-block',
  position: 'relative',
  verticalAlign: 'baseline',
  lineHeight: '1'
};

/**
 * 可清除的样式属性列表
 * 用于在切换样式前清除旧样式
 */
const CLEARABLE_STYLE_PROPS = [
  'backgroundColor',
  'color',
  'textDecoration',
  'fontWeight',
  'position',
  'padding',
  'borderRadius',
  'display',
  'verticalAlign',
  'lineHeight'
];

/**
 * 样式管理器类
 */
class StyleManager {
  /**
   * 应用样式到元素
   * @param {HTMLElement} element - 目标元素
   * @param {string} styleId - 样式ID
   */
  static applyStyle(element, styleId = 'none') {
    if (!element) return;

    const styleConfig = HIGHLIGHT_STYLES[styleId] || HIGHLIGHT_STYLES.none;

    // 先清除现有样式
    this.clearStyles(element);

    // 移除所有样式类
    element.classList.remove(...Object.keys(HIGHLIGHT_STYLES));

    // 添加新样式类
    if (styleId !== 'none') {
      element.classList.add(styleId);
    }

    // 应用内联样式
    if (element.tagName === 'RUBY') {
      // 对于 ruby 元素，应用基础样式
      if (!element.classList.contains('hidden')) {
        Object.assign(element.style, RUBY_BASE_STYLES);
      }
    }

    // 应用配置的样式
    Object.assign(element.style, styleConfig.styles);
  }

  /**
   * 清除元素的所有样式
   * @param {HTMLElement} element - 目标元素
   */
  static clearStyles(element) {
    if (!element) return;

    CLEARABLE_STYLE_PROPS.forEach(prop => {
      element.style[prop] = '';
    });
  }

  /**
   * 获取样式列表（用于 UI 显示）
   * @returns {Array} 样式列表
   */
  static getStyleList() {
    return Object.values(HIGHLIGHT_STYLES);
  }

  /**
   * 获取样式配置
   * @param {string} styleId - 样式ID
   * @returns {Object} 样式配置对象
   */
  static getStyleConfig(styleId) {
    return HIGHLIGHT_STYLES[styleId] || HIGHLIGHT_STYLES.none;
  }

  /**
   * 验证样式ID是否有效
   * @param {string} styleId - 样式ID
   * @returns {boolean} 是否有效
   */
  static isValidStyle(styleId) {
    return styleId in HIGHLIGHT_STYLES;
  }

  /**
   * 获取默认样式ID
   * @returns {string} 默认样式ID
   */
  static getDefaultStyle() {
    return 'none';
  }
}

/**
 * 通知类型配置
 */
const NOTIFICATION_TYPES = {
  success: {
    backgroundColor: '#4CAF50',
    color: 'white'
  },
  warning: {
    backgroundColor: '#FF9800',
    color: 'white'
  },
  error: {
    backgroundColor: '#F44336',
    color: 'white'
  },
  info: {
    backgroundColor: '#2196F3',
    color: 'white'
  }
};

/**
 * 应用配置常量
 */
const APP_CONFIG = {
  // 性能相关
  DEBOUNCE_DELAY: 300,              // 防抖延迟（毫秒）
  CACHE_DURATION: 5000,              // 缓存有效期（毫秒）
  RETRY_MAX_COUNT: 3,                // 最大重试次数
  RETRY_INTERVAL: 2000,              // 重试间隔（毫秒）

  // MutationObserver 配置
  OBSERVER_DEBOUNCE: 500,            // Observer 防抖延迟

  // UI 相关
  TOOLTIP_DELAY: 300,                // Tooltip 显示延迟
  NOTIFICATION_DURATION: 3000,       // 通知显示时长

  // 备份相关
  BACKUP_INTERVAL: 60000,            // 备份间隔（1分钟）

  // Z-index 层级
  Z_INDEX: {
    TOOLTIP: 2147483647,
    MODAL: 2147483647,
    NOTIFICATION: 2147483647
  }
};

/**
 * 事件类型常量
 */
const MESSAGE_ACTIONS = {
  ADD_OR_EDIT_RUBY: 'addOrEditRubyAnnotation',
  TOGGLE_VISIBILITY: 'toggleRubyVisibility',
  TOGGLE_POSITION: 'toggleRubyPosition',
  GET_RUBY_STATE: 'getRubyState',
  RELOAD_ANNOTATIONS: 'reloadRubyAnnotations',
  FORCE_RELOAD: 'forceReloadAnnotations',
  OPEN_WORD_PICKER: 'open-word-picker',
  UPDATE_RUBY_STYLE: 'updateRubyStyle',
  UPDATE_HIGHLIGHT_STYLE: 'updateHighlightStyle',
  DATA_UPDATED: 'dataUpdated',
  LOAD_JSON_DATA: 'loadJsonData',
  SAVE_JSON_DATA: 'saveJsonData',
  SYNC_TO_LOCAL: 'syncToLocalFile'
};

/**
 * 选择器常量
 */
const SELECTORS = {
  // 需要跳过的元素
  SKIP_ELEMENTS: 'ruby, script, style, #vocab-tooltip, #vocab-word-picker-modal, .temp-link-highlight, input, textarea, [contenteditable="true"]',

  // 高亮元素选择器
  HIGHLIGHT_ELEMENTS: '.temp-link-highlight, .vocabulary-highlight, mark.vocab-highlight, ruby, mark[class*="highlight-"]',

  // Ruby 元素
  RUBY_ELEMENTS: 'ruby[data-original-text]'
};

// 导出到全局作用域（用于浏览器扩展）
if (typeof window !== 'undefined') {
  window.HIGHLIGHT_STYLES = HIGHLIGHT_STYLES;
  window.StyleManager = StyleManager;
  window.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
  window.APP_CONFIG = APP_CONFIG;
  window.MESSAGE_ACTIONS = MESSAGE_ACTIONS;
  window.SELECTORS = SELECTORS;
  window.RUBY_BASE_STYLES = RUBY_BASE_STYLES;
}

// 支持模块导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    HIGHLIGHT_STYLES,
    StyleManager,
    NOTIFICATION_TYPES,
    APP_CONFIG,
    MESSAGE_ACTIONS,
    SELECTORS,
    RUBY_BASE_STYLES
  };
}
