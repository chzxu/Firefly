/* ============================================================================
 * 《机房物语：云端筑梦录》— 2D 高清立绘鉴赏室 & 角色立体档案 (CO.portrait)
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  let currentId = "linxi";
  let currentExpr = "normal";
  let isFullView = false;

  const EXPR_META = {
    normal: { icon: "😊", label: "平时" },
    happy: { icon: "✨", label: "开心" },
    shock: { icon: "⚡", label: "惊慌" },
  };

  function getRosterOrder() {
    const ids = Object.keys(C.characters || {});
    if (C.mascot && C.mascot.id) ids.push(C.mascot.id);
    return ids;
  }

  function getActor(id) {
    if (C.mascot && id === C.mascot.id) return C.mascot;
    return (C.characters && C.characters[id]) || C.characters.linxi;
  }

  function markViewed(id) {
    if (!CO.state) return;
    if (!Array.isArray(CO.state.viewedPortraits)) CO.state.viewedPortraits = [];
    if (!CO.state.viewedPortraits.includes(id)) {
      CO.state.viewedPortraits.push(id);
      if (CO.ach) CO.ach.checkAll();
      CO.saveGame();
    }
  }

  function pickQuote(actor, expr = "normal") {
    if (actor.isPixelMascot) {
      const h = (C.talk && C.talk.hakimi) || {};
      const pool = expr === "happy" ? h.petLines : expr === "shock" ? h.napLines : h.walkLines;
      const arr = pool && pool.length ? pool : ["喵呜~ 哈基米巡逻机房中🐾"];
      return arr[Math.floor(Math.random() * arr.length)];
    }
    const t = (C.talk && C.talk[actor.id]) || {};
    const slot = CO.time ? CO.time.getSlot() : { talkKey: "evening" };
    const bVal = (CO.state && CO.state.bonds && CO.state.bonds[actor.id]) || 10;
    const bLv = CO.econ ? CO.econ.getBondLevel(bVal).lv : 1;
    let pool = [...(t.tap || [])];
    if (expr === "happy" && t.bondLines) {
      if (bLv >= 2 && t.bondLines.lv2) pool = pool.concat(t.bondLines.lv2);
      if (bLv >= 3 && t.bondLines.lv3) pool = pool.concat(t.bondLines.lv3);
      if (bLv >= 4 && t.bondLines.lv4) pool = pool.concat(t.bondLines.lv4);
    }
    if (t.timeLines && t.timeLines[slot.talkKey]) {
      pool = pool.concat(t.timeLines[slot.talkKey]);
    }
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : actor.bio;
  }

  function getCharStepStats(charId) {
    const chapters = CO.stage ? CO.stage.getChaptersSorted() : C.chapters || [];
    let total = 0;
    let solved = 0;
    chapters.forEach((ch) => {
      (ch.steps || []).forEach((st) => {
        if (st.speaker === charId) {
          total += 1;
          if (CO.state && CO.state.solvedSteps && CO.state.solvedSteps[st.id]) solved += 1;
        }
      });
    });
    return { total, solved };
  }

  function getNextBondInfo(val) {
    if (val >= 170) return { next: 200, pct: 100, label: "已达最高羁绊 Lv.5" };
    if (val >= 120) return { next: 170, pct: Math.round(((val - 120) / 50) * 100), label: `距 Lv.5 永恒羁绊还差 ${170 - val} 点` };
    if (val >= 75) return { next: 120, pct: Math.round(((val - 75) / 45) * 100), label: `距 Lv.4 挚友还差 ${120 - val} 点` };
    if (val >= 40) return { next: 75, pct: Math.round(((val - 40) / 35) * 100), label: `距 Lv.3 战友还差 ${75 - val} 点` };
    return { next: 40, pct: Math.round((Math.max(0, val) / 40) * 100), label: `距 Lv.2 搭档还差 ${40 - val} 点` };
  }

  function spawnHeart(stageEl) {
    if (!stageEl) return;
    const el = document.createElement("span");
    el.className = "portrait-float-heart";
    el.textContent = "♥";
    el.style.left = `${38 + Math.floor(Math.random() * 26)}%`;
    el.style.top = `${26 + Math.floor(Math.random() * 20)}%`;
    stageEl.appendChild(el);
    window.setTimeout(() => el.remove(), 900);
  }

  function render(initialQuote = null) {
    const actor = getActor(currentId);
    const dlg = $("portrait-dialog");
    const body = $("portrait-body");
    const titleEl = $("portrait-title");
    if (!dlg || !body) return;

    const isMascot = !!actor.isPixelMascot;
    const prof = actor.profile || {};
    const bond = isMascot ? 99 : (CO.state.bonds[actor.id] ?? 10);
    const bLv = isMascot ? { lv: 4, label: "机房团宠" } : CO.econ.getBondLevel(bond);
    const nextB = isMascot ? { pct: 100, label: "全员团宠好感永满 🐾" } : getNextBondInfo(bond);
    const joinTag = isMascot
      ? "常驻吉祥物"
      : actor.joinChapter < 0
      ? "VIP 甲方大客户"
      : CO.state.chapterIdx >= actor.joinChapter
      ? "已入职在编"
      : `主线第 ${actor.joinChapter} 章入职`;
    const quoteText = initialQuote || pickQuote(actor, currentExpr);

    if (titleEl) {
      titleEl.textContent = `🖼️ 2D 角色立绘鉴赏 & 档案室 · ${actor.name}`;
    }

    const roster = getRosterOrder();
    const curIdx = Math.max(0, roster.indexOf(currentId));
    const stepStat = isMascot ? null : getCharStepStats(actor.id);
    const giftItems = (C.items || []).filter((i) => i.category === "gift" && (CO.state.gifts[i.id] || 0) > 0);
    const stories = !isMascot && C.talk[actor.id] && C.talk[actor.id].stories ? C.talk[actor.id].stories : [];
    const clearedStories = (CO.state.storyCleared || []).filter((id) => stories.some((s) => s.id === id)).length;

    const favGiftNames = (actor.favGifts || [])
      .map((gid) => (C.items || []).find((x) => x.id === gid))
      .filter(Boolean)
      .map((x) => x.name);

    const exprMeta = EXPR_META[currentExpr] || EXPR_META.normal;
    const art2dSrc = (actor.portraits2d && actor.portraits2d[currentExpr]) || actor.portrait2d;
    const mascotSprite = isMascot
      ? currentExpr === "happy"
        ? actor.sprites.happy
        : currentExpr === "shock"
        ? actor.sprites.shock
        : actor.sprites.normal
      : null;

    body.innerHTML = `
      <div class="portrait-layout${isFullView ? " is-fullview" : ""}" style="--p-accent:${actor.accent}">
        <!-- Left: 2D Portrait Stage -->
        <section class="portrait-stage-col" aria-label="立绘展示区">
          <div class="portrait-art-frame" id="portrait-art-frame" data-expr="${currentExpr}">
            <div class="portrait-aura" aria-hidden="true"></div>
            <span class="portrait-mood-chip">${exprMeta.icon} ${exprMeta.label}</span>
            <button type="button" class="pixel-btn btn-xs btn-slate portrait-full-btn" id="p-toggle-full" title="切换全屏原画欣赏">
              ${isFullView ? "📋 显示档案" : "🔍 原画全屏"}
            </button>

            <button type="button" class="portrait-tap-target" id="p-tap-art" aria-label="点击与${CO.escapeHtml(actor.name)}互动">
              ${
                isMascot
                  ? `<div class="portrait-mascot-box">
                       <img class="portrait-mascot-img" src="${mascotSprite}" alt="${CO.escapeHtml(actor.name)}" width="136" height="112">
                       <span class="mascot-badge">🐾 像素萌宠形态（点我呼噜互动）</span>
                     </div>`
                  : `<img class="portrait-2d-img art-hd" id="p-main-img" src="${art2dSrc}" alt="${CO.escapeHtml(actor.name)} 2D 精绘立绘（${exprMeta.label}）" width="768" height="1024">`
              }
            </button>

            ${
              !isMascot
                ? `<div class="portrait-pixel-pip" title="像素 Q 版同款表情预览">
                     <img src="${actor.sprites[currentExpr] || actor.sprites.normal}" alt="" width="384" height="456">
                     <small>Q版·${exprMeta.label}</small>
                   </div>`
                : ""
            }

            <div class="portrait-tap-hint">✨ 点击立绘轻戳互动</div>
          </div>

          <!-- Expression switcher + Prev/Next -->
          <div class="portrait-stage-controls">
            <div class="portrait-expr-group" role="group" aria-label="切换立绘表情氛围">
              <button type="button" class="pixel-btn btn-xs ${currentExpr === "normal" ? "btn-cyan" : "btn-slate"}" data-expr="normal">${isMascot ? "🐾 巡逻" : "😊 平时"}</button>
              <button type="button" class="pixel-btn btn-xs ${currentExpr === "happy" ? "btn-emerald" : "btn-slate"}" data-expr="happy">${isMascot ? "💨 跑酷" : "✨ 开心"}</button>
              <button type="button" class="pixel-btn btn-xs ${currentExpr === "shock" ? "btn-rose" : "btn-slate"}" data-expr="shock">${isMascot ? "😴 打盹" : "⚡ 惊慌"}</button>
            </div>
            <div class="portrait-nav-group">
              <button type="button" class="pixel-btn btn-xs btn-slate" id="p-prev">◀ 上一位</button>
              <button type="button" class="pixel-btn btn-xs btn-slate" id="p-next">下一位 ▶</button>
            </div>
          </div>

          <!-- Roster strip -->
          <div class="portrait-roster-strip" aria-label="快速切换角色">
            ${roster
              .map((rid) => {
                const a = getActor(rid);
                const thumb = a.isPixelMascot ? a.sprites.normal : a.portrait2d;
                const active = rid === currentId;
                return `
                  <button type="button" class="roster-thumb-btn${active ? " active" : ""}" data-rid="${rid}" style="--r-accent:${a.accent}" title="${CO.escapeHtml(a.name)}">
                    <img src="${thumb}" alt="${CO.escapeHtml(a.name)}" class="${a.isPixelMascot ? "" : "art-hd"}">
                    <span>${CO.escapeHtml(a.name)}</span>
                  </button>
                `;
              })
              .join("")}
          </div>
        </section>

        <!-- Right: Dossier & Interactions -->
        <aside class="portrait-dossier-col" aria-label="角色详细档案与互动">
          <div class="dossier-head-card">
            <div class="dossier-title-row">
              <h2 style="color:${actor.accent}">${CO.escapeHtml(actor.name)}</h2>
              <span class="module-chip">${CO.escapeHtml(joinTag)}</span>
            </div>
            <div class="dossier-sub">${CO.escapeHtml(actor.title)} · ${CO.escapeHtml(actor.roleTag)}</div>

            <div class="dossier-bond-bar">
              <div class="dossier-bond-top">
                <span>♥ 好感度 <strong>${isMascot ? "MAX" : bond}</strong> · ${CO.escapeHtml(bLv.label)}</span>
                <small>${CO.escapeHtml(nextB.label)}</small>
              </div>
              <progress value="${nextB.pct}" max="100"></progress>
            </div>
          </div>

          <!-- Live quote & quick banter -->
          <div class="dossier-quote-card">
            <p class="dossier-quote-text" id="p-quote-text">${CO.linkGlossaryTerms(quoteText)}</p>
            <div class="dossier-quote-actions">
              <button type="button" class="pixel-btn btn-xs btn-cyan" id="p-btn-poke">💬 轻戳互动</button>
              ${
                isMascot
                  ? `<button type="button" class="pixel-btn btn-xs btn-amber" id="p-btn-fortune">✨ 哈基米求签</button>`
                  : `<button type="button" class="pixel-btn btn-xs btn-emerald" id="p-btn-tip">🧠 听条实战秘籍</button>`
              }
            </div>
          </div>

          <!-- Character Bio & Profile details -->
          <div class="dossier-details-card">
            <p class="dossier-bio">${CO.escapeHtml(actor.bio)}</p>
            ${prof.motto ? `<div class="dossier-motto">“${CO.escapeHtml(prof.motto)}”</div>` : ""}

            <div class="dossier-tags-row">
              ${(prof.personality || []).map((t) => `<span class="dossier-pill personality">${CO.escapeHtml(t)}</span>`).join("")}
              ${(prof.specialties || [])
                .map((sp) => `<span class="dossier-pill tech">${CO.linkGlossaryTerms(sp, [sp])}</span>`)
                .join("")}
            </div>

            <dl class="dossier-kv">
              ${prof.deskItem ? `<div><dt>工位标志</dt><dd>${CO.escapeHtml(prof.deskItem)}</dd></div>` : ""}
              ${prof.hobby ? `<div><dt>日常爱好</dt><dd>${CO.escapeHtml(prof.hobby)}</dd></div>` : ""}
              ${favGiftNames.length ? `<div><dt>最爱礼物</dt><dd style="color:#fde68a">🎁 ${CO.escapeHtml(favGiftNames.join("、"))}</dd></div>` : ""}
              ${
                stepStat && stepStat.total > 0
                  ? `<div><dt>TA的工单</dt><dd>已攻克 <strong>${stepStat.solved} / ${stepStat.total}</strong> 题</dd></div>`
                  : ""
              }
            </dl>

            ${
              prof.bondPerks
                ? `<div class="dossier-perks">
                     <span class="${bLv.lv >= 2 ? "unlocked" : ""}">Lv.2: ${CO.escapeHtml(prof.bondPerks.lv2)}</span>
                     <span class="${bLv.lv >= 3 ? "unlocked" : ""}">Lv.3: ${CO.escapeHtml(prof.bondPerks.lv3)}</span>
                     <span class="${bLv.lv >= 4 ? "unlocked" : ""}">Lv.4: ${CO.escapeHtml(prof.bondPerks.lv4)}</span>
                   </div>`
                : ""
            }
          </div>

          <!-- Actions: Story, Gifts, Minigames -->
          <div class="dossier-actions-card">
            ${
              isMascot
                ? `<div class="dossier-action-row">
                     <button type="button" class="pixel-btn btn-amber btn-xs" id="p-hakimi-pet">🫳 揉揉哈基米顺毛</button>
                     <button type="button" class="pixel-btn btn-emerald btn-xs" id="p-hakimi-treat">🐟 喂一条小鱼干</button>
                   </div>`
                : `<div class="dossier-action-row">
                     <button type="button" class="pixel-btn btn-emerald btn-xs" id="p-btn-cg">🖼️ 羁绊 CG 相册 (${CO.cg ? CO.cg.getCharProgress(actor.id).unlockedCount : 0}/3)</button>
                     <button type="button" class="pixel-btn btn-rose btn-xs" id="p-btn-story">💌 专属羁绊小剧场 (${clearedStories}/${stories.length})</button>
                     ${(actor.minigames || [])
                       .map((mgId) => {
                         const mg = CO.minigames && CO.minigames.get(mgId);
                         return `<button type="button" class="pixel-btn btn-violet btn-xs" data-mg="${mgId}">🎮 ${CO.escapeHtml(mg ? mg.title : mgId)}</button>`;
                       })
                       .join("")}
                   </div>
                   <div class="dossier-gift-row">
                     ${
                       giftItems.length > 0
                         ? giftItems
                             .map(
                               (g) =>
                                 `<button type="button" class="pixel-btn btn-amber btn-xs" data-gift="${g.id}">🎁 ${CO.escapeHtml(g.name)} (${CO.state.gifts[g.id]})</button>`
                             )
                             .join("")
                         : `<button type="button" class="pixel-btn btn-slate btn-xs" id="p-btn-shop-gift">🛒 礼物袋空啦 · 去商店买礼物</button>`
                     }
                   </div>`
            }
          </div>
        </aside>
      </div>
    `;

    // Bind parallax on 2D art frame (honors prefers-reduced-motion)
    const artFrame = body.querySelector("#portrait-art-frame");
    const mainImg = body.querySelector("#p-main-img");
    if (artFrame && mainImg && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      artFrame.addEventListener("pointermove", (e) => {
        const r = artFrame.getBoundingClientRect();
        const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 10;
        const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 8;
        mainImg.style.transform = `scale(1.03) translate(${(-nx).toFixed(1)}px, ${(-ny).toFixed(1)}px)`;
      });
      artFrame.addEventListener("pointerleave", () => {
        mainImg.style.transform = "";
      });
    }

    // Bind fullview toggle
    body.querySelector("#p-toggle-full").addEventListener("click", () => {
      CO.SFX.click();
      isFullView = !isFullView;
      render(body.querySelector("#p-quote-text").textContent);
    });

    // Poke / tap interaction
    function handlePoke() {
      const frame = body.querySelector("#portrait-art-frame");
      if (isMascot) {
        CO.SFX.meow();
      } else {
        CO.SFX.click();
      }
      spawnHeart(frame);
      currentExpr = "happy";
      let bonus = "";
      if (!isMascot) {
        const used = CO.state.tapBondUsedChapter[actor.id] || 0;
        if (used < 3) {
          CO.state.tapBondUsedChapter[actor.id] = used + 1;
          CO.econ.addBond(actor.id, 1);
          bonus = " （♥ 好感 +1）";
        }
      }
      if (CO.bounties) CO.bounties.record("office_interact", 1);
      if (CO.stage) CO.stage.renderHUD();
      CO.saveGame();
      render(pickQuote(actor, "happy") + bonus);
    }

    body.querySelector("#p-tap-art").addEventListener("click", handlePoke);
    body.querySelector("#p-btn-poke").addEventListener("click", handlePoke);

    // Expression buttons
    body.querySelectorAll("[data-expr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        CO.SFX.click();
        currentExpr = btn.dataset.expr || "normal";
        render(pickQuote(actor, currentExpr));
      });
    });

    // Prev / Next & roster strip
    body.querySelector("#p-prev").addEventListener("click", () => {
      CO.SFX.click();
      const prevIdx = (curIdx - 1 + roster.length) % roster.length;
      currentId = roster[prevIdx];
      currentExpr = "normal";
      markViewed(currentId);
      render();
    });
    body.querySelector("#p-next").addEventListener("click", () => {
      CO.SFX.click();
      const nextIdx = (curIdx + 1) % roster.length;
      currentId = roster[nextIdx];
      currentExpr = "normal";
      markViewed(currentId);
      render();
    });
    body.querySelectorAll("[data-rid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        CO.SFX.click();
        currentId = btn.dataset.rid;
        currentExpr = "normal";
        markViewed(currentId);
        render();
      });
    });

    // Tip / Fortune
    const tipBtn = body.querySelector("#p-btn-tip");
    if (tipBtn) {
      tipBtn.addEventListener("click", () => {
        CO.SFX.click();
        const tips = (C.talk[actor.id] && C.talk[actor.id].tips) || [];
        const tip = tips[Math.floor(Math.random() * tips.length)] || actor.bio;
        body.querySelector("#p-quote-text").innerHTML = `🧠 <strong>实战秘籍</strong>：${CO.linkGlossaryTerms(tip)}`;
      });
    }

    const fortBtn = body.querySelector("#p-btn-fortune");
    if (fortBtn) {
      fortBtn.addEventListener("click", () => {
        CO.SFX.coin();
        const forts = (C.talk && C.talk.hakimi && C.talk.hakimi.fortunes) || [{ luck: "🌟 大吉", msg: "今日全线绿灯！", tip: "" }];
        const f = forts[Math.floor(Math.random() * forts.length)];
        body.querySelector("#p-quote-text").innerHTML = `✨ <strong>【${CO.escapeHtml(f.luck)}】</strong> ${CO.escapeHtml(f.msg)} ${CO.formatInlineMarkdown(f.tip || "")}`;
      });
    }

    const hPet = body.querySelector("#p-hakimi-pet");
    if (hPet) {
      hPet.addEventListener("click", () => {
        CO.SFX.meow();
        CO.ach.unlock("hakimi_pet");
        currentExpr = "happy";
        const pets = (C.talk && C.talk.hakimi && C.talk.hakimi.petLines) || ["哈基米呼噜呼噜贴着你~"];
        const msg = pets[Math.floor(Math.random() * pets.length)];
        if (CO.bounties) CO.bounties.record("office_interact", 1);
        CO.saveGame();
        render(msg);
      });
    }

    const hTreat = body.querySelector("#p-hakimi-treat");
    if (hTreat) {
      hTreat.addEventListener("click", () => {
        CO.SFX.gift();
        CO.ach.unlock("hakimi_pet");
        currentExpr = "happy";
        const treats = (C.talk && C.talk.hakimi && C.talk.hakimi.treatLines) || ["咔嚓咔嚓吃完小鱼干！"];
        const msg = treats[Math.floor(Math.random() * treats.length)];
        if (CO.bounties) CO.bounties.record("office_interact", 1);
        CO.saveGame();
        render(msg);
      });
    }

    // CG Gallery link
    const cgBtn = body.querySelector("#p-btn-cg");
    if (cgBtn) {
      cgBtn.addEventListener("click", async () => {
        CO.SFX.click();
        await CO.closeDialogAnimated(dlg);
        if (CO.cg) CO.cg.openGallery(actor.id);
      });
    }

    // Story modal link
    const storyBtn = body.querySelector("#p-btn-story");
    if (storyBtn) {
      storyBtn.addEventListener("click", async () => {
        CO.SFX.click();
        await CO.closeDialogAnimated(dlg);
        if (CO.office && CO.office.openStoryDialog) CO.office.openStoryDialog(actor.id);
      });
    }

    // Minigames
    body.querySelectorAll("[data-mg]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        CO.SFX.click();
        await CO.closeDialogAnimated(dlg);
        if (CO.minigames) CO.minigames.open(btn.dataset.mg);
      });
    });

    // Gifts
    body.querySelectorAll("[data-gift]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const gid = btn.dataset.gift;
        if (!CO.state.gifts[gid] || CO.state.gifts[gid] <= 0) return;
        const isFav = Array.isArray(actor.favGifts) && actor.favGifts.includes(gid);
        const boost = isFav ? 30 : 15;
        CO.state.gifts[gid] -= 1;
        if (!CO.state.giftTypesSent.includes(gid)) CO.state.giftTypesSent.push(gid);
        CO.econ.addBond(actor.id, boost);
        CO.SFX.gift();
        currentExpr = "happy";
        const t = C.talk[actor.id];
        const msg = isFav ? t.giftLines.fav : t.giftLines.default;
        CO.toast(`🎁 送礼成功`, `${actor.name} 好感 +${boost}${isFav ? "（最爱加倍！）" : ""}`, "combo");
        if (CO.bounties) CO.bounties.record("office_interact", 1);
        if (CO.stage) CO.stage.renderHUD();
        CO.saveGame();
        render(msg);
      });
    });

    const shopGiftBtn = body.querySelector("#p-btn-shop-gift");
    if (shopGiftBtn) {
      shopGiftBtn.addEventListener("click", async () => {
        CO.SFX.click();
        await CO.closeDialogAnimated(dlg);
        if (CO.dialogs) CO.dialogs.openShop("gift");
      });
    }
  }

  CO.portrait = {
    open(charId = "linxi", opts = {}) {
      const dlg = $("portrait-dialog");
      if (!dlg) return;
      currentId = getActor(charId).id;
      currentExpr = opts.expr && EXPR_META[opts.expr] ? opts.expr : "normal";
      isFullView = false;
      markViewed(currentId);
      if (CO.SFX) CO.SFX.click();
      render();
      if (!dlg.open) dlg.showModal();
    },
  };
})();
