/* 语言自动切换：中国人看中文站，其他语言访客看英文站。
    - 首次访问按浏览器语言自动选，之后尊重用户手动选择（localStorage）。
    - 中文站在 /，英文站在 /en/，同一页面相对路径一一对应。 */
(function () {
  var KEY = "oledian_lang";

  // 站点根路径：脚本执行时用 currentScript 捕获并缓存（点击切换时 currentScript 已失效）
  // 从本脚本 src（<root>assets/js/lang.js）推断，兼容域名根 / 与子路径挂载 /app/
  var ROOT = (function () {
    var s = document.currentScript;
    if (!s) { // 兜底：倒序找已加载的 lang.js
      var all = document.getElementsByTagName("script");
      for (var i = all.length - 1; i >= 0; i--) {
        if (/lang\.js(\?|$)/.test(all[i].src)) { s = all[i]; break; }
      }
    }
    if (s && s.src) {
      try {
        var p = new URL(s.src).pathname;
        var i = p.indexOf("assets/js/lang.js");
        if (i >= 0) return p.substring(0, i); // 如 "/" 或 "/app/"
      } catch (e) {}
    }
    return "/";
  })();
  // 当前页面相对站点根的路径，如 "index.html" / "posts/a.html" / "en/index.html"
  function relPath() {
    var p = location.pathname;
    if (p.indexOf(ROOT) === 0) return p.substring(ROOT.length);
    return p.replace(/^\//, "");
  }
  function isEn() { return relPath().indexOf("en/") === 0; }

  // 中文 ↔ 英文：在站点根下插入/去掉 en/ 段，路径其余部分不变
  // 例：/posts/a.html ↔ /en/posts/a.html（子路径挂载则在前面带 /app/）
  function siblingURL(toEn) {
    var rel = relPath();
    var query = location.search || "";
    if (toEn) {
      if (isEn()) return null;
      return ROOT + "en/" + rel + query;
    } else {
      if (!isEn()) return null;
      return ROOT + rel.substring(3) + query; // 去掉开头的 "en/"
    }
  }

  function readChoice() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function writeChoice(v) {
    try { localStorage.setItem(KEY, v); } catch (e) {}
  }

  // 首次访问：按浏览器语言自动跳转
  var choice = readChoice();
  if (!choice) {
    var nav = (navigator.language || (navigator.userLanguage || "")).toLowerCase();
    var wantZh = nav.indexOf("zh") === 0;
    var target = siblingURL(!wantZh); // 想要英文→跳英文；想要中文→跳中文
    if (target && target !== location.pathname) {
      location.replace(target);
      return;
    }
  }

  // 语言切换按钮：点击后写选择并跳到对应语言页面
  function bindSwitch() {
    var btn = document.getElementById("lang-switch");
    if (!btn) return;
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var toEn = !isEn(); // 当前中文→切英文；当前英文→切中文
      writeChoice(toEn ? "en" : "zh");
      var target = siblingURL(toEn);
      if (target) location.href = target;
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindSwitch);
  } else {
    bindSwitch();
  }
})();
