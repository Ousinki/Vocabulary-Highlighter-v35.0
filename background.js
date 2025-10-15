chrome.commands.onCommand.addListener((command) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].id) {
            switch (command) {
                case "add-ruby-annotation":
                    chrome.tabs.sendMessage(tabs[0].id, { action: "addOrEditRubyAnnotation" });
                    break;
                case "toggle-ruby-position":
                    chrome.tabs.sendMessage(tabs[0].id, { action: "toggleRubyPosition" });
                    break;
            }
        }
    });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // 处理JSON文件操作
    if (request.action === 'loadJsonData') {
        handleLoadJsonData(request, sendResponse);
        return true; // 保持消息通道开放
    } else if (request.action === 'saveJsonData') {
        handleSaveJsonData(request, sendResponse);
        return true; // 保持消息通道开放
    }

    // 其他消息转发到content script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].id) {
            chrome.tabs.sendMessage(tabs[0].id, request);
        }
    });
});

// 处理加载JSON数据
async function handleLoadJsonData(request, sendResponse) {
    try {
        // 从Chrome存储中加载数据，而不是从静态文件
        const result = await chrome.storage.local.get(['vocabularyData']);
        const data = result.vocabularyData || [];
        console.log('从Chrome存储加载词汇数据:', data.length, '条记录');
        sendResponse({ success: true, data: data });
        
    } catch (error) {
        console.error('加载数据失败:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// 处理保存JSON数据
async function handleSaveJsonData(request, sendResponse) {
    try {
        const data = request.data || [];

        // 保存到chrome.storage.local作为主要存储
        await chrome.storage.local.set({
            vocabularyData: data,
            vocabulary_data: data, // 保持向后兼容
            last_updated: Date.now()
        });

        console.log('词汇数据已保存到chrome.storage.local:', data.length, '条记录');
        sendResponse({ success: true });

    } catch (error) {
        console.error('保存数据失败:', error);
        sendResponse({ success: false, error: error.message });
    }
}

// 导出JSON数据（使用downloads API）
async function exportJsonData(data) {
    try {
        const jsonString = JSON.stringify(data, null, 2);

        // 在Service Worker中使用Data URL而不是Blob URL
        const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(jsonString);

        // 使用Chrome的downloads API下载文件
        const downloadId = await chrome.downloads.download({
            url: dataUrl,
            filename: 'vocabulary-data.json',
            saveAs: true // 显示保存对话框让用户选择位置
        });

        console.log('JSON数据已导出，下载ID:', downloadId);
        return true;

    } catch (error) {
        console.error('导出JSON数据失败:', error);
        return false;
    }
}
