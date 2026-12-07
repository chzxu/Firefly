/* ============================================================================
 * 《机房物语：云端筑梦录》— 分阶段好感 CG 相册 & 《千恋·万花》风全屏演出器 (CO.cg)
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  let galleryFilter = "all";

  function getEvents() {
    return C.cgEvents || [];
  }

  function isUnlocked(cg) {
    if (!CO.state || !cg) return false;
    const bond = (CO.state.bonds && CO.state.bonds[cg.charId]) || 0;
    const unlockedSet = CO.state.unlockedCGs || [];
    return bond >= cg.minBond || unlockedSet.includes(cg.id);
  }

  function checkUnlocks() {
    if (!CO.state) return;
    if (!Array.isArray(CO.state.unlockedCGs)) CO.state.unlockedCGs = [];
    let newly = 0;
    getEvents().forEach((cg) => {
      const bond = (CO.state.bonds && CO.state.bonds[cg.charId]) || 0;
      if (bond >= cg.minBond && !CO.state.unlockedCGs.includes(cg.id)) {
        CO.state.unlockedCGs.push(cg.id);
        newly += 1;
        const ch = C.characters[cg.charId];
        CO.toast(
          "🌸 新羁绊 CG 解锁！",
          `与 ${ch ? ch.name : cg.charId} 达成好感 ♥${cg.minBond}，解锁《${cg.title}》！可在「🖼️ CG相册」观赏。`,
          "ach"
        );
      }
    });
    if (newly > 0) CO.saveGame();
    updateCgHudBadge();
  }

  function updateCgHudBadge() {
    const badge = $("cg-new-dot");
    if (!badge || !CO.state) return;
    const unlocked = getEvents().filter((cg) => isUnlocked(cg));
    const watched = new Set(CO.state.watchedCGs || []);
    const unwatchedCount = unlocked.filter((cg) => !watched.has(cg.id)).length;
    badge.hidden = unwatchedCount === 0;
  }

  function getCharProgress(charId) {
    const list = getEvents().filter((cg) => cg.charId === charId).sort((a, b) => a.stage - b.stage);
    const unlockedCount = list.filter((cg) => isUnlocked(cg)).length;
    const watchedSet = new Set((CO.state && CO.state.watchedCGs) || []);
    const watchedCount = list.filter((cg) => watchedSet.has(cg.id)).length;
    return { list, unlockedCount, watchedCount, total: list.length };
  }

  function renderGallery() {
    const body = $("cg-gallery-body");
    const sub = $("cg-gallery-sub");
    if (!body) return;

    const allEvents = getEvents();
    const unlockedTotal = allEvents.filter((cg) => isUnlocked(cg)).length;
    const watchedSet = new Set((CO.state && CO.state.watchedCGs) || []);
    if (sub) {
      sub.textContent = `全员 6 阶段羁绊 CG（共 ${allEvents.length} 幕）· 已解锁 ${unlockedTotal} / ${allEvents.length} 幕（已观赏 ${watchedSet.size} 幕）· ♥25 / 55 / 90 / 125 / 160 / 200 逐幕解锁`;
    }

    const chars = Object.values(C.characters || {});
    const filtered = galleryFilter === "all"
      ? allEvents
      : allEvents.filter((cg) => cg.charId === galleryFilter);

    // Senren-Banka style affinity route tree bar for selected character (6 stages)
    let routeBarHtml = "";
    if (galleryFilter !== "all" && C.characters[galleryFilter]) {
      const ch = C.characters[galleryFilter];
      const bond = (CO.state && CO.state.bonds && CO.state.bonds[ch.id]) || 10;
      const stages = getEvents().filter((g) => g.charId === ch.id).sort((a, b) => a.stage - b.stage);
      const toneLabel = ch.gender === "male" ? "🤜 铁哥们兄弟线" : "💕 心动暧昧路线";
      routeBarHtml = `
        <div class="cg-route-tree" style="--cg-accent:${ch.accent}">
          <div class="cg-route-head">
            <img class="art-hd" src="${ch.portrait2d || ch.sprites.normal}" alt="${CO.escapeHtml(ch.name)}">
            <div>
              <strong>${CO.escapeHtml(ch.name)} · ${toneLabel}（全 6 幕）</strong>
              <div>当前好感 <span style="color:#ff9eb5;font-weight:800">♥ ${bond}</span> · ${CO.escapeHtml(CO.econ.getBondLevel(bond).label)}</div>
            </div>
          </div>
          <div class="cg-route-nodes">
            ${stages
              .map((st) => {
                const ok = isUnlocked(st);
                const seen = watchedSet.has(st.id);
                return `
                  <button type="button" class="cg-route-node${ok ? " unlocked" : ""}${seen ? " watched" : ""}" data-play="${st.id}" ${ok ? "" : "disabled"}>
                    <span class="cg-node-lv">第 ${st.stage} 幕 · ♥${st.minBond}</span>
                    <span class="cg-node-name">${ok ? CO.escapeHtml(st.title.split(" · ")[0]) : "🔒 未解锁"}</span>
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    }

    body.innerHTML = `
      <div class="cg-filter-tabs" role="tablist">
        <button type="button" class="tab-btn${galleryFilter === "all" ? " active" : ""}" data-char="all">🌸 全部 (${unlockedTotal}/${allEvents.length})</button>
        ${chars
          .map((ch) => {
            const p = getCharProgress(ch.id);
            const icon = ch.gender === "male" ? "🤜" : "💕";
            return `<button type="button" class="tab-btn${galleryFilter === ch.id ? " active" : ""}" data-char="${ch.id}" style="--t-accent:${ch.accent}">${icon} ${CO.escapeHtml(ch.name)} (${p.unlockedCount}/${p.total})</button>`;
          })
          .join("")}
      </div>
      ${routeBarHtml}
      <div class="cg-grid">
        ${filtered
          .map((cg) => {
            const ch = C.characters[cg.charId] || {};
            const ok = isUnlocked(cg);
            const seen = watchedSet.has(cg.id);
            const toneBadge = cg.routeTone === "bro" ? "🤜 兄弟情" : "💕 心动剧";
            const thumbSrc = cg.cgArt || ch.portrait2d || (ch.sprites && ch.sprites.normal) || "";
            return `
              <article class="cg-card${ok ? " is-unlocked" : " is-locked"}" style="--cg-accent:${ch.accent || "#38bdf8"}">
                <div class="cg-thumb-wrap" style="background:${cg.theme ? cg.theme.bgGrad : "#131b36"}">
                  <img class="${cg.cgArt || ch.portrait2d ? "art-hd" : ""}" src="${thumbSrc}" alt="${CO.escapeHtml(cg.title)}" loading="lazy">
                  <span class="cg-stage-badge">阶段 ${cg.stage} · ♥${cg.minBond}</span>
                  <span class="cg-tone-badge">${toneBadge}</span>
                  ${
                    ok
                      ? `<span class="cg-status-badge ${seen ? "seen" : "new"}">${seen ? "✓ 已收藏" : "✨ 新解锁"}</span>`
                      : `<div class="cg-lock-veil"><span>🔒 好感 ♥${cg.minBond} 解锁（第 ${cg.stage} 幕）</span></div>`
                  }
                </div>
                <div class="cg-card-body">
                  <h3>${ok ? CO.escapeHtml(cg.title) : `？？？ · ${CO.escapeHtml(ch.name || "")}第 ${cg.stage} 幕`}</h3>
                  <small>${CO.escapeHtml(cg.sceneTag)}</small>
                  <p>${ok ? CO.escapeHtml(cg.summary) : `将与 ${CO.escapeHtml(ch.name || "")} 的好感度提升至 ♥${cg.minBond}（聊天、送礼、答题、小剧场均可加好感）即可解锁本幕专属 CG 演出！`}</p>
                  <div class="cg-card-foot">
                    ${
                      ok
                        ? `<button type="button" class="pixel-btn btn-emerald btn-xs" data-play="${cg.id}">${seen ? "▶ 重温本幕 CG" : "🌸 立即观赏演出 (+XP)"}</button>`
                        : `<button type="button" class="pixel-btn btn-slate btn-xs" disabled>还差 ${Math.max(0, cg.minBond - ((CO.state.bonds && CO.state.bonds[cg.charId]) || 0))} 点好感</button>`
                    }
                  </div>
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;

    body.querySelectorAll("[data-char]").forEach((btn) => {
      btn.addEventListener("click", () => {
        CO.SFX.click();
        galleryFilter = btn.dataset.char || "all";
        renderGallery();
      });
    });

    body.querySelectorAll("[data-play]").forEach((btn) => {
      btn.addEventListener("click", () => {
        CO.SFX.click();
        playCG(btn.dataset.play);
      });
    });
  }

  function buildParticlesHtml(kind) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "";
    const count = kind === "rain" ? 18 : 14;
    const items = [];
    for (let i = 0; i < count; i++) {
      const left = Math.round((i * 100) / count + (i % 3) * 2);
      const delay = ((i * 0.43) % 3.2).toFixed(2);
      const dur = (kind === "rain" ? 1.1 + (i % 4) * 0.25 : 4.2 + (i % 5) * 0.7).toFixed(2);
      const sym = kind === "petals" ? "🌸" : kind === "stars" ? "✦" : kind === "bubbles" ? "○" : kind === "sparks" ? "⚡" : "";
      items.push(
        `<span class="cg-particle p-${kind}" style="left:${left}%;animation-delay:-${delay}s;animation-duration:${dur}s">${sym}</span>`
      );
    }
    return items.join("");
  }

  function playCG(cgId) {
    const cg = getEvents().find((g) => g.id === cgId);
    const dlg = $("cg-viewer-dialog");
    const mount = $("cg-viewer-mount");
    if (!cg || !dlg || !mount) return;
    if (!isUnlocked(cg)) {
      CO.SFX.error();
      CO.toast("🔒 尚未解锁", `需要好感度达到 ♥${cg.minBond} 才可观赏本幕 CG！`);
      return;
    }

    const ch = C.characters[cg.charId] || C.characters.linxi;
    const totalStages = getEvents().filter((g) => g.charId === cg.charId).length || 6;
    let lineIdx = 0;
    let choicePicked = null;
    let hideDialogue = false;
    let isAuto = false;
    let isTyping = false;
    let typeTimer = null;
    let autoTimer = null;

    function clearTimers() {
      if (typeTimer) {
        window.clearInterval(typeTimer);
        typeTimer = null;
      }
      if (autoTimer) {
        window.clearTimeout(autoTimer);
        autoTimer = null;
      }
      isTyping = false;
    }

    function onDialogClose() {
      isAuto = false;
      clearTimers();
    }
    dlg.removeEventListener("close", onDialogClose);
    dlg.addEventListener("close", onDialogClose, { once: true });

    const titleEl = $("cg-viewer-title");
    if (titleEl) {
      titleEl.textContent = `${cg.routeTone === "bro" ? "🤜" : "🌸"} ${ch.name} · ${cg.title}`;
    }

    function renderLine(instant = false) {
      clearTimers();
      const step = cg.script[lineIdx];
      if (!step) return;

      const isLast = lineIdx >= cg.script.length - 1;
      const expr = (choicePicked && choicePicked.expr) || step.expr || "happy";
      const isCharSpeaking = choicePicked || (step.speaker !== "narration" && step.speaker !== "player");
      const spName = choicePicked
        ? ch.name
        : step.speaker === "narration"
        ? "旁白"
        : step.speaker === "player"
        ? "你（主人公）"
        : ch.name;
      const spColor = choicePicked
        ? ch.accent
        : step.speaker === "narration"
        ? "#cbd5e1"
        : step.speaker === "player"
        ? "#fde047"
        : ch.accent;

      const displayText = choicePicked ? choicePicked.reply : step.text;
      const showChoices = Array.isArray(step.choices) && step.choices.length > 0 && !choicePicked;
      const avatarSrc = (ch.portraits2d && ch.portraits2d[expr]) || ch.portrait2d || (ch.sprites && ch.sprites[expr]) || "";
      const totalLines = cg.script.length;

      mount.innerHTML = `
        <div class="cg-stage-wrap${hideDialogue ? " is-pure-art" : ""}" style="--cg-accent:${ch.accent};background:${cg.theme ? cg.theme.bgGrad : "#0c1328"}">
          <div class="cg-particles-layer" aria-hidden="true">${buildParticlesHtml(cg.theme ? cg.theme.particle : "stars")}</div>
          <div class="cg-ambient-glow" style="background:radial-gradient(circle at 50% 45%, ${cg.theme ? cg.theme.glow : ch.accent}33 0%, transparent 66%)"></div>

          <div class="cg-top-badges">
            <span class="cg-scene-tag">📍 ${CO.escapeHtml(cg.sceneTag)}</span>
            <span class="cg-scene-tag">${cg.routeTone === "bro" ? "🤜 铁哥们热血羁绊" : "💕 浪漫心动瞬间"} · 第 ${cg.stage}/${totalStages} 幕</span>
          </div>

          <div class="cg-art-showcase" data-expr="${expr}">
            ${
              cg.cgArt
                ? `<img class="cg-full-art art-hd" src="${cg.cgArt}" alt="${CO.escapeHtml(cg.title)}">`
                : `<div class="cg-vn-portrait-compose">
                     <img class="cg-vn-char art-hd" src="${avatarSrc}" alt="${CO.escapeHtml(ch.name)}">
                     <span class="cg-vn-mood-badge">${expr === "shock" ? "💓 心跳加速" : expr === "happy" ? "✨ 温柔笑颜" : "💭 轻声细语"}</span>
                   </div>`
            }
          </div>

          <div class="cg-vn-dialogue-box" id="cg-vn-box">
            <div class="cg-vn-speaker-row">
              ${isCharSpeaking && avatarSrc ? `<img class="cg-vn-avatar art-hd" src="${avatarSrc}" alt="">` : ""}
              <span class="cg-vn-nameplate" style="border-color:${spColor};color:${spColor}">${CO.escapeHtml(spName)}</span>
              <span class="cg-vn-step-num">${lineIdx + 1} / ${totalLines}</span>
              <button type="button" class="pixel-btn btn-xs ${isAuto ? "btn-emerald cg-auto-active" : "btn-slate"}" id="cg-auto-btn" title="自动播放下一句">${isAuto ? "⏸ 自动中" : "▶ 自动"}</button>
              <button type="button" class="pixel-btn btn-xs btn-slate" id="cg-hide-ui-btn" title="隐藏对话框纯净赏图">👁️ 赏图</button>
            </div>
            <p class="cg-vn-text" id="cg-vn-text"></p>
            ${
              showChoices
                ? `<div class="cg-vn-choices" id="cg-vn-choices" hidden>
                     ${step.choices
                       .map(
                         (opt, oi) =>
                           `<button type="button" class="choice-btn" data-cg-opt="${oi}"><span class="choice-key">${oi + 1}</span><span class="choice-text">${CO.escapeHtml(opt.text)}</span></button>`
                       )
                       .join("")}
                   </div>`
                : `<div class="cg-vn-next-row">
                     <button type="button" class="pixel-btn ${isLast ? "btn-emerald" : "btn-cyan"} btn-xs" id="cg-next-btn">
                       ${isLast ? "✨ 完成本幕 CG 回忆 ▶" : "继续 ▶"}
                     </button>
                   </div>`
            }
          </div>

          <button type="button" class="cg-restore-pill" id="cg-restore-btn" ${hideDialogue ? "" : "hidden"}>👁️ 点击恢复对白</button>
        </div>
      `;

      const textEl = mount.querySelector("#cg-vn-text");
      const choicesEl = mount.querySelector("#cg-vn-choices");

      function scheduleAutoIfActive() {
        if (autoTimer) window.clearTimeout(autoTimer);
        if (isAuto && !showChoices && !hideDialogue && dlg.open) {
          autoTimer = window.setTimeout(advanceLine, 3000);
        }
      }

      function onTextDone() {
        clearTimers();
        if (textEl) textEl.innerHTML = CO.formatInlineMarkdown(displayText);
        if (choicesEl) choicesEl.hidden = false;
        scheduleAutoIfActive();
      }

      function finishTyping() {
        if (!isTyping) return false;
        onTextDone();
        return true;
      }

      const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (instant || hideDialogue || reduce) {
        onTextDone();
      } else {
        isTyping = true;
        let idx = 0;
        if (textEl) textEl.textContent = "";
        typeTimer = window.setInterval(() => {
          idx += 2;
          if (idx >= displayText.length) {
            onTextDone();
          } else if (textEl) {
            textEl.textContent = displayText.slice(0, idx);
          }
        }, 20);
      }

      const autoBtn = mount.querySelector("#cg-auto-btn");
      if (autoBtn) {
        autoBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          CO.SFX.click();
          isAuto = !isAuto;
          autoBtn.textContent = isAuto ? "⏸ 自动中" : "▶ 自动";
          autoBtn.className = `pixel-btn btn-xs ${isAuto ? "btn-emerald cg-auto-active" : "btn-slate"}`;
          if (!isAuto && autoTimer) {
            window.clearTimeout(autoTimer);
            autoTimer = null;
          } else if (isAuto && !isTyping) {
            scheduleAutoIfActive();
          }
        });
      }

      mount.querySelector("#cg-hide-ui-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        CO.SFX.click();
        isAuto = false;
        hideDialogue = true;
        renderLine(true);
      });

      const restoreBtn = mount.querySelector("#cg-restore-btn");
      if (restoreBtn) {
        restoreBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          CO.SFX.click();
          hideDialogue = false;
          renderLine(true);
        });
      }

      mount.querySelectorAll("[data-cg-opt]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const oi = Number(btn.dataset.cgOpt);
          choicePicked = step.choices[oi];
          CO.SFX.gift();
          if (choicePicked && choicePicked.bondBonus) {
            CO.econ.addBond(ch.id, choicePicked.bondBonus);
          }
          renderLine();
        });
      });

      const nextBtn = mount.querySelector("#cg-next-btn");
      if (nextBtn) {
        nextBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (finishTyping()) return;
          advanceLine();
        });
      }

      const stageWrap = mount.querySelector(".cg-stage-wrap");
      stageWrap.addEventListener("click", (e) => {
        if (hideDialogue) {
          hideDialogue = false;
          renderLine(true);
          return;
        }
        if (e.target.closest("button")) return;
        if (finishTyping()) return;
        if (!showChoices) advanceLine();
      });
    }

    function advanceLine() {
      clearTimers();
      CO.SFX.click();
      if (lineIdx < cg.script.length - 1) {
        lineIdx += 1;
        choicePicked = null;
        renderLine();
        return;
      }
      isAuto = false;
      // Finished watching!
      if (!Array.isArray(CO.state.watchedCGs)) CO.state.watchedCGs = [];
      const firstWatch = !CO.state.watchedCGs.includes(cg.id);
      if (firstWatch) {
        CO.state.watchedCGs.push(cg.id);
        const xpG = CO.econ.addXp(cg.rewardXp || 35);
        CO.econ.addBond(ch.id, cg.rewardBond || 5);
        CO.ach.checkAll();
        CO.saveGame();
        if (CO.stage) CO.stage.renderHUD();
        CO.toast("🌸 羁绊回忆已收藏！", `首次观赏《${cg.title}》：${ch.name}好感 +${cg.rewardBond || 5} · +${xpG} XP`, "combo");
      } else {
        CO.SFX.gift();
      }
      updateCgHudBadge();
      if (CO.closeDialogAnimated) CO.closeDialogAnimated(dlg);
      else dlg.close();
      if ($("cg-gallery-dialog") && $("cg-gallery-dialog").open) {
        renderGallery();
      }
    }

    renderLine();
    if (!dlg.open) dlg.showModal();
  }

  CO.cg = {
    checkUnlocks,
    updateCgHudBadge,
    isUnlocked,
    getCharProgress,
    openGallery(filterCharId = "all") {
      const dlg = $("cg-gallery-dialog");
      if (!dlg) return;
      galleryFilter = filterCharId || "all";
      checkUnlocks();
      CO.SFX.click();
      renderGallery();
      if (!dlg.open) dlg.showModal();
    },
    playCG,
  };
})();
