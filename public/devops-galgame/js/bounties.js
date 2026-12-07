/* ============================================================================
 * 《机房物语：云端筑梦录》— 每日运维委托悬赏系统 (CO.bounties)
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  const TEMPLATES = [
    {
      id: "b_first_try",
      type: "first_try_steps",
      title: "精准排障零失误",
      desc: "一次命中完成 3 道实战运维工单",
      target: 3,
      rewardMoney: 220,
      rewardXp: 80,
      bonusKind: "coffee",
      bonusLabel: "☕ 冰美式 ×1",
    },
    {
      id: "b_cli_typing",
      type: "cli_typing_win",
      title: "终端盲打手速试炼",
      desc: "切换「⌨️ 手敲模式」并手敲命令通过 2 题",
      target: 2,
      rewardMoney: 320,
      rewardXp: 110,
      bonusKind: "hint",
      bonusLabel: "💡 请教券 ×1",
    },
    {
      id: "b_minigame",
      type: "play_minigame",
      title: "机房街机解压挑战",
      desc: "在「🎮 小游戏厅」完成任意 1 局运维小游戏",
      target: 1,
      rewardMoney: 180,
      rewardXp: 70,
      bonusKind: "shield",
      bonusLabel: "⚡ 护盾 ×1",
    },
    {
      id: "b_interact",
      type: "office_interact",
      title: "团队凝聚力升温",
      desc: "在立绘档案室或办公室与伙伴互动 3 次",
      target: 3,
      rewardMoney: 160,
      rewardXp: 65,
      bonusKind: "hint",
      bonusLabel: "💡 请教券 ×1",
    },
    {
      id: "b_study",
      type: "term_or_mistake",
      title: "温故知新笔记整理",
      desc: "点开 3 个蓝色术语词条或攻克错题",
      target: 3,
      rewardMoney: 180,
      rewardXp: 75,
      bonusKind: "coffee",
      bonusLabel: "☕ 冰美式 ×1",
    },
    {
      id: "b_incident",
      type: "incident_clear",
      title: "应急响应演练",
      desc: "成功处置 1 起突发告警或故障演练",
      target: 1,
      rewardMoney: 260,
      rewardXp: 100,
      bonusKind: "shield",
      bonusLabel: "⚡ 护盾 ×1",
    },
  ];

  function ensureToday() {
    if (!CO.state) return null;
    const day = CO.state.day || 1;
    const cur = CO.state.dailyBounties;
    if (cur && cur.day === day && Array.isArray(cur.tasks) && cur.tasks.length === 3) {
      updateHudDot();
      return cur;
    }

    // Pick 3 varied templates deterministically by day index so each day feels fresh
    const pool = TEMPLATES.slice();
    const picked = [];
    const offset = (day - 1) % pool.length;
    // Always include one main-quest/CLI or study task + one interactive task
    for (let i = 0; i < 3; i++) {
      const idx = (offset + i * 2) % pool.length;
      const tpl = pool[idx];
      picked.push({
        id: tpl.id,
        type: tpl.type,
        title: tpl.title,
        desc: tpl.desc,
        target: tpl.target,
        progress: 0,
        claimed: false,
        notified: false,
        rewardMoney: tpl.rewardMoney,
        rewardXp: tpl.rewardXp,
        bonusKind: tpl.bonusKind,
        bonusLabel: tpl.bonusLabel,
      });
    }
    CO.state.dailyBounties = { day, tasks: picked };
    updateHudDot();
    return CO.state.dailyBounties;
  }

  function hasClaimable() {
    if (!CO.state || !CO.state.dailyBounties) return false;
    return (CO.state.dailyBounties.tasks || []).some((t) => !t.claimed && t.progress >= t.target);
  }

  function updateHudDot() {
    const dot = $("bounty-dot");
    if (dot) dot.hidden = !hasClaimable();
  }

  function record(type, amount = 1) {
    if (!CO.state) return;
    const data = ensureToday();
    if (!data) return;
    let changed = false;
    data.tasks.forEach((t) => {
      if (t.type !== type || t.claimed || t.progress >= t.target) return;
      t.progress = Math.min(t.target, t.progress + amount);
      changed = true;
      if (t.progress >= t.target && !t.notified) {
        t.notified = true;
        CO.toast("📋 每日委托可领奖！", `「${t.title}」已达成，点击顶部「📋 委托」领取赏金！`, "combo");
      }
    });
    if (changed) {
      updateHudDot();
      CO.saveGame();
    }
  }

  function claimTask(idx) {
    const data = ensureToday();
    const t = data && data.tasks[idx];
    if (!t || t.claimed || t.progress < t.target) return;

    t.claimed = true;
    CO.state.bountiesClaimed = (CO.state.bountiesClaimed || 0) + 1;
    CO.econ.addMoney(t.rewardMoney);
    const xpGain = CO.econ.addXp(t.rewardXp);
    if (t.bonusKind === "coffee") {
      CO.state.bag.coffee_711 = (CO.state.bag.coffee_711 || 0) + 1;
    } else if (t.bonusKind === "hint") {
      CO.state.hintCards = (CO.state.hintCards || 0) + 1;
    } else if (t.bonusKind === "shield") {
      CO.state.shields = (CO.state.shields || 0) + 1;
    }

    CO.SFX.coin();
    CO.ach.checkAll();
    updateHudDot();
    CO.saveGame();
    if (CO.stage) CO.stage.renderHUD();
    CO.toast("🎁 委托奖励已发放！", `+¥${t.rewardMoney} · +${xpGain} XP · ${t.bonusLabel}`, "ach");
    renderDialog();
  }

  function renderDialog() {
    const data = ensureToday();
    const body = $("bounty-body");
    const sub = $("bounty-sub");
    if (!body || !data) return;
    if (sub) {
      const doneCnt = data.tasks.filter((t) => t.claimed).length;
      sub.textContent = `DAY ${data.day} 运维委托板 · 今日已完成领奖 ${doneCnt}/3（累计领取 ${CO.state.bountiesClaimed || 0} 次）`;
    }

    body.innerHTML = "";
    const list = document.createElement("div");
    list.className = "bounty-list";

    data.tasks.forEach((t, idx) => {
      const pct = Math.min(100, Math.round((t.progress / t.target) * 100));
      const ready = !t.claimed && t.progress >= t.target;
      const card = document.createElement("article");
      card.className = `bounty-card${t.claimed ? " is-claimed" : ready ? " is-ready" : ""}`;
      card.innerHTML = `
        <div class="bounty-card-main">
          <div class="bounty-card-head">
            <h3>${CO.escapeHtml(t.title)}</h3>
            <span class="bounty-prog-pill">${t.progress} / ${t.target}</span>
          </div>
          <p class="bounty-desc">${CO.escapeHtml(t.desc)}</p>
          <progress value="${pct}" max="100"></progress>
          <div class="bounty-rewards">
            <span>💰 +¥${t.rewardMoney}</span>
            <span>⭐ +${t.rewardXp} XP</span>
            <span>🎁 ${CO.escapeHtml(t.bonusLabel)}</span>
          </div>
        </div>
        <div class="bounty-card-act">
          ${
            t.claimed
              ? `<button type="button" class="pixel-btn btn-slate btn-xs" disabled>✓ 已领取</button>`
              : ready
              ? `<button type="button" class="pixel-btn btn-emerald" data-claim="${idx}">🎁 领取赏金</button>`
              : `<button type="button" class="pixel-btn btn-slate btn-xs" disabled>进行中</button>`
          }
        </div>
      `;
      const btn = card.querySelector("[data-claim]");
      if (btn) btn.addEventListener("click", () => claimTask(idx));
      list.appendChild(card);
    });

    body.appendChild(list);

    const tip = document.createElement("p");
    tip.className = "bounty-footnote";
    tip.textContent = "💡 小提示：每次进入新的一天（完成一章并日结后）委托会自动刷新，累计领取 5 次即可解锁成就「📋 悬赏猎人」！";
    body.appendChild(tip);
  }

  CO.bounties = {
    ensureToday,
    record,
    hasClaimable,
    updateHudDot,
    openDialog() {
      const dlg = $("bounty-dialog");
      if (!dlg) return;
      CO.SFX.click();
      ensureToday();
      renderDialog();
      dlg.showModal();
    },
  };
})();
