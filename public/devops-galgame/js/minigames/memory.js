/* 小游戏 4：命令记忆翻牌 v3（120+ 词对 · 4×4 / 4×6 难度切换 · 专题包） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "memory",
    title: "命令记忆翻牌 (120+ 词对)",
    host: "aoi",
    desc: "找出全部「运维命令 ↔ 作用含义」配对！支持 4×4 (8对) 与 4×6 进阶 (12对) 两种棋盘！",
    mount(root, ctx) {
      const allPairs = CO.C.minigames.memoryPairs || [];
      let pairCount = 8;
      let cards = [];
      let btns = [];
      let flipped = [];
      let lock = false;
      let moves = 0;
      let matchedPairs = 0;

      root.innerHTML = `
        <div class="mg-mode-bar" id="mem-modes">
          <button type="button" class="tab-btn active" data-pairs="8">🐳 标准 4×4 (8 对)</button>
          <button type="button" class="tab-btn" data-pairs="12">🔥 进阶 4×6 (12 对 · 更高赏金)</button>
        </div>
        <div class="mg-hud">
          <span>已配对：<strong id="mem-pairs">0 / 8</strong></span>
          <span>翻牌步数：<strong id="mem-moves">0</strong>（越少奖励越高）</span>
          <span>总词库：<strong>${allPairs.length} 对</strong></span>
        </div>
        <div class="memory-grid" id="mem-grid"></div>
      `;

      const pairsEl = root.querySelector("#mem-pairs");
      const movesEl = root.querySelector("#mem-moves");
      const gridEl = root.querySelector("#mem-grid");

      function setupBoard(n) {
        pairCount = n;
        flipped = [];
        lock = false;
        moves = 0;
        matchedPairs = 0;
        pairsEl.textContent = `0 / ${pairCount}`;
        movesEl.textContent = "0";
        gridEl.style.gridTemplateColumns = pairCount === 12 ? "repeat(6, minmax(0, 1fr))" : "repeat(4, minmax(0, 1fr))";
        gridEl.innerHTML = "";

        const picked = CO.shuffleArray(allPairs).slice(0, pairCount);
        cards = CO.shuffleArray(
          picked.flatMap((pair, pid) => [
            { pid, text: pair.cmd, isCmd: true, matched: false },
            { pid, text: pair.desc, isCmd: false, matched: false },
          ])
        );

        btns = cards.map((card, i) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "mem-card";
          b.textContent = "🐳 ?";
          b.addEventListener("click", () => onFlip(i));
          gridEl.appendChild(b);
          return b;
        });
      }

      function onFlip(i) {
        if (lock) return;
        const c = cards[i];
        if (c.matched || flipped.includes(i)) return;

        CO.SFX.click();
        flipped.push(i);
        btns[i].classList.add("flipped");
        btns[i].innerHTML = c.isCmd ? `<code>${CO.escapeHtml(c.text)}</code>` : CO.escapeHtml(c.text);

        if (flipped.length === 2) {
          moves += 1;
          movesEl.textContent = String(moves);
          const [a, b] = flipped;
          if (cards[a].pid === cards[b].pid) {
            cards[a].matched = true;
            cards[b].matched = true;
            btns[a].classList.add("matched");
            btns[b].classList.add("matched");
            flipped = [];
            matchedPairs += 1;
            pairsEl.textContent = `${matchedPairs} / ${pairCount}`;
            CO.SFX.coin();
            if (matchedPairs === pairCount) {
              const extra = Math.max(0, moves - pairCount);
              const baseReward = pairCount === 12 ? 56 : 40;
              const reward = Math.max(12, baseReward - extra * 2);
              const score = Math.max(100, pairCount * 125 - extra * 50);
              ctx.finish({ score, reward, summary: `共翻牌 ${moves} 步完成 ${pairCount} 对配对` });
            }
          } else {
            lock = true;
            window.setTimeout(() => {
              btns[a].classList.remove("flipped");
              btns[b].classList.remove("flipped");
              btns[a].textContent = "🐳 ?";
              btns[b].textContent = "🐳 ?";
              flipped = [];
              lock = false;
            }, 620);
          }
        }
      }

      root.querySelectorAll("#mem-modes .tab-btn").forEach((b) => {
        b.addEventListener("click", () => {
          root.querySelectorAll("#mem-modes .tab-btn").forEach((x) => x.classList.toggle("active", x === b));
          CO.SFX.click();
          setupBoard(Number(b.dataset.pairs));
        });
      });

      setupBoard(8);
      return () => {
        lock = true;
      };
    },
  });
})();
