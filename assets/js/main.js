// 顶部横幅：固定使用紫色封面（与白色主题、深色站名、平滑过渡统一）
// 封面由 CSS 的 .site-banner 直接指定，此处只清掉旧版本残留的随机记录
(function () {
  try { sessionStorage.removeItem("oledian_banner_pick"); } catch (e) {}
})();

// 首页精选横幅：点目录切换 / 自动轮播（悬停暂停），点左侧跳转文章
(function () {
  var box = document.getElementById("featured");
  if (!box) return;
  var slides;
  try { slides = JSON.parse(box.getAttribute("data-slides")); } catch (e) { return; }
  if (!slides.length) return;
  var tabs = Array.prototype.slice.call(box.querySelectorAll(".ft-tab"));
  var main = document.getElementById("featured-main");
  var art = document.getElementById("featured-art");
  var cat = document.getElementById("featured-cat");
  var title = document.getElementById("featured-title");
  var desc = document.getElementById("featured-desc");
  var index = document.getElementById("featured-index");
  var bar = document.getElementById("featured-progress-bar");
  var DURATION = 6000;
  var cur = 0, timer = null, paused = false;

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function show(i) {
    var s = slides[i];
    if (!s) return;
    cur = i;
    tabs.forEach(function (t, n) { t.classList.toggle("active", n === i); });
    art.style.backgroundImage = "url('" + s.img + "')";
    cat.textContent = s.cat + " · " + s.date;
    title.textContent = s.title;
    desc.textContent = s.desc || "";
    main.href = s.url;
    if (index) index.textContent = pad(i + 1) + " / " + pad(slides.length);
    restart();
  }

  function restart() {
    if (timer) clearInterval(timer);
    if (bar) { bar.style.transition = "none"; bar.style.width = "0%"; }
    if (paused) return;
    if (bar) { void bar.offsetWidth; bar.style.transition = "width " + DURATION + "ms linear"; bar.style.width = "100%"; }
    timer = setInterval(function () { show((cur + 1) % slides.length); }, DURATION);
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      show(parseInt(tab.getAttribute("data-i"), 10));
    });
  });
  box.addEventListener("mouseenter", function () { paused = true; restart(); });
  box.addEventListener("mouseleave", function () { paused = false; restart(); });
  restart();
})();

// 首页分类筛选：点 chip 只显示对应分类的卡片
(function () {
  var chips = Array.prototype.slice.call(document.querySelectorAll(".filter-chip"));
  if (!chips.length) return;
  var grid = document.getElementById("archive-grid");
  if (!grid) return;
  var cards = Array.prototype.slice.call(grid.querySelectorAll(".card"));
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      var cat = chip.getAttribute("data-cat");
      chips.forEach(function (c) { c.classList.toggle("active", c === chip); });
      cards.forEach(function (card) {
        card.style.display = (cat === "all" || card.getAttribute("data-cat") === cat) ? "" : "none";
      });
    });
  });
})();

// 文章页即时筛选：输入关键词，只显示标题/描述/标签匹配的文章
(function () {
  const input = document.getElementById("filter-input");
  if (!input) return;
  const items = Array.from(document.querySelectorAll(".list .post-item"));
  input.addEventListener("input", function () {
    const q = input.value.trim().toLowerCase();
    items.forEach(function (item) {
      const text = item.textContent.toLowerCase();
      item.style.display = !q || text.includes(q) ? "" : "none";
    });
    // 隐藏空的年份标题
    document.querySelectorAll(".year").forEach(function (h) {
      let node = h.nextElementSibling;
      let any = false;
      while (node && !node.classList.contains("year") && !node.classList.contains("post-item")) {
        node = node.nextElementSibling;
      }
      while (node && node.classList.contains("post-item")) {
        if (node.style.display !== "none") any = true;
        node = node.nextElementSibling;
      }
      h.style.display = any || !q ? "" : "none";
    });
  });
})();
