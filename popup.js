// 使用共享的存储管理器（在 shared-storage-manager.js 中定义）
const storageManager = window.storageManager;

document.addEventListener('DOMContentLoaded', () => {
    const termInput = document.getElementById('term-input');
    const noteInput = document.getElementById('note-input');
    const saveButton = document.getElementById('save-button');
    const manageButton = document.getElementById('manage-button');
    const darkModeToggle = document.getElementById('dark-mode-toggle');
    
    // Ruby annotation controls
    const toggleRubyVisibilityButton = document.getElementById('toggle-ruby-visibility');
    const toggleRubyPositionButton = document.getElementById('toggle-ruby-position');
    const rubyAnnotationsList = document.getElementById('ruby-annotations-list');
    
    let originalTermToEdit = null;
    let rubyState = { isHidden: false, isPositionSwapped: false };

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

    function getPlainText(text) { return (text || '').replace(/\s+/g, ' ').trim(); }
    function addLinkListeners(element) { element.querySelectorAll('a').forEach(link => { link.addEventListener('click', (e) => { e.preventDefault(); chrome.tabs.create({ url: link.href }); }); }); }


    manageButton.addEventListener('click', () => { chrome.runtime.openOptionsPage(); });

    // 导出JSON文件功能
    const exportJsonButton = document.getElementById('export-json-button');
    if (exportJsonButton) {
        exportJsonButton.addEventListener('click', async () => {
            try {
                const data = await storageManager.loadFromStorage();
                const jsonString = JSON.stringify(data, null, 2);
                
                // 创建Blob对象
                const blob = new Blob([jsonString], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                
                // 创建下载链接
                const a = document.createElement('a');
                a.href = url;
                a.download = 'vocabulary-data.json';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                
                showNotification('JSON文件已导出', 'success');
            } catch (error) {
                console.error('导出JSON文件失败:', error);
                showNotification('导出失败', 'error');
            }
        });
    }

    // Ruby annotation functions
    async function syncRubyState() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const response = await chrome.tabs.sendMessage(tab.id, { action: 'getRubyState' });
            if (response) {
                rubyState = response;
                updateRubyUI();
            }
        } catch (error) {
            console.log('无法同步ruby状态:', error);
        }
    }

    function updateRubyUI() {
        if (toggleRubyVisibilityButton) {
            toggleRubyVisibilityButton.textContent = rubyState.isHidden ? '显示上标' : '隐藏上标';
        }
        if (toggleRubyPositionButton) {
            toggleRubyPositionButton.textContent = rubyState.isPositionSwapped ? '恢复位置' : '切换位置';
        }
    }

    async function toggleRubyVisibility() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            await chrome.tabs.sendMessage(tab.id, { action: 'toggleRubyVisibility' });
            rubyState.isHidden = !rubyState.isHidden;
            updateRubyUI();
        } catch (error) {
            console.error('切换ruby显示失败:', error);
            showError('无法切换显示，请确保页面已加载完成');
        }
    }

    async function toggleRubyPosition() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            await chrome.tabs.sendMessage(tab.id, { action: 'toggleRubyPosition' });
            rubyState.isPositionSwapped = !rubyState.isPositionSwapped;
            updateRubyUI();
        } catch (error) {
            console.error('切换ruby位置失败:', error);
            showError('无法切换位置，请确保页面已加载完成');
        }
    }

    async function loadRubyAnnotations() {
        try {
            const annotations = await storageManager.checkAndRestore();
            displayRubyAnnotations(annotations);
        } catch (error) {
            console.error('加载ruby注释失败:', error);
            displayRubyAnnotations([]);
        }
    }

    function displayRubyAnnotations(annotations) {
        if (!rubyAnnotationsList) return;
        
        if (annotations.length === 0) {
            rubyAnnotationsList.innerHTML = '<div class="no-annotations">还没有ruby注释</div>';
            return;
        }
        
        rubyAnnotationsList.innerHTML = annotations.slice(0, 10).map(annotation => {
            const text = annotation.term_plain || annotation.term || annotation.text || '';
            const ruby = annotation.note || annotation.ruby || '';
            const currentStyle = annotation.style || 'none';
            return `
                <div class="ruby-annotation-item" data-text="${text}" data-ruby="${ruby}" data-style="${currentStyle}">
                    <span class="ruby-text ${currentStyle !== 'none' ? currentStyle : ''}">${text}</span>
                    <span class="ruby-annotation">${ruby}</span>
                    <div class="ruby-actions">
                        <button class="edit-ruby-btn" title="编辑注释">
                            ✏️
                            <div class="style-preview-container">
                                <div class="style-preview-circle none ${currentStyle === 'none' ? 'active' : ''}" data-style="none" title="无样式"></div>
                                <div class="style-preview-circle highlight-yellow-bg ${currentStyle === 'highlight-yellow-bg' ? 'active' : ''}" data-style="highlight-yellow-bg" title="黄色背景"></div>
                                <div class="style-preview-circle highlight-green-text ${currentStyle === 'highlight-green-text' ? 'active' : ''}" data-style="highlight-green-text" title="绿色文字"></div>
                                <div class="style-preview-circle highlight-yellow-text ${currentStyle === 'highlight-yellow-text' ? 'active' : ''}" data-style="highlight-yellow-text" title="黄色文字"></div>
                                <div class="style-preview-circle highlight-red-text ${currentStyle === 'highlight-red-text' ? 'active' : ''}" data-style="highlight-red-text" title="红色文字"></div>
                                <div class="style-preview-circle highlight-purple-underline ${currentStyle === 'highlight-purple-underline' ? 'active' : ''}" data-style="highlight-purple-underline" title="紫色下划线"></div>
                                <div class="style-preview-circle highlight-blue-bg ${currentStyle === 'highlight-blue-bg' ? 'active' : ''}" data-style="highlight-blue-bg" title="蓝色背景"></div>
                            </div>
                        </button>
                        <button class="delete-ruby-btn" title="删除注释">×</button>
                    </div>
                </div>
            `;
        }).join('');
        
        // 添加删除按钮事件
        rubyAnnotationsList.querySelectorAll('.delete-ruby-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const item = btn.closest('.ruby-annotation-item');
                const text = item.dataset.text;
                deleteRubyAnnotationByText(text);
            });
        });
        
        // 添加编辑按钮事件
        rubyAnnotationsList.querySelectorAll('.edit-ruby-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const item = btn.closest('.ruby-annotation-item');
                editRubyAnnotationInInput(item);
            });
        });
        
        // 添加颜色选择器事件
        rubyAnnotationsList.querySelectorAll('.style-preview-circle').forEach(circle => {
            circle.addEventListener('click', async (e) => {
                e.stopPropagation();
                const item = e.target.closest('.ruby-annotation-item');
                const newStyle = e.target.dataset.style;
                const text = item.dataset.text;
                const currentStyle = item.dataset.style;
                
                try {
                    const annotations = await storageManager.loadFromStorage();
                    
                    // 如果点击的是当前已选中的样式，则取消选择（设置为无样式）
                    const finalStyle = (currentStyle === newStyle) ? 'none' : newStyle;
                    
                    const updatedAnnotations = annotations.map(ann => {
                        if ((ann.term_plain || ann.term || ann.text) === text) {
                            return { ...ann, style: finalStyle };
                        }
                        return ann;
                    });
                    await storageManager.saveToStorage(updatedAnnotations);
                    
                    // 更新页面上的样式
                    item.dataset.style = finalStyle;
                    const rubyText = item.querySelector('.ruby-text');
                    rubyText.className = 'ruby-text';
                    if (finalStyle !== 'none') {
                        rubyText.classList.add(finalStyle);
                    }
                    
                    // 更新颜色按钮的激活状态
                    item.querySelectorAll('.style-preview-circle').forEach(circle => {
                        circle.classList.remove('active');
                        if (circle.dataset.style === finalStyle) {
                            circle.classList.add('active');
                        }
                    });
                    
                    // 通知content script更新网页上的高亮样式
                    try {
                        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                        console.log('发送消息到content script:', { action: 'updateHighlightStyle', text: text, newStyle: finalStyle });
                        const response = await chrome.tabs.sendMessage(tab.id, {
                            action: 'updateHighlightStyle',
                            text: text,
                            newStyle: finalStyle
                        });
                        console.log('Content script响应:', response);
                    } catch (error) {
                        console.error('无法发送消息到content script:', error);
                    }
                    
                    // 显示成功提示
                    const message = finalStyle === 'none' ? '样式已移除' : '样式已更新';
                    showNotification(message, 'success');
                } catch (error) {
                    console.error('更新样式失败:', error);
                    showNotification('更新样式失败', 'error');
                }
            });
        });
    }


    async function deleteRubyAnnotationByText(text) {
        try {
            const annotations = await storageManager.loadFromStorage();
            const updatedAnnotations = annotations.filter(ann => (ann.term_plain || ann.term || ann.text) !== text);
            await storageManager.saveToStorage(updatedAnnotations);
            loadRubyAnnotations();
            showNotification(`注释 "${text}" 已删除`, 'success');
        } catch (error) {
            console.error('删除ruby注释失败:', error);
            showNotification('删除注释失败', 'error');
        }
    }

    function showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 10px;
            left: 10px;
            right: 10px;
            background: ${type === 'success' ? '#4CAF50' : type === 'error' ? '#F44336' : '#2196F3'};
            color: white;
            padding: 10px;
            border-radius: 4px;
            font-size: 12px;
            z-index: 1000;
            text-align: center;
        `;
        document.body.appendChild(notification);
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }

    function showError(message) {
        showNotification(message, 'error');
    }

    // 在输入框中编辑Ruby注释
    function editRubyAnnotationInInput(item) {
        const text = item.dataset.text;
        const ruby = item.dataset.ruby;
        
        // 将注释内容填充到输入框
        termInput.value = text;
        noteInput.value = ruby;
        
        // 设置编辑模式
        originalTermToEdit = text;
        saveButton.textContent = '更新';
        
        // 聚焦到注释输入框
        noteInput.focus();
        noteInput.select();
        
        showNotification(`正在编辑: "${text}"`, 'info');
    }


    // 绑定ruby按钮事件
    if (toggleRubyVisibilityButton) {
        toggleRubyVisibilityButton.addEventListener('click', toggleRubyVisibility);
    }
    if (toggleRubyPositionButton) {
        toggleRubyPositionButton.addEventListener('click', toggleRubyPosition);
    }

    // 初始化ruby功能
    syncRubyState();
    loadRubyAnnotations();
    
    // 页面加载完成后，通知content script重新加载注释
    setTimeout(async () => {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            await chrome.tabs.sendMessage(tab.id, { action: 'forceReloadAnnotations' });
        } catch (error) {
            console.log('通知content script重新加载注释失败:', error);
        }
    }, 100);

    const saveTerm = async () => {
        console.log('🔍 saveTerm 函数被调用');
        const term_md = termInput.value.trim();
        const term_plain = getPlainText(term_md);
        const note = noteInput.value.trim();
        
        console.log('🔍 输入数据:', { term_md, term_plain, note });
        
        if (term_plain === '') {
            alert('ruby不能为空。');
            return;
        }

        // 检查是否已存在相同的ruby注释
        try {
            console.log('🔍 开始加载现有注释...');
            const rubyAnnotations = await storageManager.loadFromStorage();
            console.log('🔍 现有注释数量:', rubyAnnotations.length);
            console.log('🔍 现有注释内容:', rubyAnnotations);
            
            // 如果是编辑模式，先删除原来的注释
            if (originalTermToEdit && originalTermToEdit !== term_plain) {
                const oldIndex = rubyAnnotations.findIndex(ann => (ann.term_plain || ann.term || ann.text) === originalTermToEdit);
                if (oldIndex > -1) {
                    rubyAnnotations.splice(oldIndex, 1);
                    console.log('🔍 删除了原来的注释:', originalTermToEdit);
                }
            }
            
            const existingIndex = rubyAnnotations.findIndex(ann => (ann.term_plain || ann.term || ann.text) === term_plain);
            console.log('🔍 查找现有注释索引:', existingIndex);
            
            if (existingIndex > -1) {
                // 更新现有注释
                console.log('🔍 更新现有注释');
                rubyAnnotations[existingIndex].term = term_plain;
                rubyAnnotations[existingIndex].note = note;
                rubyAnnotations[existingIndex].term_plain = term_plain;
                rubyAnnotations[existingIndex].updated_at = new Date().toISOString();
                rubyAnnotations[existingIndex].timestamp = Date.now();
            } else {
                // 添加新注释
                console.log('🔍 添加新注释');
                const newRubyAnnotation = {
                    term: term_plain,
                    note: note,
                    term_plain: term_plain,
                    active: true,
                    style: 'none',
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    timestamp: Date.now()
                };
                rubyAnnotations.unshift(newRubyAnnotation);
            }
            
            console.log('🔍 准备保存的注释数据:', rubyAnnotations);
            const saveResult = await storageManager.saveToStorage(rubyAnnotations);
            console.log('🔍 保存结果:', saveResult);
            
            // 检查是否为编辑模式
            const wasEditing = originalTermToEdit !== null;
            
            loadRubyAnnotations(); // 刷新ruby注释显示
            termInput.value = '';
            noteInput.value = '';
            originalTermToEdit = null;
            saveButton.textContent = '保存';
            
            // 通知content script重新加载注释
            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                await chrome.tabs.sendMessage(tab.id, { action: 'reloadRubyAnnotations' });
            } catch (error) {
                console.error('通知content script重新加载注释失败:', error);
            }
            
            showNotification(wasEditing ? '注释已更新' : '注释已保存', 'success');
        } catch (error) {
            console.error('保存注释失败:', error);
            showNotification('保存注释失败', 'error');
        }
    };

    const deleteTerm = async (term_plain_to_delete) => {
        try {
            const rubyAnnotations = await storageManager.loadFromStorage();
            const updatedRubyAnnotations = rubyAnnotations.filter(ann => (ann.term_plain || ann.term || ann.text) !== term_plain_to_delete);
            await storageManager.saveToStorage(updatedRubyAnnotations);
            loadRubyAnnotations(); // 刷新ruby注释显示
            
            // 通知content script重新加载注释
            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                await chrome.tabs.sendMessage(tab.id, { action: 'reloadRubyAnnotations' });
            } catch (error) {
                console.error('通知content script重新加载注释失败:', error);
            }
        } catch (error) {
            console.error('删除注释失败:', error);
            showNotification('删除注释失败', 'error');
        }
    };

    saveButton.addEventListener('click', saveTerm);
});
