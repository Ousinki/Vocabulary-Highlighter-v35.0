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

chrome.runtime.onMessage.addListener((request) => {
    // 转发消息到content script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].id) {
            chrome.tabs.sendMessage(tabs[0].id, request);
        }
    });
});
