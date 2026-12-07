/* 小游戏 2：OSI / TCP-IP 协议分层归类 v3（100+ 题库 · 三大模式 · 快捷键 1-5 · 错题复盘） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "osi",
    title: "协议分层归类挑战 (100+ 词库)",
    host: "linxi",
    desc: "100+ 协议与排障现象词库！支持 60 秒全库速刷、故障抓包专场、无尽 3 命冲分与 1–5 快捷键！",
    mount(root, ctx) {
      const layers = CO.C.minigames.osiLayers;
      const allCards = (CO.C.minigames.osiCards || []).map((c) => ({
        ...c,
        id: c.id || c.label || "未知概念",
      }));

      let mode = "classic"; // 'classic' | 'troubleshoot' | 'endless'
      let deck = [];
      let idx = 0;
      let score = 0;
      let combo = 0;
      let maxCombo = 0;
      let lives = 3;
      let timeLeft = 60;
      let done = false;
      let timer = null;
      let mistakes = [];

      root.innerHTML = `
        <div class="mg-mode-bar" id="osi-modes">
          <button type="button" class="tab-btn active" data-mode="classic">⚡ 60s 全库速刷 (${allCards.length}词)</button>
          <button type="button" class="tab-btn" data-mode="troubleshoot">🔍 故障现象专场</button>
          <button type="button" class="tab-btn" data-mode="endless">♾️ 无尽 3 命冲分</button>
        </div>
        <div class="mg-hud">
          <span id="osi-stat-left">倒计时：<strong id="osi-time">60s</strong></span>
          <span>答对：<strong id="osi-score">0</strong></span>
          <span>连击：<strong id="osi-combo" style="color:#fbbf24">0</strong></span>
          <span>题库进度：<strong id="osi-prog">1 / ${allCards.length}</strong></span>
        </div>
        <div class="osi-card-box" id="osi-card"></div>
        <div id="osi-msg" style="min-height:22px;font-size:12.5px;color:#cbd5f0;text-align:center">提示：直接点击下方分层，或按键盘 [1-5] 极速归类！</div>
        <div class="osi-buckets" id="osi-buckets"></div>
        <div id="osi-review" class="mg-review-list" hidden></div>
      `;

      const timeWrap = root.querySelector("#osi-stat-left");
      const scoreEl = root.querySelector("#osi-score");
      const comboEl = root.querySelector("#osi-combo");
      const progEl = root.querySelector("#osi-prog");
      const cardEl = root.querySelector("#osi-card");
      const msgEl = root.querySelector("#osi-msg");
      const bucketsEl = root.querySelector("#osi-buckets");
      const reviewEl = root.querySelector("#osi-review");

      function buildDeck(m) {
        let base = allCards;
        if (m === "troubleshoot") {
          const ts = allCards.filter((c) => c.category === "troubleshoot");
          base = ts.length >= 10 ? ts : allCards;
        }
        return CO.shuffleArray(base);
      }

      function startMode(m) {
        if (timer) window.clearInterval(timer);
        mode = m;
        deck = buildDeck(m);
        idx = 0;
        score = 0;
        combo = 0;
        maxCombo = 0;
        lives = 3;
        timeLeft = 60;
        done = false;
        mistakes = [];
        reviewEl.hidden = true;
        reviewEl.innerHTML = "";
        scoreEl.textContent = "0";
        comboEl.textContent = "0";
        bucketsEl.querySelectorAll("button").forEach((b) => (b.disabled = false));

        if (mode === "endless") {
          timeWrap.innerHTML = `剩余生命：<strong id="osi-lives" style="color:#fb7185">❤️❤️❤️</strong>`;
        } else {
          timeWrap.innerHTML = `倒计时：<strong id="osi-time">${timeLeft}s</strong>`;
          timer = window.setInterval(() => {
            timeLeft -= 1;
            const te = root.querySelector("#osi-time");
            if (te) te.textContent = `${timeLeft}s`;
            if (timeLeft <= 0) endGame();
          }, 1000);
        }
        renderCard();
      }

      function renderCard() {
        if (idx >= deck.length) {
          if (mode === "endless") {
            deck = CO.shuffleArray(allCards);
            idx = 0;
          } else {
            endGame();
            return;
          }
        }
        const cur = deck[idx];
        const tag = cur.category === "troubleshoot" ? "🔧 排障现象 · " : "📡 协议/设备 · ";
        cardEl.innerHTML = `<small style="display:block;font-size:11px;color:#7dd3fc;margin-bottom:3px">${tag}</small>${CO.escapeHtml(cur.id)}`;
        progEl.textContent = `${idx + 1} / ${deck.length}`;
      }

      function pickLayer(layerId) {
        if (done || idx >= deck.length) return;
        const card = deck[idx];
        if (card.layer === layerId) {
          score += 1;
          combo += 1;
          maxCombo = Math.max(maxCombo, combo);
          scoreEl.textContent = String(score);
          comboEl.textContent = combo >= 3 ? `🔥 ${combo}` : String(combo);
          msgEl.style.color = "#6ee7b7";
          msgEl.textContent = `✅ 正确！${card.explain}`;
          CO.SFX.coin();
        } else {
          combo = 0;
          comboEl.textContent = "0";
          const rightLayer = layers.find((x) => x.id === card.layer);
          mistakes.push({ id: card.id, right: rightLayer ? rightLayer.name : card.layer, explain: card.explain });
          msgEl.style.color = "#fda4af";
          msgEl.textContent = `❌「${card.id}」属于 ${rightLayer.name}：${card.explain}`;
          CO.SFX.error();
          if (mode === "endless") {
            lives -= 1;
            const lv = root.querySelector("#osi-lives");
            if (lv) lv.textContent = "❤️".repeat(Math.max(0, lives)) || "💀";
            if (lives <= 0) {
              endGame();
              return;
            }
          }
        }
        idx += 1;
        renderCard();
      }

      function endGame() {
        if (done) return;
        done = true;
        if (timer) window.clearInterval(timer);
        bucketsEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
        if (mistakes.length > 0) {
          reviewEl.hidden = false;
          reviewEl.innerHTML =
            `<strong>📝 本局错题速记（${mistakes.length} 题）</strong>` +
            mistakes
              .slice(0, 8)
              .map((m) => `<div>• <code>${CO.escapeHtml(m.id)}</code> → <strong style="color:#fde047">${CO.escapeHtml(m.right)}</strong>：${CO.escapeHtml(m.explain)}</div>`)
              .join("");
        }
        ctx.finish({
          score,
          reward: Math.min(55, score * 3),
          summary: `正确归类 ${score} 题 · 最高连击 ${maxCombo}`,
        });
      }

      layers.forEach((ly, li) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "osi-bucket";
        btn.innerHTML = `<strong>[${li + 1}] ${CO.escapeHtml(ly.name)}</strong><small>${CO.escapeHtml(ly.hint)}</small>`;
        btn.addEventListener("click", () => pickLayer(ly.id));
        bucketsEl.appendChild(btn);
      });

      root.querySelectorAll("#osi-modes .tab-btn").forEach((b) => {
        b.addEventListener("click", () => {
          if (done) return;
          root.querySelectorAll("#osi-modes .tab-btn").forEach((x) => x.classList.toggle("active", x === b));
          CO.SFX.click();
          startMode(b.dataset.mode);
        });
      });

      function onKey(e) {
        if (done) return;
        if (["1", "2", "3", "4", "5"].includes(e.key)) {
          const i = Number(e.key) - 1;
          if (layers[i]) {
            e.preventDefault();
            pickLayer(layers[i].id);
          }
        }
      }
      window.addEventListener("keydown", onKey);

      startMode("classic");
      return () => {
        if (timer) window.clearInterval(timer);
        window.removeEventListener("keydown", onKey);
      };
    },
  });
})();
