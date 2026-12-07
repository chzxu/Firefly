/* 小游戏 11：K8s 急诊诊断台（16 道真实生产/CKA 排障病例 · 支持 1-4 快捷键） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "k8striage",
    title: "K8s 急诊诊断台 (Pod/Svc/RBAC)",
    host: "aoi",
    desc: "读懂 kubectl get 与 Events 报错现场，快速揪出 16 类经典集群故障根因！全对可得 ¥70。",
    mount(root, ctx) {
      const allCases = CO.C.minigames.k8sTriageCases || [];
      let roundLimit = 6;
      let pool = [];
      let idx = 0;
      let score = 0;
      let combo = 0;
      let locked = false;
      let wrongReview = [];
      let curButtons = [];

      function initGame(limit) {
        roundLimit = limit;
        pool = CO.shuffleArray(allCases).slice(0, limit);
        idx = 0;
        score = 0;
        combo = 0;
        locked = false;
        wrongReview = [];

        root.innerHTML = `
          <div class="mg-mode-bar">
            <button type="button" class="pixel-btn btn-xs ${limit === 6 ? "btn-emerald" : "btn-slate"}" id="kt-m6">⚡ 6 病例急救</button>
            <button type="button" class="pixel-btn btn-xs ${limit >= allCases.length ? "btn-amber" : "btn-slate"}" id="kt-mall">♾️ 全病例刷题 (${allCases.length} 题)</button>
          </div>
          <div class="mg-hud">
            <span>病例：<strong id="kt-prog">1 / ${pool.length}</strong></span>
            <span>诊断准确：<strong id="kt-score">0</strong></span>
            <span>连击：<strong id="kt-combo" style="color:#fbbf24">0</strong></span>
            <span id="kt-tag" class="module-chip">镜像拉取</span>
          </div>
          <div class="triage-terminal" id="kt-term"></div>
          <div class="triage-question" id="kt-q"></div>
          <div class="choices-grid" id="kt-choices"></div>
          <div id="kt-feedback" style="min-height:22px;font-size:12.5px"></div>
        `;

        root.querySelector("#kt-m6").addEventListener("click", () => {
          CO.SFX.click();
          initGame(6);
        });
        root.querySelector("#kt-mall").addEventListener("click", () => {
          CO.SFX.click();
          initGame(allCases.length);
        });

        renderCase();
      }

      function renderCase() {
        if (idx >= pool.length) {
          finishGame();
          return;
        }
        locked = false;
        const c = pool[idx];
        root.querySelector("#kt-prog").textContent = `${idx + 1} / ${pool.length}`;
        root.querySelector("#kt-tag").textContent = c.tag;
        root.querySelector("#kt-feedback").textContent = "";

        const term = root.querySelector("#kt-term");
        term.innerHTML = `
          <div class="triage-pod-line">$ kubectl get / status -&gt; <code>${CO.escapeHtml(c.podLine)}</code></div>
          <pre class="triage-events">${CO.escapeHtml(c.events.join("\n"))}</pre>
        `;
        root.querySelector("#kt-q").textContent = `🩺 ${c.question}`;

        const chEl = root.querySelector("#kt-choices");
        chEl.innerHTML = "";
        curButtons = [];
        const opts = CO.shuffleArray(c.options);
        opts.forEach((opt, oi) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "choice-btn";
          btn.innerHTML = `<span class="choice-key">${oi + 1}</span><span class="choice-text">${CO.escapeHtml(opt.text)}</span>`;
          btn.addEventListener("click", () => {
            if (locked) return;
            locked = true;
            curButtons.forEach((b) => (b.disabled = true));
            const fb = root.querySelector("#kt-feedback");
            if (opt.ok) {
              btn.classList.add("is-correct");
              score += 1;
              combo += 1;
              CO.SFX.coin();
              fb.style.color = "#6ee7b7";
              fb.innerHTML = `✅ <strong>诊断精准！</strong> ${CO.formatInlineMarkdown(c.explain)}`;
            } else {
              btn.classList.add("is-wrong");
              combo = 0;
              CO.SFX.error();
              const okIdx = opts.findIndex((o) => o.ok);
              if (curButtons[okIdx]) curButtons[okIdx].classList.add("is-correct");
              wrongReview.push({ tag: c.tag, q: c.question, explain: c.explain });
              fb.style.color = "#fda4af";
              fb.innerHTML = `❌ <strong>误诊啦！</strong> ${CO.formatInlineMarkdown(c.explain)}`;
            }
            root.querySelector("#kt-score").textContent = String(score);
            root.querySelector("#kt-combo").textContent = combo >= 3 ? `🔥 ${combo}` : String(combo);
            window.setTimeout(() => {
              idx += 1;
              renderCase();
            }, 1450);
          });
          chEl.appendChild(btn);
          curButtons.push(btn);
        });
      }

      function finishGame() {
        const reward = roundLimit <= 6 ? Math.round((score / pool.length) * 70) : Math.min(90, score * 6);
        if (wrongReview.length > 0) {
          const rev = document.createElement("div");
          rev.className = "mg-review-list";
          rev.innerHTML = `<strong>📕 本局错题复盘（${wrongReview.length} 条）：</strong>` +
            wrongReview.map((w) => `<div>• <strong>[${CO.escapeHtml(w.tag)}]</strong> ${CO.formatInlineMarkdown(w.explain)}</div>`).join("");
          root.appendChild(rev);
        }
        ctx.finish({
          score,
          reward,
          summary: `诊断准确 ${score} / ${pool.length} 例集群故障`,
        });
      }

      function onKey(e) {
        if (locked) return;
        if (["1", "2", "3", "4"].includes(e.key)) {
          const b = curButtons[Number(e.key) - 1];
          if (b && !b.disabled) {
            e.preventDefault();
            b.click();
          }
        }
      }
      window.addEventListener("keydown", onKey);

      initGame(6);
      return () => {
        window.removeEventListener("keydown", onKey);
      };
    },
  });
})();
