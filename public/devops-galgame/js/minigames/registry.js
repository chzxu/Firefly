/* ============================================================================
 * 小游戏注册表与宿主机管理 (#minigame-dialog)
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const registry = new Map();
  let activeUnmount = null;

  CO.minigames = {
    register(def) {
      registry.set(def.id, def);
    },

    list() {
      return Array.from(registry.values());
    },

    get(id) {
      return registry.get(id);
    },

    open(id, opts = {}) {
      const def = registry.get(id);
      if (!def) return;

      const dlg = document.getElementById("minigame-dialog");
      const mount = document.getElementById("mg-mount");
      const titleEl = document.getElementById("mg-title");
      const subEl = document.getElementById("mg-sub");
      const playsPill = document.getElementById("mg-plays-pill");
      const exitBtn = document.getElementById("mg-exit-btn");

      if (activeUnmount) {
        try { activeUnmount(); } catch {}
        activeUnmount = null;
      }
      mount.innerHTML = "";

      const rem = CO.econ.minigameRemainingPlays();
      const hostChar = CO.C.characters[def.host];
      titleEl.textContent = `🎮 ${def.title}`;
      subEl.textContent = `主持伙伴：${hostChar ? hostChar.name : "小周"} · ${def.desc}`;
      playsPill.textContent = rem > 0 ? `今日领奖次数：${rem}` : "练习模式（今日奖励次数已用完）";

      let settled = false;

      const closeAndCleanup = () => {
        if (activeUnmount) {
          try { activeUnmount(); } catch {}
          activeUnmount = null;
        }
        mount.innerHTML = "";
        if (dlg.open) dlg.close();
        if (typeof opts.onExit === "function") opts.onExit(settled);
      };

      exitBtn.onclick = () => {
        CO.SFX.click();
        closeAndCleanup();
      };

      const ctx = {
        isPractice: rem <= 0 && !opts.forceReward,
        finish({ score = 0, reward = 0, summary = "" }) {
          if (settled) return;
          settled = true;

          const eff = CO.econ.effects();
          const practice = rem <= 0 && !opts.forceReward;
          let finalMoney = 0;
          if (!practice && reward > 0) {
            finalMoney = Math.round(reward * (1 + eff.minigameRewardPct));
            CO.state.minigamePlaysToday += 1;
            CO.econ.addMoney(finalMoney);
          }

          if (!CO.state.minigamesPlayedTypes.includes(def.id)) {
            CO.state.minigamesPlayedTypes.push(def.id);
          }
          const xpGain = CO.econ.addXp(10);
          if (hostChar) CO.econ.addBond(hostChar.id, 3);
          if (CO.bounties) CO.bounties.record("play_minigame", 1);
          CO.ach.checkAll();
          CO.saveGame();
          if (CO.stage && CO.stage.renderHUD) CO.stage.renderHUD();

          const remAfter = CO.econ.minigameRemainingPlays();
          playsPill.textContent = remAfter > 0 ? `今日领奖次数：${remAfter}` : "练习模式";

          const box = document.createElement("div");
          box.className = "mg-result-box";
          box.innerHTML = `
            <strong>${practice ? "🕹️ 练习完成！" : "🎉 挑战结算完成！"}</strong>
            <div>得分：<strong>${score}</strong> ${summary ? `· ${CO.escapeHtml(summary)}` : ""}</div>
            <div>${
              practice
                ? `练习模式不计资金，获得公司经验 +${xpGain} XP${hostChar ? ` · ${hostChar.name}好感 +3` : ""}`
                : `获得奖金 <strong style="color:#fde047">+¥${finalMoney}</strong> · 公司经验 +${xpGain} XP${hostChar ? ` · ${hostChar.name}好感 +3` : ""}`
            }</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:4px">
              <button type="button" class="pixel-btn btn-cyan" id="mg-replay-btn">🔄 再来一局</button>
              <button type="button" class="pixel-btn btn-emerald" id="mg-done-btn">${opts.doneLabel || "返回"}</button>
            </div>
          `;
          mount.appendChild(box);
          CO.SFX.coin();

          box.querySelector("#mg-replay-btn").addEventListener("click", () => {
            CO.minigames.open(def.id, opts);
          });
          box.querySelector("#mg-done-btn").addEventListener("click", () => {
            closeAndCleanup();
          });
        },
      };

      const arcade = document.getElementById("arcade-dialog");
      if (arcade && arcade.open) arcade.close();

      dlg.showModal();
      const unmountFn = def.mount(mount, ctx);
      activeUnmount = typeof unmountFn === "function" ? unmountFn : null;
    },
  };
})();
