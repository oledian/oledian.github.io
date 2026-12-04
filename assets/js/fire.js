/* 入场动画：中央一团火 → 爆开奔向全屏 → 名字浮现 → 消散露出网站 */
(function () {
  const overlay = document.getElementById("intro");
  const canvas = document.getElementById("fire-canvas");
  const skipBtn = document.getElementById("skip-intro");
  if (!overlay || !canvas) return;

  // 本次浏览会话只播放一次入场动画：站内跳转、翻文章都不再重播
  const SESSION_KEY = "oledian_intro_played";
  function introPlayed() {
    try { return sessionStorage.getItem(SESSION_KEY) === "1"; } catch (e) { return false; }
  }
  function markIntroPlayed() {
    try { sessionStorage.setItem(SESSION_KEY, "1"); } catch (e) {}
  }

  const ctx = canvas.getContext("2d");
  const TAU = Math.PI * 2;
  let W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  const embers = [];   // 火焰粒子
  const FLAME_COLORS = ["#fff3c4", "#ffd97d", "#ffb347", "#ff7b3d", "#e8562a", "#a3291a"];
  const SPARK_COLORS = ["#ffd27a", "#ff9a4d", "#ff6b35", "#e8562a"];
  const MAX_EMBERS = 1200;
  const MAX_SPARKS = 300;

  const sparks = [];   // 爆开后飞向远处的火星

  // 单一火源：屏幕中央
  function origin() { return { x: W / 2, y: H * 0.5 }; }

  function spawnFlame(power, src) {
    const o = src || origin();
    const life = 50 + Math.random() * 45;
    embers.push({
      x: o.x + (Math.random() - 0.5) * 30,
      y: o.y - Math.random() * 10,
      vx: (Math.random() - 0.5) * 1.2,
      vy: -(3.2 + Math.random() * 4) * power,
      r: 4 + Math.random() * 6,
      life: life,
      maxLife: life,
      sway: Math.random() * TAU,
      swayAmp: 0.4 + Math.random() * 0.9,
      color: FLAME_COLORS[Math.floor(Math.random() * FLAME_COLORS.length)],
      gravity: -0.01,
    });
  }

  function spawnSpark(x, y, speed) {
    const life = 55 + Math.random() * 60;
    const angle = Math.random() * TAU;
    const sp = speed || (6 + Math.random() * 10);
    sparks.push({
      x: x, y: y,
      vx: Math.cos(angle) * sp,
      vy: Math.sin(angle) * sp,
      r: 1.5 + Math.random() * 3,
      life: life,
      maxLife: life,
      color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
    });
  }

  // 阶段：0=中央燃烧 1=爆开 2=火变名字+上移+网站渐显 3=消散 4=结束
  let phase = 0;
  let phaseTime = 0;
  // 收尾：粒子清空后画布已无内容，跳过整段绘制（循环仍保留，供名字淡出/主题交接计时）
  let canvasIdle = false;
  let raf = null;
  let last = performance.now();
  const nameEl = document.getElementById("intro-name");
  const titleLayer = document.getElementById("intro-titles");

  // 主题切换：页面初始为深色营火主题，火特效后让全站元素一起平滑翻转成白色
  let themeSwitched = false;
  let flipTimer = null;
  function switchToLight(animate) {
    if (themeSwitched) return;
    themeSwitched = true;
    const body = document.body;
    if (animate) {
      // 先开启全站过渡，再移除深色主题 —— 所有颜色/背景/边框随之平滑翻转，不再一闪
      body.classList.add("theme-flipping");
      body.classList.remove("theme-dark");
      // 翻转结束后移除过渡类，避免影响后续 hover 等交互
      if (flipTimer) clearTimeout(flipTimer);
      flipTimer = setTimeout(function () { body.classList.remove("theme-flipping"); }, 1000);
    } else {
      // 跳过路径：瞬间切到白色，不播翻转
      body.classList.remove("theme-flipping");
      body.classList.remove("theme-dark");
    }
  }

  const CANDLE_MS = 1800;  // 中央火团燃烧 + 标题浮现（加长）
  const BURST_MS = 700;    // 爆开奔向全屏
  const MOVE_MS = 1500;    // 火缓缓上升 → 上升中化成名字 → 移到标题位
  const FADE_MS = 1500;    // 收尾：标题位火特效 + 全站元素平滑翻转成白

  // 网站站名接棒：翻转开始时提前亮起，与动画里的名字交叉，避免文字空档
  let siteNameIgnited = false;
  function igniteSiteName() {
    if (siteNameIgnited) return;
    siteNameIgnited = true;
    const siteName = document.querySelector(".site-name");
    if (!siteName) return;
    siteName.style.visibility = "";
    siteName.classList.remove("ignite");
    void siteName.offsetWidth;
    siteName.classList.add("ignite");
  }

  // 爆炸后：火上升变名字的轨迹状态
  let morphFrom = null, morphTo = null, fireRise = null, finaleSrc = null;
  let startFontSize = 56, endFontSize = 24, endLetterSpacing = 2;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  // 黑 → 白 转场：舞台底色与名字颜色随「火化成字」的进度插值
  function mixRGB(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
    ];
  }
  const STAGE_DARK = [27, 22, 17];     // #1b1611 暗舞台
  const STAGE_LIGHT = [248, 245, 240]; // #f8f5f0 暖白舞台
  const NAME_GLOW = [255, 207, 154];   // 火光中的名字
  const NAME_INK = [197, 103, 50];     // 白底上的深橙名字
  const NAME_FINAL = [255, 246, 234];  // 交接给站名的白字

  // 环绕火团浮现的文章标题
  let titleItems = [];

  // 小屏标题锚点：环绕中央火焰排布——上方两条在火苗之上、左右两条贴火焰两侧、
  // 其余排在火焰下方。火焰画布在文字之上，只让中央火苗盖住侧边标题的末端。
  function mobileAnchors(n) {
    // 环绕火焰：顶部/底部居中，左右贴边且上下错开，避免宽标题互相重叠
    const slots = [
      { x: .5,  y: .07, align: "center" },
      { x: .5,  y: .14, align: "center" },
      { x: .06, y: .30, align: "left" },
      { x: .94, y: .38, align: "right" },
      { x: .06, y: .52, align: "left" },
      { x: .94, y: .60, align: "right" },
      { x: .5,  y: .72, align: "center" },
      { x: .5,  y: .80, align: "center" },
    ];
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(slots[i % slots.length]);
    return arr;
  }

  function buildTitles() {
    if (!titleLayer) return;
    let titles = [];
    try { titles = JSON.parse(overlay.dataset.titles || "[]"); } catch (e) { titles = []; }
    titleLayer.innerHTML = "";
    const mobile = W < 720;
    const anchors = mobile ? mobileAnchors(titles.length) : null;
    titleItems = titles.map((t, i) => {
      const el = document.createElement("div");
      el.className = "intro-title-item" + (mobile ? " intro-title-mobile" : "");
      // 小屏只在显示层截断长标题，数据本身仍完整（桌面端全量显示）
      el.textContent = mobile && t.length > 12 ? t.slice(0, 12) + "…" : t;
      titleLayer.appendChild(el);
      const angle = (i / titles.length) * TAU - Math.PI / 2 + (Math.random() - 0.5) * 0.4;
      const ring = 150 + (i % 3) * 85;
      return {
        el: el,
        angle: angle,
        ring: ring,
        anchor: anchors ? anchors[i] : null,
        delay: (i / titles.length) * 0.55,
        drift: (Math.random() - 0.5) * 30,
        // 漂浮动画参数
        floatAmp: 6 + Math.random() * 10,
        floatSpeed: 0.6 + Math.random() * 0.7,
        floatPhase: Math.random() * TAU,
        rotAmp: (Math.random() - 0.5) * 8,
        rotSpeed: 0.5 + Math.random() * 0.6,
        rotPhase: Math.random() * TAU,
        breathe: 1.2 + Math.random() * 1.4,
      };
    });
  }
  buildTitles();

  let clock = 0; // 全局动画时钟（秒）
  function drawTitles(dt) {
    if (!titleItems.length) return;
    clock += (dt || 16) / 1000;
    const o = origin();
    let alpha;
    if (phase === 0) {
      const p = phaseTime / CANDLE_MS;
      alpha = Math.min(1, Math.max(0, (p - 0.12) / 0.5));
    } else if (phase === 1) {
      alpha = Math.max(0, 1 - phaseTime / (BURST_MS * 0.7));
    } else {
      alpha = 0;
    }
    const out = phase >= 1 ? 1 + (phaseTime / BURST_MS) * 0.9 : 1;
    for (const it of titleItems) {
      // 漂浮：上下 + 左右轻微摆动
      const fx = Math.sin(clock * it.floatSpeed + it.floatPhase) * it.floatAmp * 0.7;
      const fy = Math.cos(clock * it.floatSpeed * 0.8 + it.floatPhase) * it.floatAmp;
      // 旋转：轻微来回摆动
      const rot = Math.sin(clock * it.rotSpeed + it.rotPhase) * it.rotAmp;
      // 呼吸：亮度明暗起伏
      const breathe = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(clock * it.breathe + it.floatPhase));

      const a = Math.min(1, Math.max(0, alpha - it.delay * 0.5)) * breathe;
      let x, y, tx;
      if (it.anchor) {
        // 小屏：锚点定位 + 轻微漂浮，不再按环形半径散开（避免长标题被屏幕裁切）
        x = it.anchor.x * W + fx * 0.5;
        y = it.anchor.y * H + fy * 0.5;
        // 左右锚点按边缘对齐，标题整体落在屏幕内；上下锚点居中
        tx = it.anchor.align === "left" ? "0%" : it.anchor.align === "right" ? "-100%" : "-50%";
      } else {
        const r = it.ring * out;
        x = o.x + Math.cos(it.angle) * r + it.drift + fx;
        y = o.y + Math.sin(it.angle) * r * 0.72 + fy;
        tx = "-50%";
      }
      it.el.style.left = x + "px";
      it.el.style.top = y + "px";
      it.el.style.transform = `translate(${tx}, -50%) rotate(${rot.toFixed(2)}deg)`;
      it.el.style.opacity = String(a * 0.95);
    }
  }

  function phaseDuration() {
    return [CANDLE_MS, BURST_MS, MOVE_MS, FADE_MS][phase] || FADE_MS;
  }

  function burst() {
    const o = origin();
    // 大量火焰粒子向四周炸开：飞得慢、烧得久，让火在屏幕上停留更久
    for (let i = 0; i < 300; i++) {
      const angle = Math.random() * TAU;
      const speed = 3 + Math.random() * 8;
      const life = 90 + Math.random() * 90;
      embers.push({
        x: o.x + (Math.random() - 0.5) * 24,
        y: o.y + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 3 + Math.random() * 6,
        life: life,
        maxLife: life,
        sway: Math.random() * TAU,
        swayAmp: 0.3 + Math.random() * 0.7,
        color: FLAME_COLORS[Math.floor(Math.random() * FLAME_COLORS.length)],
        gravity: 0.015,
      });
    }
    // 飞向远处的火星
    for (let i = 0; i < 120; i++) spawnSpark(o.x, o.y);
  }

  function emit(dt) {
    const p = Math.min(1, phaseTime / phaseDuration());
    if (phase === 0) {
      // 中央火团，越烧越旺
      for (let k = 0; k < 5 + Math.floor(p * 4); k++) spawnFlame(0.6 + p * 0.6);
    } else if (phase === 1) {
      // 爆开过程中心仍有余火
      for (let k = 0; k < 3; k++) spawnFlame(0.7);
    } else if (phase === 2) {
      // 火苗跟随上升轨迹持续燃烧，随名字成形渐渐变淡熄灭（火 → 字）
      const strength = Math.max(0, 1 - p * 0.95);
      const src = fireRise || origin();
      const n = Math.ceil(4 * strength);
      for (let k = 0; k < n; k++) spawnFlame(0.6 * strength, src);
    }
    // phase 3 收尾：火特效在阶段切换帧一次性生成，此处不再补火
  }

  function draw(dt) {
    if (!canvasIdle) ctx.clearRect(0, 0, W, H);
    phaseTime += dt;
    const step = dt / 16;

    // 阶段推进
    if (phase === 0 && phaseTime > CANDLE_MS) {
      phase = 1; phaseTime = 0; burst();
    } else if (phase === 1 && phaseTime > BURST_MS) {
      // 爆炸后：火缓缓上升，边升边化成名字，名字继续移动到标题位
      phase = 2; phaseTime = 0;
      const o = origin();
      const siteName = document.querySelector(".site-name");
      morphFrom = { x: o.x, y: o.y };
      if (siteName) {
        const r = siteName.getBoundingClientRect();
        morphTo = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        const cs = window.getComputedStyle(siteName);
        endFontSize = parseFloat(cs.fontSize) || 24;
        endLetterSpacing = parseFloat(cs.letterSpacing) || 2;
        siteName.style.visibility = "hidden";
      } else {
        morphTo = { x: W / 2, y: H * 0.15 };
      }
      fireRise = { x: morphFrom.x, y: morphFrom.y };
      // 名字字号接近标题（略大一点做强调），不做夸张缩放
      startFontSize = endFontSize * 1.5;
      if (nameEl) {
        // 名字初始藏在火上方：完全透明、轻微模糊，之后全程由 JS 逐帧控制
        nameEl.style.transition = "none";
        nameEl.style.left = morphFrom.x + "px";
        nameEl.style.top = morphFrom.y + "px";
        nameEl.style.fontSize = startFontSize + "px";
        nameEl.style.letterSpacing = (endLetterSpacing + 3) + "px";
        nameEl.style.color = "#ffcf9a";
        nameEl.style.textShadow = "0 0 20px rgba(255,160,70,.9), 0 0 54px rgba(232,120,50,.6)";
        nameEl.style.opacity = "0";
        nameEl.style.filter = "blur(9px)";
        nameEl.classList.add("show");
      }
    } else if (phase === 2 && phaseTime > MOVE_MS) {
      // 文字到位：先在标题位绽放一簇火，随后页面慢慢变白
      phase = 3; phaseTime = 0;
      // 以名字终点（站名位置）为火特效源，向上喷一簇火 + 四散火星
      finaleSrc = morphTo ? { x: morphTo.x, y: morphTo.y + 20 } : origin();
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * TAU;
        const sp = 1.5 + Math.random() * 5;
        const life = 40 + Math.random() * 55;
        embers.push({
          x: finaleSrc.x + (Math.random() - 0.5) * 26,
          y: finaleSrc.y + (Math.random() - 0.5) * 12,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 2.4,
          r: 3 + Math.random() * 5,
          life: life, maxLife: life,
          sway: Math.random() * TAU, swayAmp: 0.4 + Math.random() * 0.8,
          color: FLAME_COLORS[Math.floor(Math.random() * FLAME_COLORS.length)],
          gravity: -0.02,
        });
      }
      for (let i = 0; i < 45; i++) spawnSpark(finaleSrc.x, finaleSrc.y);
    } else if (phase === 3) {
      const p = Math.min(1, phaseTime / FADE_MS);
      // 标题位的火持续补一小会儿，让"火特效"看得清（前段不变）
      if (p < 0.30 && finaleSrc) {
        const n = Math.ceil(4 * (1 - p / 0.30));
        for (let k = 0; k < n; k++) spawnFlame(0.55, finaleSrc);
      }
      // 暗幕衔接 phase2 末尾(0.08)：先快速压暗点火，再淡出露出深色网站，让翻转看得见
      const cover = p < 0.12
        ? 0.08 + 0.92 * (p / 0.12)
        : 0.08 + 0.92 * (1 - clamp01((p - 0.12) / 0.18));
      overlay.style.background = `rgba(${STAGE_DARK[0]}, ${STAGE_DARK[1]}, ${STAGE_DARK[2]}, ${cover.toFixed(3)})`;
      if (nameEl) {
        // 动画里的名字保持火光色，与网站站名交叉交接时慢慢淡出
        // 交接期间两者同色同位（点火动画从火光色起步），文字始终可见
        nameEl.style.color = "#ffcf9a";
        nameEl.style.textShadow = "0 0 18px rgba(255,160,70,.85), 0 0 44px rgba(232,120,50,.55)";
        nameEl.style.opacity = String(Math.max(0, 1 - clamp01((p - 0.30) / 0.22)));
      }
      // 火苗在翻转开始前收掉，白色网站上不留橙火
      if (p > 0.30) { embers.length = 0; sparks.length = 0; }
      // 关键：暗幕淡出、网站露出后，触发全站元素一起平滑翻转成白色（不再一闪）
      if (p >= 0.30 && !themeSwitched) switchToLight(true);
      // 站名在翻转起点就亮起（点火动画从火光色起步，正好接住正在淡出的动画名字）
      if (p >= 0.30) igniteSiteName();
      if (p >= 1) { finish(); return; }
    }

    // 爆炸后：火沿上升轨迹缓缓升起 → 渐渐化成名字 → 名字移到标题位，网站渐显
    if (phase === 2 && morphFrom && morphTo) {
      const p = clamp01(phaseTime / MOVE_MS);
      // 位置缓动：平滑匀速感，不要前慢后快的突变
      const e = p * p * (3 - 2 * p);
      const x = morphFrom.x + (morphTo.x - morphFrom.x) * e;
      const y = morphFrom.y + (morphTo.y - morphFrom.y) * e;
      // 火苗在名字正下方托着一起上升，不插进文字里
      fireRise = { x: x, y: y + 46 };
      if (nameEl) {
        // 名字只是由模糊变清晰，字号/字距基本恒定，平滑移动过去，无夸张变形
        const appear = clamp01((p - 0.14) / 0.55);
        nameEl.style.left = x + "px";
        nameEl.style.top = y + "px";
        nameEl.style.opacity = String(appear);
        nameEl.style.filter = `blur(${((1 - appear) * 9).toFixed(1)}px)`;
        nameEl.style.fontSize = (startFontSize + (endFontSize - startFontSize) * appear).toFixed(1) + "px";
        nameEl.style.letterSpacing = ((endLetterSpacing + 3) + (endLetterSpacing - (endLetterSpacing + 3)) * appear).toFixed(1) + "px";
      }
      // 火苗托名字移动时，网站在下面渐渐透出（和前面一样，不遮挡网页）
      const eased = p * p;
      overlay.style.background = `rgba(${STAGE_DARK[0]}, ${STAGE_DARK[1]}, ${STAGE_DARK[2]}, ${(1 - eased * 0.92).toFixed(3)})`;
    }

    if (!canvasIdle) {
      emit(dt);
      drawTitles(dt);

      // 环境辉光：phase 3 火苗绽放时托住火特效，翻转开始前就收掉，避免白底留橙色光晕
      const p3 = phase === 3 ? Math.min(1, phaseTime / FADE_MS) : 0;
      const glowAlpha = phase === 3 ? 0.22 * Math.max(0, 1 - p3 / 0.30) : 0.22;
      if (glowAlpha > 0) {
        const o = (phase === 3 && finaleSrc) ? finaleSrc : (phase >= 2 && fireRise) ? fireRise : origin();
        const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, 170);
        g.addColorStop(0, `rgba(255,150,70,${glowAlpha})`);
        g.addColorStop(1, "rgba(255,150,70,0)");
        ctx.fillStyle = g;
        ctx.fillRect(o.x - 170, o.y - 170, 340, 340);
      }

      ctx.globalCompositeOperation = "lighter";

      // 火焰粒子：竖向拉长的椭圆火苗
      for (let i = embers.length - 1; i >= 0; i--) {
        const pt = embers[i];
        pt.life -= step;
        if (pt.life <= 0) { embers.splice(i, 1); continue; }
        pt.sway += 0.06 * step;
        pt.vx = pt.vx * 0.99 + Math.sin(pt.sway) * 0.035 * pt.swayAmp;
        pt.vy += pt.gravity * step;
        // 爆炸后：爆开的余烬自然飞散、加速熄灭，让位于跟随轨迹上升的新火苗（火 → 字）
        if (phase === 2) {
          pt.life -= 1.6 * step;
        }
        pt.vy *= 0.995;
        pt.x += pt.vx * step;
        pt.y += pt.vy * step;

        const a = Math.max(0, pt.life / pt.maxLife);
        const r = pt.r * (0.45 + a * 0.85);
        const stretch = 1 + (1 - a) * 2.2;
        ctx.globalAlpha = a * 0.26;
        ctx.fillStyle = "#e8562a";
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y, r * 1.15, r * 1.9 * stretch, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = a * 0.78;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.ellipse(pt.x, pt.y, r * 0.6, r * 1.35 * stretch, 0, 0, TAU); ctx.fill();
      }

      // 远距离飞散的火星
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= step;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.vx *= 0.985;
        s.vy *= 0.985;
        s.x += s.vx * step;
        s.y += s.vy * step;
        const a = Math.max(0, s.life / s.maxLife);
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (0.4 + a * 0.6), 0, TAU); ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      if (embers.length > MAX_EMBERS) embers.splice(0, embers.length - MAX_EMBERS);
      if (sparks.length > MAX_SPARKS) sparks.splice(0, sparks.length - MAX_SPARKS);
    }

    // 收尾粒子已清空、画布已在这一帧清干净：此后跳过绘制，只留名字淡出/交接计时
    if (phase === 3 && !canvasIdle && phaseTime / FADE_MS > 0.30) canvasIdle = true;

    raf = requestAnimationFrame(loop);
  }

  function loop(now) {
    const dt = Math.min(40, now - last);
    last = now;
    draw(dt);
  }

  function finish() {
    if (raf) cancelAnimationFrame(raf);
    markIntroPlayed();
    switchToLight();
    overlay.style.display = "none";
    document.body.classList.remove("intro-active");
    // 网站标题接棒（幂等：若交接阶段已点亮则不重复）
    igniteSiteName();
    document.dispatchEvent(new CustomEvent("intro:done"));
  }

  // 本次会话已播过：静默跳过，不播动画、不点火，直接显示内容
  function skipSilently() {
    // ?skip=1 静默跳过后也标记为已播：否则从预览页点进下一页时动画会重播，
    // 深色遮罩会盖住内容，看起来像页面打不开。
    markIntroPlayed();
    switchToLight();
    overlay.style.display = "none";
    document.body.classList.remove("intro-active");
    document.dispatchEvent(new CustomEvent("intro:done"));
  }

  skipBtn.addEventListener("click", finish);

  const params = new URLSearchParams(window.location.search);
  // ?skip=1 强制跳过（预览用）；否则若本次会话已播过则不再重播
  if (params.get("skip") === "1" || introPlayed()) {
    skipSilently();
    return;
  }

  // 开始播放即标记：即使中途跳转也不会重播
  markIntroPlayed();
  document.body.classList.add("intro-active");
  overlay.style.opacity = "1";
  overlay.style.background = "#1b1611";
  overlay.style.display = "block";
  last = performance.now();
  raf = requestAnimationFrame(loop);
})();
