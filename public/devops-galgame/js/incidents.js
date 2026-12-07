/* ============================================================================
 * 《机房物语：云端筑梦录》v2 — 13 种突发运维事故调度与断网小恐龙分支
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  function maybeTrigger() {
    const ch = CO.stage.getCurrentChapter();
    if (!ch) return false;
    if (CO.state.stepsSinceIncident < 3) return false;
    if (CO.state.incidentsThisChapter >= 2) return false;
    if (Math.random() > 0.12) return false;

    const eff = CO.econ.effects();
    const eligible = C.incidents.filter((inc) => ch.num >= inc.minChapter && !eff.immune.has(inc.id));
    if (eligible.length === 0) return false;

    // Weighted pick
    const totalWeight = eligible.reduce((s, x) => s + (x.weight || 1), 0);
    let r = Math.random() * totalWeight;
    let chosen = eligible[0];
    for (const inc of eligible) {
      r -= inc.weight || 1;
      if (r <= 0) {
        chosen = inc;
        break;
      }
    }

    trigger(chosen.id);
    return true;
  }

  function trigger(incidentId) {
    const inc = C.incidents.find((i) => i.id === incidentId);
    if (!inc) return;

    CO.state.stepsSinceIncident = 0;
    CO.state.incidentsThisChapter += 1;
    CO.ephemeral.incidentQueue = {
      inc,
      mode: "briefing", // 'briefing' | 'steps' | 'choice-done'
      idx: 0,
      steps: inc.steps || [],
      halfReward: false,
      autoResultText: "",
    };

    CO.SFX.alarm();
    const vp = CO.stage.dom.sceneViewport;
    vp.classList.remove("incident-flash");
    void vp.offsetWidth;
    vp.classList.add("incident-flash");

    CO.stage.setPhase("incident");
    CO.saveGame();
    renderIncidentBriefing();
  }

  function renderIncidentBriefing() {
    const q = CO.ephemeral.incidentQueue;
    const inc = q.inc;
    const dom = CO.stage.dom;
    const ch = CO.stage.getCurrentChapter();

    dom.officeViewport.hidden = true;
    if (CO.stage.dom.cliInputBox) CO.stage.dom.cliInputBox.hidden = true;
    if (CO.stage.dom.btnToggleCli) CO.stage.dom.btnToggleCli.hidden = true;
    dom.teachCard.hidden = true;
    dom.hintBanner.hidden = true;
    dom.explainBanner.hidden = true;
    dom.choicesGrid.hidden = true;
    dom.btnOpenTeachMini.hidden = true;
    dom.btnUseHint.hidden = true;
    dom.btnIntermissionShop.hidden = true;
    dom.btnNext.hidden = true;

    CO.stage.setStageVisuals(ch.bg, inc.caller || "linxi", "shock", null);
    dom.missionModule.textContent = `🚨 突发事故 · ${inc.icon} ${inc.title}`;
    dom.diffChip.textContent = "P1 突发告警";
    dom.retryIndicator.textContent = "应急处置";
    dom.missionTask.textContent = inc.title;
    dom.terminalTitle.textContent = `pager-alert :: ${inc.id}`;
    dom.terminalCode.textContent = `[PAGER ALERT] ${inc.icon} ${inc.title}\n[CALLER] ${C.characters[inc.caller]?.name || inc.caller}\n[REWARD] 处置成功 +¥${inc.reward.money} · +${inc.reward.xp} XP`;

    dom.scenarioLine.hidden = false;
    dom.scenarioLine.textContent = `🚨 突发事件：${inc.title}`;
    dom.dialogueText.textContent = inc.intro;

    if (inc.specialView === "offline-dino") {
      dom.offlineBanner.hidden = false;
      const btnsEl = $("offline-btns");
      btnsEl.innerHTML = "";
      inc.choices.forEach((choice) => {
        if (choice.requiresItem && !CO.state.ownedPermanent.includes(choice.requiresItem)) return;
        const b = document.createElement("button");
        b.type = "button";
        b.className = `pixel-btn ${choice.action === "steps" ? "btn-emerald" : choice.action === "minigame:dino" ? "btn-amber" : "btn-cyan"}`;
        b.textContent = choice.label;
        b.addEventListener("click", () => handleIncidentChoice(choice));
        btnsEl.appendChild(b);
      });
    } else {
      dom.offlineBanner.hidden = true;
      dom.choicesGrid.hidden = false;
      dom.choicesGrid.innerHTML = "";
      inc.choices.forEach((choice, idx) => {
        if (choice.requiresItem && !CO.state.ownedPermanent.includes(choice.requiresItem)) return;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "choice-btn";
        b.innerHTML = `<span class="choice-key">${idx + 1}</span><span class="choice-text">${CO.escapeHtml(choice.label)}</span>`;
        b.addEventListener("click", () => handleIncidentChoice(choice));
        dom.choicesGrid.appendChild(b);
      });
    }
  }

  function handleIncidentChoice(choice) {
    const q = CO.ephemeral.incidentQueue;
    const inc = q.inc;
    const dom = CO.stage.dom;
    CO.SFX.click();

    if (choice.action === "steps") {
      dom.offlineBanner.hidden = true;
      q.mode = "steps";
      q.idx = 0;
      renderStep();
      return;
    }

    if (choice.action === "minigame:dino") {
      dom.offlineBanner.hidden = true;
      CO.ach.unlock("dino_slacker");
      CO.minigames.open("dino", {
        doneLabel: "玩爽了，回去看断网现场",
        onExit() {
          if (CO.state.phase !== "incident" || !CO.ephemeral.incidentQueue) return;
          // Offer quick choice: repair now or let Lin Xi fix it
          dom.offlineBanner.hidden = false;
          const btnsEl = $("offline-btns");
          btnsEl.innerHTML = `
            <button type="button" class="pixel-btn btn-emerald" id="off-now-fix">🛠️ 现在立刻抢救网络！（拿完整赏金）</button>
            <button type="button" class="pixel-btn btn-slate" id="off-skip-fix">😅 摆烂让林夕修（无事故赏金）</button>
          `;
          btnsEl.querySelector("#off-now-fix").addEventListener("click", () => {
            dom.offlineBanner.hidden = true;
            q.mode = "steps";
            q.idx = 0;
            renderStep();
          });
          btnsEl.querySelector("#off-skip-fix").addEventListener("click", () => {
            dom.offlineBanner.hidden = true;
            q.mode = "choice-done";
            CO.stage.setStageVisuals(CO.stage.getCurrentChapter().bg, "linxi", "shock", "xiaozhou");
            dom.dialogueText.textContent = "林夕黑着脸走过来自己把网卡和路由接好了：「下次断网再只顾着跳小恐龙，扣光你的冰美式！」（本次事故无赏金）";
            dom.btnNext.hidden = false;
            dom.btnNext.textContent = "回到主线 ▶";
          });
        },
      });
      return;
    }

    if (choice.action === "auto") {
      dom.offlineBanner.hidden = true;
      q.mode = "choice-done";
      const money = choice.halfReward ? Math.round(inc.reward.money * 0.5) : inc.reward.money;
      const xp = CO.econ.addXp(inc.reward.xp);
      CO.econ.addMoney(money);
      CO.state.incidentsResolved += 1;
      if (CO.bounties) CO.bounties.record("incident_clear", 1);
      CO.ach.checkAll();
      dom.dialogueText.textContent = `${choice.autoText}（+¥${money} · +${xp} XP）`;
      dom.btnNext.hidden = false;
      dom.btnNext.textContent = "回到主线 ▶";
      CO.stage.renderHUD();
      CO.saveGame();
      return;
    }

    if (choice.action === "choice-result") {
      if (choice.cost && CO.state.money < choice.cost) {
        CO.SFX.error();
        CO.toast("余额不足", `需要 ¥${choice.cost}，先试试其他方案吧！`, "");
        return;
      }
      if (choice.cost) CO.state.money -= choice.cost;
      if (choice.money) CO.econ.addMoney(choice.money);
      if (choice.xp) CO.econ.addXp(choice.xp);
      if (choice.bond) {
        Object.entries(choice.bond).forEach(([cid, delta]) => CO.econ.addBond(cid, delta));
      }
      CO.state.incidentsResolved += 1;
      if (CO.bounties) CO.bounties.record("incident_clear", 1);
      CO.ach.checkAll();
      q.mode = "choice-done";
      dom.choicesGrid.hidden = true;
      dom.dialogueText.textContent = choice.resultText;
      dom.btnNext.hidden = false;
      dom.btnNext.textContent = "回到主线 ▶";
      CO.stage.renderHUD();
      CO.saveGame();
    }
  }

  function renderStep() {
    const q = CO.ephemeral.incidentQueue;
    if (!q || q.mode === "briefing") {
      renderIncidentBriefing();
      return;
    }
    const step = q.steps[q.idx];
    const ch = CO.stage.getCurrentChapter();
    CO.stage.renderStepUI(step, {
      bg: ch.bg,
      moduleLabel: `🚨 突发事故：${q.inc.title}`,
      stepBadge: `应急步骤 ${q.idx + 1}/${q.steps.length}`,
      refs: [],
    });
  }

  function advance() {
    const q = CO.ephemeral.incidentQueue;
    if (!q) return;

    if (q.mode === "steps") {
      if (!CO.ephemeral.stepLocked) return;
      if (q.idx < q.steps.length - 1) {
        q.idx += 1;
        renderStep();
        return;
      }
      // All incident steps solved!
      const money = q.inc.reward.money;
      const xp = CO.econ.addXp(q.inc.reward.xp);
      CO.econ.addMoney(money);
      CO.state.incidentsResolved += 1;
      if (CO.bounties) CO.bounties.record("incident_clear", 1);
      if (q.inc.id === "net-down") CO.ach.unlock("net_hero");
      CO.ach.checkAll();
      CO.toast(`✅ 事故解除：${q.inc.title}`, `团队协作成功！额外赏金 +¥${money} · 公司经验 +${xp} XP`, "combo");
    }

    // Resume main chapter next step
    CO.ephemeral.incidentQueue = null;
    const list = CO.stage.getChaptersSorted();
    const ch = list[CO.state.chapterIdx];
    CO.stage.setPhase("step");
    if (CO.state.stepIdx < ch.steps.length - 1) {
      CO.state.stepIdx += 1;
    }
    CO.saveGame();
    CO.stage.renderCurrentPhase();
  }

  function triggerRandomDrill() {
    const ch = CO.stage.getCurrentChapter();
    const curNum = ch ? ch.num : 0;
    const eligible = C.incidents.filter((inc) => curNum >= inc.minChapter);
    const pool = eligible.length ? eligible : C.incidents;
    if (!pool.length) return false;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    trigger(chosen.id);
    return true;
  }

  CO.incidents = {
    maybeTrigger,
    trigger,
    triggerRandomDrill,
    renderStep,
    advance,
  };
})();
