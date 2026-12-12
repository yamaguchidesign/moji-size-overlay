document.querySelectorAll('[data-i18n]').forEach(function (el) {
  el.textContent = chrome.i18n.getMessage(el.getAttribute('data-i18n'));
});
document.documentElement.lang = chrome.i18n.getUILanguage();
document.title = chrome.i18n.getMessage('extName');
