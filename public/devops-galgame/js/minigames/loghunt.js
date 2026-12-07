/* 小游戏 5：日志找茬 v3（36 份真实生产故障日志库 · 每局随机 6 轮） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "loghunt",
    title: "墨璃的日志找茬 (36 份真实故障库)",
    host: "moli",
    desc: "每局随机抽取 6 份真实企业日志（含 Nginx/K8s/MySQL/Redis/Kafka/SSH/内核），22 秒内揪出根因行！每轮 +¥8。",
    mount(root, ctx) {
      const allLogs = CO.C.minigames.logHunts || [];
      const rounds = CO.shuffleArray(allLogs).slice(0, Math.min(6, allLogs.length));
      let rIdx = 0;
      let score = 0;
      let timeLeft = 22;
      let locked = false;
      let timer = null;

      root.innerHTML = `
        <div class="mg-hud">
          <span>轮次：<strong id="lh-round">1 / ${rounds.length}</strong></span>
          <span>本轮倒计时：<strong id="lh-time">22s</strong></span>
          <span>命中：<strong id="lh-score">0</strong></span>
          <span>题库：<strong>${allLogs.length} 份</strong></span>
        </div>
        <div style="font-size:13.5px;font-weight:700;color:#fde68a" id="lh-q"></div>
        <div class="log-lines" id="lh-lines"></div>
        <div id="lh-msg" style="min-height:24px;font-size:12.5px;color:#cbd5f0"></div>
      `;

      const roundEl = root.querySelector("#lh-round");
      const timeEl = root.querySelector("#lh-time");
      const scoreEl = root.querySelector("#lh-score");
      const qEl = root.querySelector("#lh-q");
      const linesEl = root.querySelector("#lh-lines");
      const msgEl = root.querySelector("#lh-msg");

      function loadRound() {
        if (rIdx >= rounds.length) {
          window.clearInterval(timer);
          ctx.finish({ score, reward: score * 8, summary: `${rounds.length} 轮中精准揪出 ${score} 处根因日志` });
          return;
        }
        locked = false;
        timeLeft = 22;
        const cur = rounds[rIdx];
        roundEl.textContent = `${rIdx + 1} / ${rounds.length}`;
        timeEl.textContent = `${timeLeft}s`;
        qEl.textContent = `【${cur.title}】${cur.question}`;
        msgEl.textContent = "点击下方直接导致故障的那一行日志：";
        msgEl.style.color = "#9aa7cc";
        linesEl.innerHTML = "";

        cur.lines.forEach((txt, i) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "log-line-btn";
          btn.textContent = `${String(i + 1).padStart(2, "0")} | ${txt}`;
          btn.addEventListener("click", () => pickLine(i, btn));
          linesEl.appendChild(btn);
        });
      }

      function pickLine(i, btn) {
        if (locked) return;
        locked = true;
        const cur = rounds[rIdx];
        const allBtns = linesEl.querySelectorAll("button");
        allBtns.forEach((b) => (b.disabled = true));
        if (allBtns[cur.answerIdx]) allBtns[cur.answerIdx].classList.add("hit");

        if (i === cur.answerIdx) {
          score += 1;
          scoreEl.textContent = String(score);
          msgEl.style.color = "#6ee7b7";
          msgEl.textContent = `✅ 精准揪出！${cur.explain}`;
          CO.SFX.coin();
        } else {
          if (btn) btn.classList.add("miss");
          msgEl.style.color = "#fda4af";
          msgEl.textContent = `❌ 找错行啦（正确为第 ${cur.answerIdx + 1} 行）：${cur.explain}`;
          CO.SFX.error();
        }
        rIdx += 1;
        window.setTimeout(loadRound, 1600);
      }

      timer = window.setInterval(() => {
        if (locked) return;
        timeLeft -= 1;
        timeEl.textContent = `${timeLeft}s`;
        if (timeLeft <= 0) pickLine(-1, null);
      }, 1000);

      loadRound();
      return () => window.clearInterval(timer);
    },
  });
})();
