/* ============================================================================
 * 《机房物语：云端筑梦录》v2 — 主舞台、HUD、对话打字机、小白讲堂、答题与点击互动
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  let typewriterTimer = null;
  let fullDialogueRaw = "";
  let fullDialogueTerms = [];
  let isTyping = false;
  let bubbleTimers = { speaker: null, companion: null };
  let happyTimers = { speaker: null, companion: null };
  let currentSpeakerExpr = "normal";
  let currentCompanionExpr = "normal";
  let stageFxRaf = null;
  let stageFxParticles = [];
  const backlogEntries = [];

  const EXPR_BADGES = {
    normal: "😊 平时",
    happy: "✨ 开心",
    shock: "⚡ 惊慌",
  };

  function getPortrait2d(ch, expr = "normal") {
    if (!ch) return "";
    return (ch.portraits2d && ch.portraits2d[expr]) || ch.portrait2d || "";
  }

  const dom = {
    hudDay: $("hud-day"),
    hudRoom: $("hud-room"),
    hudHearts: $("hud-hearts"),
    hudHpText: $("hud-hp-text"),
    hudShield: $("hud-shield"),
    hudMoney: $("hud-money"),
    hudBonus: $("hud-bonus"),
    hudCombo: $("hud-combo"),
    hudCompanyLabel: $("hud-company-label"),
    hudCompanyXp: $("hud-company-xp"),
    hudProgress: $("hud-progress"),
    hudProgressLabel: $("hud-progress-label"),

    sceneViewport: $("scene-viewport"),
    sceneBg: $("scene-bg"),
    stageFxCanvas: $("stage-fx-canvas"),
    rackUpgrades: $("rack-upgrades"),
    floatLayer: $("float-layer"),
    companionSlot: $("companion-slot"),
    companionImg: $("companion-img"),
    companionBubble: $("companion-bubble"),
    companionTag: $("companion-tag"),
    companionExprChip: $("companion-expr-chip"),
    activeSlot: $("active-slot"),
    speakerImg: $("speaker-img"),
    speakerBubble: $("speaker-bubble"),
    activeTag: $("active-tag"),
    activeExprChip: $("active-expr-chip"),
    stageCharMenu: $("stage-char-menu"),
    btnRestoreUi: $("btn-restore-ui"),
    missionPanel: $("mission-panel"),
    btnToggleTerm: $("btn-toggle-term"),
    btnToggleArt: $("btn-toggle-art"),

    terminalTitle: $("terminal-title"),
    bossTimerPill: $("boss-timer-pill"),
    missionModule: $("mission-module"),
    diffChip: $("diff-chip"),
    retryIndicator: $("retry-indicator"),
    missionTask: $("mission-task"),
    terminalScreen: $("terminal-screen"),
    terminalCode: $("terminal-code"),
    panelRefs: $("panel-refs"),

    officeViewport: $("office-viewport"),
    offlineBanner: $("offline-banner"),
    titleOverlay: $("title-overlay"),
    btnContinue: $("btn-continue"),

    speakerBadge: $("speaker-badge"),
    speakerName: $("speaker-name"),
    speakerRole: $("speaker-role"),
    speakerBond: $("speaker-bond"),
    speakerBondVal: $("speaker-bond-val"),
    btnOpenTeachMini: $("btn-open-teach-mini"),
    btnToggleCli: $("btn-toggle-cli"),
    btnUseHint: $("btn-use-hint"),
    hintCountText: $("hint-count-text"),
    stepBadge: $("step-badge"),

    scenarioLine: $("scenario-line"),
    dialogueText: $("dialogue-text"),
    teachCard: $("teach-card"),
    teachTitle: $("teach-title"),
    teachBody: $("teach-body"),
    btnTeachReady: $("btn-teach-ready"),

    hintBanner: $("hint-banner"),
    hintTitle: $("hint-title"),
    hintMsg: $("hint-msg"),
    explainBanner: $("explain-banner"),
    explainTitle: $("explain-title"),
    explainCmd: $("explain-cmd"),
    btnCopyCmd: $("btn-copy-cmd"),
    explainText: $("explain-text"),
    explainAnatomy: $("explain-anatomy"),

    cliInputBox: $("cli-input-box"),
    cliInput: $("cli-input"),
    cliSubmit: $("cli-submit"),
    cliHintBtn: $("cli-hint-btn"),
    cliFallbackBtn: $("cli-fallback-btn"),
    cliFeedback: $("cli-feedback"),
    choicesGrid: $("choices-grid"),
    btnOpenArcade: $("btn-open-arcade"),
    btnOfficeStartDay: $("btn-office-start-day"),
    btnOfficeResume: $("btn-office-resume"),
    btnIntermissionShop: $("btn-intermission-shop"),
    btnNext: $("btn-next"),

    termPopover: $("term-popover"),
    termPopTitle: $("term-pop-title"),
    termPopShort: $("term-pop-short"),
    termPopLong: $("term-pop-long"),
    termPopClose: $("term-pop-close"),
  };

  function getChaptersSorted() {
    return C.chapters.slice().sort((a, b) => a.num - b.num);
  }

  function getCurrentChapter() {
    const list = getChaptersSorted();
    return list[CO.state.chapterIdx] || list[0];
  }

  function getTotalSteps() {
    return C.chapters.reduce((s, ch) => s + (ch.steps ? ch.steps.length : 0), 0);
  }

  function setPhase(phase) {
    CO.state.phase = phase;
    document.body.dataset.phase = phase;
    if (CO.bgm) CO.bgm.syncScene(phase, CO.state.chapterIdx, false);
    if (phase === "title" || phase === "office") stopStageFx();
    else startStageFx();
  }

  function stopStageFx() {
    if (stageFxRaf) {
      window.cancelAnimationFrame(stageFxRaf);
      stageFxRaf = null;
    }
  }

  function startStageFx() {
    const canvas = dom.stageFxCanvas;
    if (!canvas) return;
    const isHd = CO.state.artStyle !== "pixel";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!isHd || reduce) {
      stopStageFx();
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (stageFxParticles.length === 0) {
      for (let i = 0; i < 24; i++) {
        stageFxParticles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          r: 1.5 + Math.random() * 3.5,
          vx: (Math.random() - 0.5) * 0.28,
          vy: -0.18 - Math.random() * 0.35,
          a: 0.15 + Math.random() * 0.38,
          hue: i % 3 === 0 ? "#3de0a8" : i % 3 === 1 ? "#38bdf8" : "#fbbf24",
        });
      }
    }
    if (stageFxRaf) return;
    const ctx = canvas.getContext("2d");
    function tick() {
      if (CO.state.phase === "title" || CO.state.phase === "office" || CO.state.artStyle === "pixel") {
        stageFxRaf = null;
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      stageFxParticles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -8) { p.y = canvas.height + 8; p.x = Math.random() * canvas.width; }
        if (p.x < -8) p.x = canvas.width + 8;
        if (p.x > canvas.width + 8) p.x = -8;
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.hue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      stageFxRaf = window.requestAnimationFrame(tick);
    }
    stageFxRaf = window.requestAnimationFrame(tick);
  }

  function stopBossTimer() {
    if (CO.ephemeral.bossTimerId) {
      window.clearInterval(CO.ephemeral.bossTimerId);
      CO.ephemeral.bossTimerId = null;
    }
    dom.bossTimerPill.hidden = true;
  }

  function stopTypewriter() {
    if (typewriterTimer) {
      window.clearInterval(typewriterTimer);
      typewriterTimer = null;
    }
    isTyping = false;
  }

  function pushBacklog(speakerName, accent, text, badge = "") {
    const clean = String(text || "").trim();
    if (!clean) return;
    const prev = backlogEntries[backlogEntries.length - 1];
    if (prev && prev.speaker === speakerName && prev.text === clean) return;
    backlogEntries.push({ speaker: speakerName, accent: accent || "#38bdf8", text: clean, badge });
    if (backlogEntries.length > 60) backlogEntries.shift();
  }

  function renderDialogueText(rawText, terms = [], instant = false) {
    stopTypewriter();
    fullDialogueRaw = rawText || "";
    fullDialogueTerms = terms || [];
    const sp = C.characters[currentSpeakerId];
    pushBacklog(sp ? sp.name : "旁白", sp ? sp.accent : "#38bdf8", fullDialogueRaw);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (instant || reduce) {
      dom.dialogueText.innerHTML = CO.linkGlossaryTerms(fullDialogueRaw, fullDialogueTerms);
      isTyping = false;
      return;
    }
    isTyping = true;
    let idx = 0;
    dom.dialogueText.textContent = "";
    typewriterTimer = window.setInterval(() => {
      idx += 3;
      if (idx >= fullDialogueRaw.length) {
        stopTypewriter();
        dom.dialogueText.innerHTML = CO.linkGlossaryTerms(fullDialogueRaw, fullDialogueTerms);
      } else {
        dom.dialogueText.textContent = fullDialogueRaw.slice(0, idx);
      }
    }, 16);
  }

  function finishTypewriterNow() {
    if (!isTyping) return false;
    stopTypewriter();
    dom.dialogueText.innerHTML = CO.linkGlossaryTerms(fullDialogueRaw, fullDialogueTerms);
    return true;
  }

  function spawnFloatText(text, kind) {
    const el = document.createElement("div");
    el.className = `float-pop ${kind}`;
    el.textContent = text;
    el.style.insetInlineStart = `${30 + Math.floor(Math.random() * 14)}%`;
    dom.floatLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1300);
  }

  function triggerDamageFX() {
    dom.sceneViewport.classList.remove("shake", "flash-damage");
    void dom.sceneViewport.offsetWidth;
    dom.sceneViewport.classList.add("shake", "flash-damage");
    window.setTimeout(() => dom.sceneViewport.classList.remove("shake", "flash-damage"), 380);
  }

  function triggerHappyHop() {
    dom.activeSlot.classList.remove("bounce");
    void dom.activeSlot.offsetWidth;
    dom.activeSlot.classList.add("bounce");
    window.setTimeout(() => dom.activeSlot.classList.remove("bounce"), 420);
  }

  // ==================== GLOSSARY TERM POPOVER ====================
  function showTermPopover(termKey, anchorEl) {
    const g = C.glossary.find((item) => item.key === termKey);
    if (!g) return;
    CO.SFX.click();
    if (!CO.state.viewedTerms.includes(termKey)) {
      CO.state.viewedTerms.push(termKey);
      if (CO.bounties) CO.bounties.record("term_or_mistake", 1);
      CO.ach.checkAll();
      CO.saveGame();
    }

    dom.termPopTitle.textContent = `📖 ${g.key}`;
    dom.termPopShort.textContent = g.short;
    dom.termPopLong.textContent = g.long;
    dom.termPopover.hidden = false;

    const r = anchorEl.getBoundingClientRect();
    const popW = dom.termPopover.offsetWidth || Math.min(340, window.innerWidth * 0.92);
    const popH = dom.termPopover.offsetHeight || 150;
    const left = Math.max(10, Math.min(window.innerWidth - popW - 10, r.left));
    dom.termPopover.style.left = `${Math.round(left)}px`;
    let top = r.top - popH - 10;
    if (top < 10) top = r.bottom + 8;
    top = Math.max(10, Math.min(window.innerHeight - popH - 10, top));
    dom.termPopover.style.top = `${Math.round(top)}px`;
  }

  function hideTermPopover() {
    dom.termPopover.hidden = true;
  }

  // ==================== CLICKABLE SPRITE QUICK MENU & HEAD BUBBLE ====================
  let currentSpeakerId = "linxi";
  let currentCompanionId = null;

  function closeCharMenu() {
    if (dom.stageCharMenu) dom.stageCharMenu.hidden = true;
  }

  function showStageBubble(slotType, line, expr = "happy") {
    const charId = slotType === "speaker" ? currentSpeakerId : currentCompanionId;
    const ch = C.characters[charId];
    if (!ch) return;
    const imgEl = slotType === "speaker" ? dom.speakerImg : dom.companionImg;
    const slotEl = slotType === "speaker" ? dom.activeSlot : dom.companionSlot;
    const chipEl = slotType === "speaker" ? dom.activeExprChip : dom.companionExprChip;
    const bubbleEl = slotType === "speaker" ? dom.speakerBubble : dom.companionBubble;
    const origExpr = slotType === "speaker" ? currentSpeakerExpr : currentCompanionExpr;

    const isHd = CO.state.artStyle !== "pixel" && ch.portrait2d;
    if (isHd) {
      imgEl.src = getPortrait2d(ch, expr);
      slotEl.dataset.expr = expr;
      if (chipEl) chipEl.textContent = EXPR_BADGES[expr] || EXPR_BADGES.normal;
    } else {
      imgEl.src = ch.sprites[expr] || ch.sprites.normal;
    }

    if (happyTimers[slotType]) window.clearTimeout(happyTimers[slotType]);
    happyTimers[slotType] = window.setTimeout(() => {
      if (isHd) {
        imgEl.src = getPortrait2d(ch, origExpr);
        slotEl.dataset.expr = origExpr;
        if (chipEl) chipEl.textContent = EXPR_BADGES[origExpr] || EXPR_BADGES.normal;
      } else {
        imgEl.src = ch.sprites[origExpr] || ch.sprites.normal;
      }
    }, 1800);

    if (slotType === "speaker") triggerHappyHop();

    bubbleEl.innerHTML = CO.linkGlossaryTerms(line);
    bubbleEl.hidden = false;
    pushBacklog(ch.name, ch.accent, line, "头顶气泡");
    if (bubbleTimers[slotType]) window.clearTimeout(bubbleTimers[slotType]);
    bubbleTimers[slotType] = window.setTimeout(() => {
      bubbleEl.hidden = true;
    }, 4400);
  }

  function pickStageChatLine(charId) {
    const ch = C.characters[charId];
    const t = C.talk[charId];
    const bVal = (CO.state.bonds && CO.state.bonds[charId]) || 10;
    const bLv = CO.econ.getBondLevel(bVal).lv;
    const slot = CO.time ? CO.time.getSlot() : { talkKey: "evening" };
    let pool = [...(t ? t.tap : [])];
    if (t && t.timeLines && t.timeLines[slot.talkKey]) pool = pool.concat(t.timeLines[slot.talkKey]);
    if (bLv >= 2 && t && t.bondLines && t.bondLines.lv2) pool = pool.concat(t.bondLines.lv2);
    if (bLv >= 3 && t && t.bondLines && t.bondLines.lv3) pool = pool.concat(t.bondLines.lv3);
    if (bLv >= 4 && t && t.bondLines && t.bondLines.lv4) pool = pool.concat(t.bondLines.lv4);
    return pool[Math.floor(Math.random() * pool.length)] || `${ch.name}：「一起加油把机房撑起来！」`;
  }

  function onSpriteClick(slotType) {
    if (CO.state.phase === "title" || CO.state.phase === "office") return;
    if (document.body.classList.contains("ui-hidden")) return;
    const charId = slotType === "speaker" ? currentSpeakerId : currentCompanionId;
    if (!charId || !C.characters[charId]) return;

    const menu = dom.stageCharMenu;
    const anchorEl = slotType === "speaker" ? dom.activeSlot : dom.companionSlot;
    if (!menu || !anchorEl) return;

    CO.SFX.click();
    const ch = C.characters[charId];
    const bond = (CO.state.bonds && CO.state.bonds[charId]) || 10;
    const bLv = CO.econ.getBondLevel(bond);
    const cgProg = CO.cg ? CO.cg.getCharProgress(charId) : { unlockedCount: 0, total: 6 };
    const giftItems = (C.items || []).filter((i) => i.category === "gift" && (CO.state.gifts[i.id] || 0) > 0);
    const isBro = ch.gender === "male";
    const expr = slotType === "speaker" ? currentSpeakerExpr : currentCompanionExpr;

    menu.style.setProperty("--menu-accent", ch.accent);
    menu.innerHTML = `
      <div class="stage-menu-head">
        <img class="${ch.portrait2d ? "art-hd" : ""}" src="${ch.portrait2d || ch.sprites.normal}" alt="${CO.escapeHtml(ch.name)}">
        <div>
          <strong style="color:${ch.accent}">${CO.escapeHtml(ch.name)}</strong>
          <small>♥${bond} · ${CO.escapeHtml(bLv.label)}</small>
        </div>
        <button type="button" class="term-pop-close" id="sm-close" aria-label="关闭菜单">✕</button>
      </div>
      <div class="stage-menu-btns">
        <button type="button" class="pixel-btn btn-cyan btn-xs" id="sm-chat">💬 轻戳对话（头顶气泡）</button>
        <button type="button" class="pixel-btn ${isBro ? "btn-amber" : "btn-rose"} btn-xs" id="sm-gal">${isBro ? "🤜 兄弟碰拳打气" : "💕 亲密心动互动"}</button>
        <button type="button" class="pixel-btn btn-emerald btn-xs" id="sm-tip">🧠 悄悄请教秘籍</button>
        ${
          giftItems.length > 0
            ? `<button type="button" class="pixel-btn btn-amber btn-xs" id="sm-gift">🎁 快捷送礼 (${CO.escapeHtml(giftItems[0].name)})</button>`
            : `<button type="button" class="pixel-btn btn-slate btn-xs" id="sm-gift-shop">🎁 去商店挑礼物</button>`
        }
        <button type="button" class="pixel-btn btn-emerald btn-xs" id="sm-cg">🖼️ 羁绊 CG 相册 (${cgProg.unlockedCount}/${cgProg.total})</button>
        <button type="button" class="pixel-btn btn-rose btn-xs" id="sm-story">💌 专属羁绊小剧场</button>
        <button type="button" class="pixel-btn btn-violet btn-xs" id="sm-portrait">📋 2D 立绘与档案室</button>
      </div>
    `;

    menu.hidden = false;
    const vpRect = dom.sceneViewport.getBoundingClientRect();
    const aRect = anchorEl.getBoundingClientRect();
    const mW = menu.offsetWidth || 226;
    const mH = menu.offsetHeight || 255;
    let left = aRect.right - vpRect.left + 8;
    if (left + mW > vpRect.width - 10) {
      left = Math.max(10, aRect.left - vpRect.left - mW - 8);
    }
    if (left + mW > vpRect.width - 10) left = Math.max(10, vpRect.width - mW - 10);
    let top = Math.max(10, Math.min(vpRect.height - mH - 10, aRect.top - vpRect.top + 12));
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;

    menu.querySelector("#sm-close").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCharMenu();
    });

    menu.querySelector("#sm-chat").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCharMenu();
      CO.SFX.click();
      let line = pickStageChatLine(charId);
      const used = CO.state.tapBondUsedChapter[charId] || 0;
      if (used < 3) {
        CO.state.tapBondUsedChapter[charId] = used + 1;
        CO.econ.addBond(charId, 1);
        spawnFloatText("♥ +1", "heal");
        renderHUD();
        if (slotType === "speaker") {
          const nb = CO.state.bonds[charId] || 10;
          dom.speakerBondVal.textContent = `${nb} (${CO.econ.getBondLevel(nb).label})`;
        }
        CO.saveGame();
      }
      if (CO.bounties) CO.bounties.record("office_interact", 1);
      showStageBubble(slotType, line, "happy");
    });

    menu.querySelector("#sm-gal").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCharMenu();
      const pool = Array.isArray(ch.galInteract) && ch.galInteract.length ? ch.galInteract : [pickStageChatLine(charId)];
      const line = pool[Math.floor(Math.random() * pool.length)];
      if (!CO.state.dailyGalPoke) CO.state.dailyGalPoke = {};
      if (!CO.state.dailyGalPoke[charId]) {
        CO.state.dailyGalPoke[charId] = true;
        CO.econ.addBond(charId, 2);
        spawnFloatText(isBro ? "🤜 兄弟 +2" : "💕 心动 +2", "heal");
        renderHUD();
        if (slotType === "speaker") {
          const nb = CO.state.bonds[charId] || 10;
          dom.speakerBondVal.textContent = `${nb} (${CO.econ.getBondLevel(nb).label})`;
        }
      }
      CO.SFX.gift();
      if (CO.bounties) CO.bounties.record("office_interact", 1);
      CO.saveGame();
      showStageBubble(slotType, line, isBro ? "happy" : "shock");
    });

    menu.querySelector("#sm-tip").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCharMenu();
      CO.SFX.click();
      const tips = (C.talk[charId] && C.talk[charId].tips) || [];
      const tip = tips[Math.floor(Math.random() * tips.length)] || "先看日志，再看监控与端口！";
      showStageBubble(slotType, `💡 ${tip}`, "normal");
    });

    const gBtn = menu.querySelector("#sm-gift");
    if (gBtn && giftItems[0]) {
      gBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        closeCharMenu();
        const g = giftItems[0];
        const isFav = Array.isArray(ch.favGifts) && ch.favGifts.includes(g.id);
        const boost = isFav ? 30 : 15;
        CO.state.gifts[g.id] -= 1;
        if (!CO.state.giftTypesSent.includes(g.id)) CO.state.giftTypesSent.push(g.id);
        CO.econ.addBond(charId, boost);
        CO.SFX.gift();
        spawnFloatText(`🎁 好感 +${boost}`, "money");
        const t = C.talk[charId];
        const msg = isFav ? t.giftLines.fav : t.giftLines.default;
        if (CO.bounties) CO.bounties.record("office_interact", 1);
        renderHUD();
        if (slotType === "speaker") {
          const nb = CO.state.bonds[charId] || 10;
          dom.speakerBondVal.textContent = `${nb} (${CO.econ.getBondLevel(nb).label})`;
        }
        CO.saveGame();
        showStageBubble(slotType, msg, "happy");
      });
    }

    const gShop = menu.querySelector("#sm-gift-shop");
    if (gShop) {
      gShop.addEventListener("click", (e) => {
        e.stopPropagation();
        closeCharMenu();
        if (CO.dialogs) CO.dialogs.openShop("gift");
      });
    }

    menu.querySelector("#sm-cg").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCharMenu();
      if (CO.cg) CO.cg.openGallery(charId);
    });

    menu.querySelector("#sm-story").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCharMenu();
      if (CO.office && CO.office.openStoryDialog) CO.office.openStoryDialog(charId);
    });

    menu.querySelector("#sm-portrait").addEventListener("click", (e) => {
      e.stopPropagation();
      closeCharMenu();
      if (CO.portrait) CO.portrait.open(charId, { expr, source: "stage" });
    });
  }

  // ==================== HUD & STAGE RENDER ====================
  function renderHUD() {
    const ch = getCurrentChapter();
    const eff = CO.econ.effects();
    const maxHp = eff.maxHp;
    const lvInfo = CO.econ.getCompanyLevelInfo();

    const bgNames = { garage: "出租屋小机房", datacenter: "容器云机房", command: "自动化指挥室" };
    if (CO.time) CO.time.applyAtmosphere();
    else dom.hudDay.textContent = `DAY ${CO.state.day}`;
    dom.hudRoom.textContent = ch ? bgNames[ch.bg] || "云端机房" : "云端机房";

    dom.hudHearts.innerHTML = "";
    for (let i = 0; i < maxHp; i++) {
      const pip = document.createElement("span");
      pip.className = `hp-pip${i < CO.state.hp ? " filled" : ""}`;
      dom.hudHearts.appendChild(pip);
    }
    dom.hudHpText.textContent = `${CO.state.hp}/${maxHp}`;

    if (CO.state.shields > 0) {
      dom.hudShield.hidden = false;
      dom.hudShield.textContent = `⚡护盾×${CO.state.shields}`;
    } else {
      dom.hudShield.hidden = true;
    }

    dom.hudMoney.textContent = String(CO.state.money);
    const totalPct = Math.round((eff.bonusPct + (CO.state.advancedMode ? 0.2 : 0)) * 100);
    if (totalPct > 0) {
      dom.hudBonus.hidden = false;
      dom.hudBonus.textContent = `+${totalPct}%`;
    } else {
      dom.hudBonus.hidden = true;
    }

    if (CO.state.combo >= 2) {
      dom.hudCombo.hidden = false;
      dom.hudCombo.textContent = `🔥 ${CO.state.combo}连`;
    } else {
      dom.hudCombo.hidden = true;
    }

    dom.hudCompanyLabel.textContent = `🏢 Lv.${lvInfo.cur.level} ${lvInfo.cur.name}`;
    dom.hudCompanyXp.max = 100;
    dom.hudCompanyXp.value = lvInfo.pct;

    const totalSteps = getTotalSteps();
    const solved = Object.keys(CO.state.solvedSteps).length;
    dom.hudProgress.max = totalSteps;
    dom.hudProgress.value = solved;
    dom.hudProgressLabel.textContent = `${solved}/${totalSteps}`;

    if (dom.btnToggleArt) {
      const isHd = CO.state.artStyle !== "pixel";
      dom.btnToggleArt.textContent = isHd ? "🎨 2D" : "👾 像素";
      dom.btnToggleArt.setAttribute("aria-pressed", String(isHd));
      document.body.dataset.art = isHd ? "hd" : "pixel";
    }
    if (CO.bounties) CO.bounties.updateHudDot();
    if (CO.cg) CO.cg.updateCgHudBadge();

    // Hardware badges inside room
    dom.rackUpgrades.innerHTML = "";
    for (const id of CO.state.ownedPermanent) {
      const it = C.items.find((x) => x.id === id);
      if (!it || it.category !== "hardware") continue;
      const li = document.createElement("li");
      li.className = "upgrade-chip";
      li.innerHTML = `<img src="${it.icon}" alt="" width="64" height="64"><span>${CO.escapeHtml(it.badge || it.name)}</span>`;
      dom.rackUpgrades.appendChild(li);
    }
  }

  function setStageVisuals(bgKey, speakerId, expr = "normal", companionId = null) {
    const bgSrcMap = {
      garage: "assets/bg/bg_garage.png",
      datacenter: "assets/bg/bg_datacenter.png",
      command: "assets/bg/bg_command.png",
    };
    const bgSrc = bgSrcMap[bgKey] || bgSrcMap.garage;
    if (dom.sceneBg.getAttribute("src") !== bgSrc) dom.sceneBg.src = bgSrc;

    currentSpeakerId = speakerId;
    currentCompanionId = companionId && companionId !== speakerId ? companionId : null;
    currentSpeakerExpr = expr || "normal";
    currentCompanionExpr = "normal";

    const isHd = CO.state.artStyle !== "pixel";
    document.body.dataset.art = isHd ? "hd" : "pixel";
    const sp = C.characters[speakerId] || C.characters.mikan;
    if (dom.sceneViewport) dom.sceneViewport.style.setProperty("--stage-accent", sp.accent);
    dom.activeSlot.style.setProperty("--card-accent", sp.accent);

    if (isHd && sp.portrait2d) {
      dom.speakerImg.src = getPortrait2d(sp, currentSpeakerExpr);
      dom.speakerImg.classList.add("art-hd");
      dom.activeSlot.classList.add("is-2d-card");
      dom.activeSlot.dataset.expr = currentSpeakerExpr;
      if (dom.activeTag) dom.activeTag.textContent = sp.name;
      if (dom.activeExprChip) dom.activeExprChip.textContent = EXPR_BADGES[currentSpeakerExpr] || EXPR_BADGES.normal;
    } else {
      dom.speakerImg.src = sp.sprites[expr] || sp.sprites.normal;
      dom.speakerImg.classList.remove("art-hd");
      dom.activeSlot.classList.remove("is-2d-card");
      delete dom.activeSlot.dataset.expr;
    }
    dom.speakerImg.alt = `${sp.name}（点击互动 / 赏 2D 立绘）`;

    dom.speakerBadge.style.setProperty("--speaker-accent", sp.accent);
    dom.speakerName.textContent = sp.name;
    dom.speakerRole.textContent = `${sp.title} · ${sp.roleTag}`;

    const b = CO.state.bonds[sp.id] ?? 10;
    dom.speakerBond.hidden = false;
    dom.speakerBondVal.textContent = `${b} (${CO.econ.getBondLevel(b).label})`;

    if (currentCompanionId && C.characters[currentCompanionId]) {
      const comp = C.characters[currentCompanionId];
      dom.companionSlot.style.setProperty("--card-accent", comp.accent);
      if (isHd && comp.portrait2d) {
        dom.companionImg.src = getPortrait2d(comp, "normal");
        dom.companionImg.classList.add("art-hd");
        dom.companionSlot.classList.add("is-2d-card");
        dom.companionSlot.dataset.expr = "normal";
        if (dom.companionTag) dom.companionTag.textContent = comp.name;
        if (dom.companionExprChip) dom.companionExprChip.textContent = EXPR_BADGES.normal;
      } else {
        dom.companionImg.src = comp.sprites.normal;
        dom.companionImg.classList.remove("art-hd");
        dom.companionSlot.classList.remove("is-2d-card");
        delete dom.companionSlot.dataset.expr;
      }
      dom.companionImg.alt = `${comp.name}（点击互动 / 赏 2D 立绘）`;
      dom.companionSlot.hidden = false;
    } else {
      dom.companionSlot.hidden = true;
    }
  }

  function setRetryChip(mode) {
    dom.retryIndicator.classList.remove("warn", "danger");
    if (mode === "story") dom.retryIndicator.textContent = "剧情对话";
    else if (mode === "ready") dom.retryIndicator.textContent = "重选机会：1 次";
    else if (mode === "last") {
      dom.retryIndicator.textContent = "⚠️ 重选最后 1 次";
      dom.retryIndicator.classList.add("warn");
    } else if (mode === "exhausted") {
      dom.retryIndicator.textContent = "已由伙伴救场";
      dom.retryIndicator.classList.add("danger");
    } else if (mode === "done") {
      dom.retryIndicator.textContent = "✅ 本步完成";
    }
  }

  function getAvailableHintsCount(speakerId) {
    const eff = CO.econ.effects();
    let total = CO.state.hintCards || 0;
    if (!CO.state.chapterFreeHintUsed && (eff.freeHintPerChapter > 0 || (CO.state.bonds[speakerId] || 0) >= 40)) {
      total += 1;
    }
    if (!CO.state.dailyHintUsed && eff.dailyHint > 0) {
      total += 1;
    }
    return total;
  }

  function consumeOneHint(speakerId) {
    const eff = CO.econ.effects();
    if (!CO.state.chapterFreeHintUsed && (eff.freeHintPerChapter > 0 || (CO.state.bonds[speakerId] || 0) >= 40)) {
      CO.state.chapterFreeHintUsed = true;
      return "免费章提示";
    }
    if (!CO.state.dailyHintUsed && eff.dailyHint > 0) {
      CO.state.dailyHintUsed = true;
      return "小黄鸭每日提示";
    }
    if ((CO.state.hintCards || 0) > 0) {
      CO.state.hintCards -= 1;
      return "请教券 ×1";
    }
    return null;
  }

  // ==================== STEP RENDERER (SHARED FOR MAIN / INCIDENT / REVIEW / MISTAKE) ====================
  function getActiveStepObject() {
    if (CO.state.phase === "incident" && CO.ephemeral.incidentQueue) {
      return CO.ephemeral.incidentQueue.steps[CO.ephemeral.incidentQueue.idx];
    }
    if (CO.state.phase === "review" && CO.ephemeral.reviewStep) {
      return CO.ephemeral.reviewStep.step;
    }
    if (CO.state.phase === "mistake_drill" && CO.ephemeral.mistakeQueue) {
      return CO.ephemeral.mistakeQueue.steps[CO.ephemeral.mistakeQueue.idx];
    }
    const ch = getCurrentChapter();
    return ch && ch.steps ? ch.steps[CO.state.stepIdx] : null;
  }

  function stepSupportsCli(step) {
    if (!step || !Array.isArray(step.options)) return false;
    const ok = step.options.find((o) => o.correct);
    return !!(ok && ok.kind === "cmd");
  }

  function syncAnswerModeUI(step) {
    const canCli = stepSupportsCli(step);
    const useCli = canCli && !!CO.state.typingChallengeMode;
    if (dom.btnToggleCli) {
      dom.btnToggleCli.hidden = !canCli || !CO.ephemeral.teachDismissed;
      dom.btnToggleCli.disabled = !!CO.ephemeral.stepLocked;
      dom.btnToggleCli.textContent = useCli ? "🖱️ 切回四选一" : "⌨️ 手敲盲打 (+50%)";
      dom.btnToggleCli.className = `pixel-btn btn-xs ${useCli ? "btn-amber" : "btn-slate"}`;
    }
    if (!CO.ephemeral.teachDismissed) {
      dom.choicesGrid.hidden = true;
      if (dom.cliInputBox) dom.cliInputBox.hidden = true;
      return;
    }
    if (useCli && dom.cliInputBox) {
      dom.choicesGrid.hidden = true;
      dom.cliInputBox.hidden = false;
      if (dom.cliInput && !CO.ephemeral.stepLocked) {
        dom.cliInput.disabled = false;
        window.setTimeout(() => dom.cliInput && dom.cliInput.focus(), 20);
      }
    } else {
      if (dom.cliInputBox) dom.cliInputBox.hidden = true;
      dom.choicesGrid.hidden = false;
    }
  }

  function renderExplainAnatomy(opt) {
    if (!dom.explainAnatomy || !dom.btnCopyCmd) return;
    dom.btnCopyCmd.dataset.cmd = opt.cmd || "";
    dom.btnCopyCmd.textContent = "📋 复制";
    if (opt.kind !== "cmd") {
      dom.explainAnatomy.hidden = true;
      dom.explainAnatomy.innerHTML = "";
      return;
    }
    const parts = CO.cmdAnatomy ? CO.cmdAnatomy(opt.cmd) : [];
    if (!parts.length) {
      dom.explainAnatomy.hidden = true;
      return;
    }
    dom.explainAnatomy.hidden = false;
    dom.explainAnatomy.innerHTML =
      `<span class="anatomy-lead">🔬 命令拆解：</span>` +
      parts
        .map(
          (p) =>
            `<span class="anatomy-chip kind-${CO.escapeHtml(p.kind)}" title="${CO.escapeHtml(p.tip)}"><code>${CO.escapeHtml(p.token)}</code><small>${CO.escapeHtml(p.tip)}</small></span>`
        )
        .join("");
  }

  function renderStepUI(step, contextMeta) {
    closeCharMenu();
    stopBossTimer();
    CO.ephemeral.stepLocked = false;
    CO.ephemeral.wrongIndices = new Set();
    CO.ephemeral.hintUsedThisStep = false;
    CO.ephemeral.shuffledOptions = CO.shuffleArray(step.options);

    setStageVisuals(contextMeta.bg, step.speaker, "normal", step.companion || null);

    dom.officeViewport.hidden = true;
    dom.offlineBanner.hidden = true;
    dom.btnOfficeStartDay.hidden = true;
    dom.btnOfficeResume.hidden = true;
    dom.btnOpenArcade.hidden = true;
    dom.btnIntermissionShop.hidden = true;
    dom.btnNext.hidden = true;
    dom.hintBanner.hidden = true;
    dom.explainBanner.hidden = true;
    if (dom.explainAnatomy) {
      dom.explainAnatomy.hidden = true;
      dom.explainAnatomy.innerHTML = "";
    }
    if (dom.cliInput) {
      dom.cliInput.value = "";
      dom.cliInput.disabled = false;
    }
    if (dom.cliFeedback) {
      dom.cliFeedback.hidden = true;
      dom.cliFeedback.textContent = "";
    }
    dom.terminalScreen.classList.remove("err");

    dom.missionModule.textContent = contextMeta.moduleLabel;
    const d = step.difficulty || 1;
    dom.diffChip.textContent = `${step.boss ? "🔥 BOSS · " : ""}难度 ${"★".repeat(d)}${"☆".repeat(3 - d)}`;
    dom.missionTask.textContent = step.topic;
    dom.terminalTitle.textContent = `root@cloud-ops:~# [${step.id}]`;
    dom.terminalCode.textContent = `$ # ${step.topic}\n$ _  <-- 请根据右侧场景与下方提示选择或输入正确指令`;
    setRetryChip("ready");
    dom.stepBadge.textContent = contextMeta.stepBadge;

    // References footer inside terminal card
    if (contextMeta.refs && contextMeta.refs.length) {
      dom.panelRefs.hidden = false;
      dom.panelRefs.innerHTML =
        `<span>📚 自学拓展：</span>` +
        contextMeta.refs
          .map((rk) => C.resources[rk])
          .filter(Boolean)
          .map((r) => `<a href="${CO.escapeHtml(r.url)}" target="_blank" rel="noopener">${CO.escapeHtml(r.name)}</a>`)
          .join("");
    } else {
      dom.panelRefs.hidden = true;
    }

    // Scenario & Prompt
    dom.scenarioLine.hidden = false;
    dom.scenarioLine.innerHTML = CO.linkGlossaryTerms(step.scenario, step.terms);
    renderDialogueText(step.prompt, step.terms, true);

    // Choices rendered underneath
    renderChoices(CO.ephemeral.shuffledOptions);

    // Beginner vs Advanced Mode for Teach Card
    const isBeginner = !CO.state.advancedMode;
    CO.ephemeral.teachDismissed = !isBeginner;
    if (CO.bgm && step.boss) CO.bgm.syncScene(CO.state.phase, CO.state.chapterIdx, true);

    dom.teachTitle.textContent = `📘 ${step.teach.title}`;
    dom.teachBody.innerHTML = CO.linkGlossaryTerms(step.teach.body, step.terms);

    if (isBeginner) {
      dom.teachCard.hidden = false;
      dom.choicesGrid.hidden = true;
      if (dom.cliInputBox) dom.cliInputBox.hidden = true;
      if (dom.btnToggleCli) dom.btnToggleCli.hidden = true;
      dom.btnOpenTeachMini.hidden = true;
      dom.btnUseHint.hidden = true;
    } else {
      dom.teachCard.hidden = true;
      dom.btnOpenTeachMini.hidden = false;
      updateHintBtnUI(step.speaker);
      syncAnswerModeUI(step);
      if (step.boss && CO.state.phase === "step") {
        startBossTimer(step);
      }
    }
  }

  function updateHintBtnUI(speakerId) {
    const cnt = getAvailableHintsCount(speakerId);
    dom.btnUseHint.hidden = false;
    dom.hintCountText.textContent = String(cnt);
    dom.btnUseHint.disabled = cnt <= 0 || CO.ephemeral.hintUsedThisStep || CO.ephemeral.stepLocked;
  }

  function startBossTimer(step) {
    stopBossTimer();
    CO.ephemeral.bossSecondsLeft = 90;
    dom.bossTimerPill.hidden = false;
    dom.bossTimerPill.textContent = `⏱ 90s`;
    CO.ephemeral.bossTimerId = window.setInterval(() => {
      if (CO.ephemeral.stepLocked) {
        stopBossTimer();
        return;
      }
      CO.ephemeral.bossSecondsLeft -= 1;
      dom.bossTimerPill.textContent = `⏱ ${CO.ephemeral.bossSecondsLeft}s`;
      if (CO.ephemeral.bossSecondsLeft <= 0) {
        stopBossTimer();
        // Timeout counts as picking a wrong answer
        const wrongIdx = CO.ephemeral.shuffledOptions.findIndex(
          (o, i) => !o.correct && !CO.ephemeral.wrongIndices.has(i)
        );
        if (wrongIdx !== -1) handleChoice(wrongIdx, true);
      }
    }, 1000);
  }

  function renderChoices(options) {
    dom.choicesGrid.innerHTML = "";
    const letters = ["A", "B", "C", "D"];
    options.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.dataset.idx = String(idx);
      const isText = opt.kind === "text";
      btn.innerHTML = `<span class="choice-key">${letters[idx]}</span><span class="${
        isText ? "choice-text" : "choice-code"
      }">${CO.escapeHtml(opt.cmd)}</span>`;
      btn.addEventListener("click", () => handleChoice(idx));
      dom.choicesGrid.appendChild(btn);
    });
  }

  // ==================== CHOICE & 1-RETRY / HP / RESCUE / CLI LOGIC ====================
  function submitCliCommand() {
    if (CO.ephemeral.stepLocked || !CO.ephemeral.teachDismissed) return;
    const step = getActiveStepObject();
    if (!step || !dom.cliInput) return;
    const raw = dom.cliInput.value.trim();
    if (!raw) {
      if (dom.cliFeedback) {
        dom.cliFeedback.hidden = false;
        dom.cliFeedback.textContent = "请先输入命令再按回车执行（不记得可点「🔍 词数/首词提示」或切回四选一）";
      }
      return;
    }
    const correctIdx = CO.ephemeral.shuffledOptions.findIndex((o) => o.correct);
    const correctOpt = CO.ephemeral.shuffledOptions[correctIdx];
    if (!correctOpt) return;

    const userNorm = CO.normalizeCmd(raw);
    const targetNorm = CO.normalizeCmd(correctOpt.cmd);
    if (userNorm === targetNorm) {
      if (dom.cliFeedback) dom.cliFeedback.hidden = true;
      handleChoice(correctIdx, false, true);
      return;
    }

    const wrongIdx = CO.ephemeral.shuffledOptions.findIndex(
      (o, i) => !o.correct && !CO.ephemeral.wrongIndices.has(i)
    );
    if (wrongIdx !== -1) {
      handleChoice(wrongIdx, false, false, raw);
    }
  }

  function showCliHint() {
    const step = getActiveStepObject();
    if (!step || !dom.cliFeedback) return;
    const ok = step.options.find((o) => o.correct);
    if (!ok) return;
    const parts = ok.cmd.trim().split(/\s+/);
    CO.SFX.click();
    dom.cliFeedback.hidden = false;
    dom.cliFeedback.textContent = `🔍 盲打提示：共 ${parts.length} 段词元，主命令以 \`${parts[0]}\` 开头${parts.length > 1 ? `（第 2 段以 ${parts[1].slice(0, 2)}... 开头）` : ""}。`;
  }

  function handleChoice(idx, isTimeout = false, isCliTyped = false, cliAttempt = null) {
    if (CO.ephemeral.stepLocked || !CO.ephemeral.teachDismissed) return;
    if (CO.ephemeral.wrongIndices.has(idx)) return;
    finishTypewriterNow();

    const step = getActiveStepObject();
    if (!step) return;
    const ch = getCurrentChapter();
    const bgKey = ch.bg;
    const picked = CO.ephemeral.shuffledOptions[idx];
    const buttons = Array.from(dom.choicesGrid.querySelectorAll(".choice-btn"));

    if (picked.correct) {
      stopBossTimer();
      CO.ephemeral.stepLocked = true;
      const isFirstTry = CO.ephemeral.wrongIndices.size === 0;

      let gainInfo = { money: 0, xp: 0 };
      if (CO.state.phase === "step") {
        gainInfo = CO.econ.rewardForStep(step, isFirstTry, false);
        if (isFirstTry && CO.bounties) CO.bounties.record("first_try_steps", 1);
        if (!CO.state.solvedSteps[step.id]) {
          CO.state.solvedSteps[step.id] = { status: isFirstTry ? "first" : "retry" };
          if (isFirstTry) CO.state.stats.firstTry += 1;
          else CO.state.stats.retryWin += 1;
        }
        CO.state.stepsSinceIncident += 1;
      } else if (CO.state.phase === "review") {
        const half = Math.round((CO.DIFF_REWARD[step.difficulty || 1] || 80) * 0.5);
        CO.econ.addMoney(half);
        const xpG = CO.econ.addXp(15);
        gainInfo = { money: half, xp: xpG };
      } else if (CO.state.phase === "mistake_drill") {
        if (isFirstTry) {
          CO.econ.addMoney(50);
          const xpG = CO.econ.addXp(25);
          gainInfo = { money: 50, xp: xpG };
          if (CO.state.wrongHistory && CO.state.wrongHistory[step.id]) {
            CO.state.wrongHistory[step.id].mastered = true;
          }
          CO.state.solvedSteps[step.id] = { status: "mastered" };
          CO.state.mistakesCleared = (CO.state.mistakesCleared || 0) + 1;
          if (CO.bounties) CO.bounties.record("term_or_mistake", 1);
        } else {
          const xpG = CO.econ.addXp(10);
          gainInfo = { money: 0, xp: xpG };
        }
      } else if (CO.state.phase === "incident") {
        const xpG = CO.econ.addXp(15);
        gainInfo = { money: 0, xp: xpG };
      }

      if (isCliTyped) {
        const extraMoney = Math.max(25, Math.round(gainInfo.money * 0.5));
        const extraXp = CO.econ.addXp(Math.max(10, Math.round((step.difficulty || 1) * 10)));
        CO.econ.addMoney(extraMoney);
        gainInfo.money += extraMoney;
        gainInfo.xp += extraXp;
        CO.state.cliTypedCount = (CO.state.cliTypedCount || 0) + 1;
        if (CO.bounties) CO.bounties.record("cli_typing_win", 1);
      }

      CO.econ.addBond(step.speaker, 6);
      if (step.companion && step.companion !== step.speaker) {
        CO.econ.addBond(step.companion, 3);
      }
      CO.ach.checkAll();

      buttons.forEach((b, i) => {
        b.disabled = true;
        if (i === idx) b.classList.add("is-correct");
      });
      if (dom.cliInput) dom.cliInput.disabled = true;
      dom.btnUseHint.disabled = true;
      if (dom.btnToggleCli) dom.btnToggleCli.disabled = true;

      dom.hintBanner.hidden = true;
      dom.explainBanner.hidden = false;
      const prefix = CO.state.phase === "incident"
        ? `✅ 排障步骤成功！${isCliTyped ? "⌨️ 盲打加成 " : ""}(+${gainInfo.xp} XP)`
        : CO.state.phase === "mistake_drill"
        ? (isFirstTry ? `📕 错题成功攻克！+¥${gainInfo.money} · +${gainInfo.xp} XP` : `✅ 错题复习通过 (+${gainInfo.xp} XP)`)
        : isFirstTry
        ? `✅ ${isCliTyped ? "⌨️ 盲打一次命中 (+50%)！" : "一次命中！"} +¥${gainInfo.money} · +${gainInfo.xp} XP`
        : `✅ 重选通过！+¥${gainInfo.money} · +${gainInfo.xp} XP`;
      dom.explainTitle.textContent = prefix;
      dom.explainCmd.textContent = picked.cmd;
      dom.explainText.innerHTML = CO.linkGlossaryTerms(picked.explain, step.terms);
      renderExplainAnatomy(picked);

      dom.terminalScreen.classList.remove("err");
      dom.terminalCode.textContent = picked.terminalOut;
      setStageVisuals(bgKey, step.speaker, "happy", step.companion || null);
      triggerHappyHop();
      setRetryChip("done");

      renderDialogueText(picked.feedback, step.terms, true);
      if (gainInfo.money > 0) spawnFloatText(`+¥${gainInfo.money}`, "money");
      else spawnFloatText(`+${gainInfo.xp} XP`, "xp");
      CO.SFX.coin();

      dom.btnNext.hidden = false;
      dom.btnNext.textContent = CO.state.phase === "review"
        ? "返回办公室 ▶"
        : CO.state.phase === "mistake_drill"
        ? "下一道错题 ▶"
        : "继续下一步 ▶";
      if (CO.time) CO.time.advance(1);
      renderHUD();
      CO.saveGame();
      return;
    }

    // ---- WRONG ANSWER ----
    CO.ephemeral.wrongIndices.add(idx);
    CO.state.stats.wrongCount += 1;
    CO.state.combo = 0;
    CO.state.chapterAllFirstTry = false;

    if (CO.state.phase === "step") {
      if (!CO.state.wrongHistory) CO.state.wrongHistory = {};
      const prev = CO.state.wrongHistory[step.id] || { wrongs: 0, mastered: false };
      CO.state.wrongHistory[step.id] = { wrongs: prev.wrongs + 1, mastered: false };
    }

    buttons[idx].classList.add("is-wrong");
    buttons[idx].disabled = true;

    let absorbed = false;
    if (CO.state.shields > 0) {
      CO.state.shields -= 1;
      absorbed = true;
      spawnFloatText("⚡ 护盾抵伤!", "shield");
      CO.SFX.shield();
    } else {
      CO.state.hp = Math.max(0, CO.state.hp - 1);
      CO.state.chapterNoDamage = false;
      spawnFloatText("-1 HP", "dmg");
      triggerDamageFX();
      CO.SFX.error();
    }

    setStageVisuals(bgKey, step.speaker, "shock", step.companion || null);
    dom.terminalScreen.classList.add("err");
    const cmdLine = isTimeout ? "[TIMEOUT] 90 秒 Boss 限时耗尽！" : cliAttempt ? `$ ${cliAttempt}` : `$ ${picked.cmd}`;
    const diagMsg = cliAttempt
      ? `命令与标准写法不一致！${step.hint}`
      : picked.errorHint;
    dom.terminalCode.textContent = `${cmdLine}\n[ERROR] 执行未达预期！\n[DIAG]  ${diagMsg}`;

    if (CO.state.hp <= 0) {
      stopBossTimer();
      CO.ephemeral.stepLocked = true;
      buttons.forEach((b) => (b.disabled = true));
      renderHUD();
      CO.saveGame();
      CO.dialogs.showGameOver();
      return;
    }

    if (CO.ephemeral.wrongIndices.size === 1) {
      setRetryChip("last");
      dom.hintBanner.hidden = false;
      dom.hintTitle.textContent = absorbed
        ? "⚡ 护盾替你挡下 1 伤害！仅剩最后 1 次重选机会"
        : `⚠️ 踩坑！HP -1（当前 ${CO.state.hp}/${CO.econ.maxHp()}）· 仅剩 1 次重选机会`;
      dom.hintMsg.innerHTML = CO.linkGlossaryTerms(diagMsg, step.terms);
      if (cliAttempt && dom.cliFeedback) {
        dom.cliFeedback.hidden = false;
        dom.cliFeedback.textContent = "命令未匹配！再检查一下拼写或参数，也可点「🔍 提示」或切回四选一。";
      }
      if (CO.state.advancedMode && step.boss && CO.state.phase === "step" && !CO.ephemeral.bossTimerId) {
        startBossTimer(step);
      }
      renderHUD();
      CO.saveGame();
    } else {
      // 2nd wrong -> Partner Rescue!
      stopBossTimer();
      CO.ephemeral.stepLocked = true;
      dom.btnUseHint.disabled = true;
      if (dom.cliInput) dom.cliInput.disabled = true;
      if (dom.btnToggleCli) dom.btnToggleCli.disabled = true;

      const correctIdx = CO.ephemeral.shuffledOptions.findIndex((o) => o.correct);
      const correctOpt = CO.ephemeral.shuffledOptions[correctIdx];
      buttons.forEach((b, i) => {
        b.disabled = true;
        if (i === correctIdx) b.classList.add("is-correct");
      });

      let rescueInfo = { money: 0, xp: 5 };
      if (CO.state.phase === "step") {
        rescueInfo = CO.econ.rewardForStep(step, false, true);
        if (!CO.state.solvedSteps[step.id]) {
          CO.state.solvedSteps[step.id] = { status: "rescue" };
          CO.state.stats.rescue += 1;
        }
        CO.state.stepsSinceIncident += 1;
      }

      const spName = C.characters[step.speaker].name;
      setRetryChip("exhausted");
      dom.hintBanner.hidden = false;
      dom.hintTitle.textContent = absorbed
        ? `⚡ 重选已用尽（护盾挡伤）· ${spName} 出手救场`
        : `💥 重选已用尽！HP -1（当前 ${CO.state.hp}/${CO.econ.maxHp()}）· ${spName} 出手救场`;
      dom.hintMsg.innerHTML = CO.linkGlossaryTerms(diagMsg, step.terms);

      dom.explainBanner.hidden = false;
      dom.explainTitle.textContent = `🛟 ${spName} 帮你补救执行了正确指令（无资金奖励，+${rescueInfo.xp} XP）`;
      dom.explainCmd.textContent = correctOpt.cmd;
      dom.explainText.innerHTML = CO.linkGlossaryTerms(correctOpt.explain, step.terms);
      renderExplainAnatomy(correctOpt);

      dom.terminalScreen.classList.remove("err");
      dom.terminalCode.textContent = `# [${spName} 紧急接管]\n${correctOpt.terminalOut}`;
      renderDialogueText("别慌，这次我先帮你把环境救回来，记住这条正确写法，下回一定能一把过！", [], true);

      dom.btnNext.hidden = false;
      dom.btnNext.textContent = CO.state.phase === "review"
        ? "返回办公室 ▶"
        : CO.state.phase === "mistake_drill"
        ? "下一道错题 ▶"
        : "记住了，继续 ▶";
      renderHUD();
      CO.saveGame();
    }
  }

  // ==================== MAIN FLOW CONTROLLER ====================
  function renderCurrentPhase() {
    closeCharMenu();
    renderHUD();
    const phase = CO.state.phase;
    if (phase === "title") {
      dom.titleOverlay.hidden = false;
      return;
    }

    dom.titleOverlay.hidden = true;
    const ch = getCurrentChapter();

    if (phase === "office") {
      stopBossTimer();
      CO.office.render();
      return;
    }

    dom.officeViewport.hidden = true;
    dom.offlineBanner.hidden = true;
    dom.btnOfficeStartDay.hidden = true;
    dom.btnOfficeResume.hidden = true;
    dom.btnOpenArcade.hidden = true;
    dom.btnTeachReady.blur();

    if (phase === "intro") {
      stopBossTimer();
      const line = ch.introDialogue[CO.state.introIdx] || ch.introDialogue[0];
      setStageVisuals(ch.bg, line.speaker, line.expr || "normal", line.companion || null);
      dom.missionModule.textContent = `第 ${ch.num} 章 · ${ch.moduleTag}`;
      dom.diffChip.textContent = "新章开启";
      dom.missionTask.textContent = ch.title;
      dom.terminalTitle.textContent = `${ch.id}-briefing :: ${ch.dayLabel}`;
      const goalsText = (ch.learnGoals || []).map((g, i) => `  ${i + 1}. ${g}`).join("\n");
      dom.terminalCode.textContent = `$ cat ./chapter_${ch.num}_goals.txt\n${goalsText}\n\n[INFO] 共 ${ch.steps.length} 道企业实战工单`;
      dom.panelRefs.hidden = false;
      dom.panelRefs.innerHTML =
        `<span>📚 推荐仓库：</span>` +
        (ch.refs || [])
          .map((rk) => C.resources[rk])
          .filter(Boolean)
          .map((r) => `<a href="${CO.escapeHtml(r.url)}" target="_blank" rel="noopener">${CO.escapeHtml(r.name)}</a>`)
          .join("");
      setRetryChip("story");
      dom.stepBadge.textContent = `第 ${ch.num} 章 · 开场 (${CO.state.introIdx + 1}/${ch.introDialogue.length})`;

      dom.scenarioLine.hidden = true;
      dom.teachCard.hidden = true;
      dom.hintBanner.hidden = true;
      dom.explainBanner.hidden = true;
      dom.choicesGrid.hidden = true;
      if (dom.cliInputBox) dom.cliInputBox.hidden = true;
      if (dom.btnToggleCli) dom.btnToggleCli.hidden = true;
      dom.btnOpenTeachMini.hidden = true;
      dom.btnUseHint.hidden = true;
      dom.btnIntermissionShop.hidden = true;
      dom.btnNext.hidden = false;
      dom.btnNext.textContent = CO.state.introIdx < ch.introDialogue.length - 1 ? "继续对话 ▶" : "进入实战工单 ▶";
      renderDialogueText(line.text);
      return;
    }

    if (phase === "step") {
      const step = ch.steps[CO.state.stepIdx];
      renderStepUI(step, {
        bg: ch.bg,
        moduleLabel: `第 ${ch.num} 章 · ${step.topic}`,
        stepBadge: `第 ${ch.num} 章 · 第 ${CO.state.stepIdx + 1}/${ch.steps.length} 题`,
        refs: ch.refs,
      });
      return;
    }

    if (phase === "outro") {
      stopBossTimer();
      const out = ch.outroDialogue;
      setStageVisuals(ch.bg, out.speaker, out.expr || "happy", ch.lead !== out.speaker ? ch.lead : null);
      dom.missionModule.textContent = `第 ${ch.num} 章 · 验收通过`;
      dom.diffChip.textContent = CO.state.chapterAllFirstTry ? "🌟 三星完美" : "✅ 本章通关";
      dom.missionTask.textContent = `已完成：${ch.title}`;
      dom.terminalTitle.textContent = "chapter-complete :: OK";
      dom.terminalCode.textContent = `$ check-status --chapter=${ch.num}\n[PASS] 本章全部工单已归档到「命令图鉴」！\n[REWARD] 章节经验 +100 XP${
        CO.state.chapterAllFirstTry ? "\n[STAR] 三星全一命通过额外奖 +¥500！" : ""
      }`;
      setRetryChip("done");
      dom.stepBadge.textContent = `第 ${ch.num} 章 · 休整结算`;
      dom.scenarioLine.hidden = true;
      dom.teachCard.hidden = true;
      dom.hintBanner.hidden = true;
      dom.explainBanner.hidden = true;
      dom.choicesGrid.hidden = true;
      if (dom.cliInputBox) dom.cliInputBox.hidden = true;
      if (dom.btnToggleCli) dom.btnToggleCli.hidden = true;
      dom.btnOpenTeachMini.hidden = true;
      dom.btnUseHint.hidden = true;
      dom.btnIntermissionShop.hidden = false;
      dom.btnNext.hidden = false;
      dom.btnNext.textContent =
        CO.state.chapterIdx < getChaptersSorted().length - 1 ? "下班日结 & 明日安排 ▶" : "查看终章大结局 🏆";
      renderDialogueText(out.text);
      CO.SFX.chapterClear();
      return;
    }

    if (phase === "incident") {
      CO.incidents.renderStep();
      return;
    }

    if (phase === "review") {
      const rev = CO.ephemeral.reviewStep;
      renderStepUI(rev.step, {
        bg: ch.bg,
        moduleLabel: `同事切磋复习 · ${rev.step.topic}`,
        stepBadge: "办公室复习题（半价酬劳 +15 XP）",
        refs: [],
      });
      return;
    }

    if (phase === "mistake_drill" && CO.ephemeral.mistakeQueue) {
      const mq = CO.ephemeral.mistakeQueue;
      const st = mq.steps[mq.idx];
      renderStepUI(st, {
        bg: mq.bgs[mq.idx] || ch.bg,
        moduleLabel: `📕 错题专项复训 · ${st.topic}`,
        stepBadge: `错题复训 ${mq.idx + 1}/${mq.steps.length}（一次命中 +¥50）`,
        refs: [],
      });
      return;
    }

    if (phase === "complete") {
      CO.dialogs.showVictory();
    }
  }

  function advanceFlow() {
    if (CO.state.phase === "title" || CO.state.phase === "office") return;
    finishTypewriterNow();
    CO.SFX.click();

    if (CO.state.phase === "incident") {
      CO.incidents.advance();
      return;
    }

    if (CO.state.phase === "review") {
      if (!CO.ephemeral.stepLocked) return;
      CO.ephemeral.reviewStep = null;
      setPhase("office");
      CO.saveGame();
      renderCurrentPhase();
      return;
    }

    if (CO.state.phase === "mistake_drill") {
      if (!CO.ephemeral.stepLocked) return;
      const mq = CO.ephemeral.mistakeQueue;
      if (mq && mq.idx < mq.steps.length - 1) {
        mq.idx += 1;
        renderCurrentPhase();
        return;
      }
      const resumePhase = (mq && mq.returnPhase) || "step";
      CO.ephemeral.mistakeQueue = null;
      CO.toast("📕 本轮错题复训完成！", "已重回主线/办公室继续推进。", "ach");
      setPhase(resumePhase === "mistake_drill" ? "step" : resumePhase);
      CO.saveGame();
      renderCurrentPhase();
      return;
    }

    const list = getChaptersSorted();
    const ch = list[CO.state.chapterIdx];

    if (CO.state.phase === "intro") {
      if (CO.state.introIdx < ch.introDialogue.length - 1) {
        CO.state.introIdx += 1;
      } else {
        setPhase("step");
        CO.state.stepIdx = 0;
      }
      CO.saveGame();
      renderCurrentPhase();
      return;
    }

    if (CO.state.phase === "step") {
      if (!CO.ephemeral.stepLocked) return;

      // Check random incident BEFORE advancing to next step!
      if (CO.state.stepIdx < ch.steps.length - 1 && CO.incidents.maybeTrigger()) {
        return;
      }

      if (CO.state.stepIdx < ch.steps.length - 1) {
        CO.state.stepIdx += 1;
      } else {
        // Chapter finished!
        if (!CO.state.clearedChapters.includes(ch.id)) {
          CO.state.clearedChapters.push(ch.id);
        }
        CO.econ.addXp(100);
        if (CO.state.chapterAllFirstTry) {
          CO.econ.addMoney(500);
          CO.ach.unlock("star_chapter");
          CO.toast("🌟 三星完美通关！", `${ch.title} 全程零失误，额外奖励 +¥500！`, "combo");
        }
        if (CO.state.chapterNoDamage) {
          CO.ach.unlock("no_damage_ch");
        }
        CO.ach.checkAll();
        setPhase("outro");
      }
      CO.saveGame();
      renderCurrentPhase();
      return;
    }

    if (CO.state.phase === "outro") {
      if (CO.state.chapterIdx < list.length - 1) {
        CO.dialogs.showDailySettlement();
      } else {
        setPhase("complete");
        CO.saveGame();
        CO.dialogs.showVictory();
      }
    }
  }

  function enterGame(patch = {}) {
    stopBossTimer();
    Object.assign(CO.state, patch);
    CO.state.started = true;
    dom.titleOverlay.hidden = true;
    if (!CO.state.phase || CO.state.phase === "title") {
      setPhase("intro");
    } else {
      setPhase(CO.state.phase);
    }
    CO.saveGame();
    renderCurrentPhase();
  }

  function openBacklog() {
    const dlg = $("backlog-dialog");
    const body = $("backlog-body");
    if (!dlg || !body) return;
    CO.SFX.click();
    if (backlogEntries.length === 0) {
      body.innerHTML = `<div class="codex-empty">暂时还没有对话记录，先推进剧情或点角色互动吧~</div>`;
    } else {
      body.innerHTML = backlogEntries
        .slice()
        .reverse()
        .map(
          (item) => `
          <article class="backlog-item" style="--bl-accent:${item.accent}">
            <div class="backlog-head">
              <strong style="color:${item.accent}">${CO.escapeHtml(item.speaker)}</strong>
              ${item.badge ? `<span class="backlog-tag">${CO.escapeHtml(item.badge)}</span>` : ""}
            </div>
            <p>${CO.formatInlineMarkdown(item.text)}</p>
          </article>
        `
        )
        .join("");
    }
    dlg.showModal();
  }

  function toggleHideUI(force) {
    if (CO.state.phase === "title" || CO.state.phase === "office") return;
    closeCharMenu();
    const next = typeof force === "boolean" ? force : !document.body.classList.contains("ui-hidden");
    document.body.classList.toggle("ui-hidden", next);
    if (dom.btnRestoreUi) dom.btnRestoreUi.hidden = !next;
  }

  function toggleTerminalCollapse() {
    if (!dom.missionPanel || !dom.btnToggleTerm) return;
    CO.SFX.click();
    const collapsed = dom.missionPanel.classList.toggle("is-collapsed");
    dom.btnToggleTerm.textContent = collapsed ? "展开 ▢" : "收起 ▾";
  }

  CO.stage = {
    dom,
    setPhase,
    enterGame,
    getChaptersSorted,
    getCurrentChapter,
    getTotalSteps,
    renderHUD,
    setStageVisuals,
    renderCurrentPhase,
    renderStepUI,
    advanceFlow,
    handleChoice,
    finishTypewriterNow,
    spawnFloatText,
    showTermPopover,
    hideTermPopover,
    onSpriteClick,
    closeCharMenu,
    showStageBubble,
    openBacklog,
    toggleHideUI,
    toggleTerminalCollapse,
    submitCliCommand,
    showCliHint,
    toggleCliMode() {
      const step = getActiveStepObject();
      if (!step || CO.ephemeral.stepLocked) return;
      CO.SFX.click();
      CO.state.typingChallengeMode = !CO.state.typingChallengeMode;
      syncAnswerModeUI(step);
      CO.saveGame();
    },
    toggleArtStyle() {
      CO.SFX.click();
      CO.state.artStyleUserSet = true;
      CO.state.artStyle = CO.state.artStyle === "pixel" ? "hd" : "pixel";
      CO.saveGame();
      renderHUD();
      if (CO.state.phase !== "title" && CO.state.phase !== "office") {
        renderCurrentPhase();
      }
      CO.toast(
        CO.state.artStyle === "hd" ? "🎨 已切换为 2D 精绘立绘舞台" : "👾 已切换为复古像素立绘舞台",
        "随时可在顶部按钮或设置面板切回。"
      );
    },
    startMistakeDrill() {
      const hist = CO.state.wrongHistory || {};
      const pendingIds = Object.keys(hist).filter((id) => hist[id] && !hist[id].mastered);
      if (pendingIds.length === 0) {
        CO.toast("📕 错题本全清！", "当前没有待攻克的错题，继续保持！", "ach");
        return false;
      }
      const allChs = getChaptersSorted();
      const steps = [];
      const bgs = [];
      allChs.forEach((chap) => {
        (chap.steps || []).forEach((st) => {
          if (pendingIds.includes(st.id)) {
            steps.push(st);
            bgs.push(chap.bg);
          }
        });
      });
      if (steps.length === 0) return false;
      const returnPhase = ["intro", "step", "outro", "office"].includes(CO.state.phase) ? CO.state.phase : "step";
      CO.ephemeral.mistakeQueue = {
        steps: steps.slice(0, 10),
        bgs: bgs.slice(0, 10),
        idx: 0,
        returnPhase,
      };
      setPhase("mistake_drill");
      CO.saveGame();
      renderCurrentPhase();
      return true;
    },
    onTeachReady() {
      CO.SFX.click();
      CO.ephemeral.teachDismissed = true;
      dom.teachCard.hidden = true;
      const step = getActiveStepObject();
      if (step) {
        updateHintBtnUI(step.speaker);
        syncAnswerModeUI(step);
        if (step.boss && CO.state.advancedMode && CO.state.phase === "step") {
          startBossTimer(step);
        }
      } else {
        dom.choicesGrid.hidden = false;
      }
    },
    onToggleMiniTeach() {
      CO.SFX.click();
      dom.teachCard.hidden = !dom.teachCard.hidden;
    },
    onUseHint() {
      const step = getActiveStepObject();
      if (!step || CO.ephemeral.stepLocked || CO.ephemeral.hintUsedThisStep) return;
      const usedSrc = consumeOneHint(step.speaker);
      if (!usedSrc) return;

      CO.ephemeral.hintUsedThisStep = true;
      CO.SFX.shield();
      updateHintBtnUI(step.speaker);

      // Strike out 1 unpicked wrong option
      const btns = Array.from(dom.choicesGrid.querySelectorAll(".choice-btn"));
      const candidateIdx = CO.ephemeral.shuffledOptions.findIndex(
        (o, i) => !o.correct && !CO.ephemeral.wrongIndices.has(i)
      );
      if (candidateIdx !== -1) {
        CO.ephemeral.wrongIndices.add(candidateIdx);
        btns[candidateIdx].classList.add("is-wrong");
        btns[candidateIdx].disabled = true;
      }

      dom.hintBanner.hidden = false;
      dom.hintTitle.textContent = `💡 排障锦囊（消耗：${usedSrc}，已帮你排除 1 个干扰项）`;
      dom.hintMsg.innerHTML = CO.linkGlossaryTerms(step.hint, step.terms);
      CO.saveGame();
    },
    get isTyping() {
      return isTyping;
    },
  };
})();
