/* 小游戏 9：YAML 缩进排雷手（陈默 / 苏晴主持 · 30+ 份真实 K8s/Compose/Ansible YAML 坑） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "yamlfix",
    title: "YAML 缩进排雷手 (30+ 真实雷区)",
    host: "chenmo",
    desc: "每局随机 5 份带坑的 K8s / Docker Compose / Ansible YAML！第一步点出有 Bug 的那一行，第二步秒选正确修法！每关 +¥10。",
    mount(root, ctx) {
      const fallback = [
        {
          title: "K8s Deployment 副本字段拼写",
          context: "apply 时报 unknown field replica",
          lines: ["apiVersion: apps/v1", "kind: Deployment", "metadata:", "  name: web", "spec:", "  replica: 3", "  selector: ..."],
          bugIdx: 5,
          choices: [
            { text: "改为 `replicas: 3`（复数形式）", correct: true },
            { text: "把 `replica` 挪到 `metadata:` 下面", correct: false },
            { text: "改为 `replica: '3'` 加引号", correct: false },
          ],
          explain: "Deployment 副本数字段标准名是复数 `replicas`。",
        },
      ];
      const all = CO.C.minigames.yamlPuzzles && CO.C.minigames.yamlPuzzles.length ? CO.C.minigames.yamlPuzzles : fallback;
      const rounds = CO.shuffleArray(all).slice(0, Math.min(5, all.length));

      let rIdx = 0;
      let score = 0;
      let phase = "find"; // 'find' | 'fix' | 'wait'

      root.innerHTML = `
        <div class="mg-hud">
          <span>排雷进度：<strong id="yf-round">1 / ${rounds.length}</strong></span>
          <span>成功排雷：<strong id="yf-score">0</strong></span>
          <span>当前步骤：<strong id="yf-step" style="color:#fde047">① 点击有 Bug 的 YAML 行</strong></span>
        </div>
        <div style="font-size:13.5px;font-weight:700;color:#bae6fd" id="yf-title"></div>
        <div class="log-lines" id="yf-lines"></div>
        <div id="yf-fix-wrap" class="choices-grid" hidden></div>
        <div id="yf-msg" style="min-height:22px;font-size:12.5px;color:#cbd5f0"></div>
      `;

      const roundEl = root.querySelector("#yf-round");
      const scoreEl = root.querySelector("#yf-score");
      const stepEl = root.querySelector("#yf-step");
      const titleEl = root.querySelector("#yf-title");
      const linesEl = root.querySelector("#yf-lines");
      const fixWrap = root.querySelector("#yf-fix-wrap");
      const msgEl = root.querySelector("#yf-msg");

      function loadRound() {
        if (rIdx >= rounds.length) {
          ctx.finish({ score, reward: score * 10, summary: `${rounds.length} 份 YAML 中成功排雷 ${score} 处` });
          return;
        }
        phase = "find";
        const cur = rounds[rIdx];
        roundEl.textContent = `${rIdx + 1} / ${rounds.length}`;
        stepEl.textContent = "① 点击有 Bug 的 YAML 行";
        titleEl.textContent = `💣 【${cur.title}】${cur.context}`;
        msgEl.style.color = "#9aa7cc";
        msgEl.textContent = "仔细观察缩进、冒号、字段名与数据类型，点击藏着坑的那一行：";
        fixWrap.hidden = true;
        fixWrap.innerHTML = "";
        linesEl.innerHTML = "";

        cur.lines.forEach((line, i) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "log-line-btn";
          btn.style.whiteSpace = "pre";
          btn.textContent = `${String(i + 1).padStart(2, "0")} | ${line}`;
          btn.addEventListener("click", () => onPickLine(i, btn));
          linesEl.appendChild(btn);
        });
      }

      function onPickLine(i, btn) {
        if (phase !== "find") return;
        const cur = rounds[rIdx];
        if (i === cur.bugIdx) {
          phase = "fix";
          btn.classList.add("hit");
          linesEl.querySelectorAll("button").forEach((b) => (b.disabled = true));
          CO.SFX.click();
          stepEl.textContent = "② 选出正确的修复方案";
          msgEl.style.color = "#fde68a";
          msgEl.textContent = `🎯 抓到第 ${i + 1} 行问题！现在选择正确的修复方式：`;
          fixWrap.hidden = false;
          fixWrap.innerHTML = "";
          CO.shuffleArray(cur.choices).forEach((ch, ci) => {
            const fb = document.createElement("button");
            fb.type = "button";
            fb.className = "choice-btn";
            fb.innerHTML = `<span class="choice-key">${ci + 1}</span><span class="choice-text">${CO.formatInlineMarkdown(ch.text)}</span>`;
            fb.addEventListener("click", () => onPickFix(ch, fb));
            fixWrap.appendChild(fb);
          });
        } else {
          btn.classList.add("miss");
          btn.disabled = true;
          CO.SFX.error();
          msgEl.style.color = "#fda4af";
          msgEl.textContent = `❌ 第 ${i + 1} 行语法没问题，再仔细看看别的缩进/字段行！`;
        }
      }

      function onPickFix(ch, fb) {
        if (phase !== "fix") return;
        phase = "wait";
        const cur = rounds[rIdx];
        fixWrap.querySelectorAll("button").forEach((b) => (b.disabled = true));
        if (ch.correct) {
          fb.classList.add("is-correct");
          score += 1;
          scoreEl.textContent = String(score);
          CO.SFX.coin();
          msgEl.style.color = "#6ee7b7";
          msgEl.textContent = `✅ 完美排雷！${cur.explain}`;
        } else {
          fb.classList.add("is-wrong");
          CO.SFX.error();
          msgEl.style.color = "#fda4af";
          msgEl.textContent = `❌ 修法有误：${cur.explain}`;
        }
        rIdx += 1;
        window.setTimeout(loadRound, 1500);
      }

      loadRound();
      return () => {};
    },
  });
})();
