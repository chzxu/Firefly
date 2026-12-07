/* ============================================================================
 * 《机房物语：云端筑梦录》v2 — 商店/背包、伙伴、图鉴、成就、设置、日结、结局弹窗
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  let activeShopTab = "consumable";
  let activeCodexTab = "cmds";
  let codexSearchQuery = "";
  let codexDomain = "all";
  let mistakeFilter = "pending";

  // ==================== 1. 商店与背包 ====================
  function openShop(tab = null) {
    if (tab) activeShopTab = tab;
    CO.SFX.click();
    const msgEl = $("shop-msg");
    msgEl.textContent = "";
    msgEl.classList.remove("err");
    renderShopTabs();
    renderShopBody();
    $("shop-dialog").showModal();
  }

  function setShopMessage(msg, isErr = false) {
    const msgEl = $("shop-msg");
    msgEl.textContent = msg;
    msgEl.classList.toggle("err", isErr);
  }

  function renderShopTabs() {
    document.querySelectorAll("#shop-tabs .tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeShopTab);
    });
  }

  function renderShopBody() {
    $("shop-money").textContent = String(CO.state.money);
    const body = $("shop-scroll-body");
    body.innerHTML = "";
    const curLv = CO.econ.getCompanyLevelInfo().cur.level;

    if (activeShopTab === "bag") {
      const grid = document.createElement("div");
      grid.className = "shop-grid";
      let any = false;

      // Bag consumables
      for (const [id, count] of Object.entries(CO.state.bag || {})) {
        if (!count || count <= 0) continue;
        const item = C.items.find((i) => i.id === id);
        if (!item) continue;
        any = true;
        const card = document.createElement("article");
        card.className = "shop-card";
        card.innerHTML = `
          <div class="shop-icon-wrap"><img src="${item.icon}" alt="" width="64" height="64"></div>
          <div class="shop-info">
            <h3>${CO.escapeHtml(item.name)} ×${count}</h3>
            <span class="shop-effect">${CO.escapeHtml(item.effectText)}</span>
            <p class="shop-desc">来自连击里程碑掉落或库存补给，点击即可立即使用！</p>
            <div class="shop-buy-row">
              <span class="price-tag">库存 ${count}</span>
              <button type="button" class="pixel-btn btn-emerald">使用回血</button>
            </div>
          </div>
        `;
        card.querySelector("button").addEventListener("click", () => useBagConsumable(item));
        grid.appendChild(card);
      }

      // Hint cards
      if (CO.state.hintCards > 0) {
        any = true;
        const it = C.items.find((i) => i.id === "hint_card");
        const card = document.createElement("article");
        card.className = "shop-card";
        card.innerHTML = `
          <div class="shop-icon-wrap"><img src="${it.icon}" alt="" width="64" height="64"></div>
          <div class="shop-info">
            <h3>请教券 ×${CO.state.hintCards}</h3>
            <span class="shop-effect">答题时点击「💡 提示」使用</span>
            <p class="shop-desc">可划掉 1 个错误选项并查看详细提示，不扣血。</p>
          </div>
        `;
        grid.appendChild(card);
      }

      // Gifts in bag
      for (const [id, count] of Object.entries(CO.state.gifts || {})) {
        if (!count || count <= 0) continue;
        const item = C.items.find((i) => i.id === id);
        if (!item) continue;
        any = true;
        const card = document.createElement("article");
        card.className = "shop-card";
        card.innerHTML = `
          <div class="shop-icon-wrap"><img src="${item.icon}" alt="" width="64" height="64"></div>
          <div class="shop-info">
            <h3>${CO.escapeHtml(item.name)} ×${count}</h3>
            <span class="shop-effect">${CO.escapeHtml(item.effectText)}</span>
            <p class="shop-desc">去「👥 伙伴」或办公室点击同事即可赠送！</p>
            <div class="shop-buy-row">
              <span></span>
              <button type="button" class="pixel-btn btn-cyan">去送礼 ▶</button>
            </div>
          </div>
        `;
        card.querySelector("button").addEventListener("click", () => {
          $("shop-dialog").close();
          openCrew();
        });
        grid.appendChild(card);
      }

      if (!any) {
        body.innerHTML = `<div class="codex-empty">背包空空如也~ 连续 3 次一次命中即可获得林夕赠送的冰美式，或在商店选购礼物！</div>`;
      } else {
        body.appendChild(grid);
      }
      return;
    }

    const list = C.items.filter((i) => i.category === activeShopTab);
    const grid = document.createElement("div");
    grid.className = "shop-grid";

    for (const item of list) {
      const ownedPerm = item.permanent && CO.state.ownedPermanent.includes(item.id);
      const lockedByLv = item.minLevel && curLv < item.minLevel;
      const boughtToday = CO.state.dailyBought[item.id] || 0;
      const limitReached = item.dailyLimit && boughtToday >= item.dailyLimit;
      const canAfford = CO.state.money >= item.price;

      const card = document.createElement("article");
      card.className = `shop-card${ownedPerm ? " owned" : ""}${lockedByLv ? " locked" : ""}`;

      let btnLabel = "购买";
      let btnClass = canAfford ? "btn-emerald" : "btn-slate";
      let disabled = false;

      if (ownedPerm) {
        btnLabel = "已拥有 ✓";
        btnClass = "btn-slate";
        disabled = true;
      } else if (lockedByLv) {
        btnLabel = `需公司 Lv.${item.minLevel}`;
        btnClass = "btn-slate";
        disabled = true;
      } else if (limitReached) {
        btnLabel = `今日限购 (${boughtToday}/${item.dailyLimit})`;
        btnClass = "btn-slate";
        disabled = true;
      } else if (item.category === "consumable") {
        btnLabel = `买并服用 (${boughtToday}/${item.dailyLimit})`;
      }

      card.innerHTML = `
        <div class="shop-icon-wrap"><img src="${item.icon}" alt="${CO.escapeHtml(item.name)}" width="64" height="64"></div>
        <div class="shop-info">
          <h3>${CO.escapeHtml(item.name)}</h3>
          <span class="shop-effect">${CO.escapeHtml(item.effectText)}</span>
          <p class="shop-desc">${CO.escapeHtml(item.desc)}</p>
          <div class="shop-buy-row">
            <span class="price-tag">¥${item.price}</span>
            <button type="button" class="pixel-btn ${btnClass}" ${disabled ? "disabled" : ""}>${btnLabel}</button>
          </div>
        </div>
      `;
      if (!disabled) {
        card.querySelector("button").addEventListener("click", () => buyItem(item));
      }
      grid.appendChild(card);
    }

    body.appendChild(grid);
  }

  function useBagConsumable(item) {
    const maxHp = CO.econ.maxHp();
    if (CO.state.hp >= maxHp) {
      CO.SFX.error();
      setShopMessage(`当前已经是满血 (${CO.state.hp}/${maxHp} HP) 啦，留着等掉血再喝吧！`, true);
      return;
    }
    CO.state.bag[item.id] -= 1;
    const before = CO.state.hp;
    CO.state.hp = Math.min(maxHp, CO.state.hp + (item.effects.heal || 1));
    CO.SFX.buy();
    CO.stage.spawnFloatText(`+${CO.state.hp - before} HP`, "heal");
    setShopMessage(`☕ 使用背包里的「${item.name}」成功！HP 恢复至 ${CO.state.hp}/${maxHp}。`);
    CO.stage.renderHUD();
    renderShopBody();
    CO.saveGame();
  }

  function buyItem(item) {
    const maxHp = CO.econ.maxHp();
    if (CO.state.money < item.price) {
      CO.SFX.error();
      setShopMessage(`橘子提醒：资金不足，还差 ¥${item.price - CO.state.money}！`, true);
      return;
    }

    if (item.category === "consumable") {
      if (CO.state.hp >= maxHp) {
        CO.SFX.error();
        setShopMessage(`当前已是满血状态 (${CO.state.hp}/${maxHp} HP)，不用浪费钱买回血补给啦！`, true);
        return;
      }
      const bought = CO.state.dailyBought[item.id] || 0;
      if (item.dailyLimit && bought >= item.dailyLimit) {
        CO.SFX.error();
        setShopMessage(`「${item.name}」今天已经买到上限啦！明天再来吧~`, true);
        return;
      }
      CO.state.money -= item.price;
      CO.state.dailyBought[item.id] = bought + 1;
      const before = CO.state.hp;
      CO.state.hp = Math.min(maxHp, CO.state.hp + (item.effects.heal || 1));
      CO.SFX.buy();
      CO.stage.spawnFloatText(`+${CO.state.hp - before} HP`, "heal");
      setShopMessage(`☕ 购入并享用「${item.name}」！HP 恢复至 ${CO.state.hp}/${maxHp}。`);
    } else if (item.id === "hint_card") {
      CO.state.money -= item.price;
      CO.state.hintCards = (CO.state.hintCards || 0) + 1;
      CO.SFX.buy();
      setShopMessage(`💡 购入 1 张请教券（当前共 ${CO.state.hintCards} 张）！`);
    } else if (item.permanent) {
      if (CO.state.ownedPermanent.includes(item.id)) return;
      CO.state.money -= item.price;
      CO.state.ownedPermanent.push(item.id);
      if (item.effects.shieldPerDay) CO.state.shields += item.effects.shieldPerDay;
      if (item.effects.maxHp) CO.state.hp = Math.min(CO.econ.maxHp(), CO.state.hp + item.effects.maxHp);
      CO.SFX.buy();
      CO.ach.checkAll();
      setShopMessage(
        `✨ 「${item.name}」已配置到位！${
          item.category === "furniture"
            ? "可在🏢办公室看到实体摆设！"
            : item.category === "hardware"
            ? "公司解锁独立机房后，即可在🖥️独立机房看到实机上架！"
            : ""
        }`
      );
      if (CO.state.phase === "office" && CO.office && CO.office.render) {
        CO.office.render();
      }
    } else if (item.category === "gift") {
      CO.state.money -= item.price;
      CO.state.gifts[item.id] = (CO.state.gifts[item.id] || 0) + 1;
      CO.SFX.buy();
      setShopMessage(`🎁 已把「${item.name}」放进礼物袋（当前 ×${CO.state.gifts[item.id]}），快去送给伙伴吧！`);
    }

    CO.stage.renderHUD();
    renderShopBody();
    CO.saveGame();
  }

  // ==================== 2. 伙伴档案 & 送礼 ====================
  function openCrew() {
    CO.SFX.click();
    $("crew-reaction").hidden = true;
    renderCrewBody();
    $("crew-dialog").showModal();
  }

  function renderCrewBody() {
    const giftsTotal = Object.values(CO.state.gifts || {}).reduce((a, b) => a + b, 0);
    $("gift-bag-pill").textContent = `礼物库存：${giftsTotal} 件`;
    const grid = $("crew-grid");
    grid.innerHTML = "";

    const giftItems = C.items.filter((i) => i.category === "gift" && (CO.state.gifts[i.id] || 0) > 0);

    Object.values(C.characters).forEach((ch) => {
      const joined = ch.joinChapter < 0 || CO.state.chapterIdx >= ch.joinChapter;
      const bond = CO.state.bonds[ch.id] ?? 10;
      const bLv = CO.econ.getBondLevel(bond);
      const card = document.createElement("article");
      card.className = "crew-card";
      card.style.setProperty("--accent", ch.accent);

      const joinTag =
        ch.joinChapter < 0
          ? "VIP 甲方客户"
          : joined
          ? "已入职在编"
          : `第 ${ch.joinChapter} 章入职`;

      card.innerHTML = `
        <div class="crew-top">
          <img class="crew-portrait${ch.portrait2d ? " art-hd is-clickable" : ""}" src="${ch.portrait2d || (bLv.lv >= 2 ? ch.sprites.happy : ch.sprites.normal)}" alt="${CO.escapeHtml(ch.name)}" width="384" height="456" title="点击欣赏 ${CO.escapeHtml(ch.name)} 2D 高清立绘">
          <div class="crew-meta">
            <h2>${CO.escapeHtml(ch.name)}</h2>
            <small>${CO.escapeHtml(ch.title)} · ${joinTag}</small>
            <div class="bond-bar-text">♥ 好感 ${bond} · ${bLv.label}</div>
          </div>
        </div>
        <p class="crew-bio">${CO.escapeHtml(ch.bio)}</p>
        <div class="crew-gift-row"></div>
      `;

      const portraitImg = card.querySelector(".crew-portrait");
      if (portraitImg && CO.portrait) {
        portraitImg.addEventListener("click", () => {
          $("crew-dialog").close();
          CO.portrait.open(ch.id);
        });
      }

      const row = card.querySelector(".crew-gift-row");
      const portraitBtn = document.createElement("button");
      portraitBtn.type = "button";
      portraitBtn.className = "pixel-btn btn-cyan btn-xs";
      portraitBtn.textContent = "🖼️ 2D 立绘";
      portraitBtn.addEventListener("click", () => {
        $("crew-dialog").close();
        if (CO.portrait) CO.portrait.open(ch.id);
      });
      row.appendChild(portraitBtn);

      const cgBtn = document.createElement("button");
      cgBtn.type = "button";
      cgBtn.className = "pixel-btn btn-emerald btn-xs";
      const cgProg = CO.cg ? CO.cg.getCharProgress(ch.id) : { unlockedCount: 0, total: 3 };
      cgBtn.textContent = `🌸 羁绊 CG (${cgProg.unlockedCount}/${cgProg.total})`;
      cgBtn.addEventListener("click", () => {
        $("crew-dialog").close();
        if (CO.cg) CO.cg.openGallery(ch.id);
      });
      row.appendChild(cgBtn);

      const storyBtn = document.createElement("button");
      storyBtn.type = "button";
      storyBtn.className = "pixel-btn btn-rose btn-xs";
      const stories = (C.talk[ch.id] && C.talk[ch.id].stories) || [];
      const clearedStories = (CO.state.storyCleared || []).filter((id) => stories.some((s) => s.id === id)).length;
      storyBtn.textContent = `💌 深入聊剧情 (${clearedStories}/${stories.length})`;
      storyBtn.addEventListener("click", () => {
        $("crew-dialog").close();
        if (CO.office && CO.office.openStoryDialog) CO.office.openStoryDialog(ch.id);
      });
      row.appendChild(storyBtn);

      if (giftItems.length === 0) {
        const shopBtn = document.createElement("button");
        shopBtn.type = "button";
        shopBtn.className = "pixel-btn btn-slate btn-xs";
        shopBtn.textContent = "去商店买礼物投喂";
        shopBtn.addEventListener("click", () => {
          $("crew-dialog").close();
          openShop("gift");
        });
        row.appendChild(shopBtn);
      } else {
        giftItems.forEach((g) => {
          const cnt = CO.state.gifts[g.id] || 0;
          const b = document.createElement("button");
          b.type = "button";
          b.className = "pixel-btn btn-amber btn-xs";
          b.textContent = `🎁 ${g.name} (${cnt})`;
          b.addEventListener("click", () => giveGift(ch.id, g.id));
          row.appendChild(b);
        });
      }

      grid.appendChild(card);
    });

    if (C.mascot) {
      const m = C.mascot;
      const mCard = document.createElement("article");
      mCard.className = "crew-card";
      mCard.style.setProperty("--accent", m.accent);
      mCard.innerHTML = `
        <div class="crew-top">
          <img class="crew-portrait is-clickable" src="${m.sprites.normal}" alt="${CO.escapeHtml(m.name)}" width="136" height="112" title="点击打开哈基米萌宠档案">
          <div class="crew-meta">
            <h2>🐾 ${CO.escapeHtml(m.name)}</h2>
            <small>${CO.escapeHtml(m.title)} · 常驻吉祥物</small>
            <div class="bond-bar-text">♥ 全员团宠 · MAX</div>
          </div>
        </div>
        <p class="crew-bio">${CO.escapeHtml(m.bio)}</p>
        <div class="crew-gift-row">
          <button type="button" class="pixel-btn btn-amber btn-xs" id="crew-hakimi-btn">🖼️ 萌宠立绘 &amp; 求签档案</button>
        </div>
      `;
      mCard.querySelector(".crew-portrait").addEventListener("click", () => {
        $("crew-dialog").close();
        if (CO.portrait) CO.portrait.open(m.id);
      });
      mCard.querySelector("#crew-hakimi-btn").addEventListener("click", () => {
        $("crew-dialog").close();
        if (CO.portrait) CO.portrait.open(m.id);
      });
      grid.appendChild(mCard);
    }
  }

  function giveGift(charId, giftId) {
    if (!CO.state.gifts[giftId] || CO.state.gifts[giftId] <= 0) return;
    const ch = C.characters[charId];
    const t = C.talk[charId];
    const isFav = Array.isArray(ch.favGifts) && ch.favGifts.includes(giftId);
    const boost = isFav ? 30 : 15;

    CO.state.gifts[giftId] -= 1;
    if (!CO.state.giftTypesSent.includes(giftId)) CO.state.giftTypesSent.push(giftId);
    CO.econ.addBond(charId, boost);
    CO.SFX.gift();

    const line = isFav ? t.giftLines.fav : t.giftLines.default;
    const bar = $("crew-reaction");
    bar.hidden = false;
    bar.innerHTML = `<strong>${CO.escapeHtml(ch.name)}</strong>（好感 +${boost}${isFav ? " · 最爱加倍！" : ""}）：「${CO.escapeHtml(line)}」`;

    renderCrewBody();
    CO.stage.renderHUD();
    CO.saveGame();
  }

  // ==================== 3. 命令图鉴 / 速查表 / 词典 / 资源墙 ====================
  function openCodex(tab = null) {
    if (tab) activeCodexTab = tab;
    CO.SFX.click();
    renderCodexTabs();
    renderCodexBody();
    $("codex-dialog").showModal();
  }

  function renderCodexTabs() {
    document.querySelectorAll("#codex-tabs .tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeCodexTab);
    });
  }

  function matchDomain(chNum, domain) {
    if (domain === "all") return true;
    if (domain === "linux") return chNum >= 0 && chNum <= 5 || chNum >= 22 && chNum <= 25;
    if (domain === "mw") return (chNum >= 7 && chNum <= 9) || (chNum >= 26 && chNum <= 28);
    if (domain === "k8s") return (chNum >= 11 && chNum <= 16) || (chNum >= 29 && chNum <= 33);
    if (domain === "ops") return chNum === 6 || chNum === 10 || (chNum >= 17 && chNum <= 21) || chNum >= 34;
    return true;
  }

  function renderCodexFilterBar(parent, showDomains = true) {
    const bar = document.createElement("div");
    bar.className = "codex-filter-bar";
    bar.innerHTML = `
      <input type="search" class="codex-search-input" id="codex-search-inp" placeholder="🔍 输入关键词搜索命令、端口、术语或知识点…" value="${CO.escapeHtml(codexSearchQuery)}" aria-label="搜索宝典内容">
      ${
        showDomains
          ? `<div class="codex-domain-pills">
               <button type="button" class="pixel-btn btn-xs ${codexDomain === "all" ? "btn-cyan" : "btn-slate"}" data-dom="all">全部</button>
               <button type="button" class="pixel-btn btn-xs ${codexDomain === "linux" ? "btn-cyan" : "btn-slate"}" data-dom="linux">Linux/网络</button>
               <button type="button" class="pixel-btn btn-xs ${codexDomain === "mw" ? "btn-cyan" : "btn-slate"}" data-dom="mw">数据库/中间件</button>
               <button type="button" class="pixel-btn btn-xs ${codexDomain === "k8s" ? "btn-cyan" : "btn-slate"}" data-dom="k8s">Docker/K8s</button>
               <button type="button" class="pixel-btn btn-xs ${codexDomain === "ops" ? "btn-cyan" : "btn-slate"}" data-dom="ops">CI/CD/可观测</button>
             </div>`
          : ""
      }
    `;
    const inp = bar.querySelector("#codex-search-inp");
    inp.addEventListener("input", () => {
      codexSearchQuery = inp.value;
      renderCodexBody(true);
    });
    bar.querySelectorAll("[data-dom]").forEach((b) => {
      b.addEventListener("click", () => {
        CO.SFX.click();
        codexDomain = b.dataset.dom;
        renderCodexBody();
      });
    });
    parent.appendChild(bar);
  }

  function renderCodexBody(preserveSearchFocus = false) {
    const solvedCount = Object.keys(CO.state.solvedSteps).length;
    $("codex-count").textContent = `已收录 ${solvedCount} / ${CO.stage.getTotalSteps()}`;
    const body = $("codex-scroll-body");
    const prevSelStart = preserveSearchFocus && document.activeElement && document.activeElement.id === "codex-search-inp"
      ? document.activeElement.selectionStart
      : null;
    body.innerHTML = "";

    const chapters = CO.stage.getChaptersSorted();
    const q = codexSearchQuery.trim().toLowerCase();

    if (activeCodexTab === "cmds") {
      renderCodexFilterBar(body, true);
      const listEl = document.createElement("div");
      listEl.className = "codex-list";
      let count = 0;
      for (const ch of chapters) {
        if (!matchDomain(ch.num, codexDomain)) continue;
        for (const st of ch.steps) {
          if (!CO.state.solvedSteps[st.id]) continue;
          const okOpt = st.options.find((o) => o.correct);
          const hay = `${st.topic} ${okOpt.cmd} ${okOpt.explain}`.toLowerCase();
          if (q && !hay.includes(q)) continue;
          count += 1;
          const status = CO.state.solvedSteps[st.id].status;
          const badge = status === "first" ? "🌟 一次通过" : status === "mastered" ? "📕 复训攻克" : status === "retry" ? "✅ 重选通过" : "🛟 伙伴救场";
          const det = document.createElement("details");
          det.className = "codex-item";
          det.name = "codex-acc";
          det.innerHTML = `
            <summary>
              <span>[第${ch.num}章 · ${CO.escapeHtml(st.topic)}]</span>
              <code>${CO.escapeHtml(okOpt.cmd)}</code>
              <button type="button" class="pixel-btn btn-xs btn-slate codex-copy-btn" title="复制命令">📋</button>
              <span style="margin-inline-start:auto;font-size:11.5px;color:#9aa7cc">${badge}</span>
            </summary>
            <div class="codex-body">
              <p>${CO.formatInlineMarkdown(okOpt.explain)}</p>
              <pre><code>${CO.escapeHtml(okOpt.terminalOut)}</code></pre>
            </div>
          `;
          det.querySelector(".codex-copy-btn").addEventListener("click", async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const ok = await CO.copyText(okOpt.cmd);
            if (ok) CO.toast("📋 已复制命令", okOpt.cmd);
          });
          listEl.appendChild(det);
        }
      }
      if (count === 0) {
        const empty = document.createElement("div");
        empty.className = "codex-empty";
        empty.textContent = solvedCount === 0
          ? "尚未解锁命令，先去做第 1 道工单即可自动收录！"
          : "没有匹配该搜索关键词或分类的已解锁命令。";
        body.appendChild(empty);
      } else {
        body.appendChild(listEl);
      }
      if (prevSelStart !== null) {
        const inp = body.querySelector("#codex-search-inp");
        if (inp) { inp.focus(); inp.setSelectionRange(prevSelStart, prevSelStart); }
      }
      return;
    }

    if (activeCodexTab === "cheats") {
      renderCodexFilterBar(body, true);
      const listEl = document.createElement("div");
      listEl.className = "codex-list";
      let shown = 0;
      for (const ch of chapters) {
        if (!matchDomain(ch.num, codexDomain)) continue;
        const linesHtml = (ch.cheatSheet || [])
          .filter((line) => {
            if (!q) return true;
            const txt = typeof line === "string" ? line : `${line.cmd || ""} ${line.desc || ""}`;
            return txt.toLowerCase().includes(q) || ch.title.toLowerCase().includes(q);
          })
          .map((line) => {
            const text = typeof line === "string" ? line : `\`${line.cmd || ""}\` — ${line.desc || ""}`;
            return `<li>${CO.formatInlineMarkdown(text)}</li>`;
          });
        if (q && linesHtml.length === 0 && !ch.title.toLowerCase().includes(q)) continue;
        shown += 1;
        const cleared = CO.state.clearedChapters.includes(ch.id);
        const det = document.createElement("details");
        det.className = "codex-item";
        if (CO.state.chapterIdx === ch.num || q) det.open = true;
        det.innerHTML = `
          <summary>
            <span>第 ${ch.num} 章：${CO.escapeHtml(ch.title)}</span>
            <span style="margin-inline-start:auto;color:${cleared ? "#3de0a8" : "#9aa7cc"}">${cleared ? "✓ 已通关" : "进行中"}</span>
          </summary>
          <div class="codex-body">
            <ul style="margin:6px 0 0;padding-left:18px">
              ${linesHtml.join("")}
            </ul>
          </div>
        `;
        listEl.appendChild(det);
      }
      if (shown === 0) {
        const empty = document.createElement("div");
        empty.className = "codex-empty";
        empty.textContent = "没有找到匹配的章节速查条目。";
        body.appendChild(empty);
      } else {
        body.appendChild(listEl);
      }
      if (prevSelStart !== null) {
        const inp = body.querySelector("#codex-search-inp");
        if (inp) { inp.focus(); inp.setSelectionRange(prevSelStart, prevSelStart); }
      }
      return;
    }

    if (activeCodexTab === "glossary") {
      renderCodexFilterBar(body, false);
      const grid = document.createElement("div");
      grid.className = "glossary-grid";
      let cnt = 0;
      C.glossary.forEach((g) => {
        const hay = `${g.key} ${g.short} ${g.long}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        cnt += 1;
        const card = document.createElement("article");
        card.className = "gloss-card";
        card.innerHTML = `
          <strong style="color:#fbbf24;font-size:14px">${CO.escapeHtml(g.key)}</strong>
          <div style="font-size:12.5px;color:#e0f2fe;font-weight:700">${CO.escapeHtml(g.short)}</div>
          <p style="margin:0;font-size:12px;color:#9aa7cc">${CO.formatInlineMarkdown(g.long)}</p>
        `;
        grid.appendChild(card);
      });
      if (cnt === 0) {
        const empty = document.createElement("div");
        empty.className = "codex-empty";
        empty.textContent = "未找到匹配的术语词条。";
        body.appendChild(empty);
      } else {
        body.appendChild(grid);
      }
      if (prevSelStart !== null) {
        const inp = body.querySelector("#codex-search-inp");
        if (inp) { inp.focus(); inp.setSelectionRange(prevSelStart, prevSelStart); }
      }
      return;
    }

    if (activeCodexTab === "mistakes") {
      const hist = CO.state.wrongHistory || {};
      const entries = Object.entries(hist);
      const pendingCnt = entries.filter(([, v]) => v && !v.mastered).length;
      const topBar = document.createElement("div");
      topBar.className = "mistake-toolbar";
      topBar.innerHTML = `
        <div class="codex-domain-pills">
          <button type="button" class="pixel-btn btn-xs ${mistakeFilter === "pending" ? "btn-rose" : "btn-slate"}" data-mf="pending">待攻克 (${pendingCnt})</button>
          <button type="button" class="pixel-btn btn-xs ${mistakeFilter === "all" ? "btn-cyan" : "btn-slate"}" data-mf="all">全部错题 (${entries.length})</button>
        </div>
        <button type="button" class="pixel-btn btn-emerald btn-xs" id="btn-start-mistake-drill" ${pendingCnt === 0 ? "disabled" : ""}>🚀 开始错题专项复训 (${Math.min(10, pendingCnt)} 题)</button>
      `;
      topBar.querySelectorAll("[data-mf]").forEach((b) => {
        b.addEventListener("click", () => {
          CO.SFX.click();
          mistakeFilter = b.dataset.mf;
          renderCodexBody();
        });
      });
      topBar.querySelector("#btn-start-mistake-drill").addEventListener("click", () => {
        $("codex-dialog").close();
        CO.stage.startMistakeDrill();
      });
      body.appendChild(topBar);

      const listEl = document.createElement("div");
      listEl.className = "codex-list";
      let shown = 0;
      for (const ch of chapters) {
        for (const st of ch.steps) {
          const rec = hist[st.id];
          if (!rec) continue;
          if (mistakeFilter === "pending" && rec.mastered) continue;
          shown += 1;
          const okOpt = st.options.find((o) => o.correct);
          const det = document.createElement("details");
          det.className = "codex-item";
          det.innerHTML = `
            <summary>
              <span>[第${ch.num}章 · ${CO.escapeHtml(st.topic)}]</span>
              <code>${CO.escapeHtml(okOpt.cmd)}</code>
              <span style="margin-inline-start:auto;font-size:11.5px;color:${rec.mastered ? "#3de0a8" : "#fda4af"}">${rec.mastered ? "✓ 已复训攻克" : `⚠️ 错 ${rec.wrongs} 次 · 待复训`}</span>
            </summary>
            <div class="codex-body">
              <p>${CO.formatInlineMarkdown(st.prompt)}</p>
              <p style="color:#86efac">${CO.formatInlineMarkdown(okOpt.explain)}</p>
            </div>
          `;
          listEl.appendChild(det);
        }
      }
      if (shown === 0) {
        const empty = document.createElement("div");
        empty.className = "codex-empty";
        empty.textContent = entries.length === 0
          ? "太稳啦！目前还没有任何踩坑错题记录。"
          : "所有曾答错的题目都已在错题专项复训中攻克完毕！";
        body.appendChild(empty);
      } else {
        body.appendChild(listEl);
      }
      return;
    }

    if (activeCodexTab === "radar") {
      const domains = [
        { name: "Linux/内核", nums: [0, 1, 2, 5, 22, 25] },
        { name: "网络/协议", nums: [3, 4, 23, 24, 30] },
        { name: "数据库/中间件", nums: [7, 8, 9, 26, 27, 28] },
        { name: "Docker/K8s", nums: [11, 12, 13, 14, 15, 16, 29, 31, 32, 33] },
        { name: "CI/CD/自动化", nums: [6, 10, 17, 18] },
        { name: "可观测/安全", nums: [19, 20, 21, 34, 35] },
      ];
      const domainScores = domains.map((d) => {
        let total = 0;
        let solved = 0;
        chapters.forEach((ch) => {
          if (!d.nums.includes(ch.num)) return;
          (ch.steps || []).forEach((st) => {
            total += 1;
            if (CO.state.solvedSteps[st.id]) solved += 1;
          });
        });
        const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
        return { ...d, total, solved, pct };
      });

      const cx = 130;
      const cy = 122;
      const maxR = 84;
      const pts = domainScores.map((ds, i) => {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / domainScores.length;
        const r = Math.max(8, (ds.pct / 100) * maxR);
        return `${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`;
      });
      const rings = [0.25, 0.5, 0.75, 1].map((f) => {
        const rPts = domainScores.map((_, i) => {
          const ang = -Math.PI / 2 + (i * Math.PI * 2) / domainScores.length;
          return `${(cx + Math.cos(ang) * maxR * f).toFixed(1)},${(cy + Math.sin(ang) * maxR * f).toFixed(1)}`;
        });
        return `<polygon points="${rPts.join(" ")}" fill="none" stroke="#2c3a66" stroke-width="1"/>`;
      }).join("");
      const axes = domainScores.map((ds, i) => {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / domainScores.length;
        const x2 = (cx + Math.cos(ang) * maxR).toFixed(1);
        const y2 = (cy + Math.sin(ang) * maxR).toFixed(1);
        const lx = (cx + Math.cos(ang) * (maxR + 22)).toFixed(1);
        const ly = (cy + Math.sin(ang) * (maxR + 18)).toFixed(1);
        return `
          <line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="#2c3a66" stroke-width="1"/>
          <text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" fill="#bae6fd" font-size="10.5" font-weight="700">${CO.escapeHtml(ds.name)}</text>
        `;
      }).join("");

      const attempts = (CO.state.stats.firstTry || 0) + (CO.state.stats.wrongCount || 0);
      const firstAcc = attempts > 0 ? Math.round(((CO.state.stats.firstTry || 0) / attempts) * 100) : 100;
      const weakest = domainScores.slice().sort((a, b) => a.pct - b.pct)[0];
      const recChap = chapters.find((ch) => weakest && weakest.nums.includes(ch.num) && !CO.state.clearedChapters.includes(ch.id)) || chapters[CO.state.chapterIdx] || chapters[0];

      const panel = document.createElement("div");
      panel.className = "radar-board";
      panel.innerHTML = `
        <div class="radar-svg-card">
          <svg viewBox="0 0 260 244" width="260" height="244" aria-label="六维运维能力雷达图">
            ${rings}
            ${axes}
            <polygon points="${pts.join(" ")}" fill="rgba(56, 189, 248, 0.28)" stroke="#3de0a8" stroke-width="2.2"/>
          </svg>
        </div>
        <div class="radar-stats-col">
          <div class="radar-kpis">
            <div class="stat-tile"><span>一次命中率</span><strong>${firstAcc}%</strong></div>
            <div class="stat-tile"><span>⌨️ 盲打通过</span><strong>${CO.state.cliTypedCount || 0} 题</strong></div>
            <div class="stat-tile"><span>📕 攻克错题</span><strong>${CO.state.mistakesCleared || 0} 题</strong></div>
            <div class="stat-tile"><span>📖 已学术语</span><strong>${(CO.state.viewedTerms || []).length} 个</strong></div>
          </div>
          <div class="radar-bars">
            ${domainScores
              .map(
                (ds) => `
                <div class="radar-bar-row">
                  <div class="radar-bar-head"><span>${CO.escapeHtml(ds.name)}</span><span>${ds.solved}/${ds.total} (${ds.pct}%)</span></div>
                  <progress value="${ds.pct}" max="100"></progress>
                </div>`
              )
              .join("")}
          </div>
          <div class="radar-recommend">
            <span>🎯 推荐提升方向：<strong>${CO.escapeHtml(weakest.name)}</strong>（建议挑战 第 ${recChap.num} 章 · ${CO.escapeHtml(recChap.title)}）</span>
            <button type="button" class="pixel-btn btn-cyan btn-xs" id="radar-go-rec">前往挑战 ▶</button>
          </div>
        </div>
      `;
      panel.querySelector("#radar-go-rec").addEventListener("click", () => {
        const idx = chapters.findIndex((c) => c.id === recChap.id);
        $("codex-dialog").close();
        if (idx >= 0) {
          CO.stage.enterGame({ chapterIdx: idx, phase: "intro", introIdx: 0, stepIdx: 0 });
        }
      });
      body.appendChild(panel);
      return;
    }

    if (activeCodexTab === "resources") {
      const grid = document.createElement("div");
      grid.className = "resource-grid";
      Object.values(C.resources).forEach((r) => {
        const card = document.createElement("article");
        card.className = "res-card";
        card.innerHTML = `
          <span class="module-chip" style="align-self:flex-start">${CO.escapeHtml(r.stage)}</span>
          <strong style="color:#7dd3fc;font-size:14px">${CO.escapeHtml(r.name)}</strong>
          <p style="margin:0;font-size:12px;color:#cdd8f5;flex:1">${CO.escapeHtml(r.desc)}</p>
          <a href="${CO.escapeHtml(r.url)}" target="_blank" rel="noopener" class="pixel-btn btn-cyan btn-xs" style="align-self:flex-start;text-decoration:none">打开 GitHub / 官网 ↗</a>
        `;
        grid.appendChild(card);
      });
      body.appendChild(grid);
    }
  }

  // ==================== 4. 36 章路线图（带分类筛选） ====================
  let currentMapRange = "all";

  function renderMapGrid() {
    const grid = $("chapter-map-grid");
    grid.innerHTML = "";
    const bgMap = {
      garage: "assets/bg/bg_garage.png",
      datacenter: "assets/bg/bg_datacenter.png",
      command: "assets/bg/bg_command.png",
    };

    const allChs = CO.stage.getChaptersSorted();
    allChs.forEach((ch, idx) => {
      if (currentMapRange === "base" && (ch.num < 0 || ch.num > 5)) return;
      if (currentMapRange === "mid" && (ch.num < 6 || ch.num > 10)) return;
      if (currentMapRange === "k8s" && (ch.num < 11 || ch.num > 16)) return;
      if (currentMapRange === "ops" && (ch.num < 17 || ch.num > 21)) return;
      if (currentMapRange === "pro" && ch.num < 22) return;

      const lead = C.characters[ch.lead];
      const cleared = CO.state.clearedChapters.includes(ch.id);
      const isCur = CO.state.started && CO.state.chapterIdx === idx;
      const solvedIn = ch.steps.filter((s) => CO.state.solvedSteps[s.id]).length;

      const card = document.createElement("article");
      card.className = `map-card${isCur ? " current" : ""}${cleared ? " cleared" : ""}`;
      card.innerHTML = `
        <img class="map-thumb" src="${bgMap[ch.bg]}" alt="" width="1280" height="720" loading="lazy">
        <span class="module-chip">第 ${ch.num} 章 · ${CO.escapeHtml(lead ? lead.name : "林夕")}</span>
        <h2>${CO.escapeHtml(ch.title)}</h2>
        <p>${CO.formatInlineMarkdown(ch.summary)}</p>
        <p style="color:#7dd3fc;font-family:var(--mono);font-size:11px">${CO.escapeHtml(ch.moduleTag)} (${solvedIn}/${ch.steps.length})</p>
        <button type="button" class="pixel-btn ${cleared ? "btn-emerald" : "btn-cyan"}">
          ${isCur ? "继续本章 ▶" : cleared ? "重温本章 ▶" : "跳到此章试玩 ▶"}
        </button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        CO.SFX.click();
        $("map-dialog").close();
        CO.stage.enterGame({
          chapterIdx: idx,
          phase: "intro",
          introIdx: 0,
          stepIdx: 0,
          hp: CO.state.hp <= 0 ? CO.econ.maxHp() : CO.state.hp,
          chapterFreeHintUsed: false,
          chapterNoDamage: true,
          chapterAllFirstTry: true,
          tapBondUsedChapter: {},
        });
        if (CO.bgm) CO.bgm.autoStartOnGameEnter();
      });
      grid.appendChild(card);
    });

    if (C.mascot) {
      const m = C.mascot;
      const mCard = document.createElement("article");
      mCard.className = "crew-card";
      mCard.style.setProperty("--accent", m.accent);
      mCard.innerHTML = `
        <div class="crew-top">
          <img class="crew-portrait is-clickable" src="${m.sprites.normal}" alt="${CO.escapeHtml(m.name)}" width="136" height="112" title="点击打开哈基米萌宠档案">
          <div class="crew-meta">
            <h2>🐾 ${CO.escapeHtml(m.name)}</h2>
            <small>${CO.escapeHtml(m.title)} · 常驻吉祥物</small>
            <div class="bond-bar-text">♥ 全员团宠 · MAX</div>
          </div>
        </div>
        <p class="crew-bio">${CO.escapeHtml(m.bio)}</p>
        <div class="crew-gift-row">
          <button type="button" class="pixel-btn btn-amber btn-xs" id="crew-hakimi-btn">🖼️ 萌宠立绘 &amp; 求签档案</button>
        </div>
      `;
      mCard.querySelector(".crew-portrait").addEventListener("click", () => {
        $("crew-dialog").close();
        if (CO.portrait) CO.portrait.open(m.id);
      });
      mCard.querySelector("#crew-hakimi-btn").addEventListener("click", () => {
        $("crew-dialog").close();
        if (CO.portrait) CO.portrait.open(m.id);
      });
      grid.appendChild(mCard);
    }
  }

  function openMap() {
    CO.SFX.click();
    renderMapGrid();
    $("map-dialog").showModal();
  }

  // ==================== 5. 成就墙 ====================
  function openAchievements() {
    CO.SFX.click();
    $("ach-sub").textContent = `已解锁 ${CO.state.achievements.length} / ${C.achievements.length} 项成就`;
    const grid = $("ach-grid");
    grid.innerHTML = "";
    C.achievements.forEach((a) => {
      const ok = CO.state.achievements.includes(a.id);
      const card = document.createElement("article");
      card.className = `ach-card ${ok ? "unlocked" : "locked"}`;
      card.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px">
          <span style="font-size:22px">${a.icon}</span>
          <strong>${CO.escapeHtml(a.name)}</strong>
        </div>
        <p style="margin:0;font-size:12px;color:#cbd5f0">${CO.escapeHtml(a.desc)}</p>
        <small style="color:${ok ? "#3de0a8" : "#9aa7cc"}">${ok ? "✓ 已达成" : "未解锁"}</small>
      `;
      grid.appendChild(card);
    });
    $("ach-dialog").showModal();
  }

  // ==================== 6. 设置面板 ====================
  function openSettings() {
    CO.SFX.click();
    const body = $("settings-body");
    body.innerHTML = `
      <div class="stat-tile" style="text-align:left">
        <strong>📘 教学模式切换</strong>
        <p style="margin:6px 0;font-size:13px;color:#cbd5f0">
          • <strong>新手模式（推荐零基础）</strong>：每题先弹出「小白讲堂」用大白话讲清原理再答题，BOSS 题不限时间。<br>
          • <strong>进阶实战模式</strong>：讲堂默认折叠、工单酬劳 <strong>+20%</strong>，但每章 BOSS 题限时 <strong>90 秒</strong>！
        </p>
        <button type="button" class="pixel-btn ${CO.state.advancedMode ? "btn-amber" : "btn-emerald"}" id="set-toggle-adv">
          当前：${CO.state.advancedMode ? "🔥 进阶实战模式 (+20% 酬劳)" : "📘 零基础新手模式"}（点击切换）
        </button>
      </div>
      <div class="stat-tile" style="text-align:left">
        <strong>🎨 舞台立绘风格 &amp; 答题方式</strong>
        <p style="margin:6px 0;font-size:12.5px;color:#cbd5f0">
          可随时切换主舞台「2D 精绘二次元立绘」或「复古像素立绘」，也可开启默认「⌨️ 手敲终端盲打」挑战（额外 +50% 奖金与经验）。
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button type="button" class="pixel-btn btn-cyan" id="set-toggle-art">
            舞台画风：${CO.state.artStyle === "pixel" ? "👾 复古像素" : "🎨 2D 精绘"}（点击切换）
          </button>
          <button type="button" class="pixel-btn ${CO.state.typingChallengeMode ? "btn-amber" : "btn-slate"}" id="set-toggle-cli">
            默认手敲终端：${CO.state.typingChallengeMode ? "⌨️ 开启 (+50%)" : "🖱️ 四选一默认"}
          </button>
        </div>
      </div>
      <div class="stat-tile" style="text-align:left">
        <strong>🎵 8-Bit 背景音乐点唱机</strong>
        <p style="margin:6px 0;font-size:12.5px;color:#cbd5f0">内置 10 首 3 分钟原创芯片音乐（含 #01 棉花糖风 Future 8-Bit），支持单曲循环 / 连播 / 音量调节 / 导出 WAV。</p>
        <button type="button" class="pixel-btn btn-cyan" id="set-open-bgm">🎵 打开音乐点唱机</button>
      </div>
      <div class="stat-tile" style="text-align:left">
        <strong>💾 离线存档导入 / 导出 &amp; 重置</strong>
        <p style="margin:6px 0;font-size:12.5px;color:#9aa7cc">纯本地运行可复制下方存档码跨浏览器迁移进度。</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px">
          <button type="button" class="pixel-btn btn-emerald btn-xs" id="set-export-save">📤 导出并复制存档码</button>
          <button type="button" class="pixel-btn btn-cyan btn-xs" id="set-import-save">📥 从文本框导入存档</button>
          <button type="button" class="pixel-btn btn-rose btn-xs" id="set-reset-save">🗑️ 清空存档并重新入职</button>
        </div>
        <textarea id="set-save-box" rows="2" placeholder="点击「导出」生成存档码，或把存档码粘贴到这里再点「导入」…" style="width:100%;background:#0a0f20;color:#bae6fd;border:1px solid #354773;font-family:var(--mono);font-size:11px;padding:6px"></textarea>
      </div>
    `;
    body.querySelector("#set-toggle-adv").addEventListener("click", () => {
      CO.state.advancedMode = !CO.state.advancedMode;
      CO.saveGame();
      CO.SFX.click();
      openSettings();
      CO.stage.renderHUD();
    });
    body.querySelector("#set-toggle-art").addEventListener("click", () => {
      CO.stage.toggleArtStyle();
      openSettings();
    });
    body.querySelector("#set-toggle-cli").addEventListener("click", () => {
      CO.SFX.click();
      CO.state.typingChallengeMode = !CO.state.typingChallengeMode;
      CO.saveGame();
      openSettings();
    });
    body.querySelector("#set-open-bgm").addEventListener("click", () => {
      $("settings-dialog").close();
      if (CO.bgm) CO.bgm.openJukebox();
    });
    body.querySelector("#set-export-save").addEventListener("click", async () => {
      const box = body.querySelector("#set-save-box");
      const json = JSON.stringify(CO.state);
      const code = "CO4:" + btoa(unescape(encodeURIComponent(json)));
      box.value = code;
      const ok = await CO.copyText(code);
      CO.SFX.coin();
      CO.toast("📤 存档码已生成", ok ? "已复制到剪贴板，可粘贴保存！" : "请手动全选文本框内容复制保存。", "ach");
    });
    body.querySelector("#set-import-save").addEventListener("click", () => {
      const raw = body.querySelector("#set-save-box").value.trim();
      if (!raw) return;
      try {
        const jsonStr = raw.startsWith("CO4:") ? decodeURIComponent(escape(atob(raw.slice(4)))) : raw;
        const parsed = JSON.parse(jsonStr);
        if (!parsed || typeof parsed.hp !== "number") throw new Error("invalid");
        const fresh = CO.createFreshState();
        CO.state = {
          ...fresh,
          ...parsed,
          bag: { ...fresh.bag, ...(parsed.bag || {}) },
          bonds: { ...fresh.bonds, ...(parsed.bonds || {}) },
          stats: { ...fresh.stats, ...(parsed.stats || {}) },
          wrongHistory: parsed.wrongHistory || {},
          viewedPortraits: Array.isArray(parsed.viewedPortraits) ? parsed.viewedPortraits : [],
        };
        CO.saveGame();
        $("settings-dialog").close();
        CO.stage.enterGame({});
        CO.toast("📥 存档导入成功！", "已恢复至导入进度。", "ach");
      } catch {
        CO.SFX.error();
        CO.toast("导入失败", "存档码格式无效，请检查是否完整粘贴。", "");
      }
    });
    body.querySelector("#set-reset-save").addEventListener("click", () => {
      localStorage.removeItem(CO.SAVE_KEY);
      $("settings-dialog").close();
      CO.state = CO.createFreshState();
      CO.stage.enterGame({ phase: "intro", chapterIdx: 0, introIdx: 0, stepIdx: 0 });
    });
    $("settings-dialog").showModal();
  }

  // ==================== 7. 小游戏大厅 ====================
  function openArcade() {
    CO.SFX.click();
    const rem = CO.econ.minigameRemainingPlays();
    $("arcade-sub").textContent = `今日带奖金游玩次数剩余：${rem} / ${CO.econ.minigameDailyMax()} 次（用完后可无限免费练习）`;
    const grid = $("arcade-grid");
    grid.innerHTML = "";
    CO.minigames.list().forEach((mg) => {
      const host = C.characters[mg.host];
      const card = document.createElement("article");
      card.className = "arcade-card";
      card.innerHTML = `
        <h2>🎮 ${CO.escapeHtml(mg.title)}</h2>
        <span class="arcade-meta">主持伙伴：${CO.escapeHtml(host ? host.name : "小周")}</span>
        <p>${CO.escapeHtml(mg.desc)}</p>
        <button type="button" class="pixel-btn btn-cyan">开始游玩 ▶</button>
      `;
      card.querySelector("button").addEventListener("click", () => CO.minigames.open(mg.id));
      grid.appendChild(card);
    });
    $("arcade-dialog").showModal();
  }

  // ==================== 8. 每日日结 & 进入办公室 ====================
  function showDailySettlement() {
    const lvInfo = CO.econ.getCompanyLevelInfo().cur;
    const eff = CO.econ.effects();
    const passiveRev = lvInfo.dailyRevenue + eff.dailyIncome;
    const dailyCost = lvInfo.dailyCost;
    const net = passiveRev - dailyCost;

    CO.econ.addMoney(net);
    const maxHp = eff.maxHp;
    const healAmt = 2 + eff.dailyFreeHeal;
    const hpBefore = CO.state.hp;
    CO.state.hp = Math.min(maxHp, CO.state.hp + healAmt);
    CO.state.shields = eff.shieldPerDay;
    CO.state.day += 1;
    CO.state.timeSlot = 0; // Fresh morning 08:30 on new day!
    CO.state.dailyBought = {};
    CO.state.dailyHintUsed = false;
    CO.state.dailyCatPetted = false;
    if (CO.office && CO.office.resetDaily) CO.office.resetDaily();
    CO.state.minigamePlaysToday = 0;
    CO.state.officeChattedToday = {};
    CO.state.officeReviewedToday = {};
    CO.state.dailyGalPoke = {};
    if (CO.bounties) CO.bounties.ensureToday();

    const workIncome = CO.state.todayEarned;
    CO.state.todayEarned = 0;

    // Advance chapter index for next day
    CO.state.chapterIdx += 1;
    CO.state.introIdx = 0;
    CO.state.stepIdx = 0;
    CO.state.chapterFreeHintUsed = false;
    CO.state.chapterNoDamage = true;
    CO.state.chapterAllFirstTry = true;
    CO.state.incidentsThisChapter = 0;
    CO.state.tapBondUsedChapter = {};

    CO.saveGame();
    CO.stage.renderHUD();

    $("ending-title").textContent = `📊 DAY ${CO.state.day - 1} 下班日结单`;
    $("ending-body").innerHTML = `
      <p>辛苦了！橘子刚刚把今天的机房收支账本算清楚了：</p>
      <div class="ending-stats">
        <div class="stat-tile"><span>今日工单收入</span><strong>+¥${workIncome}</strong></div>
        <div class="stat-tile"><span>托管客源 + 硬件月费分摊</span><strong>+¥${passiveRev}</strong></div>
        <div class="stat-tile"><span>房租 / 电费 / 宽带支出</span><strong style="color:#fb5678">-¥${dailyCost}</strong></div>
        <div class="stat-tile"><span>夜休回血 / 护盾补满</span><strong style="color:#4ade80">+${CO.state.hp - hpBefore} HP · ⚡${CO.state.shields}</strong></div>
      </div>
      <p style="margin:0;color:#bae6fd">当前公司等级：<strong>Lv.${lvInfo.level} ${lvInfo.name}</strong> · 账面资金：<strong>¥${CO.state.money}</strong></p>
    `;

    const acts = $("ending-actions");
    acts.innerHTML = "";
    const goOfficeBtn = document.createElement("button");
    goOfficeBtn.type = "button";
    goOfficeBtn.className = "pixel-btn btn-emerald";
    goOfficeBtn.textContent = "🏢 走进 DAY " + CO.state.day + " 办公室 ▶";
    goOfficeBtn.addEventListener("click", () => {
      $("ending-dialog").close();
      CO.stage.setPhase("office");
      CO.saveGame();
      CO.stage.renderCurrentPhase();
    });
    acts.appendChild(goOfficeBtn);

    $("ending-dialog").showModal();
  }

  // ==================== 9. 宕机急救 & 大结局 ====================
  function showGameOver() {
    $("ending-title").textContent = "💥 机房过载宕机（HP 归零）";
    $("ending-body").innerHTML = `
      <p>连续排障失误导致机房电压告急，你在工位上眼前一黑……</p>
      <div class="ending-stats">
        <div class="stat-tile"><span>当前资金</span><strong>¥${CO.state.money}</strong></div>
        <div class="stat-tile"><span>已完成题数</span><strong>${Object.keys(CO.state.solvedSteps).length} / ${CO.stage.getTotalSteps()}</strong></div>
      </div>
    `;

    const acts = $("ending-actions");
    acts.innerHTML = "";
    if (CO.state.money >= 120) {
      const healBtn = document.createElement("button");
      healBtn.type = "button";
      healBtn.className = "pixel-btn btn-emerald";
      healBtn.textContent = "🏥 花 ¥120 去楼下诊所挂水（恢复 5 HP 继续）";
      healBtn.addEventListener("click", () => {
        CO.state.money -= 120;
        CO.state.hp = Math.min(CO.econ.maxHp(), 5);
        CO.SFX.buy();
        $("ending-dialog").close();
        CO.saveGame();
        CO.stage.renderCurrentPhase();
      });
      acts.appendChild(healBtn);
    }

    const retryChBtn = document.createElement("button");
    retryChBtn.type = "button";
    retryChBtn.className = "pixel-btn btn-amber";
    retryChBtn.textContent = "🔁 免费重置本章（回血至 6 HP）";
    retryChBtn.addEventListener("click", () => {
      CO.state.hp = Math.min(CO.econ.maxHp(), 6);
      CO.stage.setPhase("step");
      CO.state.stepIdx = 0;
      CO.SFX.click();
      $("ending-dialog").close();
      CO.saveGame();
      CO.stage.renderCurrentPhase();
    });
    acts.appendChild(retryChBtn);

    const restartBtn = document.createElement("button");
    restartBtn.type = "button";
    restartBtn.className = "pixel-btn btn-slate";
    restartBtn.textContent = "🏠 重新入职";
    restartBtn.addEventListener("click", () => {
      $("ending-dialog").close();
      CO.state = CO.createFreshState();
      CO.stage.enterGame({ phase: "intro", chapterIdx: 0, introIdx: 0, stepIdx: 0 });
    });
    acts.appendChild(restartBtn);

    $("ending-dialog").showModal();
  }

  function showVictory() {
    CO.SFX.chapterClear();
    const lvInfo = CO.econ.getCompanyLevelInfo().cur;
    const totalSolved = Object.keys(CO.state.solvedSteps).length;
    const score = CO.state.stats.firstTry * 5 + CO.state.ownedPermanent.length * 10 + lvInfo.level * 30;
    const rank = score >= 850 ? "S+ 云原生首席架构师" : score >= 620 ? "S 金牌全栈 SRE" : score >= 400 ? "A 资深 DevOps 工程师" : "B 云端新星";

    const bestId = Object.entries(CO.state.bonds).sort((a, b) => b[1] - a[1])[0][0];
    const bestChar = C.characters[bestId];

    const totalSteps = CO.stage.getTotalSteps();
    const totalAchs = (C.achievements || []).length;
    $("ending-title").textContent = "🏆 全章通关：云端科技公司已点亮星辰！";
    $("ending-body").innerHTML = `
      <p>恭喜你带着最初那两台二手塔式机和 7 位伙伴，一路扛过 Linux、Docker、Kubernetes、DevOps 流水线直到跨云多活终极考验！</p>
      <div class="ending-stats">
        <div class="stat-tile"><span>最终运维评级</span><strong>${rank}</strong></div>
        <div class="stat-tile"><span>公司规模</span><strong>Lv.${lvInfo.level} ${lvInfo.name}</strong></div>
        <div class="stat-tile"><span>通关工单 / 最高连击</span><strong>${totalSolved}/${totalSteps} · 🔥${CO.state.maxCombo}</strong></div>
        <div class="stat-tile"><span>剩余资金 / 成就</span><strong>¥${CO.state.money} · ${CO.state.achievements.length}/${totalAchs}</strong></div>
      </div>
      <div style="display:flex;gap:12px;align-items:center;padding:10px;background:#19203b;border:2px solid ${bestChar.accent}">
        <img class="${bestChar.portrait2d ? "art-hd" : ""}" src="${bestChar.portrait2d || bestChar.sprites.happy}" alt="" width="384" height="456" style="block-size:96px;inline-size:auto">
        <div>
          <strong style="color:${bestChar.accent}">♥ 最高羁绊伙伴：${CO.escapeHtml(bestChar.name)}（好感 ${CO.state.bonds[bestId]}）</strong>
          <p style="margin:4px 0 0;font-size:12.5px;color:#dce6ff">「这座机房从零到全线绿灯，每一步都有你一起扛着。以后还要在办公室里一起喝咖啡、撸猫、挑战更多新技术！」</p>
        </div>
      </div>
    `;

    const acts = $("ending-actions");
    acts.innerHTML = "";
    const officeBtn = document.createElement("button");
    officeBtn.type = "button";
    officeBtn.className = "pixel-btn btn-emerald";
    officeBtn.textContent = "🏢 回到公司自由经营 & 玩小游戏";
    officeBtn.addEventListener("click", () => {
      $("ending-dialog").close();
      CO.stage.setPhase("office");
      CO.saveGame();
      CO.stage.renderCurrentPhase();
    });
    const codexBtn = document.createElement("button");
    codexBtn.type = "button";
    codexBtn.className = "pixel-btn btn-violet";
    codexBtn.textContent = "📟 打开宝典复盘命令";
    codexBtn.addEventListener("click", () => {
      $("ending-dialog").close();
      openCodex();
    });
    acts.append(officeBtn, codexBtn);
    $("ending-dialog").showModal();
  }

  CO.dialogs = {
    openShop,
    openCrew,
    openCodex,
    openMap,
    openAchievements,
    openSettings,
    openArcade,
    showDailySettlement,
    showGameOver,
    showVictory,
    bindTabListeners() {
      $("shop-tabs").addEventListener("click", (e) => {
        const btn = e.target.closest(".tab-btn");
        if (!btn) return;
        CO.SFX.click();
        activeShopTab = btn.dataset.tab;
        renderShopTabs();
        renderShopBody();
      });
      $("codex-tabs").addEventListener("click", (e) => {
        const btn = e.target.closest(".tab-btn");
        if (!btn) return;
        CO.SFX.click();
        activeCodexTab = btn.dataset.tab;
        renderCodexTabs();
        renderCodexBody();
      });
      const mapTabs = $("map-tabs");
      if (mapTabs) {
        mapTabs.addEventListener("click", (e) => {
          const btn = e.target.closest(".tab-btn");
          if (!btn) return;
          CO.SFX.click();
          currentMapRange = btn.dataset.range || "all";
          mapTabs.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
          renderMapGrid();
        });
      }
    },
  };
})();
