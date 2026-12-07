/* 小游戏 7：端口快问快答 v3（80+ 常用端口大题库 · 45s 极速冲分 · 支持 1-4 快捷键） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "portquiz",
    title: "常用端口闪电抢答 (80+ 端口库)",
    host: "mikan",
    desc: "45 秒内认出尽可能多的服务端默认端口号（支持键盘 1–4 速答）！每答对 1 题 +¥3（上限 ¥55）。",
    mount(root, ctx) {
      const pool = CO.shuffleArray(CO.C.minigames.portQuiz || []);
      let idx = 0;
      let score = 0;
      let combo = 0;
      let timeLeft = 45;
      let done = false;
      let curButtons = [];

      root.innerHTML = `
        <div class="mg-hud">
          <span>倒计时：<strong id="pq-time">45s</strong></span>
          <span>答对：<strong id="pq-score">0</strong></span>
          <span>连击：<strong id="pq-combo" style="color:#fbbf24">0</strong></span>
          <span>题库：<strong>${pool.length} 题</strong></span>
        </div>
        <div class="osi-card-box" id="pq-port">端口 22</div>
        <div id="pq-msg" style="min-height:20px;font-size:12.5px;text-align:center;color:#9aa7cc">选出该端口对应的标准服务（支持按键盘 1–4）：</div>
        <div class="choices-grid" id="pq-choices"></div>
      `;

      const timeEl = root.querySelector("#pq-time");
      const scoreEl = root.querySelector("#pq-score");
      const comboEl = root.querySelector("#pq-combo");
      const portEl = root.querySelector("#pq-port");
      const msgEl = root.querySelector("#pq-msg");
      const chEl = root.querySelector("#pq-choices");

      function renderQ() {
        if (idx >= pool.length) {
          endGame();
          return;
        }
        const q = pool[idx];
        portEl.textContent = `TCP / UDP 端口：${q.port}`;
        chEl.innerHTML = "";
        curButtons = [];
        CO.shuffleArray(q.choices).forEach((choice, ci) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "choice-btn";
          btn.innerHTML = `<span class="choice-key">${ci + 1}</span><span class="choice-text">${CO.escapeHtml(choice)}</span>`;
          btn.addEventListener("click", () => {
            if (done) return;
            if (choice === q.answer) {
              score += 1;
              combo += 1;
              scoreEl.textContent = String(score);
              comboEl.textContent = combo >= 3 ? `🔥 ${combo}` : String(combo);
              msgEl.style.color = "#6ee7b7";
              msgEl.textContent = `✅ 对啦！${q.port} = ${q.answer}`;
              CO.SFX.coin();
            } else {
              combo = 0;
              comboEl.textContent = "0";
              msgEl.style.color = "#fda4af";
              msgEl.textContent = `❌ ${q.port} 其实是「${q.answer}」哦！`;
              CO.SFX.error();
            }
            idx += 1;
            renderQ();
          });
          chEl.appendChild(btn);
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
        chEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
        ctx.finish({ score, reward: Math.min(55, score * 3), summary: `45 秒认出 ${score} 个端口` });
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
