## Vocabulary Highlighter V35.0

一个功能强大的 Chrome 浏览器扩展，用于在网页中高亮显示词汇并添加Ruby注释（上标注释）。支持实时编辑、多种高亮样式、智能排序筛选、批量导入导出等功能。

### 核心功能

#### 1. Ruby注释（上标注释）
- **快捷键添加注释**：
  - `Opt+Q` (macOS) 或 `Alt+Q`：选中文本后添加/编辑Ruby注释
  - 无选中文本时：切换注释显示/隐藏
- **注释显示控制**：
  - 切换显示/隐藏：`Opt+Q`（无选中文本时）
  - 位置互换：`Opt+W`（原文变上标，注释变原文）
- **智能文本匹配**：
  - 支持单词边界匹配，避免短单词误匹配长单词
  - 按单词长度优先处理，长单词优先于短单词
  - 例如：给"download"和"load"分别添加注释不会冲突

#### 2. 多种高亮样式
- **7种预设样式**：
  - 无样式
  - 黄色背景
  - 绿色文字（加粗）
  - 黄色文字（加粗）
  - 红色文字（加粗）
  - 紫色下划线
  - 蓝色背景
- **实时预览**：选择颜色后立即应用，无需退出编辑模式
- **全局应用**：样式在网页和管理页面中保持一致

#### 3. 智能词汇管理
- **字母分类**：
  - A-Z字母按钮快速筛选
  - 每个字母显示对应单词数量
  - 支持取消筛选显示全部
- **灵活排序**：
  - 时间降序（最新在前）
  - 时间升序（最早在前）
  - 字母升序（A-Z排序）
  - 一键切换，记住用户偏好
- **数量统计**：
  - 标题显示总单词数
  - 每个字母显示对应数量
  - 选中状态高亮显示（蓝色加粗）

#### 4. 便捷的编辑体验
- **点击编辑**：点击Ruby或Annotation单元格进入编辑模式
- **颜色选择器**：
  - 仅在编辑模式下显示
  - 实时预览效果
  - 点击外部自动保存
- **自动保存**：点击单元格外部自动保存更改

#### 5. 批量导入导出
- **多格式导出**：
  - Export .txt：纯文本格式 (term,note)
  - Export .csv：CSV格式 (term,note)
  - Export .md：Markdown格式 (term,note)
  - Copy Text：复制到剪贴板
- **快速导入**：
  - 支持 CSV 格式：`term,note`
  - 自动识别已存在的词汇并更新

#### 6. 实时同步与更新
- **自动同步**：
  - 使用 `chrome.storage.local` 保存数据
  - 多标签页之间实时同步
  - 页面自动检测内容变化并更新注释
- **智能重试**：
  - 页面加载后自动重试应用注释
  - 处理动态加载的内容
  - MutationObserver 监听页面变化

#### 7. 暗黑模式
- 弹窗和选项页完全支持暗黑模式
- 一键切换，状态持久保存
- 所有颜色和样式深色模式适配

### 安装

#### 方式一：从源码安装（推荐给开发者）
1. 下载本项目：
   ```bash
   git clone https://github.com/[your-username]/Vocabulary-Highlighter-v35.0.git
   # 或直接下载ZIP文件并解压
   ```
2. 打开 Chrome 浏览器，访问 `chrome://extensions/`
3. 开启右上角的"开发者模式"
4. 点击"加载已解压的扩展程序"
5. 选择项目文件夹
6. 扩展安装完成！

#### 方式二：Chrome Web Store（即将推出）
🚀 我们正在准备上架 Chrome Web Store，届时可一键安装并自动更新

#### 兼容性
- ✅ Chrome 88+
- ✅ Microsoft Edge 88+
- ✅ 其他基于 Chromium 的浏览器

### 使用指南

#### 添加词汇与Ruby注释
- **弹窗添加**：
  - 点击扩展图标打开弹窗，输入"词/短语"与"笔记（支持 Markdown）"
  - 列表中点击编辑按钮可快速切换高亮样式
  - 点击齿轮图标进入完整管理页面
- **快捷键添加Ruby注释**：
  - 在网页中选中文本，按 `Opt+Q`（macOS）或 `Alt+Q` 添加/编辑Ruby注释
  - 无选中文本时按 `Opt+Q` 切换注释显示/隐藏
  - 按 `Opt+W` 进行位置互换（原文与注释位置交换）

#### 网页中查看与编辑
- 将鼠标移到高亮词上查看 Markdown 渲染后的笔记
- 点击悬浮窗进入就地编辑：Enter 保存，Shift+Enter 换行
- 点击外部自动保存并关闭，Esc 取消

#### 选项页全面管理
- **智能筛选与排序**：
  - A-Z字母按钮筛选，点击字母再次点击显示全部
  - 排序按钮支持：时间降序/升序、字母升序
  - 实时显示每个字母和总单词数量统计
