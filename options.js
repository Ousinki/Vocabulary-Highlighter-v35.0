// 使用共享的存储管理器（在 shared-storage-manager.js 中定义）
const storageManager = window.storageManager;

document.addEventListener('DOMContentLoaded', function () {
    const tableBody = document.querySelector('#vocab-table tbody');
    const importDataTextarea = document.getElementById('import-data');
    const importButton = document.getElementById('import-button');
    const importStatus = document.getElementById('import-status');
    const exportTxtButton = document.getElementById('export-txt-button');
    const exportCsvButton = document.getElementById('export-csv-button');
    const exportMdButton = document.getElementById('export-md-button');
    const exportJsonButton = document.getElementById('export-json-button');
    const importJsonButton = document.getElementById('import-json-button');
    const importJsonInput = document.getElementById('import-json-input');
    const copyTextButton = document.getElementById('copy-text-button');
    const sortToggleButton = document.getElementById('sort-toggle');
    const tabButtons = document.querySelectorAll('.tab-btn');
    const totalCountElement = document.getElementById('total-count');

    // 状态变量
    let currentTab = 'all';
    let sortMode = 'time-desc'; // time-desc, time-asc, alpha-asc
    let allTermsData = [];

    // 为每个Tab按钮添加数量显示元素（在按钮外部）
    tabButtons.forEach(btn => {
        const wrapper = document.createElement('div');
        wrapper.className = 'tab-btn-wrapper';

        // 将按钮包裹在wrapper中
        const parent = btn.parentNode;
        parent.insertBefore(wrapper, btn);
        wrapper.appendChild(btn);

        // 创建数量显示元素
        const countSpan = document.createElement('span');
        countSpan.className = 'count-badge';
        countSpan.textContent = '0';
        countSpan.dataset.letter = btn.dataset.tab;
        wrapper.appendChild(countSpan);
    });
    
    // 添加自动更新功能
    let isAutoUpdating = false;
    let updateIndicator = null;
    
    // 创建更新指示器
    function createUpdateIndicator() {
        if (updateIndicator) return updateIndicator;
        
        updateIndicator = document.createElement('div');
        updateIndicator.id = 'update-indicator';
        updateIndicator.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #4CAF50;
            color: white;
            padding: 10px 15px;
            border-radius: 5px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            z-index: 1000;
            font-size: 14px;
            display: none;
            transition: opacity 0.3s ease;
        `;
        updateIndicator.textContent = '🔄 正在更新...';
        document.body.appendChild(updateIndicator);
        return updateIndicator;
    }
    
    // 显示更新指示器
    function showUpdateIndicator() {
        const indicator = createUpdateIndicator();
        indicator.style.display = 'block';
        indicator.style.opacity = '1';
    }
    
    // 隐藏更新指示器
    function hideUpdateIndicator() {
        if (updateIndicator) {
            updateIndicator.style.opacity = '0';
            setTimeout(() => {
                updateIndicator.style.display = 'none';
            }, 300);
        }
    }
    
    // 监听存储变化
    function setupStorageListener() {
        // 设置存储监听器

        // 监听来自其他标签页的存储变化
        chrome.storage.onChanged.addListener((changes, namespace) => {
            // Storage change detected

            if (namespace === 'local') {
                // 检查词汇数据变化
                if (changes.vocabularyData) {
                    // 词汇数据发生变化，自动更新列表
                    autoUpdateVocabulary();
                }

                // 检查更新触发器
                if (changes.data_update_trigger) {
                    const trigger = changes.data_update_trigger.newValue;
                    if (trigger && trigger.timestamp) {
                        // 收到更新触发器，自动更新列表
                        autoUpdateVocabulary();
                    }
                }
            }
        });

        // 监听来自其他扩展页面的消息
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            // Message received

            if (message.action === 'dataUpdated' || message.action === 'reloadRubyAnnotations') {
                // 收到数据更新消息，自动更新词汇列表
                autoUpdateVocabulary();
            }

            // 发送回应（可选）
            if (sendResponse) {
                sendResponse({ received: true, timestamp: Date.now() });
            }
        });

        // 存储监听器设置完成
    }
    
    // 自动更新词汇列表
    async function autoUpdateVocabulary() {
        if (isAutoUpdating) return;
        
        isAutoUpdating = true;
        showUpdateIndicator();
        
        try {
            await loadVocabulary();
            // 词汇列表自动更新完成
        } catch (error) {
            console.error('❌ 自动更新失败:', error);
        } finally {
            isAutoUpdating = false;
            setTimeout(hideUpdateIndicator, 1000);
        }
    }
    const darkModeToggle = document.getElementById('dark-mode-toggle');
    const refreshButton = document.getElementById('refresh-button');

    // 初始化黑夜模式
    function initDarkMode() {
        chrome.storage.sync.get({ darkMode: false }, (data) => {
            if (data.darkMode) {
                document.body.classList.add('dark-mode');
            } else {
                document.body.classList.remove('dark-mode');
            }
        });
    }

    // 切换黑夜模式
    function toggleDarkMode() {
        chrome.storage.sync.get({ darkMode: false }, (data) => {
            const newDarkMode = !data.darkMode;
            chrome.storage.sync.set({ darkMode: newDarkMode }, () => {
                if (newDarkMode) {
                    document.body.classList.add('dark-mode');
                } else {
                    document.body.classList.remove('dark-mode');
                }
            });
        });
    }

    // 添加黑夜模式切换事件监听
    darkModeToggle.addEventListener('click', toggleDarkMode);

    // 初始化黑夜模式状态
    initDarkMode();

    async function updateTerm(term_plain, updates, callback) {
        try {
            const allTerms = await storageManager.loadFromStorage();
            const index = allTerms.findIndex(t => (t.term_plain || t.term) === term_plain);
            if (index !== -1) {
                Object.assign(allTerms[index], updates);
                await storageManager.saveToStorage(allTerms, true);
                if (callback) callback();
                // 通知所有标签页数据已更新
                chrome.tabs.query({}, (tabs) => {
                  tabs.forEach(tab => {
                    chrome.tabs.sendMessage(tab.id, { action: "dataUpdated", terms: allTerms }).catch(() => {
                      // 忽略无法发送消息的标签页（如chrome://页面）
                    });
                  });
                });
            }
        } catch (error) {
            console.error('更新词汇失败:', error);
        }
    }

    async function loadVocabulary() {
        try {
            // 开始加载词汇

            // 详细检查存储状态
            // 检查各存储位置的数据
            const localResult = await chrome.storage.local.get(['vocabularyData', 'vocabulary_data']);
            const syncResult = await chrome.storage.sync.get(['vocabularyData', 'vocabulary_data']);
            // Local storage keys
            // Local vocabularyData length
            // Sync storage keys
            // Sync vocabularyData length

            // 清除缓存后重新加载
            storageManager.clearCache();

            const data = await storageManager.checkAndRestore();
            // options.js 加载的数据
            // options.js 数据长度

            if (data.length > 0) {
                // 最新的5条数据
            }

            // 保存原始数据
            allTermsData = data;

            // 使用新的渲染逻辑
            renderTable();
        } catch (error) {
            console.error('加载词汇失败:', error);
            tableBody.innerHTML = '<tr><td colspan="3">加载词汇失败</td></tr>';
        }
    }

    importButton.addEventListener('click', async () => {
        const rawData = importDataTextarea.value.trim();
        if (!rawData) return;
        const lines = rawData.split('\n').filter(line => line.trim() !== '');
        if (lines.length === 0) {
            alert("Error: No valid data found.");
            return;
        }
        const newItems = lines.map(line => {
            const parts = line.split(',');
            if (parts.length >= 2) {
                const ruby = parts[0].trim();
                const annotation = parts.slice(1).join(',').trim();
                if (ruby) {
                    return {
                        ruby,
                        annotation
                    };
                }
            }
            return null;
        }).filter(Boolean);

        try {
            const existingTerms = await storageManager.loadFromStorage();
            let addedCount = 0, updatedCount = 0;
            newItems.forEach(newItem => {
                const term_plain = newItem.ruby;
                const existingIndex = existingTerms.findIndex(t => (t.term_plain || t.term) === term_plain);
                if (existingIndex > -1) {
                    existingTerms[existingIndex] = { 
                        ...existingTerms[existingIndex], 
                        term: newItem.ruby,
                        term_plain: term_plain,
                        note: newItem.annotation
                    };
                    updatedCount++;
                } else {
                    existingTerms.unshift({
                        term: newItem.ruby,
                        term_plain: term_plain,
                        note: newItem.annotation,
                        active: true,
                        style: 'none'
                    });
                    addedCount++;
                }
            });
            await storageManager.saveToStorage(existingTerms, true);
            importStatus.textContent = `Success! Added: ${addedCount}, Updated: ${updatedCount}.`;
            importStatus.style.color = 'green';
            loadVocabulary(); // 重新加载词汇列表
            updateSyncStatus(); // 更新同步状态
            
            // 通知所有标签页数据已更新
            chrome.tabs.query({}, (tabs) => {
              tabs.forEach(tab => {
                chrome.tabs.sendMessage(tab.id, { action: "dataUpdated", terms: existingTerms }).catch(() => {
                  // 忽略无法发送消息的标签页（如chrome://页面）
                });
              });
            });
        } catch (error) {
            console.error('导入失败:', error);
            importStatus.textContent = 'Import failed.';
            importStatus.style.color = 'red';
        }
    });

    // Export .txt 按钮
    exportTxtButton.addEventListener('click', async () => {
        try {
            const data = await storageManager.loadFromStorage();
            if (data.length === 0) {
                alert("No words to export.");
                return;
            }
            const exportData = data.map(item => `${item.term || ''},${item.note || ''}`).join('\n');
            const blob = new Blob([exportData], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            chrome.downloads.download({
                url: url,
                filename: 'vocabulary.txt'
            });
        } catch (error) {
            console.error('导出TXT失败:', error);
            alert('导出失败，请重试。');
        }
    });

    // Export .csv 按钮
    exportCsvButton.addEventListener('click', async () => {
        try {
            const data = await storageManager.loadFromStorage();
            if (data.length === 0) {
                alert("No words to export.");
                return;
            }
            const exportData = data.map(item => `${item.term || ''},${item.note || ''}`).join('\n');
            const blob = new Blob([exportData], { type: 'text/csv;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            chrome.downloads.download({
                url: url,
                filename: 'vocabulary.csv'
            });
        } catch (error) {
            console.error('导出CSV失败:', error);
            alert('导出失败，请重试。');
        }
    });

    // Export .md 按钮
    exportMdButton.addEventListener('click', async () => {
        try {
            const data = await storageManager.loadFromStorage();
            if (data.length === 0) {
                alert("No words to export.");
                return;
            }
            const exportData = data.map(item => `${item.term || ''},${item.note || ''}`).join('\n');
            const blob = new Blob([exportData], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            chrome.downloads.download({
                url: url,
                filename: 'vocabulary.md'
            });
        } catch (error) {
            console.error('导出MD失败:', error);
            alert('导出失败，请重试。');
        }
    });

    // Export .json 按钮
    exportJsonButton.addEventListener('click', async () => {
        try {
            const data = await storageManager.loadFromStorage();
            if (data.length === 0) {
                alert("No words to export.");
                return;
            }

            // 创建简化的数据格式，去除重复字段
            const simplifiedData = data.map(item => ({
                term: item.term || item.term_plain || item.text,
                note: item.note || item.ruby,
                style: item.style || 'none',
                created: item.created_at,
                updated: item.updated_at
            }));

            // 创建包含版本信息的备份数据
            const backupData = {
                version: "35.0",
                timestamp: new Date().toISOString(),
                count: simplifiedData.length,
                data: simplifiedData
            };

            const jsonString = JSON.stringify(backupData, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);

            const currentDate = new Date().toISOString().split('T')[0];
            chrome.downloads.download({
                url: url,
                filename: `vocabulary-backup-${currentDate}.json`
            });

            console.log(`已导出 ${simplifiedData.length} 条词汇数据为简化JSON格式`);
        } catch (error) {
            console.error('导出JSON失败:', error);
            alert('导出失败，请重试。');
        }
    });

    // Import .json 按钮
    importJsonButton.addEventListener('click', () => {
        importJsonInput.click();
    });

    // 处理JSON文件导入
    importJsonInput.addEventListener('change', async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const text = await file.text();
            const jsonData = JSON.parse(text);

            // 验证数据格式
            let vocabularyData;
            if (jsonData.data && Array.isArray(jsonData.data)) {
                // 新格式：包含版本信息的备份文件
                vocabularyData = jsonData.data;
                // 导入备份文件
            } else if (Array.isArray(jsonData)) {
                // 旧格式：直接的数组数据
                vocabularyData = jsonData;
                // 导入JSON数组
            } else {
                throw new Error('无效的JSON格式');
            }

            // 处理简化格式的数据，转换为完整格式
            vocabularyData = vocabularyData.map(item => {
                // 如果是简化格式（只有 term, note, style, created, updated）
                if (item.term && item.note && !item.term_plain && !item.ruby && !item.text) {
                    return {
                        term: item.term,
                        term_plain: item.term,
                        note: item.note,
                        ruby: item.note,
                        text: item.term,
                        style: item.style || 'none',
                        created_at: item.created,
                        updated_at: item.updated,
                        id: Date.now() + Math.random()
                    };
                }
                // 如果是完整格式，直接返回
                return item;
            });

            if (vocabularyData.length === 0) {
                alert('JSON文件中没有找到词汇数据。');
                return;
            }

            // 询问用户是否要替换现有数据
            const currentData = await storageManager.loadFromStorage();
            let confirmMessage = `找到 ${vocabularyData.length} 条词汇数据`;

            if (jsonData.timestamp) {
                confirmMessage += `\n备份时间: ${new Date(jsonData.timestamp).toLocaleString('zh-CN')}`;
            }

            if (currentData.length > 0) {
                confirmMessage += `\n\n当前已有 ${currentData.length} 条词汇，是否替换？`;
            } else {
                confirmMessage += '\n\n确认导入这些数据？';
            }

            if (confirm(confirmMessage)) {
                const success = await storageManager.saveToStorage(vocabularyData);

                if (success) {
                    await loadVocabulary();
                    alert(`导入成功！\n已导入 ${vocabularyData.length} 条词汇数据`);
                    // JSON导入成功
                } else {
                    alert('导入失败：保存数据时出错');
                }
            }

        } catch (error) {
            console.error('JSON导入失败:', error);
            alert(`导入失败: ${error.message}\n请确保选择的是有效的JSON文件`);
        } finally {
            // 清除文件选择
            importJsonInput.value = '';
        }
    });

    // Copy Text 按钮事件监听器
    copyTextButton.addEventListener('click', async () => {
        try {
            const data = await storageManager.loadFromStorage();
            if (data.length === 0) {
                alert("No words to copy.");
                return;
            }

            // 格式化数据为 "term,note" 格式
            const textData = data.map(item => {
                const term = item.term || '';
                const note = item.note || '';
                return `${term},${note}`;
            }).join('\n');

            // 使用 Clipboard API 复制到剪贴板
            await navigator.clipboard.writeText(textData);

            // 显示成功消息
            const originalText = copyTextButton.textContent;
            copyTextButton.textContent = '✓ Copied!';
            copyTextButton.style.backgroundColor = '#4CAF50';
            copyTextButton.style.color = 'white';

            // 2秒后恢复按钮原状
            setTimeout(() => {
                copyTextButton.textContent = originalText;
                copyTextButton.style.backgroundColor = '';
                copyTextButton.style.color = '';
            }, 2000);

            // 已复制词汇到剪贴板
        } catch (error) {
            console.error('复制失败:', error);
            alert('复制失败，请重试。');
        }
    });

    chrome.storage.onChanged.addListener(function (changes, namespace) {
        if (changes.ruby_annotations || changes.vocabularyData) {
            loadVocabulary();
        }
        if (changes.darkMode) {
            initDarkMode();
        }
    });

    // 更新所有计数显示
    function updateCounts() {
        const totalCount = allTermsData.length;

        // 计算每个字母的数量
        const letterCounts = {};
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(letter => {
            letterCounts[letter] = 0;
        });

        allTermsData.forEach(item => {
            const firstLetter = (item.term || '').charAt(0).toUpperCase();
            if (letterCounts[firstLetter] !== undefined) {
                letterCounts[firstLetter]++;
            }
        });

        // 更新每个字母按钮的数量
        tabButtons.forEach(btn => {
            const letter = btn.dataset.tab;
            const wrapper = btn.parentNode;
            const countBadge = wrapper.querySelector('.count-badge');

            if (countBadge && letterCounts[letter] !== undefined) {
                countBadge.textContent = letterCounts[letter];

                // 更新样式：如果是当前选中的Tab，加粗蓝色
                if (btn.classList.contains('active')) {
                    countBadge.classList.add('active');
                } else {
                    countBadge.classList.remove('active');
                }
            }
        });

        // 更新总数量
        totalCountElement.textContent = totalCount;

        // 更新总数量样式：如果没有选中任何字母，加粗蓝色
        if (currentTab === 'all') {
            totalCountElement.classList.add('active');
        } else {
            totalCountElement.classList.remove('active');
        }
    }

    // 排序和筛选函数
    function sortAndFilterTerms(terms) {
        // 1. 筛选Tab
        let filtered = terms;
        if (currentTab !== 'all') {
            filtered = terms.filter(item => {
                const firstLetter = (item.term || '').charAt(0).toUpperCase();
                return firstLetter === currentTab;
            });
        }

        // 2. 排序
        let sorted = [...filtered];
        if (sortMode === 'time-desc') {
            // 时间降序（最新的在前）
            sorted.sort((a, b) => {
                // 获取时间值，优先使用 updated_at，然后是 created_at，最后是 timestamp
                const getTimeValue = (item) => {
                    if (item.updated_at) {
                        return new Date(item.updated_at).getTime();
                    }
                    if (item.created_at) {
                        return new Date(item.created_at).getTime();
                    }
                    if (item.timestamp) {
                        // timestamp 可能是数字或字符串
                        const ts = typeof item.timestamp === 'number' 
                            ? item.timestamp 
                            : parseInt(item.timestamp, 10);
                        return isNaN(ts) ? 0 : ts;
                    }
                    // 如果没有时间信息，返回 0（排到最后）
                    return 0;
                };
                
                const timeA = getTimeValue(a);
                const timeB = getTimeValue(b);
                
                // 降序排序（大的在前）
                return timeB - timeA;
            });
        } else if (sortMode === 'time-asc') {
            // 时间升序（最旧的在前）
            sorted.sort((a, b) => {
                // 获取时间值，优先使用 updated_at，然后是 created_at，最后是 timestamp
                const getTimeValue = (item) => {
                    if (item.updated_at) {
                        return new Date(item.updated_at).getTime();
                    }
                    if (item.created_at) {
                        return new Date(item.created_at).getTime();
                    }
                    if (item.timestamp) {
                        // timestamp 可能是数字或字符串
                        const ts = typeof item.timestamp === 'number' 
                            ? item.timestamp 
                            : parseInt(item.timestamp, 10);
                        return isNaN(ts) ? 0 : ts;
                    }
                    // 如果没有时间信息，返回 0（排到最后）
                    return 0;
                };
                
                const timeA = getTimeValue(a);
                const timeB = getTimeValue(b);
                
                // 升序排序（小的在前）
                return timeA - timeB;
            });
        } else if (sortMode === 'alpha-asc') {
            // 字母升序
            sorted.sort((a, b) => {
                const termA = (a.term || a.term_plain || '').toLowerCase();
                const termB = (b.term || b.term_plain || '').toLowerCase();
                return termA.localeCompare(termB);
            });
        }

        return sorted;
    }

    // 更新排序按钮显示
    function updateSortButton() {
        const sortIcons = {
            'time-desc': '▼ Time ↓',
            'time-asc': '▲ Time ↑',
            'alpha-asc': '▲ A-Z'
        };
        sortToggleButton.textContent = sortIcons[sortMode] || '▼';

        // 保存到存储
        chrome.storage.sync.set({ sortMode: sortMode });
    }

    // 排序按钮事件
    sortToggleButton.addEventListener('click', () => {
        // 循环切换排序模式
        if (sortMode === 'time-desc') {
            sortMode = 'time-asc';
        } else if (sortMode === 'time-asc') {
            sortMode = 'alpha-asc';
        } else {
            sortMode = 'time-desc';
        }
        updateSortButton();
        renderTable();
    });

    // Tab切换事件
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const clickedTab = btn.dataset.tab;

            // 如果点击的是当前激活的按钮，则取消选中（显示全部）
            if (btn.classList.contains('active')) {
                // 取消选中
                btn.classList.remove('active');
                currentTab = 'all';
            } else {
                // 取消所有其他按钮的激活状态
                tabButtons.forEach(b => b.classList.remove('active'));
                // 激活当前按钮
                btn.classList.add('active');
                currentTab = clickedTab;
            }

            // 保存到存储
            chrome.storage.sync.set({ currentTab: currentTab });

            // 重新渲染表格
            renderTable();
        });
    });

    // 为总数字添加点击事件，点击可切换到显示所有单词
    totalCountElement.addEventListener('click', () => {
        // 取消所有tab按钮的激活状态
        tabButtons.forEach(b => b.classList.remove('active'));
        // 设置为显示全部
        currentTab = 'all';
        
        // 保存到存储
        chrome.storage.sync.set({ currentTab: currentTab });
        
        // 重新渲染表格
        renderTable();
        
        // 添加视觉反馈
        totalCountElement.style.transform = 'scale(1.1)';
        totalCountElement.style.transition = 'transform 0.2s ease';
        setTimeout(() => {
            totalCountElement.style.transform = 'scale(1)';
        }, 200);
    });

    // 渲染表格函数
    function renderTable() {
        const filteredTerms = sortAndFilterTerms(allTermsData);
        displayTerms(filteredTerms);
        updateCounts(); // 更新计数显示
    }

    // 显示词汇的函数（从原loadVocabulary中提取）
    function displayTerms(terms) {
        tableBody.innerHTML = '';

        terms.forEach((item) => {
            const ruby = item.term || '';
            const annotation = item.note || '';
            const term_plain = item.term_plain || item.term || '';
            const currentStyle = item.style || 'none';

            const row = document.createElement('tr');

            const rubyCell = document.createElement('td');
            const rubyView = document.createElement('span');
            rubyView.textContent = ruby;
            rubyView.className = 'ruby-view';
            // 应用保存的样式到ruby显示元素
            if (currentStyle && currentStyle !== 'none') {
                rubyView.classList.add(currentStyle);
            }
            const rubyEdit = document.createElement('input');
            rubyEdit.type = 'text';
            rubyEdit.value = ruby;
            rubyEdit.className = 'ruby-edit-input';

            // 创建颜色选择器（只在编辑时显示）
            const styleSelector = document.createElement('div');
            styleSelector.className = 'style-selector-inline';
            styleSelector.innerHTML = `
                <div class="style-options-inline">
                    <div class="style-circle none ${currentStyle === 'none' ? 'active' : ''}" data-style="none" title="无样式"></div>
                    <div class="style-circle highlight-yellow-bg ${currentStyle === 'highlight-yellow-bg' ? 'active' : ''}" data-style="highlight-yellow-bg" title="黄色背景"></div>
                    <div class="style-circle highlight-green-text ${currentStyle === 'highlight-green-text' ? 'active' : ''}" data-style="highlight-green-text" title="绿色文字"></div>
                    <div class="style-circle highlight-yellow-text ${currentStyle === 'highlight-yellow-text' ? 'active' : ''}" data-style="highlight-yellow-text" title="黄色文字"></div>
                    <div class="style-circle highlight-red-text ${currentStyle === 'highlight-red-text' ? 'active' : ''}" data-style="highlight-red-text" title="红色文字"></div>
                    <div class="style-circle highlight-purple-underline ${currentStyle === 'highlight-purple-underline' ? 'active' : ''}" data-style="highlight-purple-underline" title="紫色下划线"></div>
                    <div class="style-circle highlight-blue-bg ${currentStyle === 'highlight-blue-bg' ? 'active' : ''}" data-style="highlight-blue-bg" title="蓝色背景"></div>
                </div>
            `;

            rubyCell.appendChild(rubyView);
            rubyCell.appendChild(rubyEdit);
            rubyCell.appendChild(styleSelector);

            const annotationCell = document.createElement('td');
            const annotationView = document.createElement('div');
            annotationView.className = 'annotation-content';
            annotationView.textContent = annotation;
            const annotationEdit = document.createElement('textarea');
            annotationEdit.className = 'annotation-edit-area';
            annotationEdit.value = annotation;
            annotationCell.appendChild(annotationView);
            annotationCell.appendChild(annotationEdit);

            const actionsCell = document.createElement('td');
            const deleteButton = document.createElement('button');
            deleteButton.textContent = 'Delete';
            deleteButton.className = 'delete-btn';
            actionsCell.appendChild(deleteButton);

            let activeEditingElement = null;
            let selectedStyle = currentStyle;

            const saveChanges = () => {
                if (!activeEditingElement) return;
                const newRuby = rubyEdit.value.trim();
                const newAnnotation = annotationEdit.value.trim();
                if (!newRuby) {
                    alert("Ruby cannot be empty.");
                    rubyEdit.value = ruby;
                    return;
                }
                updateTerm(term_plain, { term: newRuby, note: newAnnotation, style: selectedStyle }, () => {
                    loadVocabulary();
                });
                activeEditingElement = null;
            };

            const switchToEditMode = (elementToFocus) => {
                if (activeEditingElement) { activeEditingElement.blur(); }
                rubyView.style.display = 'none';
                rubyEdit.style.display = 'block';
                styleSelector.classList.add('active');
                annotationView.style.display = 'none';
                annotationEdit.style.display = 'block';
                activeEditingElement = elementToFocus;
                elementToFocus.focus();
            };

            const exitEditMode = () => {
                rubyView.style.display = 'block';
                rubyEdit.style.display = 'none';
                styleSelector.classList.remove('active');
                annotationView.style.display = 'block';
                annotationEdit.style.display = 'none';
            };

            // 颜色选择器事件 - 使用事件委托，避免多个事件监听器
            styleSelector.addEventListener('mousedown', (e) => {
                const circle = e.target.closest('.style-circle');
                if (!circle) return;

                // 阻止默认行为防止输入框失去焦点
                e.preventDefault();
                e.stopPropagation();

                // 只在需要时更新active状态
                const currentActive = styleSelector.querySelector('.style-circle.active');
                if (currentActive !== circle) {
                    if (currentActive) {
                        currentActive.classList.remove('active');
                    }
                    circle.classList.add('active');
                }

                selectedStyle = circle.dataset.style;

                // 立即应用颜色到Ruby显示元素（实时预览）
                // 使用更高效的方式更新类
                const styleClasses = ['highlight-yellow-bg', 'highlight-green-text', 'highlight-yellow-text',
                                     'highlight-red-text', 'highlight-purple-underline', 'highlight-blue-bg'];
                rubyView.classList.remove(...styleClasses);

                if (selectedStyle && selectedStyle !== 'none') {
                    rubyView.classList.add(selectedStyle);
                }
            });

            rubyCell.addEventListener('click', () => switchToEditMode(rubyEdit));
            annotationCell.addEventListener('click', () => switchToEditMode(annotationEdit));

            rubyEdit.addEventListener('blur', () => {
                setTimeout(() => {
                    // 检查焦点是否在相关元素内
                    const focusedElement = document.activeElement;
                    const isInEditArea = focusedElement === annotationEdit ||
                                        focusedElement === rubyEdit ||
                                        styleSelector.contains(focusedElement);

                    if (!isInEditArea) {
                        saveChanges();
                        exitEditMode();
                    }
                }, 150);
            });

            annotationEdit.addEventListener('blur', () => {
                setTimeout(() => {
                    // 检查焦点是否在相关元素内
                    const focusedElement = document.activeElement;
                    const isInEditArea = focusedElement === rubyEdit ||
                                        focusedElement === annotationEdit ||
                                        styleSelector.contains(focusedElement);

                    if (!isInEditArea) {
                        saveChanges();
                        exitEditMode();
                    }
                }, 150);
            });

            rubyEdit.addEventListener('click', e => e.stopPropagation());
            annotationEdit.addEventListener('click', e => e.stopPropagation());

            deleteButton.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (confirm(`Are you sure you want to delete "${term_plain}"?`)) {
                    try {
                        const allTerms = await storageManager.loadFromStorage();
                        const newTerms = allTerms.filter(t => (t.term_plain || t.term) !== term_plain);
                        await storageManager.saveToStorage(newTerms, true);
                        loadVocabulary();

                        chrome.tabs.query({}, (tabs) => {
                          tabs.forEach(tab => {
                            chrome.tabs.sendMessage(tab.id, { action: "dataUpdated", terms: newTerms }).catch(() => {});
                          });
                        });
                    } catch (error) {
                        console.error('删除词汇失败:', error);
                    }
                }
            });

            row.appendChild(rubyCell);
            row.appendChild(annotationCell);
            row.appendChild(actionsCell);

            tableBody.appendChild(row);
        });
    }

    // 显示同步状态
    async function updateSyncStatus() {
        const syncStatusInfo = document.getElementById('sync-status-info');
        if (!syncStatusInfo) return;

        try {
            const stats = await storageManager.getStorageStats();
            const { syncInfo } = stats;

            let statusHTML = '';

            if (syncInfo.synced) {
                statusHTML += `
                    <div style="color: #28a745;">✅ <strong>${syncInfo.syncStatus}</strong></div>
                    <div style="margin-top: 4px;">
                        📊 本地: ${stats.totalItems} 条 | 云端: ${syncInfo.syncedItems} 条
                    </div>
                `;
                if (syncInfo.lastSync) {
                    statusHTML += `<div style="margin-top: 2px; color: #666; font-size: 12px;">最后同步: ${syncInfo.lastSync}</div>`;
                }
            } else {
                statusHTML = `
                    <div style="color: #dc3545;">❌ <strong>${syncInfo.syncStatus}</strong></div>
                    <div style="margin-top: 4px; color: #666;">
                        💡 登录Chrome账号后自动跨设备同步词汇
                    </div>
                `;
            }

            syncStatusInfo.innerHTML = statusHTML;
        } catch (error) {
            console.error('获取同步状态失败:', error);
            syncStatusInfo.innerHTML = `
                <div style="color: #ffc107;">⚠️ <strong>同步状态获取失败</strong></div>
                <div style="margin-top: 4px; color: #666;">请检查扩展权限或重新加载页面</div>
            `;
        }
    }

    // 设置自动更新监听器
    setupStorageListener();

    // 刷新按钮事件监听器
    refreshButton.addEventListener('click', async () => {
        showUpdateIndicator();
        try {
            await loadVocabulary();
            await updateSyncStatus(); // 同时更新同步状态
            // 手动刷新完成
        } catch (error) {
            console.error('❌ 手动刷新失败:', error);
        } finally {
            setTimeout(hideUpdateIndicator, 1000);
        }
    });

    // 初始化：加载保存的状态
    chrome.storage.sync.get({ sortMode: 'time-desc', currentTab: 'all' }, (data) => {
        sortMode = data.sortMode;
        currentTab = data.currentTab;
        updateSortButton();

        // 激活对应的Tab按钮（如果不是'all'）
        if (currentTab !== 'all') {
            tabButtons.forEach(btn => {
                if (btn.dataset.tab === currentTab) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            });
        } else {
            // 如果是'all'，确保所有按钮都不激活
            tabButtons.forEach(btn => {
                btn.classList.remove('active');
            });
        }

        // 初始加载词汇
        loadVocabulary().then(() => {
            // 初始化完成
        });
    });
});