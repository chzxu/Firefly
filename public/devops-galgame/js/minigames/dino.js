/* 小游戏 1：断网小恐龙 v3（dt 时间步长锁速适配高刷屏 + 三档速度 + 路由器/404 彩蛋障碍） */
(() => {
  "use strict";
  const CO = window.CO;

  const DINO_RUN_A = [
    "....XXXXXX..",
    "...XXXXXXXX.",
    "...XX.XXXXX.",
    "...XXXXXXXX.",
    "...XXXX.....",
    "...XXXXXX...",
    ".X.XXXXX....",
    ".XXXXXXX....",
    "..XXXXXX....",
    "...XXXX.....",
    "...X..X.....",
    "...XX.XX....",
  ];
  const DINO_RUN_B = [
    "....XXXXXX..",
    "...XXXXXXXX.",
    "...XX.XXXXX.",
    "...XXXXXXXX.",
    "...XXXX.....",
    "...XXXXXX...",
    ".X.XXXXX....",
    ".XXXXXXX....",
    "..XXXXXX....",
    "...XXXX.....",
    "...X...X....",
    "...XX..XX...",
  ];
  const DINO_DUCK = [
    "........XXXXXX..",
    ".......XXXXXXXX.",
    ".......XX.XXXXX.",
    ".XXXXXXXXXXXXXX.",
    "..XXXXXXXXXX....",
    "...XXXX.XX......",
    "...X....X.......",
    "...XX...XX......",
  ];
  const CACTUS_SM = [
    "..XX..",
    "X.XX.X",
    "X.XX.X",
    "XXXX.X",
    "..XXXX",
    "..XX..",
    "..XX..",
    "..XX..",
  ];
  const CACTUS_LG = [
    "...XX...",
    "X..XX..X",
    "X..XX..X",
    "XXXX...X",
    "...XXXXX",
    "...XX...",
    "...XX...",
    "...XX...",
    "...XX...",
    "...XX...",
  ];
  const ROUTER_DOWN = [
    ".X....X.",
    ".X....X.",
    "XXXXXXXX",
    "X.X..X.X",
    "XXXXXXXX",
    ".X....X.",
  ];
  const PTERO = [
    "..XX......",
    ".XXXX.....",
    "XXXXXXXX..",
    "...XXXXXXX",
    ".....XXX..",
  ];

  const SPEED_PRESETS = {
    chill: { label: "🐢 摸鱼慢速", base: 165, max: 305, ramp: 0.14, mult: 1.0 },
    normal: { label: "🏃 舒适标准", base: 205, max: 375, ramp: 0.19, mult: 1.0 },
    turbo: { label: "⚡ 极速挑战", base: 270, max: 470, ramp: 0.26, mult: 1.25 },
  };

  function drawBitmap(ctx, rows, x, y, scale, color) {
    ctx.fillStyle = color;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === "X") {
          ctx.fillRect(Math.round(x + c * scale), Math.round(y + r * scale), scale, scale);
        }
      }
    }
  }

  CO.minigames.register({
    id: "dino",
    title: "断网小恐龙 (三档调速版)",
    host: "xiaozhou",
    desc: "已修复高刷屏过快问题！可选慢速/标准/极速，空格/↑/点击跳，↓ 下蹲躲翼龙！每 100 分 +¥3（上限 ¥50）。",
    mount(root, ctx) {
      let presetKey = "normal";
      root.innerHTML = `
        <div class="mg-mode-bar" id="dino-modes">
          <button type="button" class="tab-btn" data-spd="chill">🐢 摸鱼慢速</button>
          <button type="button" class="tab-btn active" data-spd="normal">🏃 舒适标准 (推荐)</button>
          <button type="button" class="tab-btn" data-spd="turbo">⚡ 极速挑战 (+25%分)</button>
        </div>
        <div class="mg-hud">
          <span>得分：<strong id="dino-score">0</strong></span>
          <span>最高纪录：<strong id="dino-hi">${CO.state.dinoHighScore || 0}</strong></span>
          <span>当前配速：<strong id="dino-spd">1.0x</strong></span>
        </div>
        <canvas class="dino-canvas" id="dino-canvas" width="600" height="150"></canvas>
        <div class="dino-controls">
          <button type="button" class="pixel-btn btn-cyan" id="dino-jump-btn">⬆️ 跳跃 (Space / ↑)</button>
          <button type="button" class="pixel-btn btn-slate" id="dino-duck-btn">⬇️ 下蹲 (按住 ↓)</button>
          <button type="button" class="pixel-btn btn-amber" id="dino-pause-btn">⏸ 暂停</button>
        </div>
      `;

      const canvas = root.querySelector("#dino-canvas");
      const g = canvas.getContext("2d");
      const scoreEl = root.querySelector("#dino-score");
      const hiEl = root.querySelector("#dino-hi");
      const spdEl = root.querySelector("#dino-spd");
      const pauseBtn = root.querySelector("#dino-pause-btn");

      const GROUND_Y = 128;
      let dinoY = GROUND_Y - 36;
      let vy = 0; // px/sec
      let ducking = false;
      let jumping = false;
      let jumpBuffer = 0;
      let score = 0;
      let elapsed = 0;
      let groundOffset = 0;
      let spawnTimer = 1.1; // seconds until next obstacle
      let paused = false;
      let dead = false;
      let rafId = null;
      let lastTs = performance.now();

      const obstacles = [];
      const clouds = [
        { x: 110, y: 24, w: 34 },
        { x: 320, y: 38, w: 28 },
        { x: 510, y: 20, w: 40 },
      ];

      function resetRun() {
        dinoY = GROUND_Y - 36;
        vy = 0;
        ducking = false;
        jumping = false;
        jumpBuffer = 0;
        score = 0;
        elapsed = 0;
        spawnTimer = 1.05;
        obstacles.length = 0;
        scoreEl.textContent = "0";
        spdEl.textContent = "1.0x";
      }

      root.querySelectorAll("#dino-modes .tab-btn").forEach((b) => {
        b.addEventListener("click", () => {
          if (dead) return;
          presetKey = b.dataset.spd;
          root.querySelectorAll("#dino-modes .tab-btn").forEach((x) => x.classList.toggle("active", x === b));
          CO.SFX.click();
          resetRun();
        });
      });

      function doJumpNow() {
        vy = -445;
        jumping = true;
        jumpBuffer = 0;
        CO.SFX.click();
      }

      function requestJump() {
        if (dead || paused) return;
        if (!jumping) doJumpNow();
        else jumpBuffer = 0.12; // 120ms forgiving input buffer before landing!
      }

      function onKeyDown(e) {
        if (e.code === "Space" || e.code === "ArrowUp") {
          e.preventDefault();
          requestJump();
        } else if (e.code === "ArrowDown") {
          e.preventDefault();
          ducking = true;
        } else if (e.code === "KeyP") {
          togglePause();
        }
      }

      function onKeyUp(e) {
        if (e.code === "ArrowDown") ducking = false;
      }

      function togglePause() {
        if (dead) return;
        paused = !paused;
        pauseBtn.textContent = paused ? "▶ 继续" : "⏸ 暂停";
        lastTs = performance.now();
      }

      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      canvas.addEventListener("pointerdown", requestJump);
      root.querySelector("#dino-jump-btn").addEventListener("click", requestJump);
      pauseBtn.addEventListener("click", togglePause);
      const duckBtn = root.querySelector("#dino-duck-btn");
      duckBtn.addEventListener("pointerdown", () => { ducking = true; });
      duckBtn.addEventListener("pointerup", () => { ducking = false; });
      duckBtn.addEventListener("pointerleave", () => { ducking = false; });

      function spawnObstacle() {
        const allowPtero = score >= 350;
        const r = Math.random();
        if (allowPtero && r < 0.28) {
          const high = Math.random() < 0.55;
          obstacles.push({ kind: "ptero", x: 615, y: high ? GROUND_Y - 46 : GROUND_Y - 22, w: 30, h: 15 });
        } else if (r < 0.52) {
          obstacles.push({ kind: "router", x: 615, y: GROUND_Y - 22, w: 24, h: 18 });
        } else if (r < 0.78) {
          obstacles.push({ kind: "lg", x: 615, y: GROUND_Y - 28, w: 22, h: 28 });
        } else {
          obstacles.push({ kind: "sm", x: 615, y: GROUND_Y - 23, w: 18, h: 23 });
        }
      }

      function tick(now) {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const pre = SPEED_PRESETS[presetKey] || SPEED_PRESETS.normal;
        const speed = Math.min(pre.max, pre.base + score * pre.ramp);

        if (!dead && !paused) {
          elapsed += dt;
          score += dt * 15 * (speed / pre.base) * pre.mult;
          groundOffset = (groundOffset + speed * dt) % 40;

          const intScore = Math.floor(score);
          scoreEl.textContent = String(intScore);
          spdEl.textContent = `${(speed / pre.base).toFixed(1)}x`;

          clouds.forEach((c) => {
            c.x -= speed * 0.14 * dt;
            if (c.x + c.w < -10) c.x = 620 + Math.random() * 80;
          });

          if (jumpBuffer > 0) jumpBuffer -= dt;

          const dinoH = ducking && !jumping ? 24 : 36;
          const dinoW = ducking && !jumping ? 42 : 30;
          if (jumping) {
            const grav = ducking ? 2300 : 1280;
            vy += grav * dt;
            dinoY += vy * dt;
            if (dinoY >= GROUND_Y - dinoH) {
              dinoY = GROUND_Y - dinoH;
              vy = 0;
              jumping = false;
              if (jumpBuffer > 0) doJumpNow();
            }
          } else {
            dinoY = GROUND_Y - dinoH;
          }

          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            spawnObstacle();
            // Spacing scales safely with current speed so jumps are always 100% fair!
            const minGapSec = Math.max(0.82, 260 / speed);
            spawnTimer = minGapSec + Math.random() * 0.72;
          }

          for (let i = obstacles.length - 1; i >= 0; i--) {
            const ob = obstacles[i];
            ob.x -= speed * dt;
            if (ob.x + ob.w < -20) {
              obstacles.splice(i, 1);
              continue;
            }
            // Generous pixel-forgiving hitbox
            const dx = 48 + 6;
            const dy = dinoY + 5;
            const dw = dinoW - 12;
            const dh = dinoH - 8;
            if (dx < ob.x + ob.w - 4 && dx + dw > ob.x + 4 && dy < ob.y + ob.h - 3 && dy + dh > ob.y + 3) {
              dead = true;
              CO.SFX.error();
              const finalScore = Math.floor(score);
              if (finalScore > (CO.state.dinoHighScore || 0)) {
                CO.state.dinoHighScore = finalScore;
                hiEl.textContent = String(finalScore);
              }
              const reward = Math.min(50, Math.floor(finalScore / 100) * 3);
              ctx.finish({ score: finalScore, reward, summary: `${pre.label} · 最高 ${CO.state.dinoHighScore} 分` });
            }
          }
        }

        // Render
        const isNight = Math.floor(score / 650) % 2 === 1;
        g.fillStyle = isNight ? "#0f172a" : "#f8fafc";
        g.fillRect(0, 0, 600, 150);
        const fg = isNight ? "#e2e8f0" : "#1e293b";
        const cacCol = isNight ? "#4ade80" : "#15803d";

        // Clouds or Stars
        g.fillStyle = isNight ? "rgba(253,224,71,0.75)" : "rgba(148,163,184,0.35)";
        clouds.forEach((c) => {
          if (isNight) {
            g.fillRect(Math.round(c.x), c.y, 3, 3);
            g.fillRect(Math.round(c.x + 18), c.y + 8, 2, 2);
          } else {
            g.fillRect(Math.round(c.x), c.y, c.w, 6);
            g.fillRect(Math.round(c.x + 6), c.y - 4, c.w - 12, 4);
          }
        });

        // Ground line
        g.fillStyle = fg;
        g.fillRect(0, GROUND_Y, 600, 2);
        for (let gx = -Math.round(groundOffset); gx < 600; gx += 40) {
          g.fillRect(gx, GROUND_Y + 6, 8, 2);
        }

        // Dino
        if (ducking && !jumping) {
          drawBitmap(g, DINO_DUCK, 48, dinoY, 3, fg);
        } else {
          const spr = Math.floor(elapsed * 10) % 2 === 0 ? DINO_RUN_A : DINO_RUN_B;
          drawBitmap(g, spr, 48, dinoY, 3, fg);
        }

        // Obstacles
        for (const ob of obstacles) {
          if (ob.kind === "sm") drawBitmap(g, CACTUS_SM, ob.x, ob.y, 3, cacCol);
          else if (ob.kind === "lg") drawBitmap(g, CACTUS_LG, ob.x, ob.y, 3, cacCol);
          else if (ob.kind === "router") {
            drawBitmap(g, ROUTER_DOWN, ob.x, ob.y, 3, isNight ? "#38bdf8" : "#0284c7");
            g.fillStyle = "#ef4444";
            g.fillRect(Math.round(ob.x + 6), Math.round(ob.y + 9), 3, 3);
          } else {
            drawBitmap(g, PTERO, ob.x, ob.y, 3, isNight ? "#fb7185" : "#991b1b");
          }
        }

        if (paused) {
          g.fillStyle = "rgba(15, 23, 42, 0.55)";
          g.fillRect(0, 0, 600, 150);
          g.fillStyle = "#fde047";
          g.font = "bold 18px monospace";
          g.fillText("PAUSED · 按 P 或点击继续", 180, 82);
        }

        if (!dead) {
          rafId = window.requestAnimationFrame(tick);
        }
      }

      rafId = window.requestAnimationFrame(tick);

      return () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
      };
    },
  });
})();
