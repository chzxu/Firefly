/* 小游戏 6：Kubernetes Pod 调度大师 v3（18+ 真实调度关卡库 · 每局随机 4 关 · 支持重置本关） */
(() => {
  "use strict";
  const CO = window.CO;

  CO.minigames.register({
    id: "scheduler",
    title: "K8s Pod 调度大师 (18+ 关卡库)",
    host: "aoi",
    desc: "扮演 kube-scheduler！每局随机抽 4 个高难调度场景，匹配 Requests、nodeSelector 与污点容忍！每关 +¥12。",
    mount(root, ctx) {
      const allLevels = CO.C.minigames.schedulerLevels || [];
      const levels = CO.shuffleArray(allLevels).slice(0, Math.min(4, allLevels.length));
      let lvIdx = 0;
      let cleared = 0;
      let selectedPodId = null;
      let nodeUsage = {};
      let placedPods = new Set();

      root.innerHTML = `
        <div class="mg-hud">
          <span>关卡：<strong id="sch-lv">1 / ${levels.length}</strong></span>
          <span>已过关：<strong id="sch-ok">0</strong></span>
          <span>关卡库：<strong>${allLevels.length} 关</strong></span>
          <button type="button" class="pixel-btn btn-slate btn-xs" id="sch-reset">↩ 重置本关</button>
        </div>
        <div id="sch-desc" style="font-size:13px;color:#bae6fd"></div>
        <div id="sch-msg" style="min-height:22px;font-size:12.5px;color:#fde68a">请先点击左侧一个 Pod，再点击右侧节点进行调度。</div>
        <div class="sched-cols">
          <div>
            <h3 style="margin:0 0 6px;font-size:13px;color:#fbbf24">📦 待调度 Pods</h3>
            <div id="sch-pods"></div>
          </div>
          <div>
            <h3 style="margin:0 0 6px;font-size:13px;color:#38bdf8">🖥️ 集群 Nodes</h3>
            <div id="sch-nodes"></div>
          </div>
        </div>
      `;

      const lvEl = root.querySelector("#sch-lv");
      const okEl = root.querySelector("#sch-ok");
      const descEl = root.querySelector("#sch-desc");
      const msgEl = root.querySelector("#sch-msg");
      const podsEl = root.querySelector("#sch-pods");
      const nodesEl = root.querySelector("#sch-nodes");

      function loadLevel() {
        if (lvIdx >= levels.length) {
          ctx.finish({ score: cleared * 100, reward: cleared * 12, summary: `通关 ${cleared}/${levels.length} 个 K8s 调度场景` });
          return;
        }
        const lv = levels[lvIdx];
        selectedPodId = null;
        placedPods = new Set();
        nodeUsage = {};
        lv.nodes.forEach((n) => {
          nodeUsage[n.id] = { cpu: n.cpuUsed, mem: n.memUsed };
        });

        lvEl.textContent = `${lvIdx + 1} / ${levels.length}`;
        descEl.textContent = `${lv.title}：${lv.desc}`;
        msgEl.style.color = "#fde68a";
        msgEl.textContent = "先选中一个 Pod，再点击能容纳它的 Node！";
        renderBoard();
      }

      root.querySelector("#sch-reset").addEventListener("click", () => {
        if (lvIdx < levels.length) {
          CO.SFX.click();
          loadLevel();
        }
      });

      function renderBoard() {
        const lv = levels[lvIdx];
        podsEl.innerHTML = "";
        nodesEl.innerHTML = "";

        lv.pods.forEach((p) => {
          const isPlaced = placedPods.has(p.id);
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `sched-pod-btn${selectedPodId === p.id ? " selected" : ""}${isPlaced ? " placed" : ""}`;
          btn.disabled = isPlaced;
          const tags = [];
          if (p.selector) tags.push(`nodeSelector:${JSON.stringify(p.selector)}`);
          if (p.toleration) tags.push(`toleration:${p.toleration}`);
          btn.innerHTML = `
            <strong>🐳 ${CO.escapeHtml(p.name)} ${isPlaced ? "✓ 已调度" : ""}</strong>
            <small style="color:#7dd3fc">Requests: ${p.cpu}C / ${p.mem}Gi</small>
            ${tags.length ? `<small style="color:#f59e0b">${CO.escapeHtml(tags.join(" | "))}</small>` : ""}
          `;
          btn.addEventListener("click", () => {
            selectedPodId = p.id;
            CO.SFX.click();
            renderBoard();
          });
          podsEl.appendChild(btn);
        });

        lv.nodes.forEach((n) => {
          const u = nodeUsage[n.id];
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "sched-node-btn";
          const lblText = Object.keys(n.labels || {}).length ? `标签:${JSON.stringify(n.labels)}` : "无特殊标签";
          const taintText = (n.taints || []).length ? `污点:${n.taints.join(",")}` : "无污点";
          btn.innerHTML = `
            <strong>🖥️ ${CO.escapeHtml(n.name)}</strong>
            <small style="color:#86efac">已用/总容量：CPU ${u.cpu}/${n.cpuTotal}C · 内存 ${u.mem}/${n.memTotal}Gi</small>
            <small style="color:#9aa7cc">${CO.escapeHtml(lblText)} | ${CO.escapeHtml(taintText)}</small>
          `;
          btn.addEventListener("click", () => trySchedule(n));
          nodesEl.appendChild(btn);
        });
      }

      function trySchedule(node) {
        if (!selectedPodId) {
          msgEl.style.color = "#fda4af";
          msgEl.textContent = "请先点击左侧一个尚未调度的 Pod！";
          return;
        }
        const lv = levels[lvIdx];
        const pod = lv.pods.find((p) => p.id === selectedPodId);
        const u = nodeUsage[node.id];

        for (const t of (node.taints || [])) {
          if (pod.toleration !== t) {
            CO.SFX.error();
            msgEl.style.color = "#fda4af";
            msgEl.textContent = `❌ 调度拒绝！节点有污点 ${t}，但 Pod ${pod.name} 没有对应的 Toleration！`;
            return;
          }
        }
        if (pod.selector) {
          for (const [k, v] of Object.entries(pod.selector)) {
            if ((node.labels || {})[k] !== v) {
              CO.SFX.error();
              msgEl.style.color = "#fda4af";
              msgEl.textContent = `❌ nodeSelector 不匹配！Pod 要求 ${k}=${v}，该节点没有此标签。`;
              return;
            }
          }
        }
        if (u.cpu + pod.cpu > node.cpuTotal || u.mem + pod.mem > node.memTotal) {
          CO.SFX.error();
          msgEl.style.color = "#fda4af";
          msgEl.textContent = `❌ Insufficient cpu/memory！${node.name} 剩余资源放不下 ${pod.cpu}C/${pod.mem}Gi。`;
          return;
        }

        u.cpu += pod.cpu;
        u.mem += pod.mem;
        placedPods.add(pod.id);
        selectedPodId = null;
        CO.SFX.coin();
        msgEl.style.color = "#6ee7b7";
        msgEl.textContent = `✅ 成功将 ${pod.name} 调度至 ${node.name}！`;

        if (placedPods.size === lv.pods.length) {
          cleared += 1;
          okEl.textContent = String(cleared);
          lvIdx += 1;
          window.setTimeout(loadLevel, 650);
        } else {
          renderBoard();
        }
      }

      loadLevel();
      return () => {};
    },
  });
})();