- **便捷编辑**：
  - 点击Ruby或Annotation单元格进入编辑模式
  - Ruby编辑模式下显示7种颜色选择器，实时预览效果
  - 点击外部自动保存更改
- **批量导入**：
  - 支持CSV格式：`term,note`
  - 将数据粘贴到导入框，点击"Import Data"
- **多格式导出**：
  - Export .txt：纯文本格式 (term,note)
  - Export .csv：CSV格式 (term,note)
  - Export .md：Markdown格式 (term,note)
  - Copy Text：复制到剪贴板

### 快捷键
- `ruby-annotation`: `Opt+Q`（macOS）或 `Alt+Q`（Windows/Linux）：
  - 选中文本时：添加/编辑Ruby注释
  - 无选中文本时：切换注释显示/隐藏
- `ruby-swap`: `Opt+W`（macOS）或 `Alt+W`（Windows/Linux）：原文与注释位置互换

### 权限说明
- `storage`: 存储词库与设置（含暗黑模式）。
- `activeTab` / `scripting`: 在当前页面注入/运行高亮与 UI 逻辑。
- `downloads`: 导出 `.md` 文件。

### 隐私与数据
- 词库与设置仅保存在浏览器 `chrome.storage.sync` 中，用于本地与登录账户设备间同步。
- 不上传到第三方服务器。导出文件仅在本地生成与下载。

### 兼容性
- Manifest V3，适用于 Chrome 内核浏览器（Chrome / Edge 等）。
- 高亮逻辑对动态图文页面友好，采用 MutationObserver + 去抖刷新。

### 技术栈与关键文件
- **技术栈**：Chrome MV3、原生 JavaScript、`marked`（Markdown 渲染）、Text Fragments、Ruby HTML 注释
- **核心文件**：
  - `content.js`：高亮逻辑、Ruby注释系统、悬浮窗、就地编辑、单句选词器、存储交互
  - `background.js`：快捷键处理与消息转发
  - `popup.html/js/css`：弹窗界面，Ruby注释快速管理
  - `options.html/js`：完整选项页，包含筛选、排序、编辑、导出功能
  - `style.css`：选项页样式，包含暗黑模式和Ruby注释高亮样式
  - `content-style.css`：网页内容样式
  - `manifest.json`：扩展配置文件
  - `images/`：图标资源
  - `lemmatizer-bundle.js`：词形处理模块（当前为空占位）

### 新增功能亮点
- **智能词汇匹配**：按单词长度优先处理，避免短词与长词冲突
- **A-Z字母筛选**：快速筛选特定首字母的词汇，实时显示数量统计
- **多维度排序**：支持时间升降序、字母顺序，记住用户偏好
- **实时颜色预览**：编辑模式下立即显示颜色效果，无需退出编辑
- **多格式导出**：统一 term,note 格式支持 .txt/.csv/.md/剪贴板
- **Ruby注释系统**：完整的上标注释功能，支持快捷键和位置互换

### 已知限制
- 词边界匹配对英文与 CJK 分开处理，极端混排或复杂书写系统可能需要手动调整样式
- 某些站点的自定义复制/选择策略可能影响选词器或纯文本复制策略

### 版本历史
- **V35.0** (当前版本) - 完整的Ruby注释系统，智能数据同步，多格式导出
- **V34.0** - Ruby注释基础功能，快捷键支持
- **V33.2** - 传统高亮功能

### 🤝 贡献指南

我们欢迎所有形式的贡献！

#### 报告问题
- 在 [Issues](https://github.com/[your-username]/Vocabulary-Highlighter-v35.0/issues) 页面报告 Bug
- 请详细描述复现步骤和预期行为
- 附上浏览器版本和操作系统信息

#### 功能建议
- 在 Issues 中标记为 `enhancement`
- 详细描述功能需求和使用场景

#### 代码贡献
1. Fork 本项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

#### 开发指南
```bash
# 克隆项目
git clone https://github.com/[your-username]/Vocabulary-Highlighter-v35.0.git
cd Vocabulary-Highlighter-v35.0

# 在Chrome中加载扩展进行开发
# 1. 打开 chrome://extensions/
# 2. 开启开发者模式
# 3. 点击"加载已解压的扩展程序"
# 4. 选择项目文件夹
```

### 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情

### ⭐ 如果觉得有用，请给个Star！

[![Star this repository](https://img.shields.io/github/stars/[your-username]/Vocabulary-Highlighter-v35.0?style=social)](https://github.com/[your-username]/Vocabulary-Highlighter-v35.0/stargazers)

---

## 📞 支持与反馈

- 🐛 **发现问题？** [创建 Issue](https://github.com/[your-username]/Vocabulary-Highlighter-v35.0/issues)
- 💡 **有好想法？** [功能建议](https://github.com/[your-username]/Vocabulary-Highlighter-v35.0/issues)
- 📧 **其他问题？** 联系 [your-email@example.com]

**开发者：** [Your Name]
**项目链接：** https://github.com/[your-username]/Vocabulary-Highlighter-v35.0


