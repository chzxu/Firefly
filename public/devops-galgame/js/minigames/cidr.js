/* 小游戏 10：子网 CIDR 快递分拣（林夕主持 · 60+ 真实网段归属题 · 支持 1-4 快捷键） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "cidr",
    title: "子网 CIDR 快递分拣 (60+ 网段题)",
    host: "linxi",
    desc: "60 秒内把屏幕中央的目标 IP 分拣进正确的 CIDR 网段桶（涵盖 /24、/25、/26、私网/公网判断）！每题 +¥4。",
    mount(root, ctx) {
      const fallback = [
        { ip: "192.168.10.140", buckets: ["192.168.10.0/25", "192.168.10.128/25", "192.168.11.0/24"], answerIdx: 1, explain: "/25 把最后一段对半拆成 0–127 与 128–255，140 落在 128/25。" },
      ];
      const pool = CO.shuffleArray(
        CO.C.minigames.cidrPuzzles && CO.C.minigames.cidrPuzzles.length ? CO.C.minigames.cidrPuzzles : fallback
      );

      let idx = 0;
      let score = 0;
      let combo = 0;
      let timeLeft = 60;
      let done = false;
      let curButtons = [];

      root.innerHTML = `
        <div class="mg-hud">
          <span>倒计时：<strong id="cid-time">60s</strong></span>
          <span>精准分拣：<strong id="cid-score">0</strong></span>
          <span>连击：<strong id="cid-combo" style="color:#fbbf24">0</strong></span>
          <span>题库：<strong>${pool.length} 题</strong></span>
        </div>
        <div class="osi-card-box" id="cid-ip">📦 目标 IP：192.168.1.1</div>
        <div id="cid-msg" style="min-height:22px;font-size:12.5px;text-align:center;color:#9aa7cc">将该 IP 投递进正确的 CIDR 子网（支持按 1–4 快捷键）：</div>
        <div class="choices-grid" id="cid-buckets"></div>
      `;

      const timeEl = root.querySelector("#cid-time");
      const scoreEl = root.querySelector("#cid-score");
      const comboEl = root.querySelector("#cid-combo");
      const ipEl = root.querySelector("#cid-ip");
      const msgEl = root.querySelector("#cid-msg");
      const bucketsEl = root.querySelector("#cid-buckets");

      function renderQ() {
        const q = pool[idx % pool.length];
        ipEl.innerHTML = `<small style="display:block;font-size:11px;color:#38bdf8;margin-bottom:3px">📦 路由器待转发目标 IP</small><code>${CO.escapeHtml(q.ip)}</code>`;
        bucketsEl.innerHTML = "";
        curButtons = [];
        q.buckets.forEach((bText, bi) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "choice-btn";
          btn.innerHTML = `<span class="choice-key">${bi + 1}</span><span class="choice-code">${CO.escapeHtml(bText)}</span>`;
          btn.addEventListener("click", () => {
            if (done) return;
            if (bi === q.answerIdx) {
              score += 1;
              combo += 1;
              scoreEl.textContent = String(score);
              comboEl.textContent = combo >= 3 ? `🔥 ${combo}` : String(combo);
              msgEl.style.color = "#6ee7b7";
              msgEl.innerHTML = `✅ 精准路由！${CO.formatInlineMarkdown(q.explain)}`;
              CO.SFX.coin();
            } else {
              combo = 0;
              comboEl.textContent = "0";
              msgEl.style.color = "#fda4af";
              msgEl.innerHTML = `❌ 正确归属为 <code>${CO.escapeHtml(q.buckets[q.answerIdx])}</code>：${CO.formatInlineMarkdown(q.explain)}`;
              CO.SFX.error();
            }
            idx += 1;
            renderQ();
          });
          bucketsEl.appendChild(btn);
          curButtons.push(btn);
        });
      }

      function onKey(e) {
        if (done) return;
        if (["1", "2", "3", "4"].includes(e.key)) {
          const b = curButtons[Number(e.key) - 1];
          if (b && !b.disabled) {
            e.preventDefault();
            b.click();
          }
        }
      }
      window.addEventListener("keydown", onKey);

      function endGame() {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        bucketsEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
        ctx.finish({ score, reward: Math.min(56, score * 4), summary: `60 秒正确分拣 ${score} 个子网 IP` });
      }

      const timer = window.setInterval(() => {
        timeLeft -= 1;
        timeEl.textContent = `${timeLeft}s`;
        if (timeLeft <= 0) endGame();
      }, 1000);

      renderQ();
      return () => {
        window.clearInterval(timer);
        window.removeEventListener("keydown", onKey);
      };
    },
  });
})();
