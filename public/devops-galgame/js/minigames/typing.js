/* 小游戏 3：运维命令打字竞速 v3（180+ 题库 · 专题筛选 · 逐字符实时高亮） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "typing",
    title: "Shell & K8s 命令竞速 (180+ 指令)",
    host: "chenmo",
    desc: "60 秒内精准输入目标命令并按回车提交！支持按 Linux/网络/Docker/K8s/DevOps 分类专项练手速！",
    mount(root, ctx) {
      const extraCmds = CO.C.minigames.typingExtra || [];
      const seen = new Set();
      const allPool = [];
      extraCmds.forEach((x) => {
        if (!seen.has(x.cmd)) { seen.add(x.cmd); allPool.push(x); }
      });
      (CO.C.minigames.typingCommands || []).forEach((cmd) => {
        if (!seen.has(cmd)) { seen.add(cmd); allPool.push({ cmd, cat: "all" }); }
      });

      let cat = "all";
      let pool = CO.shuffleArray(allPool);
      let idx = 0;
      let count = 0;
      let timeLeft = 60;
      let done = false;

      root.innerHTML = `
        <div class="mg-mode-bar" id="typ-cats">
          <button type="button" class="tab-btn active" data-cat="all">🌐 全部 (${allPool.length})</button>
          <button type="button" class="tab-btn" data-cat="linux">🐧 Linux</button>
          <button type="button" class="tab-btn" data-cat="net">📡 网络/Nginx</button>
          <button type="button" class="tab-btn" data-cat="docker">🐳 Docker</button>
          <button type="button" class="tab-btn" data-cat="k8s">☸️ K8s</button>
          <button type="button" class="tab-btn" data-cat="devops">⚙️ DevOps/安全</button>
        </div>
        <div class="mg-hud">
          <span>倒计时：<strong id="typ-time">60s</strong></span>
          <span>已完成：<strong id="typ-count">0</strong> 条</span>
          <span>速度：<strong id="typ-cpm">0</strong> 条/分</span>
        </div>
        <div class="typing-target" id="typ-target"></div>
        <input type="text" class="typing-input" id="typ-input" placeholder="在这里精准输入上方命令，按 Enter 提交（绿色=正确，红色=拼错）" autocomplete="off" spellcheck="false">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span id="typ-msg" style="font-size:12.5px;color:#9aa7cc">逐字符实时比对，完全一致后按 Enter 提交</span>
          <button type="button" class="pixel-btn btn-slate btn-xs" id="typ-skip">跳过这条</button>
        </div>
      `;

      const timeEl = root.querySelector("#typ-time");
      const countEl = root.querySelector("#typ-count");
      const cpmEl = root.querySelector("#typ-cpm");
      const targetEl = root.querySelector("#typ-target");
      const inputEl = root.querySelector("#typ-input");
      const msgEl = root.querySelector("#typ-msg");
      const skipBtn = root.querySelector("#typ-skip");

      function curTarget() {
        return pool[idx % pool.length].cmd;
      }

      function renderHighlight() {
        const target = curTarget();
        const typed = inputEl.value;
        let html = "";
        for (let i = 0; i < target.length; i++) {
          const ch = CO.escapeHtml(target[i]);
          if (i < typed.length) {
            if (typed[i] === target[i]) html += `<span style="color:#4ade80">${ch}</span>`;
            else html += `<span style="color:#fb7185;background:rgba(251,86,120,0.28)">${ch}</span>`;
          } else {
            html += `<span style="color:#94a3b8">${ch}</span>`;
          }
        }
        targetEl.innerHTML = html;
      }

      function showNext() {
        inputEl.value = "";
        renderHighlight();
        inputEl.focus();
      }

      function endGame() {
        if (done) return;
        done = true;
        window.clearInterval(timer);
        inputEl.disabled = true;
        skipBtn.disabled = true;
        ctx.finish({ score: count, reward: Math.min(55, count * 4), summary: `60 秒敲出 ${count} 条零失误指令` });
      }

      root.querySelectorAll("#typ-cats .tab-btn").forEach((b) => {
        b.addEventListener("click", () => {
          if (done) return;
          cat = b.dataset.cat;
          root.querySelectorAll("#typ-cats .tab-btn").forEach((x) => x.classList.toggle("active", x === b));
          const filtered = cat === "all" ? allPool : extraCmds.filter((x) => x.cat === cat);
          pool = CO.shuffleArray(filtered.length ? filtered : allPool);
          idx = 0;
          CO.SFX.click();
          showNext();
        });
      });

      inputEl.addEventListener("input", renderHighlight);
      inputEl.addEventListener("keydown", (e) => {
        if (done) return;
        if (e.key === "Enter") {
          e.preventDefault();
          const target = curTarget();
          if (inputEl.value.trim() === target) {
            count += 1;
            idx += 1;
            countEl.textContent = String(count);
            const elapsed = Math.max(1, 60 - timeLeft);
            cpmEl.textContent = String(Math.round((count / elapsed) * 60));
            msgEl.style.color = "#6ee7b7";
            msgEl.textContent = "✅ 漂亮！精准执行！";
            CO.SFX.coin();
            showNext();
          } else {
            msgEl.style.color = "#fda4af";
            msgEl.textContent = "❌ 还有标红字符未匹配，核对一下空格和大小写！";
            CO.SFX.error();
          }
        }
      });

      skipBtn.addEventListener("click", () => {
        if (done) return;
        idx += 1;
        msgEl.style.color = "#9aa7cc";
        msgEl.textContent = "已换下一条命令";
        showNext();
      });

      const timer = window.setInterval(() => {
        timeLeft -= 1;
        timeEl.textContent = `${timeLeft}s`;
        if (timeLeft <= 0) endGame();
      }, 1000);

      showNext();
      return () => window.clearInterval(timer);
    },
  });
})();
