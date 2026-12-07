/* 小游戏 8：Linux 权限 chmod 拆弹大师（墨璃主持 · 拨动 r/w/x 开关拼出三位八进制权限） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "chmod",
    title: "权限 chmod 拆弹大师 (42 场景)",
    host: "moli",
    desc: "60 秒内根据安全需求拨动 Owner/Group/Other 的 r(4) w(2) x(1) 开关，算出精确 chmod 权限码拆弹！每题 +¥5。",
    mount(root, ctx) {
      const fallback = [
        { title: "SSH 私钥文件", scenario: "仅属主可读写，所属组与其他人禁止任何权限", targetOctal: "600", symbolic: "-rw-------", explain: "6(rw-) 0(---) 0(---)，SSH 强制要求私钥为 600。" },
        { title: "可执行部署脚本", scenario: "属主读写执行，同组与其他人可读可执行", targetOctal: "755", symbolic: "-rwxr-xr-x", explain: "7(rwx) 5(r-x) 5(r-x)，脚本与目录最常用安全权限。" },
      ];
      const pool = CO.shuffleArray(
        CO.C.minigames.chmodPuzzles && CO.C.minigames.chmodPuzzles.length ? CO.C.minigames.chmodPuzzles : fallback
      );

      let idx = 0;
      let score = 0;
      let timeLeft = 60;
      let done = false;
      // 3 roles x [r, w, x]
      let bits = [
        [false, false, false],
        [false, false, false],
        [false, false, false],
      ];

      root.innerHTML = `
        <div class="mg-hud">
          <span>拆弹倒计时：<strong id="chm-time">60s</strong></span>
          <span>成功拆弹：<strong id="chm-score">0</strong></span>
          <span>当前拼出：<strong id="chm-preview" style="color:#fde047">000 (---------)</strong></span>
        </div>
        <div class="osi-card-box" id="chm-task" style="font-size:15px"></div>
        <div class="chmod-board" id="chm-board"></div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span id="chm-msg" style="font-size:12.5px;color:#9aa7cc">拨动上方 r(4)/w(2)/x(1) 开关后点「剪断引线提交」！</span>
          <div style="display:flex;gap:8px">
            <button type="button" class="pixel-btn btn-slate btn-xs" id="chm-clear">归零</button>
            <button type="button" class="pixel-btn btn-emerald" id="chm-submit">✂️ 提交权限码拆弹</button>
          </div>
        </div>
      `;

      const timeEl = root.querySelector("#chm-time");
      const scoreEl = root.querySelector("#chm-score");
      const prevEl = root.querySelector("#chm-preview");
      const taskEl = root.querySelector("#chm-task");
      const boardEl = root.querySelector("#chm-board");
      const msgEl = root.querySelector("#chm-msg");
      const submitBtn = root.querySelector("#chm-submit");
      const clearBtn = root.querySelector("#chm-clear");

      const ROLES = [
        { name: "属主 (Owner / u)", color: "#3de0a8" },
        { name: "所属组 (Group / g)", color: "#38bdf8" },
        { name: "其他人 (Other / o)", color: "#fbbf24" },
      ];
      const PERMS = [
        { k: "r", val: 4, label: "r 读 (4)" },
        { k: "w", val: 2, label: "w 写 (2)" },
        { k: "x", val: 1, label: "x 执行 (1)" },
      ];

      function computeOctalAndSym() {
        let oct = "";
        let sym = "";
        for (let r = 0; r < 3; r++) {
          let v = 0;
          if (bits[r][0]) { v += 4; sym += "r"; } else sym += "-";
          if (bits[r][1]) { v += 2; sym += "w"; } else sym += "-";
          if (bits[r][2]) { v += 1; sym += "x"; } else sym += "-";
          oct += String(v);
        }
        return { oct, sym };
      }

      function renderBoard() {
        const { oct, sym } = computeOctalAndSym();
        prevEl.textContent = `${oct} (-${sym})`;
        boardEl.innerHTML = "";
        ROLES.forEach((role, ri) => {
          const col = document.createElement("div");
          col.className = "chmod-col";
          const val = (bits[ri][0] ? 4 : 0) + (bits[ri][1] ? 2 : 0) + (bits[ri][2] ? 1 : 0);
          col.innerHTML = `<strong style="color:${role.color}">${role.name} = ${val}</strong>`;
          PERMS.forEach((p, pi) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = `chmod-bit-btn${bits[ri][pi] ? " on" : ""}`;
            b.textContent = p.label;
            b.addEventListener("click", () => {
              if (done) return;
              bits[ri][pi] = !bits[ri][pi];
              CO.SFX.click();
              renderBoard();
            });
            col.appendChild(b);
          });
          boardEl.appendChild(col);
        });
      }

      function resetBits() {
        bits = [
          [false, false, false],
          [false, false, false],
          [false, false, false],
        ];
        renderBoard();
      }

      function loadPuzzle() {
        const cur = pool[idx % pool.length];
        taskEl.innerHTML = `
          <div style="font-size:12px;color:#38bdf8;margin-bottom:3px">💣 任务：${CO.escapeHtml(cur.title)}</div>
          <div>${CO.formatInlineMarkdown(cur.scenario)}</div>
        `;
        resetBits();
      }

      function endGame() {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        submitBtn.disabled = true;
        clearBtn.disabled = true;
        ctx.finish({ score, reward: Math.min(55, score * 5), summary: `60 秒成功拆弹 ${score} 个权限配置` });
      }

      clearBtn.addEventListener("click", () => {
        if (!done) {
          CO.SFX.click();
          resetBits();
        }
      });

      submitBtn.addEventListener("click", () => {
        if (done) return;
        const cur = pool[idx % pool.length];
        const { oct } = computeOctalAndSym();
        if (oct === cur.targetOctal) {
          score += 1;
          scoreEl.textContent = String(score);
          msgEl.style.color = "#6ee7b7";
          msgEl.textContent = `✅ 拆弹成功！chmod ${oct} (${cur.symbolic}) — ${cur.explain}`;
          CO.SFX.coin();
          idx += 1;
          loadPuzzle();
        } else {
          msgEl.style.color = "#fda4af";
          msgEl.textContent = `❌ 当前是 ${oct}，还不对哦！再核对一下 r(4)+w(2)+x(1) 的加和！`;
          CO.SFX.error();
        }
      });

      const timer = window.setInterval(() => {
        timeLeft -= 1;
        timeEl.textContent = `${timeLeft}s`;
        if (timeLeft <= 0) endGame();
      }, 1000);

      loadPuzzle();
      return () => window.clearInterval(timer);
    },
  });
})();
