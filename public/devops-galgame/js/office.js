/* ============================================================================
 * 《机房物语：云端筑梦录》v3.2 — 动态像素工作室 + 独立机房 + 夜间照明 + 防重叠AI
 * - 双房间联动：主办公区 ◀▶ 独立机房（侧边区域指示牌点击切换，同事与哈基米可跨区巡检）
 * - 独立机房实机上架：商店购买的 10 件硬件全部在独立机房实机展示并支持点击查看参数
 * - 全文对话气泡 & 右上角广播栏完整显示（边缘自动防裁切，不再省略号截断）
 * - 昼夜动态天窗 + 黄昏/夜晚/深夜室内自动开灯（主场景与工作室/机房同步亮灯）
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  let rafId = null;
  let lastTs = 0;
  let fxFrame = 0;
  let entities = [];
  let hakimi = null;
  let activePausedCharId = null;
  let activeVariant = null;
  let activeRoom = "office"; // 'office' | 'serverroom'
  let waterDrankToday = false;
  let hakimiPettedToday = false;
  let hakimiTreatedToday = false;

  const SKY_PALETTES = {
    morning: { top: "#5ca6e6", mid: "#9ed4f5", bot: "#fbc9a0", sun: { x: 0.78, y: 0.72, r: 7, col: "#fde047" }, bldg: "#3f4f73", lit: 0.12, clouds: true, stars: false, tint: "rgba(255,205,150,0.08)" },
    forenoon: { top: "#2b82d9", mid: "#63b3ed", bot: "#bae6fd", sun: { x: 0.62, y: 0.34, r: 6, col: "#fef08a" }, bldg: "#364769", lit: 0.05, clouds: true, stars: false, tint: "rgba(255,255,255,0.02)" },
    noon: { top: "#1e6ec7", mid: "#4ca6f0", bot: "#a5dcf8", sun: { x: 0.48, y: 0.2, r: 6, col: "#ffffff" }, bldg: "#2f4163", lit: 0.03, clouds: true, stars: false, tint: "rgba(255,255,230,0.03)" },
    afternoon: { top: "#3b82c4", mid: "#7cb9e8", bot: "#fde68a", sun: { x: 0.3, y: 0.36, r: 6, col: "#fde047" }, bldg: "#333f61", lit: 0.08, clouds: true, stars: false, tint: "rgba(251,191,36,0.05)" },
    evening: { top: "#2b2054", mid: "#8c3766", bot: "#f59e56", sun: { x: 0.18, y: 0.76, r: 8, col: "#fb923c" }, bldg: "#1f1d38", lit: 0.55, clouds: true, stars: true, tint: "rgba(249,115,22,0.06)" },
    night: { top: "#0b1129", mid: "#151f47", bot: "#243163", moon: { x: 0.82, y: 0.24, r: 6 }, bldg: "#12172b", lit: 0.82, clouds: false, stars: true, tint: "" },
    midnight: { top: "#050714", mid: "#0c1129", bot: "#181d3d", moon: { x: 0.24, y: 0.22, r: 6 }, bldg: "#0c1020", lit: 0.36, clouds: false, stars: true, tint: "" },
  };

  function isNightLightsOn(slotId) {
    return slotId === "evening" || slotId === "night" || slotId === "midnight";
  }

  function isServerRoomUnlocked() {
    const lv = CO.econ.getCompanyLevelInfo().cur.level;
    return lv >= 3 || (CO.state.chapterIdx || 0) >= 8;
  }

  function getFurniturePlacement(variant, id) {
    const base = (C.office.furnitureSpots && C.office.furnitureSpots[id]) || null;
    if (!base) return null;
    const override = variant && variant.furnitureLayout && variant.furnitureLayout[id];
    return override ? { ...base, ...override } : base;
  }

  function getOwnedHardwareIds() {
    const bays = (C.office.serverRoom && C.office.serverRoom.hardwareBays) || {};
    return (CO.state.ownedPermanent || []).filter((id) => Boolean(bays[id]));
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function closePopover() {
    const pop = $("office-action-popover");
    if (pop) pop.hidden = true;
    if (activePausedCharId) {
      if (activePausedCharId === "__hakimi__") {
        if (hakimi && hakimi.state === "paused") {
          hakimi.state = hakimi.prevState || "walking";
        }
      } else {
        const ent = entities.find((e) => e.id === activePausedCharId);
        if (ent && ent.state === "paused") {
          ent.state = ent.prevState || "working";
        }
      }
      activePausedCharId = null;
    }
  }

  function setLiveFeed(msg) {
    const el = $("office-live-feed");
    if (el && msg) el.textContent = String(msg).replace(/`/g, "");
  }

  function enterOffice() {
    if (CO.state.phase === "title") return;
    if (CO.state.phase !== "office") {
      if (CO.state.phase === "step" || CO.state.phase === "intro" || CO.state.phase === "outro") {
        CO.ephemeral.lastOfficeReturnPhase = CO.state.phase;
      } else {
        CO.ephemeral.lastOfficeReturnPhase = null;
      }
    }
    CO.stage.setPhase("office");
    renderOffice();
  }

  function getAvailableStations(variant) {
    const list = [];
    if (variant && variant.stations) {
      Object.entries(variant.stations).forEach(([key, st]) => {
        list.push({ id: key, x: st.x, y: st.y, label: st.label, kind: key === "water" ? "drink" : "spot" });
      });
    }
    const owned = CO.state.ownedPermanent || [];
    const furnTargets = {
      coffee_machine: { dx: 2, dy: 12, label: "意式咖啡机", kind: "drink" },
      cat: { dx: 5, dy: 10, label: "橘猫 Pod", kind: "spot" },
      whiteboard: { dx: 5, dy: 24, label: "架构白板", kind: "spot" },
      sofa: { dx: -2, dy: 10, label: "懒人沙发", kind: "spot" },
      arcade: { dx: -5, dy: 12, label: "像素街机", kind: "spot" },
      plant: { dx: 5, dy: 12, label: "招财绿萝", kind: "spot" },
    };
    owned.forEach((fid) => {
      const sp = getFurniturePlacement(variant, fid);
      const ft = furnTargets[fid];
      if (sp && ft) {
        list.push({
          id: fid,
          x: Math.max(12, Math.min(88, sp.leftPct + ft.dx)),
          y: Math.max(44, Math.min(80, sp.topPct + ft.dy)),
          label: ft.label,
          kind: ft.kind,
        });
      }
    });
    return list;
  }

  function getServerRoomStations() {
    const sr = C.office.serverRoom;
    const list = [];
    if (!sr) return list;
    const owned = CO.state.ownedPermanent || [];
    Object.entries(sr.hardwareBays || {}).forEach(([hwId, bay]) => {
      if (owned.includes(hwId)) {
        list.push({
          id: `hw_${hwId}`,
          hwId,
          x: bay.standX,
          y: bay.standY,
          label: bay.label,
          kind: "hw",
          maintLines: bay.maintLines,
        });
      }
    });
    Object.entries(sr.stations || {}).forEach(([key, st]) => {
      list.push({ id: key, x: st.x, y: st.y, label: st.label, kind: "sr_spot" });
    });
    return list;
  }

  // Compute exact non-overlapping side-by-side slot coordinates for slotIdx (0 = left, 1 = right)
  function getStationSlotPos(station, slotIdx) {
    const dx = slotIdx === 0 ? -5.8 : 5.8;
    const dy = slotIdx === 0 ? 0 : 1.4;
    const x = Math.max(10, Math.min(90, station.x + dx));
    const y = Math.max(45, Math.min(82, station.y + dy));
    if (slotIdx === 1 && Math.abs(x - Math.max(10, Math.min(90, station.x - 5.8))) < 9.5) {
      return { x: Math.max(10, station.x - 11.5), y };
    }
    return { x, y };
  }

  function getStationOccupants(stationId, excludeEntityId = null, room = "office") {
    return entities.filter(
      (o) =>
        o.id !== excludeEntityId &&
        o.room === room &&
        o.targetStation &&
        o.targetStation.id === stationId &&
        (o.state === "walking_out" || o.state === "visiting" || (o.state === "paused" && o.prevState !== "working"))
    );
  }

  function pickNonOverlappingStation(entity, stations, room = "office") {
    const open = [];
    const singleOccupied = [];
    for (const st of stations) {
      const occ = getStationOccupants(st.id, entity.id, room);
      if (occ.length < 2) {
        open.push({ st, occ });
        if (occ.length === 1) singleOccupied.push({ st, occ });
      }
    }
    if (open.length === 0) return null;

    let pickedEntry;
    if (singleOccupied.length > 0 && Math.random() < 0.42) {
      pickedEntry = singleOccupied[Math.floor(Math.random() * singleOccupied.length)];
    } else {
      pickedEntry = open[Math.floor(Math.random() * open.length)];
    }

    const usedSlots = new Set(pickedEntry.occ.map((o) => o.stationSlotIdx));
    const slotIdx = usedSlots.has(0) ? 1 : 0;
    const pos = getStationSlotPos(pickedEntry.st, slotIdx);
    return {
      station: pickedEntry.st,
      slotIdx,
      tx: pos.x,
      ty: pos.y,
    };
  }

  function pickBubbleForStation(charId, station) {
    if (station && Array.isArray(station.maintLines) && station.maintLines.length) {
      return station.maintLines[Math.floor(Math.random() * station.maintLines.length)];
    }
    const stationId = station ? station.id : "";
    const t = C.talk[charId] || {};
    const sb = t.stationBubbles || {};
    const key = stationId === "coffee_machine" ? "coffee" : stationId;
    const pool = sb[stationId] || sb[key];
    if (Array.isArray(pool) && pool.length) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
    const defaults = {
      water: ["接杯温水润润喉💧", "喝口水歇 30 秒，保护嗓子也保护思路~", "补充水分继续排障💧"],
      coffee_machine: ["来杯双倍浓缩拿铁☕", "现磨咖啡香气续命☕", "打一杯冰美式继续写 YAML！"],
      cat: ["摸摸橘猫 Pod 🐱", "猫主子今天好软~", "吸一口猫回满精神！"],
      whiteboard: ["画一下微服务链路图📋", "梳理扩容方案中…", "记个复盘待办"],
      sofa: ["瘫在沙发歇两分钟🛋️", "伸个大懒腰~", "闭目养神充会儿电"],
      arcade: ["偷偷搓一局像素街机🕹️", "冲击今日最高分！", "手速热身中🕹️"],
      rack: ["巡检机柜指示灯🟢", "摸摸服务器散热风道", "核对网线标签"],
      window: ["看看窗外风景放松下🪟", "透口气，灵感来了！", "望远保护视力👀"],
      plant: ["给招财绿萝浇点水🪴", "绿植看着真养眼~"],
      power: ["核对独立机房双路市电与配电断路器⚡", "查看 PDU 实时电流负载⚡"],
      telemetry: ["确认独立机房温湿度面板一切绿灯📊", "核对热通道排风温度📊"],
      cold_aisle: ["走过冷通道检查气流是否顺畅❄️", "核对机柜前置进风滤网❄️"],
    };
    const arr = defaults[stationId] || t.activities || ["忙碌工作中…"];
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickWorkingBubble(charId) {
    const t = C.talk[charId];
    if (!t) return "工作中…";
    const slot = CO.time ? CO.time.getSlot() : { talkKey: "evening" };
    const tl = t.timeLines && t.timeLines[slot.talkKey];
    if (tl && tl.length && Math.random() < 0.35) {
      return tl[Math.floor(Math.random() * tl.length)];
    }
    const acts = t.activities || ["敲代码中…"];
    return acts[Math.floor(Math.random() * acts.length)];
  }

  // ==================== REAL-TIME 320x180 PIXEL FX CANVAS + NIGHT CEILING LIGHTS ====================
  function drawOfficeFx(canvas, variant, tick) {
    const sr = C.office.serverRoom;
    const roomCfg = activeRoom === "serverroom" ? sr : variant;
    if (!canvas || !roomCfg) return;
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, 320, 180);

    const slot = CO.time ? CO.time.getSlot() : { id: "evening" };
    const pal = SKY_PALETTES[slot.id] || SKY_PALETTES.evening;
    const lightsOn = isNightLightsOn(slot.id);

    const wins = roomCfg.windows || [];
    wins.forEach((win, wIdx) => {
      g.save();
      g.beginPath();
      g.rect(win.x, win.y, win.w, win.h);
      g.clip();

      const h1 = Math.floor(win.h * 0.38);
      const h2 = Math.floor(win.h * 0.34);
      g.fillStyle = pal.top;
      g.fillRect(win.x, win.y, win.w, h1);
      g.fillStyle = pal.mid;
      g.fillRect(win.x, win.y + h1, win.w, h2);
      g.fillStyle = pal.bot;
      g.fillRect(win.x, win.y + h1 + h2, win.w, win.h - h1 - h2);

      g.fillStyle = pal.mid;
      for (let dx = 0; dx < win.w; dx += 2) g.fillRect(win.x + dx, win.y + h1 - 1, 1, 1);
      g.fillStyle = pal.bot;
      for (let dx = 1; dx < win.w; dx += 2) g.fillRect(win.x + dx, win.y + h1 + h2 - 1, 1, 1);

      if (pal.stars) {
        for (let s = 0; s < 14; s++) {
          const sx = win.x + ((s * 23 + wIdx * 17) % (win.w - 6)) + 3;
          const sy = win.y + ((s * 11 + wIdx * 7) % Math.max(8, Math.floor(win.h * 0.45))) + 2;
          const blink = ((Math.floor(tick / 18) + s) % 5) === 0;
          g.fillStyle = blink ? "#fde68a" : "#e2e8f0";
          g.fillRect(sx, sy, 1, 1);
        }
        if (slot.id === "midnight" && (tick % 160) < 16) {
          const prog = tick % 160;
          g.fillStyle = "#ffffff";
          g.fillRect(win.x + win.w - 10 - prog * 3, win.y + 4 + prog, 4, 1);
        }
      }

      if (pal.sun) {
        const cx = Math.round(win.x + win.w * pal.sun.x);
        const cy = Math.round(win.y + win.h * pal.sun.y);
        g.fillStyle = "rgba(255,245,180,0.3)";
        g.fillRect(cx - pal.sun.r - 1, cy - pal.sun.r - 1, (pal.sun.r + 1) * 2, (pal.sun.r + 1) * 2);
        g.fillStyle = pal.sun.col;
        g.fillRect(cx - pal.sun.r + 1, cy - pal.sun.r + 1, (pal.sun.r - 1) * 2, (pal.sun.r - 1) * 2);
      } else if (pal.moon) {
        const cx = Math.round(win.x + win.w * pal.moon.x);
        const cy = Math.round(win.y + win.h * pal.moon.y);
        g.fillStyle = "#fef9c3";
        g.fillRect(cx - 4, cy - 4, 8, 8);
        g.fillStyle = pal.top;
        g.fillRect(cx - 1, cy - 4, 5, 6);
      }

      if (pal.clouds) {
        g.fillStyle = slot.id === "evening" ? "rgba(254, 215, 170, 0.72)" : "rgba(255, 255, 255, 0.8)";
        for (let c = 0; c < 3; c++) {
          const cw = 18 + (c % 2) * 8;
          const cx = win.x + (((tick * 0.25 + c * 44 + wIdx * 20) % (win.w + cw)) - cw);
          const cy = win.y + 7 + c * 7;
          g.fillRect(Math.round(cx), cy, cw, 4);
          g.fillRect(Math.round(cx) + 4, cy - 2, cw - 8, 2);
        }
      }

      const bSpecs = [
        [2, 22, 12], [15, 36, 15], [32, 20, 18], [52, 40, 12],
        [66, 30, 15], [83, 22, 18], [103, 36, 13], [118, 28, 12],
      ];
      bSpecs.forEach(([bxOff, bh, bw], bi) => {
        const bx = win.x + bxOff;
        if (bx >= win.x + win.w) return;
        const clampedH = Math.min(bh, win.h - 4);
        const by = win.y + win.h - clampedH;
        g.fillStyle = pal.bldg;
        g.fillRect(bx, by, bw, clampedH);
        for (let wy = by + 3; wy < win.y + win.h - 3; wy += 5) {
          for (let wx = bx + 2; wx < bx + bw - 3; wx += 4) {
            const hash = ((bi * 13 + wx * 7 + wy * 3 + wIdx * 5) % 100) / 100;
            if (hash < pal.lit) {
              const flicker = ((Math.floor(tick / 60) + bi + wy) % 19 === 0) ? 0.5 : 1;
              g.fillStyle = hash < pal.lit * 0.65
                ? `rgba(253, 224, 71, ${flicker})`
                : `rgba(56, 189, 248, ${flicker})`;
              g.fillRect(wx, wy, 2, 2);
            }
          }
        }
      });

      if (win.mullionX) {
        g.fillStyle = "#1d172b";
        g.fillRect(win.mullionX, win.y, 1, win.h);
      }
      g.restore();
    });

    const owned = CO.state.ownedPermanent || [];

    if (activeRoom === "office") {
      (roomCfg.rackLeds || []).forEach((rk, ri) => {
        rk.ys.forEach((ry, yi) => {
          const on = ((Math.floor(tick / 10) + ri * 3 + yi * 2) % 3) !== 0;
          g.fillStyle = on ? "#4ade80" : "#14532d";
          g.fillRect(rk.x, ry, 3, 2);
          const netOn = ((Math.floor(tick / 6) + ri + yi * 5) % 4) < 2;
          g.fillStyle = netOn ? "#38bdf8" : "#0c4a6e";
          g.fillRect(rk.x + 5, ry, 3, 2);
        });
      });

      if (roomCfg.grafanaRect) {
        const gr = roomCfg.grafanaRect;
        g.fillStyle = "#0b1320";
        g.fillRect(gr.x, gr.y, gr.w, gr.h);
        g.fillStyle = "rgba(56, 189, 248, 0.14)";
        g.fillRect(gr.x, gr.y + 9, gr.w, 1);
        g.fillRect(gr.x, gr.y + 18, gr.w, 1);
        for (let x = 2; x < gr.w - 2; x++) {
          const phase = (x + tick * 0.35) * 0.22;
          const yVal = Math.round(14 + Math.sin(phase) * 6 + Math.cos(phase * 0.5) * 3);
          g.fillStyle = yVal < 10 ? "#fbbf24" : yVal < 16 ? "#4ade80" : "#38bdf8";
          g.fillRect(gr.x + x, gr.y + Math.max(2, Math.min(gr.h - 3, yVal)), 1, 2);
        }
      }

      const steamSources = [];
      if (roomCfg.waterSpot) {
        steamSources.push({
          x: Math.round((roomCfg.waterSpot.leftPct + 2.1) * 3.2),
          y: Math.round((roomCfg.waterSpot.topPct + 3.2) * 1.8),
          col: "rgba(186, 230, 253, 0.65)",
        });
      }
      if (owned.includes("coffee_machine")) {
        const cf = getFurniturePlacement(roomCfg, "coffee_machine");
        if (cf) {
          steamSources.push({
            x: Math.round((cf.leftPct + 2.4) * 3.2),
            y: Math.round((cf.topPct + 1) * 1.8),
            col: "rgba(254, 243, 199, 0.82)",
          });
        }
      }
      steamSources.forEach((src, si) => {
        g.fillStyle = src.col;
        for (let p = 0; p < 3; p++) {
          const rise = (tick * 0.25 + p * 6 + si * 3) % 14;
          const sway = Math.round(Math.sin(tick * 0.08 + p) * 2);
          g.fillRect(src.x + sway, Math.round(src.y - rise), 2, 2);
        }
      });
    } else {
      // Independent Server Room live telemetry screen & cold-aisle AC wisps
      if (roomCfg.telemetryRect) {
        const tr = roomCfg.telemetryRect;
        g.fillStyle = "#081224";
        g.fillRect(tr.x, tr.y, tr.w, tr.h);
        g.fillStyle = "rgba(56, 189, 248, 0.2)";
        g.fillRect(tr.x, tr.y + 8, tr.w, 1);
        g.fillRect(tr.x, tr.y + 16, tr.w, 1);
        for (let x = 2; x < tr.w - 2; x++) {
          const phase = (x + tick * 0.3) * 0.2;
          const yVal = Math.round(12 + Math.sin(phase) * 5);
          g.fillStyle = owned.includes("ac") ? "#38bdf8" : "#fbbf24";
          g.fillRect(tr.x + x, tr.y + Math.max(2, Math.min(tr.h - 3, yVal)), 1, 2);
        }
      }
      if (owned.includes("ac")) {
        g.fillStyle = "rgba(186, 230, 253, 0.55)";
        for (let p = 0; p < 4; p++) {
          const px = 22 + ((tick * 0.35 + p * 14) % 44);
          const py = 58 + (p % 2) * 6;
          g.fillRect(Math.round(px), py, 4, 1);
        }
      }
    }

    // Automatic indoor ceiling lamps + bright illumination cones at dusk / night / midnight!
    const lampXs = roomCfg.ceilingLamps || [];
    if (lightsOn && lampXs.length > 0) {
      const isSr = activeRoom === "serverroom";
      const tubeCol = isSr ? "#e0f2fe" : "#fef9c3";
      const glowCol = isSr ? "rgba(186, 230, 253, 0.26)" : "rgba(254, 240, 138, 0.28)";
      const coneCol = isSr ? "rgba(186, 230, 253, 0.13)" : "rgba(255, 245, 200, 0.13)";

      lampXs.forEach((lx) => {
        // Ceiling fixture housing + bright LED strip
        g.fillStyle = "#1e293b";
        g.fillRect(lx - 15, 0, 30, 3);
        g.fillStyle = tubeCol;
        g.fillRect(lx - 13, 2, 26, 3);
        g.fillStyle = glowCol;
        g.fillRect(lx - 17, 5, 34, 4);

        // Soft downward trapezoidal light cone illuminating the workspace & floor
        g.save();
        g.fillStyle = coneCol;
        g.beginPath();
        g.moveTo(lx - 14, 5);
        g.lineTo(lx + 14, 5);
        g.lineTo(lx + 54, 168);
        g.lineTo(lx - 54, 168);
        g.closePath();
        g.fill();
        g.restore();
      });

      // Gentle warm floor illumination wash so characters & furniture stay bright at night
      g.fillStyle = isSr ? "rgba(224, 242, 254, 0.06)" : "rgba(254, 243, 199, 0.07)";
      g.fillRect(0, 74, 320, 106);
    } else if (pal.tint) {
      g.fillStyle = pal.tint;
      g.fillRect(0, 0, 320, 180);
    }
  }

  // ==================== CO-LOCATED ENCOUNTER BANTER ====================
  function triggerStationEncounter(arriver, partner, station) {
    const now = performance.now();
    arriver.lastEncounterAt = now;
    partner.lastEncounterAt = now;

    arriver.facingLeft = arriver.x > partner.x;
    partner.facingLeft = partner.x > arriver.x;
    syncEntityVisual(arriver);
    syncEntityVisual(partner);

    arriver.stateTimer = Math.max(arriver.stateTimer, 5.8);
    partner.stateTimer = Math.max(partner.stateTimer, 5.8);

    const pairPool = ((C.talk && C.talk.pairChats) || []).filter(
      (c) => (c.a === arriver.id && c.b === partner.id) || (c.a === partner.id && c.b === arriver.id)
    );
    const encMap = (C.talk && C.talk.stationEncounters) || {};
    const stKey = station.id === "coffee_machine" ? "coffee_machine" : station.id;
    const encPool = encMap[stKey] || (arriver.room === "serverroom" ? encMap.rack : encMap.window) || [];

    let line1 = "";
    let line2 = "";
    if (pairPool.length > 0 && Math.random() < 0.38) {
      const p = pairPool[Math.floor(Math.random() * pairPool.length)];
      line1 = p.a === partner.id ? p.lineA : p.lineB;
      line2 = p.a === partner.id ? p.lineB : p.lineA;
    } else if (encPool.length > 0) {
      const e = encPool[Math.floor(Math.random() * encPool.length)];
      line1 = e.a;
      line2 = e.b;
    } else {
      line1 = `嗨 ${arriver.ch.name}，你也来${station.label}这边查看情况呀？`;
      line2 = "是啊，正好一起核对下参数，双人复核更放心~";
    }

    setEntityBubble(partner, line1, "is-chat");
    setEntityBubble(arriver, `和${partner.ch.name}聊天中…`, "is-chat");
    const locPrefix = arriver.room === "serverroom" ? "独立机房 · " : "";
    setLiveFeed(`💬 ${partner.ch.name} 和 ${arriver.ch.name} 在${locPrefix}${station.label}偶遇聊起来了：${line1}`);

    window.setTimeout(() => {
      if (CO.state.phase === "office" && arriver.el && arriver.el.isConnected && arriver.state === "visiting") {
        setEntityBubble(arriver, line2, "is-chat");
      }
    }, 1500);
  }

  function triggerPairChat(visitor, peerId) {
    const peer = entities.find((x) => x.id === peerId);
    const chats = (C.talk && C.talk.pairChats) || [];
    const match = chats.filter(
      (c) => (c.a === visitor.id && c.b === peerId) || (c.a === peerId && c.b === visitor.id)
    );
    const chosen = match.length ? match[Math.floor(Math.random() * match.length)] : null;
    if (chosen && peer) {
      const lineV = chosen.a === visitor.id ? chosen.lineA : chosen.lineB;
      const lineP = chosen.a === visitor.id ? chosen.lineB : chosen.lineA;
      setEntityBubble(visitor, lineV, "is-chat");
      setLiveFeed(`💬 ${visitor.ch.name} 串门找 ${peer.ch.name}：${lineV}`);
      window.setTimeout(() => {
        if (CO.state.phase === "office" && peer.el && peer.el.isConnected) {
          setEntityBubble(peer, lineP, "is-chat");
          showEntityBubbleFor(peer, 3800);
        }
      }, 1400);
    } else if (peer) {
      setEntityBubble(visitor, `嗨 ${peer.ch.name}，进度稳吗？`, "is-chat");
      setLiveFeed(`💬 ${visitor.ch.name} 正在和 ${peer.ch.name} 交流工单进度`);
    }
  }

  // ==================== AUTONOMOUS COWORKER SIMULATION (ANTI-OVERLAP + CROSS-ROOM) ====================
  function updateEntities(dt) {
    const stations = getAvailableStations(activeVariant);
    const srUnlocked = isServerRoomUnlocked();

    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      if (e.state === "paused") continue;

      if (e.bubbleTimer > 0) {
        e.bubbleTimer -= dt;
        if (e.bubbleTimer <= 0 && e.state === "working" && e.room === "office") {
          setEntityBubble(e, pickWorkingBubble(e.id), "");
          e.bubbleTimer = 6 + Math.random() * 6;
        }
      }

      if (e.state === "working") {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          const inOrGoingSr = entities.filter((o) => o.room === "serverroom" || o.pendingRoom === "serverroom").length;
          if (srUnlocked && inOrGoingSr < 3 && Math.random() < 0.28) {
            e.pendingRoom = "serverroom";
            e.targetStation = null;
            e.stationSlotIdx = -1;
            e.tx = 93;
            e.ty = 58;
            e.state = "walking_out";
            setEntityBubble(e, "去独立机房巡检硬件设备🖥️", "");
            syncEntityVisual(e);
            continue;
          }

          if (stations.length > 0) {
            const seatedPeers = entities.filter((o) => o.id !== e.id && o.room === "office" && o.state === "working");
            const peerAlreadyVisited = (pid) =>
              entities.some((o) => o.id !== e.id && o.targetStation && o.targetStation.peerId === pid && o.state !== "working");
            const freePeers = seatedPeers.filter((p) => !peerAlreadyVisited(p.id));

            if (freePeers.length > 0 && Math.random() < 0.22) {
              const peer = freePeers[Math.floor(Math.random() * freePeers.length)];
              e.targetStation = {
                id: "peer",
                peerId: peer.id,
                x: Math.max(10, Math.min(90, peer.homeX + (peer.homeX > 50 ? -10 : 10))),
                y: Math.min(82, peer.homeY + 6),
                label: `${peer.ch.name}工位`,
                kind: "chat",
              };
              e.stationSlotIdx = peer.homeX > 50 ? 0 : 1;
              e.tx = e.targetStation.x;
              e.ty = e.targetStation.y;
              e.state = "walking_out";
              setEntityBubble(e, `去找${peer.ch.name}聊聊…`, "is-chat");
              syncEntityVisual(e);
            } else {
              const alloc = pickNonOverlappingStation(e, stations, "office");
              if (alloc) {
                e.targetStation = alloc.station;
                e.stationSlotIdx = alloc.slotIdx;
                e.tx = alloc.tx;
                e.ty = alloc.ty;
                e.state = "walking_out";
                setEntityBubble(e, `去${alloc.station.label}…`, alloc.station.kind === "drink" ? "is-drink" : "");
                syncEntityVisual(e);
              } else {
                e.stateTimer = 3.0;
              }
            }
          }
        }
      } else if (e.state === "walking_out" || e.state === "walking_home") {
        const dx = e.tx - e.x;
        const dy = e.ty - e.y;
        const dist = Math.hypot(dx, dy);
        const speedPct = 13.5;

        if (dx < -0.3) e.facingLeft = true;
        else if (dx > 0.3) e.facingLeft = false;

        if (dist <= speedPct * dt + 0.5) {
          e.x = e.tx;
          e.y = e.ty;
          if (e.state === "walking_out") {
            if (e.pendingRoom === "serverroom") {
              e.room = "serverroom";
              e.pendingRoom = null;
              e.x = 8;
              e.y = 60;
              const srStations = getServerRoomStations();
              const alloc = pickNonOverlappingStation(e, srStations, "serverroom");
              if (alloc) {
                e.targetStation = alloc.station;
                e.stationSlotIdx = alloc.slotIdx;
                e.tx = alloc.tx;
                e.ty = alloc.ty;
                setEntityBubble(e, `巡检${alloc.station.label}…`, "");
              } else {
                e.targetStation = { id: "cold_aisle", label: "冷通道走廊", kind: "sr_spot" };
                e.stationSlotIdx = 0;
                e.tx = 50;
                e.ty = 60;
                setEntityBubble(e, "巡检冷通道走廊…", "");
              }
              syncEntityVisual(e);
              renderRoomRails();
              continue;
            }

            e.state = "visiting";
            e.stateTimer = 4.6 + Math.random() * 3.8;
            if (e.targetStation && e.targetStation.id === "peer") {
              e.facingLeft = e.x > (entities.find((o) => o.id === e.targetStation.peerId)?.homeX || 50);
              triggerPairChat(e, e.targetStation.peerId);
            } else if (e.targetStation) {
              const partner = entities.find(
                (o) =>
                  o.id !== e.id &&
                  o.room === e.room &&
                  o.state === "visiting" &&
                  o.targetStation &&
                  o.targetStation.id === e.targetStation.id &&
                  performance.now() - (o.lastEncounterAt || 0) > 8000
              );
              if (partner) {
                triggerStationEncounter(e, partner, e.targetStation);
              } else {
                const msg = pickBubbleForStation(e.id, e.targetStation);
                setEntityBubble(e, msg, e.targetStation.kind === "drink" ? "is-drink" : "");
                if (e.room === "serverroom") {
                  setLiveFeed(`🖥️ ${e.ch.name} 在独立机房巡检${e.targetStation.label}：${msg}`);
                } else {
                  setLiveFeed(`🚶 ${e.ch.name} 正在${e.targetStation.label}：${msg}`);
                }
              }
            }
          } else {
            if (e.pendingRoom === "office") {
              e.room = "office";
              e.pendingRoom = null;
              e.x = 93;
              e.y = 58;
              e.tx = e.homeX;
              e.ty = e.homeY;
              setEntityBubble(e, "回主办公区继续值守~", "");
              syncEntityVisual(e);
              renderRoomRails();
              continue;
            }
            e.state = "working";
            e.targetStation = null;
            e.stationSlotIdx = -1;
            e.facingLeft = false;
            e.stateTimer = 6.0 + Math.random() * 7.5;
            setEntityBubble(e, pickWorkingBubble(e.id), "");
            e.bubbleTimer = 7 + Math.random() * 5;
          }
          syncEntityVisual(e);
        } else {
          let vx = (dx / dist) * speedPct;
          let vy = (dy / dist) * speedPct;
          for (let j = 0; j < entities.length; j++) {
            const o = entities[j];
            if (o.id === e.id || o.room !== e.room || o.state === "working") continue;
            const sepX = e.x - o.x;
            const sepY = e.y - o.y;
            const d2 = Math.hypot(sepX, sepY);
            if (d2 > 0.01 && d2 < 7.8) {
              const force = (7.8 - d2) * 1.4;
              vx += (sepX / d2) * force;
              vy += (sepY / d2) * force;
            }
          }
          e.x = Math.max(6, Math.min(94, e.x + vx * dt));
          e.y = Math.max(41, Math.min(86, e.y + vy * dt));
          syncEntityVisual(e);
        }
      } else if (e.state === "visiting") {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          if (e.room === "serverroom") {
            e.pendingRoom = "office";
            e.targetStation = null;
            e.stationSlotIdx = -1;
            e.tx = 8;
            e.ty = 60;
            e.state = "walking_home";
            setEntityBubble(e, "机房巡检完毕，回主办公区~", "");
          } else {
            e.tx = e.homeX;
            e.ty = e.homeY;
            e.state = "walking_home";
            setEntityBubble(e, "回工位继续干活~", "");
          }
          syncEntityVisual(e);
        }
      }
    }
  }

  // ==================== MASCOT CAT "哈基米" AI ENGINE (CROSS-ROOM) ====================
  function createHakimiEntity(charsLayer, bubblesLayer) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "office-hakimi is-walking";
    btn.id = "office-hakimi-btn";
    btn.setAttribute("aria-label", "点击与吉祥物猫哈基米互动");
    btn.innerHTML = `
      <span class="hakimi-sprite-wrap">
        <img id="hakimi-img" src="assets/office/hakimi_walk1.png" alt="哈基米" width="136" height="112">
        <span class="entity-shadow"></span>
      </span>
      <span class="hakimi-name-tag">🐾 哈基米</span>
    `;

    const bNode = document.createElement("div");
    bNode.className = "office-bubble-node is-hakimi is-visible";
    bNode.innerHTML = `<span class="entity-bubble is-cat">喵呜~ 哈基米巡逻机房中🐾</span>`;
    if (bubblesLayer) bubblesLayer.appendChild(bNode);

    hakimi = {
      el: btn,
      imgEl: btn.querySelector("#hakimi-img"),
      bubbleNode: bNode,
      bubbleEl: bNode.querySelector(".entity-bubble"),
      room: "office",
      pendingRoom: null,
      srVisits: 0,
      x: 42,
      y: 64,
      tx: 42,
      ty: 64,
      facingLeft: false,
      state: "idle",
      stateTimer: 1.6,
      walkAnimAccum: 0,
      walkFrame: 0,
      targetDeskOwner: null,
      targetGoal: "patrol",
    };

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      openHakimiMenu(btn);
    });

    charsLayer.appendChild(btn);
    syncHakimiVisual();
    pickNextHakimiGoal();
  }

  function pickNextHakimiGoal() {
    if (!hakimi || !activeVariant) return;
    const hData = (C.talk && C.talk.hakimi) || {};
    const srUnlocked = isServerRoomUnlocked();

    if (hakimi.room === "serverroom") {
      if (hakimi.srVisits >= 1) {
        hakimi.pendingRoom = "office";
        hakimi.tx = 8;
        hakimi.ty = 60;
        hakimi.targetGoal = "door_to_office";
        hakimi.targetDeskOwner = null;
        hakimi.state = "walking";
        hakimi.bubbleEl.textContent = "巡检机房完毕，回办公区找大家贴贴🐾";
        syncHakimiVisual();
        return;
      }
      hakimi.srVisits += 1;
      const bays = (C.office.serverRoom && C.office.serverRoom.hardwareBays) || {};
      const warmIds = ["server_r730", "ups", "rack", "nas"].filter((id) => (CO.state.ownedPermanent || []).includes(id) && bays[id]);
      if (warmIds.length > 0 && Math.random() < 0.65) {
        const pickBay = bays[warmIds[Math.floor(Math.random() * warmIds.length)]];
        hakimi.tx = pickBay.standX;
        hakimi.ty = Math.min(82, pickBay.standY + 4);
        hakimi.targetGoal = "nap";
        hakimi.bubbleEl.textContent = `喵呜~ 贴在${pickBay.shortName}暖风口呼呼打盹🐾`;
      } else {
        hakimi.tx = 22 + Math.random() * 56;
        hakimi.ty = 54 + Math.random() * 20;
        hakimi.targetGoal = "patrol";
        hakimi.bubbleEl.textContent = "喵呜~ 巡逻独立机房冷热通道🐾";
      }
      hakimi.targetDeskOwner = null;
      hakimi.state = "walking";
      syncHakimiVisual();
      return;
    }

    const r = Math.random();
    if (srUnlocked && r < 0.24) {
      hakimi.pendingRoom = "serverroom";
      hakimi.tx = 93;
      hakimi.ty = 58;
      hakimi.targetGoal = "door_to_sr";
      hakimi.targetDeskOwner = null;
      hakimi.state = "walking";
      hakimi.bubbleEl.textContent = "喵~ 去独立机房暖风口烤肚皮🐾";
      syncHakimiVisual();
      return;
    }

    if (r < 0.62) {
      const visibleSlots = C.office.deskSlots.slice(0, activeVariant.maxSlots);
      const occupied = visibleSlots.filter((sl) => {
        if (sl.owner === "player") return true;
        const ch = C.characters[sl.owner];
        return ch && ch.joinChapter >= 0 && CO.state.chapterIdx >= ch.joinChapter;
      });
      if (occupied.length > 0) {
        const pick = occupied[Math.floor(Math.random() * occupied.length)];
        const sideOffset = pick.leftPct > 50 ? -4 : pick.wPct + 3;
        hakimi.tx = Math.max(8, Math.min(92, pick.leftPct + sideOffset));
        hakimi.ty = Math.min(84, pick.topPct + 9);
        hakimi.targetGoal = "desk";
        hakimi.targetDeskOwner = pick.owner;
        hakimi.state = "walking";
        const walkPool = hData.walkLines || ["喵呜~ 找小伙伴贴贴🐾"];
        hakimi.bubbleEl.textContent = walkPool[Math.floor(Math.random() * walkPool.length)];
        syncHakimiVisual();
        return;
      }
    }

    if (r < 0.85) {
      const napSpots = [
        { x: 48, y: 47 },
        { x: 16, y: 64 },
        { x: 82, y: 64 },
        { x: 64, y: 84 },
      ];
      const sp = napSpots[Math.floor(Math.random() * napSpots.length)];
      hakimi.tx = sp.x;
      hakimi.ty = sp.y;
      hakimi.targetGoal = "nap";
      hakimi.targetDeskOwner = null;
      hakimi.state = "walking";
      hakimi.bubbleEl.textContent = "哈欠~ 找个暖和角落打个盹🐾";
      syncHakimiVisual();
      return;
    }

    hakimi.tx = 14 + Math.random() * 72;
    hakimi.ty = 47 + Math.random() * 35;
    hakimi.targetGoal = "patrol";
    hakimi.targetDeskOwner = null;
    hakimi.state = "walking";
    const walkPool = hData.walkLines || ["喵呜~ 哈基米巡逻机房中🐾"];
    hakimi.bubbleEl.textContent = walkPool[Math.floor(Math.random() * walkPool.length)];
    syncHakimiVisual();
  }

  function updateHakimi(dt) {
    if (!hakimi || hakimi.state === "paused") return;
    const hData = (C.talk && C.talk.hakimi) || {};

    if (hakimi.state === "walking") {
      const dx = hakimi.tx - hakimi.x;
      const dy = hakimi.ty - hakimi.y;
      const dist = Math.hypot(dx, dy);
      const speed = 10.5;

      if (dx < -0.25) hakimi.facingLeft = true;
      else if (dx > 0.25) hakimi.facingLeft = false;

      hakimi.walkAnimAccum += dt;
      if (hakimi.walkAnimAccum >= 0.22) {
        hakimi.walkAnimAccum = 0;
        hakimi.walkFrame = 1 - hakimi.walkFrame;
        hakimi.imgEl.src = hakimi.walkFrame === 0
          ? "assets/office/hakimi_walk1.png"
          : "assets/office/hakimi_walk2.png";
      }

      if (dist <= speed * dt + 0.5) {
        hakimi.x = hakimi.tx;
        hakimi.y = hakimi.ty;

        if (hakimi.pendingRoom === "serverroom") {
          hakimi.room = "serverroom";
          hakimi.pendingRoom = null;
          hakimi.srVisits = 0;
          hakimi.x = 8;
          hakimi.y = 60;
          syncHakimiVisual();
          renderRoomRails();
          pickNextHakimiGoal();
          return;
        }
        if (hakimi.pendingRoom === "office") {
          hakimi.room = "office";
          hakimi.pendingRoom = null;
          hakimi.srVisits = 0;
          hakimi.x = 93;
          hakimi.y = 58;
          syncHakimiVisual();
          renderRoomRails();
          pickNextHakimiGoal();
          return;
        }

        if (hakimi.targetGoal === "nap") {
          hakimi.state = "napping";
          hakimi.stateTimer = 6.0 + Math.random() * 4.5;
          hakimi.imgEl.src = "assets/office/hakimi_nap.png";
          const naps = hData.napLines || ["呼噜呼噜… zZz"];
          const napMsg = naps[Math.floor(Math.random() * naps.length)];
          hakimi.bubbleEl.textContent = napMsg;
          setLiveFeed(`😴 吉祥物哈基米蜷在${hakimi.room === "serverroom" ? "独立机房" : "地板"}上打起了呼噜：${napMsg}`);
        } else if (hakimi.targetGoal === "desk") {
          hakimi.state = "visiting_desk";
          hakimi.stateTimer = 5.5 + Math.random() * 3.5;
          hakimi.imgEl.src = "assets/office/hakimi_walk1.png";
          const dv = (hData.deskVisit && hData.deskVisit[hakimi.targetDeskOwner]) || {
            cat: "喵呜~ 哈基米来工位陪你啦✨",
            human: "哈基米真乖~",
          };
          hakimi.bubbleEl.textContent = dv.cat;
          const ownerEnt = entities.find((e) => e.id === hakimi.targetDeskOwner);
          if (ownerEnt && ownerEnt.room === "office") {
            setLiveFeed(`🐾 哈基米溜达到 ${ownerEnt.ch.name} 工位旁蹲着陪班！`);
            window.setTimeout(() => {
              if (CO.state.phase === "office" && ownerEnt.el && ownerEnt.el.isConnected && ownerEnt.room === "office" && ownerEnt.state === "working") {
                setEntityBubble(ownerEnt, dv.human, "is-cat");
                showEntityBubbleFor(ownerEnt, 3800);
              }
            }, 1300);
          } else {
            setLiveFeed("🐾 哈基米跳到了你的工位旁喵喵叫！");
          }
        } else {
          hakimi.state = "idle";
          hakimi.stateTimer = 2.0 + Math.random() * 2.0;
          hakimi.imgEl.src = "assets/office/hakimi_walk1.png";
        }
        syncHakimiVisual();
      } else {
        hakimi.x = Math.max(6, Math.min(94, hakimi.x + (dx / dist) * speed * dt));
        hakimi.y = Math.max(43, Math.min(86, hakimi.y + (dy / dist) * speed * dt));
        syncHakimiVisual();
      }
    } else {
      hakimi.stateTimer -= dt;
      if (hakimi.stateTimer <= 0) {
        pickNextHakimiGoal();
      }
    }
  }

  function syncHakimiVisual() {
    if (!hakimi || !hakimi.el) return;
    hakimi.el.hidden = hakimi.room !== activeRoom;
    hakimi.el.style.left = `${hakimi.x.toFixed(2)}%`;
    hakimi.el.style.top = `${hakimi.y.toFixed(2)}%`;
    hakimi.el.style.zIndex = String(9 + Math.round(hakimi.y / 25));
    hakimi.el.classList.toggle("is-walking", hakimi.state === "walking");
    hakimi.el.classList.toggle("is-napping", hakimi.state === "napping");
    hakimi.el.classList.toggle("facing-left", !!hakimi.facingLeft);
    if (hakimi.bubbleNode) {
      hakimi.bubbleNode.hidden = hakimi.room !== activeRoom;
      hakimi.bubbleNode.style.left = `${hakimi.x.toFixed(2)}%`;
      hakimi.bubbleNode.style.top = `${Math.max(5, hakimi.y - 14.5).toFixed(2)}%`;
      hakimi.bubbleNode.classList.toggle("bubble-left-edge", hakimi.x < 24);
      hakimi.bubbleNode.classList.toggle("bubble-right-edge", hakimi.x > 76);
    }
  }

  function openHakimiMenu(anchorEl) {
    closePopover();
    CO.SFX.meow();
    if (hakimi && hakimi.state !== "paused") {
      hakimi.prevState = hakimi.state;
      hakimi.state = "paused";
      activePausedCharId = "__hakimi__";
    }

    const hData = (C.talk && C.talk.hakimi) || {};
    const pop = $("office-action-popover");
    const statusMap = {
      napping: "😴 正在打呼噜充电中",
      visiting_desk: "💻 正在工位旁蹲守监工",
      walking: "🐾 正在巡逻过道",
      idle: "✨ 歪头看着你摇尾巴",
    };
    const roomLabel = hakimi && hakimi.room === "serverroom" ? "【独立机房】" : "【主办公区】";
    const stText = `${roomLabel} ${statusMap[hakimi ? hakimi.prevState : "idle"] || "✨ 吉祥物值班中"}`;

    pop.innerHTML = `
      <div class="office-pop-head">
        <strong>🐾 哈基米 (Gemini 吉祥物)</strong>
        <button type="button" class="term-pop-close" id="off-pop-close">✕</button>
      </div>
      <button type="button" class="office-pop-hero" id="hakimi-act-portrait" title="点击打开哈基米萌宠档案">
        <img src="assets/office/hakimi_walk1.png" alt="哈基米">
        <span>🖼️ 查看萌宠立绘 &amp; 运势档案</span>
      </button>
      <div class="office-pop-status">${stText}</div>
      <div class="office-pop-btns">
        <button type="button" class="pixel-btn btn-amber btn-xs" id="hakimi-act-pet">🫳 揉揉哈基米顺毛${hakimiPettedToday ? "" : " (+1 HP)"}</button>
        <button type="button" class="pixel-btn btn-emerald btn-xs" id="hakimi-act-treat">🐟 喂一条小鱼干${hakimiTreatedToday ? "" : " (+10 XP)"}</button>
        <button type="button" class="pixel-btn btn-cyan btn-xs" id="hakimi-act-fortune">✨ 哈基米今日运维求签</button>
      </div>
    `;

    positionPopoverSafely(pop, anchorEl);

    pop.querySelector("#off-pop-close").addEventListener("click", closePopover);
    pop.querySelector("#hakimi-act-portrait").addEventListener("click", () => {
      closePopover();
      if (CO.portrait) CO.portrait.open("hakimi");
    });

    pop.querySelector("#hakimi-act-pet").addEventListener("click", () => {
      closePopover();
      CO.SFX.meow();
      CO.ach.unlock("hakimi_pet");
      const pets = hData.petLines || ["哈基米发出响亮呼噜声~"];
      const msg = pets[Math.floor(Math.random() * pets.length)];
      let extra = "";
      const maxHp = CO.econ.maxHp();
      if (!hakimiPettedToday) {
        hakimiPettedToday = true;
        if (CO.state.hp < maxHp) {
          CO.state.hp = Math.min(maxHp, CO.state.hp + 1);
          CO.stage.renderHUD();
          extra = "（今日首摸治愈：HP +1！）";
        }
      }
      CO.stage.dom.dialogueText.innerHTML = `🐾 <strong>哈基米</strong>：${CO.escapeHtml(msg)} ${extra}`;
      if (hakimi) hakimi.bubbleEl.textContent = "呼噜呼噜~ 好舒服喵✨";
      CO.saveGame();
    });

    pop.querySelector("#hakimi-act-treat").addEventListener("click", () => {
      closePopover();
      CO.SFX.gift();
      CO.ach.unlock("hakimi_pet");
      const treats = hData.treatLines || ["咔嚓咔嚓吃完小鱼干！"];
      const msg = treats[Math.floor(Math.random() * treats.length)];
      if (!hakimiTreatedToday) {
        hakimiTreatedToday = true;
        CO.econ.addXp(10);
        CO.stage.renderHUD();
      }
      CO.stage.dom.dialogueText.innerHTML = `🐟 <strong>投喂哈基米</strong>：${CO.escapeHtml(msg)}`;
      if (hakimi) hakimi.bubbleEl.textContent = "小鱼干真香！喵呜🐟✨";
      CO.saveGame();
    });

    pop.querySelector("#hakimi-act-fortune").addEventListener("click", () => {
      closePopover();
      CO.SFX.coin();
      const forts = hData.fortunes || [{ luck: "🌟 大吉", msg: "今日绿灯全开！", tip: "" }];
      const f = forts[Math.floor(Math.random() * forts.length)];
      CO.stage.dom.dialogueText.innerHTML = `✨ <strong>哈基米求签【${CO.escapeHtml(f.luck)}】</strong>：${CO.escapeHtml(f.msg)} ${CO.formatInlineMarkdown(f.tip || "")}`;
      if (hakimi) hakimi.bubbleEl.textContent = `${f.luck} 喵✨`;
    });
  }

  function showEntityBubbleFor(e, durationMs = 4200) {
    if (!e) return;
    e.forceBubble = true;
    if (e.bubbleHideTimer) window.clearTimeout(e.bubbleHideTimer);
    syncEntityVisual(e);
    e.bubbleHideTimer = window.setTimeout(() => {
      e.forceBubble = false;
      syncEntityVisual(e);
    }, durationMs);
  }

  function setEntityBubble(e, text, extraClass = "") {
    if (!e.bubbleEl) return;
    e.bubbleEl.textContent = String(text || "").replace(/`/g, "");
    e.bubbleEl.className = `entity-bubble${extraClass ? " " + extraClass : ""}`;
  }

  function syncEntityVisual(e) {
    if (!e.el) return;
    e.el.hidden = e.room !== activeRoom;
    e.el.style.left = `${e.x.toFixed(2)}%`;
    e.el.style.top = `${e.y.toFixed(2)}%`;
    e.el.style.zIndex = e.state === "working" ? "4" : String(8 + Math.round(e.y / 25));
    e.el.classList.toggle("is-walking", e.state === "walking_out" || e.state === "walking_home");
    e.el.classList.toggle("is-working", e.state === "working");
    e.el.classList.toggle("is-visiting", e.state === "visiting");
    e.el.classList.toggle("facing-left", !!e.facingLeft);
    if (e.bubbleNode) {
      const visible =
        e.state === "walking_out" ||
        e.state === "walking_home" ||
        e.state === "visiting" ||
        !!e.forceBubble ||
        !!e.hovered;
      e.bubbleNode.hidden = e.room !== activeRoom;
      e.bubbleNode.style.left = `${e.x.toFixed(2)}%`;
      e.bubbleNode.style.top = `${Math.max(5, e.y - 19.5).toFixed(2)}%`;
      e.bubbleNode.style.zIndex = e.hovered || e.forceBubble ? "24" : "22";
      e.bubbleNode.classList.toggle("is-visible", visible);
      e.bubbleNode.classList.toggle("slot-left", e.state === "visiting" && e.stationSlotIdx === 0);
      e.bubbleNode.classList.toggle("slot-right", e.state === "visiting" && e.stationSlotIdx === 1);
      e.bubbleNode.classList.toggle("bubble-left-edge", e.x < 24);
      e.bubbleNode.classList.toggle("bubble-right-edge", e.x > 76);
    }
  }

  function startSimulationLoop() {
    stopLoop();
    lastTs = performance.now();
    const fxCanvas = $("office-fx-canvas");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function loop(now) {
      if (CO.state.phase !== "office") {
        rafId = null;
        return;
      }
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      fxFrame++;

      if (!reduce) {
        updateEntities(dt);
        updateHakimi(dt);
      }
      if (fxFrame % 3 === 1) {
        drawOfficeFx(fxCanvas, activeVariant, fxFrame);
      }
      rafId = window.requestAnimationFrame(loop);
    }

    drawOfficeFx(fxCanvas, activeVariant, 0);
    rafId = window.requestAnimationFrame(loop);
  }

  // ==================== SIDE-MARGIN PORTAL RAILS & ROOM SWITCHING ====================
  function buildRosterPills(staffList, includePlayer, includeHakimi) {
    const pills = [];
    if (includePlayer) {
      pills.push(`<span class="rail-roster-pill" style="--pill-col:#fbbf24">🧑‍💻 你</span>`);
    }
    staffList.forEach((e) => {
      pills.push(`<span class="rail-roster-pill" style="--pill-col:${e.ch.accent}">${CO.escapeHtml(e.ch.name)}</span>`);
    });
    if (includeHakimi) {
      pills.push(`<span class="rail-roster-pill" style="--pill-col:#f59e0b">🐾 哈基米</span>`);
    }
    return pills.length > 0 ? pills.join("") : `<span class="rail-roster-pill" style="--pill-col:#475569">暂无人员</span>`;
  }

  function renderRoomRails() {
    const leftRail = $("room-rail-left");
    const rightRail = $("room-rail-right");
    const switchBtn = $("btn-office-switch-room");
    if (!activeVariant) return;

    const unlocked = isServerRoomUnlocked();
    const ownedHw = getOwnedHardwareIds();
    const lvInfo = CO.econ.getCompanyLevelInfo();
    const officeStaff = entities.filter((e) => e.room === "office");
    const srStaff = entities.filter((e) => e.room === "serverroom");
    const hakimiInSr = !!(hakimi && hakimi.room === "serverroom");
    const slot = CO.time ? CO.time.getSlot() : { id: "evening" };
    const lightsOn = isNightLightsOn(slot.id);

    if (switchBtn) {
      if (activeRoom === "office") {
        const srCount = srStaff.length + (hakimiInSr ? 1 : 0);
        switchBtn.textContent = unlocked ? `🖥️ 独立机房${srCount > 0 ? ` (${srCount})` : ""} ▶` : "🔒 独立机房";
        switchBtn.title = unlocked ? "切换到独立机房查看已购硬件与巡检同事" : "公司升至 Lv.3 或主线推进到第 8 章解锁独立机房";
      } else {
        switchBtn.textContent = `◀ 🏢 主办公区 (${officeStaff.length + 1})`;
        switchBtn.title = "返回主办公区";
      }
    }

    if (!leftRail || !rightRail) return;

    if (activeRoom === "office") {
      const pendingMistakes = Object.values(CO.state.wrongHistory || {}).filter((v) => v && !v.mastered).length;
      leftRail.innerHTML = `
        <div class="room-status-card">
          <strong>🏢 当前：主办公区</strong>
          <div class="room-status-line">${CO.escapeHtml(activeVariant.label)} · Lv.${lvInfo.cur.level}</div>
          <div class="room-status-line">${lightsOn ? "💡 室内照明：夜晚自动已开灯" : "☀️ 自然采光：窗外日照充足"}</div>
          <div class="room-status-line">当前在区人员：</div>
          <div class="room-portal-roster">${buildRosterPills(officeStaff, true, !hakimiInSr)}</div>
          <div style="display:flex;flex-direction:column;gap:4px;margin-top:4px">
            <button type="button" class="pixel-btn btn-xs ${pendingMistakes > 0 ? "btn-rose" : "btn-slate"}" id="rail-btn-mistakes">📕 错题待攻克 (${pendingMistakes})</button>
            <button type="button" class="pixel-btn btn-xs btn-amber" id="rail-btn-drill">⚡ 演练突发事故</button>
          </div>
        </div>
      `;
      const mBtn = leftRail.querySelector("#rail-btn-mistakes");
      if (mBtn) {
        mBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          stopLoop();
          if (!CO.stage.startMistakeDrill()) CO.dialogs.openCodex("mistakes");
        });
      }
      const dBtn = leftRail.querySelector("#rail-btn-drill");
      if (dBtn) {
        dBtn.addEventListener("mouseenter", () => {
          if (!isPlayer && joined && ch) {
            const ent = entities.find((x) => x.id === ch.id);
            if (ent) { ent.hovered = true; syncEntityVisual(ent); }
          }
        });
        dBtn.addEventListener("mouseleave", () => {
          if (!isPlayer && joined && ch) {
            const ent = entities.find((x) => x.id === ch.id);
            if (ent) { ent.hovered = false; syncEntityVisual(ent); }
          }
        });
        dBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          stopLoop();
          if (CO.incidents && CO.incidents.triggerRandomDrill) CO.incidents.triggerRandomDrill();
        });
      }

      rightRail.innerHTML = `
        <button type="button" class="room-portal-card${unlocked ? "" : " is-locked"}" id="rail-btn-to-sr">
          <span class="room-portal-arrow">${unlocked ? "🖥️ 右侧区域 · 点击进入 ▶" : "🔒 右侧区域 · 即将扩建"}</span>
          <span class="room-portal-title">独立机房（冷热通道）</span>
          <span class="room-portal-sub">${
            unlocked
              ? `已上架 ${ownedHw.length} / 10 台商店硬件设备<br>同事与哈基米也会不定时来巡检`
              : `会社达 <strong>Lv.3 小型创业公司</strong> (2,200 XP) 或主线至 <strong>第 8 章</strong> 自动扩建解锁！`
          }</span>
          ${
            unlocked
              ? `<div class="room-portal-roster">${buildRosterPills(srStaff, false, hakimiInSr)}</div>`
              : `<div class="room-portal-roster"><span class="rail-roster-pill" style="--pill-col:#647bb8">已购硬件 ${ownedHw.length} 台待上架</span></div>`
          }
        </button>
      `;

      const toSrBtn = rightRail.querySelector("#rail-btn-to-sr");
      if (toSrBtn) {
        toSrBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          switchRoom("serverroom");
        });
      }
    } else {
      const hasAc = (CO.state.ownedPermanent || []).includes("ac");
      leftRail.innerHTML = `
        <button type="button" class="room-portal-card" id="rail-btn-to-office">
          <span class="room-portal-arrow">◀ 左侧区域 · 点击返回</span>
          <span class="room-portal-title">🏢 返回主办公区</span>
          <span class="room-portal-sub">${CO.escapeHtml(activeVariant.label)} · 回到工位接工单、撸猫喝咖啡</span>
          <div class="room-portal-roster">${buildRosterPills(officeStaff, true, !hakimiInSr)}</div>
        </button>
      `;

      rightRail.innerHTML = `
        <div class="room-status-card">
          <strong>🖥️ 当前：独立机房</strong>
          <div class="room-status-line">硬件上架进度：<strong>${ownedHw.length} / 10</strong> 台</div>
          <div class="room-status-line">${hasAc ? "❄️ 冷通道温度：21.5°C（精密空调运行中）" : "🌡️ 冷通道温度：26.8°C（可在商店采购精密空调）"}</div>
          <div class="room-status-line">${lightsOn ? "💡 机房顶灯：夜间常亮巡检模式" : "🔆 冷通道应急灯：正常"}</div>
          <div class="room-status-line">正在机房巡检：</div>
          <div class="room-portal-roster">${buildRosterPills(srStaff, false, hakimiInSr)}</div>
          <button type="button" class="pixel-btn btn-xs btn-amber" id="rail-btn-hw-shop" style="margin-top:4px">🛒 采购更多硬件</button>
        </div>
      `;

      const toOfficeBtn = leftRail.querySelector("#rail-btn-to-office");
      if (toOfficeBtn) {
        toOfficeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          switchRoom("office");
        });
      }
      const shopBtn = rightRail.querySelector("#rail-btn-hw-shop");
      if (shopBtn) {
        shopBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          CO.dialogs.openShop("hardware");
        });
      }
    }
  }

  function renderRoomScene() {
    const dom = CO.stage.dom;
    const furnLayer = $("office-furn-layer");
    const overlayLayer = $("office-overlay-layer");
    const playerSitter = $("office-player-sitter");
    const bgImg = $("office-bg-img");
    const desksImg = $("office-desks-img");

    if (!activeVariant || !furnLayer || !overlayLayer) return;

    closePopover();
    furnLayer.innerHTML = "";
    overlayLayer.innerHTML = "";
    if (playerSitter) playerSitter.hidden = activeRoom !== "office";

    if (activeRoom === "office") {
      bgImg.src = activeVariant.bg;
      desksImg.hidden = false;
      desksImg.src = activeVariant.desks;
      dom.speakerRole.textContent = activeVariant.label;
      dom.stepBadge.textContent = `DAY ${CO.state.day} · 动态工作室`;

      // 1. Always-present clickable Water Cooler
      if (activeVariant.waterSpot) {
        const ws = activeVariant.waterSpot;
        const wb = document.createElement("button");
        wb.type = "button";
        wb.className = "office-furn-item clickable";
        wb.style.left = `${ws.leftPct}%`;
        wb.style.top = `${ws.topPct}%`;
        wb.style.width = `${ws.widthPct}%`;
        wb.title = "茶水饮水机（点击倒杯温水放松一下）";
        wb.innerHTML = `<img src="assets/office/furn_water_cooler.png" alt="茶水饮水机" style="width:100%">`;
        wb.addEventListener("click", (e) => {
          e.stopPropagation();
          drinkOfficeWater("饮水机");
        });
        furnLayer.appendChild(wb);
      }

      // 2. Desk hotspots & nameplates
      const visibleSlots = C.office.deskSlots.slice(0, activeVariant.maxSlots);
      visibleSlots.forEach((slot) => {
        const isPlayer = slot.owner === "player";
        const ch = !isPlayer ? C.characters[slot.owner] : null;
        const joined = isPlayer || (ch && ch.joinChapter >= 0 && CO.state.chapterIdx >= ch.joinChapter);

        const dBtn = document.createElement("button");
        dBtn.type = "button";
        dBtn.className = `desk-hotspot${isPlayer ? " is-player-desk" : ""}`;
        dBtn.style.left = `${slot.leftPct}%`;
        dBtn.style.top = `${slot.topPct + 1}%`;
        dBtn.style.width = `${slot.wPct}%`;
        dBtn.style.height = "11.5%";
        dBtn.dataset.slot = String(slot.slot);
        dBtn.setAttribute("aria-label", joined ? (isPlayer ? "你的工位" : `${ch.name}的工位`) : "待招聘空工位");

        const plate = document.createElement("span");
        plate.className = `desk-nameplate${joined ? "" : " empty"}`;
        if (isPlayer) {
          plate.style.setProperty("--plate-accent", "#fbbf24");
          plate.textContent = "💻 你的工位";
        } else if (joined && ch) {
          plate.style.setProperty("--plate-accent", ch.accent);
          plate.textContent = ch.name;
        } else {
          plate.textContent = `招聘中 (Ch.${ch ? ch.joinChapter : "?"})`;
        }
        dBtn.appendChild(plate);

        dBtn.addEventListener("mouseenter", () => {
          if (!isPlayer && joined && ch) {
            const ent = entities.find((x) => x.id === ch.id);
            if (ent) { ent.hovered = true; syncEntityVisual(ent); }
          }
        });
        dBtn.addEventListener("mouseleave", () => {
          if (!isPlayer && joined && ch) {
            const ent = entities.find((x) => x.id === ch.id);
            if (ent) { ent.hovered = false; syncEntityVisual(ent); }
          }
        });
        dBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isPlayer) {
            startOrResumeToday();
          } else if (joined && ch) {
            const ent = entities.find((x) => x.id === ch.id);
            openCoworkerMenu(ch, ent ? ent.el : dBtn, ent);
          } else {
            CO.SFX.click();
            dom.dialogueText.textContent = `这个工位还在虚位以待，推进主线到第 ${ch ? ch.joinChapter : "?"} 章就会迎来新伙伴「${ch ? ch.name : ""}」入职！`;
          }
        });

        overlayLayer.appendChild(dBtn);
      });

      // 3. Owned furniture sprites (using variant-specific zero-overlap coordinates!)
      for (const id of CO.state.ownedPermanent) {
        const spot = getFurniturePlacement(activeVariant, id);
        if (!spot) continue;
        const isClickable = spot.clickable || id === "coffee_machine";
        if (isClickable) {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "office-furn-item clickable";
          b.dataset.furn = id;
          b.style.left = `${spot.leftPct}%`;
          b.style.top = `${spot.topPct}%`;
          b.style.width = `${spot.widthPct}%`;
          b.title = id === "coffee_machine" ? "意式咖啡机（点击自己打一杯咖啡）" : spot.name;
          b.innerHTML = `<img src="${spot.sprite}" alt="${CO.escapeHtml(spot.name)}" style="width:100%">`;
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            if (id === "cat") petOfficeCat();
            else if (id === "arcade") CO.dialogs.openArcade();
            else if (id === "coffee_machine") drinkOfficeWater("意式咖啡机");
          });
          furnLayer.appendChild(b);
        } else {
          const img = document.createElement("img");
          img.className = "office-furn-item";
          img.dataset.furn = id;
          img.src = spot.sprite;
          img.alt = spot.name;
          img.style.left = `${spot.leftPct}%`;
          img.style.top = `${spot.topPct}%`;
          img.style.width = `${spot.widthPct}%`;
          furnLayer.appendChild(img);
        }
      }
    } else {
      // Independent Server Room: render owned hardware sprites + empty purchasable bays!
      const sr = C.office.serverRoom;
      const owned = CO.state.ownedPermanent || [];
      const ownedHw = getOwnedHardwareIds();

      bgImg.src = sr.bg;
      desksImg.hidden = true;
      dom.speakerRole.textContent = sr.label;
      dom.stepBadge.textContent = `DAY ${CO.state.day} · 独立机房 (${ownedHw.length}/10 台)`;

      Object.entries(sr.hardwareBays || {}).forEach(([hwId, bay]) => {
        const item = C.items.find((it) => it.id === hwId);
        if (owned.includes(hwId)) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "hw-bay-installed";
          btn.dataset.hw = hwId;
          btn.style.left = `${bay.leftPct}%`;
          btn.style.top = `${bay.topPct}%`;
          btn.style.width = `${bay.widthPct}%`;
          btn.title = `${item ? item.name : bay.label}（点击查看设备状态）`;
          btn.innerHTML = `
            <img src="${bay.sprite}" alt="${CO.escapeHtml(bay.label)}">
            <span class="hw-bay-tag">🟢 ${CO.escapeHtml(bay.shortName)}</span>
          `;
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            CO.SFX.click();
            if (item) {
              dom.dialogueText.innerHTML = `🖥️ <strong>${CO.escapeHtml(item.name)}</strong>（🟢 机房运行中 · ${CO.escapeHtml(item.effectText)}）：${CO.escapeHtml(item.desc)}`;
            } else {
              dom.dialogueText.textContent = `🖥️ ${bay.label} 运行正常，指示灯全绿！`;
            }
          });
          furnLayer.appendChild(btn);
        } else {
          const pad = document.createElement("button");
          pad.type = "button";
          pad.className = "hw-bay-empty";
          pad.dataset.hw = hwId;
          pad.style.left = `${bay.leftPct}%`;
          pad.style.top = `${bay.topPct + 6}%`;
          pad.style.width = `${bay.widthPct}%`;
          pad.title = `空置机位：点击前往商店采购「${item ? item.name : bay.label}」`;
          pad.textContent = `+ ${bay.shortName}`;
          pad.addEventListener("click", (e) => {
            e.stopPropagation();
            CO.SFX.click();
            CO.dialogs.openShop("hardware");
          });
          overlayLayer.appendChild(pad);
        }
      });
    }

    entities.forEach((e) => syncEntityVisual(e));
    syncHakimiVisual();
    renderRoomRails();
    drawOfficeFx($("office-fx-canvas"), activeVariant, fxFrame);
  }

  function switchRoom(targetRoom) {
    if (targetRoom !== "office" && targetRoom !== "serverroom") return false;
    if (targetRoom === "serverroom" && !isServerRoomUnlocked()) {
      CO.SFX.error();
      const msg = "🔒 独立机房尚未扩建完成！将公司升至「Lv.3 小型创业公司」(2,200 XP) 或主线推进到第 8 章后解锁，你在商店购买的所有硬件都会实机上架到这里！";
      CO.stage.dom.dialogueText.textContent = msg;
      setLiveFeed(msg);
      return false;
    }
    CO.SFX.click();
    activeRoom = targetRoom;
    renderRoomScene();
    if (targetRoom === "serverroom") {
      const ownedHw = getOwnedHardwareIds();
      CO.stage.dom.dialogueText.textContent = `🖥️ 你走进了公司独立机房！已采购的 ${ownedHw.length} 件机房硬件全部实机上架在这里，点击设备可查看运行参数，空白机位可直接跳转到商店采购。`;
      setLiveFeed(`🖥️ 已进入独立机房 · 当前 ${ownedHw.length}/10 台硬件设备在线运行中`);
    } else {
      CO.stage.dom.dialogueText.textContent = `🏢 返回主办公区（${activeVariant ? activeVariant.label : ""}）~`;
      setLiveFeed("🏢 已返回主办公区 · 同事与哈基米正在办公区和独立机房之间自由走动");
    }
    return true;
  }

  function toggleRoom() {
    return switchRoom(activeRoom === "office" ? "serverroom" : "office");
  }

  // ==================== RENDER DYNAMIC OFFICE ====================
  function renderOffice() {
    const dom = CO.stage.dom;
    const lvInfo = CO.econ.getCompanyLevelInfo();
    const variantKey = CO.econ.getOfficeVariant();
    const variant = C.office.variants[variantKey];
    activeVariant = variant;

    if (!isServerRoomUnlocked()) {
      activeRoom = "office";
    }

    dom.officeViewport.hidden = false;
    dom.offlineBanner.hidden = true;
    dom.scenarioLine.hidden = true;
    dom.teachCard.hidden = true;
    dom.hintBanner.hidden = true;
    dom.explainBanner.hidden = true;
    dom.choicesGrid.hidden = true;
    dom.btnOpenTeachMini.hidden = true;
    dom.btnUseHint.hidden = true;
    dom.btnIntermissionShop.hidden = true;
    dom.btnNext.hidden = true;

    dom.btnOpenArcade.hidden = false;
    const canResume = !!CO.ephemeral.lastOfficeReturnPhase && CO.ephemeral.lastOfficeReturnPhase !== "intro";
    dom.btnOfficeStartDay.hidden = canResume;
    dom.btnOfficeResume.hidden = !canResume;

    dom.speakerBadge.style.setProperty("--speaker-accent", "#38bdf8");
    dom.speakerName.textContent = `Lv.${lvInfo.cur.level} ${lvInfo.cur.name}`;
    dom.speakerRole.textContent = activeRoom === "serverroom" ? C.office.serverRoom.label : variant.label;
    dom.speakerBond.hidden = true;

    if (CO.time) CO.time.applyAtmosphere();

    dom.dialogueText.textContent = `DAY ${CO.state.day} · 同事们会在窗边、饮水机、咖啡机偶遇闲聊，吉祥物小猫「哈基米🐾」也会满屋巡逻打盹、蹲守工位！解锁独立机房后，点击右侧指示牌就能去看你的硬件设备！`;

    closePopover();

    const charsLayer = $("office-chars-layer");
    const bubblesLayer = $("office-bubbles-layer");
    charsLayer.innerHTML = "";
    if (bubblesLayer) bubblesLayer.innerHTML = "";
    entities = [];
    hakimi = null;

    const visibleSlots = C.office.deskSlots.slice(0, variant.maxSlots);
    visibleSlots.forEach((slot, idx) => {
      const isPlayer = slot.owner === "player";
      const ch = !isPlayer ? C.characters[slot.owner] : null;
      const joined = isPlayer || (ch && ch.joinChapter >= 0 && CO.state.chapterIdx >= ch.joinChapter);

      if (isPlayer) {
        const div = document.createElement("div");
        div.id = "office-player-sitter";
        div.className = "office-sitter is-player";
        div.style.left = `${slot.leftPct + slot.wPct / 2}%`;
        div.style.top = `${slot.topPct + 1}%`;
        div.textContent = "🧑‍💻";
        charsLayer.appendChild(div);
      } else if (joined && ch) {
        const homeX = slot.leftPct + slot.wPct / 2;
        const homeY = slot.topPct + 1;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "office-entity is-working";
        btn.dataset.char = ch.id;
        btn.style.setProperty("--ent-accent", ch.accent);
        btn.setAttribute("aria-label", `点击与${ch.name}互动`);
        btn.innerHTML = `
          <span class="entity-sprite-wrap">
            <img src="${ch.sprites.normal}" alt="${CO.escapeHtml(ch.name)}" width="384" height="456">
            <span class="entity-shadow"></span>
          </span>
          <span class="entity-name-tag">${CO.escapeHtml(ch.name)}</span>
        `;

        const bNode = document.createElement("div");
        bNode.className = "office-bubble-node";
        bNode.innerHTML = `<span class="entity-bubble"></span>`;
        if (bubblesLayer) bubblesLayer.appendChild(bNode);

        const ent = {
          id: ch.id,
          ch,
          el: btn,
          bubbleNode: bNode,
          bubbleEl: bNode.querySelector(".entity-bubble"),
          hovered: false,
          forceBubble: idx === 1,
          bubbleHideTimer: null,
          room: "office",
          pendingRoom: null,
          homeX,
          homeY,
          x: homeX,
          y: homeY,
          tx: homeX,
          ty: homeY,
          facingLeft: false,
          state: "working",
          stateTimer: 1.8 + idx * 1.9 + Math.random() * 2.2,
          bubbleTimer: 5 + Math.random() * 5,
          targetStation: null,
          stationSlotIdx: -1,
          lastEncounterAt: 0,
        };

        setEntityBubble(ent, pickWorkingBubble(ch.id), "");
        syncEntityVisual(ent);

        btn.addEventListener("mouseenter", () => {
          ent.hovered = true;
          syncEntityVisual(ent);
        });
        btn.addEventListener("mouseleave", () => {
          ent.hovered = false;
          syncEntityVisual(ent);
        });
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          openCoworkerMenu(ch, btn, ent);
        });

        charsLayer.appendChild(btn);
        entities.push(ent);
      }
    });

    createHakimiEntity(charsLayer, bubblesLayer);
    renderRoomScene();
    setLiveFeed("🐾 哈基米正在巡逻机房，同事们也在自由走动偶遇闲聊~");
    startSimulationLoop();
  }

  function drinkOfficeWater(sourceName) {
    CO.SFX.click();
    CO.ach.unlock("water_break");
    const maxHp = CO.econ.maxHp();
    if (!waterDrankToday && CO.state.hp < maxHp) {
      waterDrankToday = true;
      CO.state.hp = Math.min(maxHp, CO.state.hp + 1);
      CO.stage.renderHUD();
      CO.stage.dom.dialogueText.textContent = `💧 你在${sourceName}接了一杯热饮润了润喉，精神瞬间清爽！（HP +1）`;
    } else {
      CO.stage.dom.dialogueText.textContent = `💧 你在${sourceName}倒了杯水站在窗边歇了会儿，顺手看了眼窗外的云端天色~`;
    }
    CO.saveGame();
  }

  function petOfficeCat() {
    CO.SFX.meow();
    CO.ach.unlock("cat_pet");
    const maxHp = CO.econ.maxHp();
    if (!CO.state.dailyCatPetted) {
      CO.state.dailyCatPetted = true;
      const before = CO.state.hp;
      CO.state.hp = Math.min(maxHp, CO.state.hp + 1);
      CO.stage.renderHUD();
      CO.stage.dom.dialogueText.textContent =
        CO.state.hp > before
          ? "🐱 橘猫 Pod 发出了响亮的呼噜声：喵呜~（吸猫治愈！HP +1）"
          : "🐱 橘猫 Pod 舒服地翻出肚皮任你揉！（今天已经满血啦，明日再来吸猫回血）";
    } else {
      CO.stage.dom.dialogueText.textContent = "🐱 橘猫 Pod 甩了甩尾巴，继续团在猫爬架上打盹~";
    }
    CO.saveGame();
  }

  function positionPopoverSafely(pop, anchorEl) {
    pop.hidden = false;
    const slotRect = anchorEl.getBoundingClientRect();
    const vpRect = $("office-viewport").getBoundingClientRect();
    const popW = pop.offsetWidth || 235;
    const popH = pop.offsetHeight || 220;

    let left = slotRect.right - vpRect.left + 6;
    if (left + popW > vpRect.width - 8) {
      left = slotRect.left - vpRect.left - popW - 6;
    }
    left = Math.max(8, Math.min(vpRect.width - popW - 8, left));

    let top = slotRect.top - vpRect.top;
    top = Math.max(36, Math.min(vpRect.height - popH - 8, top));

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  // ==================== COWORKER ACTION POPOVER (CLAMPED TO VIEWPORT!) ====================
  function openCoworkerMenu(ch, anchorEl, entity = null) {
    closePopover();
    CO.SFX.click();

    if (entity && entity.state !== "paused") {
      entity.prevState = entity.state;
      entity.state = "paused";
      activePausedCharId = entity.id;
    }

    const pop = $("office-action-popover");
    const bond = CO.state.bonds[ch.id] || 10;
    const bLv = CO.econ.getBondLevel(bond);
    const giftItems = C.items.filter((i) => i.category === "gift" && (CO.state.gifts[i.id] || 0) > 0);
    const stories = (C.talk[ch.id] && C.talk[ch.id].stories) || [];
    const clearedSet = new Set(CO.state.storyCleared || []);
    const unlockedNewCount = stories.filter((st) => bond >= (st.minBond || 0) && !clearedSet.has(st.id)).length;

    const roomTag = entity && entity.room === "serverroom" ? "【独立机房】" : "【主办公区】";
    const statusDesc =
      entity && entity.prevState === "visiting" && entity.targetStation
        ? `${roomTag} 📍 正在：${entity.targetStation.label}`
        : entity && (entity.prevState === "walking_out" || entity.prevState === "walking_home")
        ? `${roomTag} 🚶 正在走动中`
        : `${roomTag} 💻 正在工位专注值守`;

    pop.innerHTML = `
      <div class="office-pop-head">
        <strong>${CO.escapeHtml(ch.name)} (♥${bond} ${bLv.label})</strong>
        <button type="button" class="term-pop-close" id="off-pop-close">✕</button>
      </div>
      <button type="button" class="office-pop-hero" id="off-act-portrait" style="--hero-accent:${ch.accent}" title="点击查看高清 2D 立绘">
        <img class="${ch.portrait2d ? "art-hd" : ""}" src="${ch.portrait2d || ch.sprites.normal}" alt="${CO.escapeHtml(ch.name)}">
        <span>🖼️ 欣赏 2D 高清立绘 &amp; 档案</span>
      </button>
      <div class="office-pop-status">${CO.escapeHtml(statusDesc)}</div>
      <div class="office-pop-btns">
        <button type="button" class="pixel-btn btn-emerald btn-xs" id="off-act-cg">🖼️ 羁绊 CG 相册 (${CO.cg ? CO.cg.getCharProgress(ch.id).unlockedCount : 0}/3)</button>
        <button type="button" class="pixel-btn btn-rose btn-xs" id="off-act-story">💖 深入聊一聊${unlockedNewCount > 0 ? ` (新 ${unlockedNewCount})` : ""}</button>
        <button type="button" class="pixel-btn btn-cyan btn-xs" id="off-act-chat">💬 日常闲聊</button>
        <button type="button" class="pixel-btn btn-emerald btn-xs" id="off-act-tip">🧠 请教运维技巧</button>
        <button type="button" class="pixel-btn btn-amber btn-xs" id="off-act-help">🤝 帮忙复习旧题 (半价赏金)</button>
        ${
          ch.minigames && ch.minigames.length
            ? ch.minigames
                .map((mgId) => {
                  const mg = CO.minigames.get(mgId);
                  return `<button type="button" class="pixel-btn btn-violet btn-xs" data-mg="${mgId}">🎮 ${CO.escapeHtml(mg ? mg.title : mgId)}</button>`;
                })
                .join("")
            : ""
        }
        ${
          giftItems.length > 0
            ? `<button type="button" class="pixel-btn btn-amber btn-xs" id="off-act-gift">🎁 送礼物 (${giftItems[0].name})</button>`
            : ""
        }
      </div>
    `;

    positionPopoverSafely(pop, anchorEl);

    pop.querySelector("#off-pop-close").addEventListener("click", closePopover);
    pop.querySelector("#off-act-portrait").addEventListener("click", () => {
      closePopover();
      if (CO.portrait) CO.portrait.open(ch.id);
    });
    pop.querySelector("#off-act-cg").addEventListener("click", () => {
      closePopover();
      if (CO.cg) CO.cg.openGallery(ch.id);
    });

    pop.querySelector("#off-act-story").addEventListener("click", () => {
      closePopover();
      openStoryDialog(ch.id);
    });

    pop.querySelector("#off-act-chat").addEventListener("click", () => {
      closePopover();
      const t = C.talk[ch.id];
      const bInfo = CO.econ.getBondLevel(CO.state.bonds[ch.id] || 10);
      const slot = CO.time ? CO.time.getSlot() : { talkKey: "evening" };
      let pool = [...(t.tap || [])];
      if (t.timeLines && t.timeLines[slot.talkKey]) pool = pool.concat(t.timeLines[slot.talkKey]);
      if (bInfo.lv >= 2 && t.bondLines.lv2) pool = pool.concat(t.bondLines.lv2);
      if (bInfo.lv >= 3 && t.bondLines.lv3) pool = pool.concat(t.bondLines.lv3);
      if (bInfo.lv >= 4 && t.bondLines.lv4) pool = pool.concat(t.bondLines.lv4);
      const line = pool[Math.floor(Math.random() * pool.length)];

      let bonusNote = "";
      if (!CO.state.officeChattedToday[ch.id]) {
        CO.state.officeChattedToday[ch.id] = true;
        CO.econ.addBond(ch.id, 2);
        bonusNote = "（今日首次互动，好感 +2！）";
      }
      if (CO.bounties) CO.bounties.record("office_interact", 1);
      CO.SFX.click();
      CO.stage.dom.dialogueText.innerHTML = `<strong>${CO.escapeHtml(ch.name)}</strong>：「${CO.formatInlineMarkdown(line)}」 ${bonusNote}`;
      setLiveFeed(`💬 ${ch.name}：「${line}」`);
      if (entity) {
        setEntityBubble(entity, line, "is-chat");
        showEntityBubbleFor(entity, 5200);
      }
      CO.saveGame();
    });

    pop.querySelector("#off-act-tip").addEventListener("click", () => {
      closePopover();
      const tips = C.talk[ch.id].tips || [];
      const tip = tips[Math.floor(Math.random() * tips.length)];
      CO.SFX.click();
      CO.stage.dom.dialogueText.innerHTML = `🧠 <strong>${CO.escapeHtml(ch.name)}的实战秘籍</strong>：${CO.formatInlineMarkdown(tip)}`;
    });

    pop.querySelector("#off-act-help").addEventListener("click", () => {
      closePopover();
      startCoworkerReview(ch);
    });

    pop.querySelectorAll("button[data-mg]").forEach((b) => {
      b.addEventListener("click", () => {
        closePopover();
        CO.minigames.open(b.dataset.mg);
      });
    });

    const giftBtn = pop.querySelector("#off-act-gift");
    if (giftBtn && giftItems[0]) {
      giftBtn.addEventListener("click", () => {
        closePopover();
        const g = giftItems[0];
        const t = C.talk[ch.id];
        const isFav = Array.isArray(ch.favGifts) && ch.favGifts.includes(g.id);
        const boost = isFav ? 30 : 15;
        CO.state.gifts[g.id] -= 1;
        if (!CO.state.giftTypesSent.includes(g.id)) CO.state.giftTypesSent.push(g.id);
        CO.econ.addBond(ch.id, boost);
        CO.SFX.gift();
        const msg = isFav ? t.giftLines.fav : t.giftLines.default;
        CO.stage.dom.dialogueText.innerHTML = `🎁 送给 <strong>${CO.escapeHtml(ch.name)}</strong>「${CO.escapeHtml(g.name)}」（好感 +${boost}）：「${CO.escapeHtml(msg)}」`;
        CO.ach.checkAll();
        CO.saveGame();
      });
    }
  }

  // ==================== DEEP MULTI-CHOICE GALGAME STORY MODAL ====================
  function openStoryDialog(charId, storyIdx = null) {
    const ch = C.characters[charId];
    const t = C.talk[charId];
    const dlg = $("story-dialog");
    if (!ch || !t || !dlg) return;

    const stories = t.stories || [];
    const bond = CO.state.bonds[charId] || 10;
    const cleared = new Set(CO.state.storyCleared || []);

    if (stories.length === 0) {
      CO.stage.dom.dialogueText.textContent = `${ch.name} 正在整理新故事，先日常闲聊或推进主线解锁更多羁绊吧~`;
      return;
    }

    let activeIdx = storyIdx;
    if (activeIdx === null) {
      activeIdx = stories.findIndex((s) => bond >= (s.minBond || 0) && !cleared.has(s.id));
      if (activeIdx === -1) activeIdx = 0;
    }

    $("story-title").textContent = `💌 与 ${ch.name} 的专属羁绊小剧场（好感 ♥${bond}）`;
    const body = $("story-body");

    function renderStory(idx) {
      const st = stories[idx];
      const locked = bond < (st.minBond || 0);
      const isDone = cleared.has(st.id);

      body.innerHTML = `
        <div class="story-list-pills" id="story-pills"></div>
        <div class="story-stage" style="--story-accent:${ch.accent}">
          <div class="story-portrait-box">
            <img id="story-portrait" class="${ch.portrait2d ? "art-hd is-clickable" : ""}" src="${ch.portrait2d || ch.sprites.normal}" alt="${CO.escapeHtml(ch.name)}" width="384" height="456" title="点击放大欣赏 2D 立绘">
            <strong style="color:${ch.accent};font-size:13px">${CO.escapeHtml(ch.name)}</strong>
            <small style="color:#9aa7cc;font-size:11px">${CO.escapeHtml(ch.title)}</small>
          </div>
          <div>
            <h2 style="margin:0 0 6px;font-size:15.5px;color:#fff">${CO.escapeHtml(st.title)} ${isDone ? '<span style="color:#3de0a8;font-size:12px">✓ 已体验</span>' : ""}</h2>
            ${
              locked
                ? `<p class="story-setup">🔒 需要与 ${CO.escapeHtml(ch.name)} 的好感度达到 <strong>♥${st.minBond}</strong> 解锁（当前 ♥${bond}）。通过答题、日常闲聊、玩小游戏或送礼物就能快速升温！</p>`
                : `
                  <p class="story-setup">${CO.escapeHtml(st.setup)}</p>
                  <p class="story-line">${CO.formatInlineMarkdown(st.line)}</p>
                `
            }
          </div>
        </div>
        <div class="story-choices" id="story-choices"></div>
        <div class="story-reply-box" id="story-reply" hidden></div>
      `;

      const pillsEl = body.querySelector("#story-pills");
      stories.forEach((item, i) => {
        const lck = bond < (item.minBond || 0);
        const dn = cleared.has(item.id);
        const pb = document.createElement("button");
        pb.type = "button";
        pb.className = `tab-btn${i === idx ? " active" : ""}`;
        pb.textContent = `${lck ? "🔒" : dn ? "✅" : "💌"} ${i + 1}. ${item.title}`;
        pb.addEventListener("click", () => {
          CO.SFX.click();
          renderStory(i);
        });
        pillsEl.appendChild(pb);
      });

      const pImg = body.querySelector("#story-portrait");
      if (pImg && CO.portrait) {
        pImg.addEventListener("click", async () => {
          await CO.closeDialogAnimated(dlg);
          CO.portrait.open(charId);
        });
      }

      if (!locked) {
        const chEl = body.querySelector("#story-choices");
        const repEl = body.querySelector("#story-reply");
        const portrait = body.querySelector("#story-portrait");

        st.choices.forEach((opt, oi) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "choice-btn";
          b.innerHTML = `<span class="choice-key">${oi + 1}</span><span class="choice-text">${CO.escapeHtml(opt.text)}</span>`;
          b.addEventListener("click", () => {
            chEl.querySelectorAll("button").forEach((x) => (x.disabled = true));
            b.classList.add("is-correct");
            const expr = opt.expr && ch.sprites[opt.expr] ? opt.expr : "happy";
            if (ch.portrait2d) {
              portrait.dataset.expr = expr;
            } else {
              portrait.src = ch.sprites[expr];
            }

            const firstClear = !CO.state.storyCleared.includes(st.id);
            const bondGain = firstClear ? (opt.bond || 8) : 0;
            if (firstClear) {
              CO.state.storyCleared.push(st.id);
              CO.econ.addBond(charId, bondGain);
              CO.econ.addXp(20);
              if (CO.time) CO.time.advance(1);
              if (CO.bounties) CO.bounties.record("office_interact", 1);
              CO.ach.checkAll();
              CO.saveGame();
              if (CO.stage && CO.stage.renderHUD) CO.stage.renderHUD();
            }

            CO.SFX.gift();
            repEl.hidden = false;
            repEl.innerHTML = `
              <div><strong style="color:${ch.accent}">${CO.escapeHtml(ch.name)}</strong>：${CO.formatInlineMarkdown(opt.reply)}</div>
              ${opt.tip ? `<div style="color:#fde68a;font-size:12px">${CO.formatInlineMarkdown(opt.tip)}</div>` : ""}
              <div style="color:#6ee7b7;font-size:12px;font-weight:700">${
                firstClear
                  ? `✨ 首次完成小剧场！${CO.escapeHtml(ch.name)}好感 +${bondGain} · 公司经验 +20 XP`
                  : "✨ 重温回忆完成（首次奖励已领取，可切换其他剧情或换个选项看不同反应！）"
              }</div>
            `;
            $("story-title").textContent = `💌 与 ${ch.name} 的专属羁绊小剧场（好感 ♥${CO.state.bonds[charId]}）`;
          });
          chEl.appendChild(b);
        });
      }
    }

    renderStory(activeIdx);
    if (!dlg.open) dlg.showModal();
  }

  function startCoworkerReview(ch) {
    if (CO.state.officeReviewedToday[ch.id]) {
      CO.SFX.click();
      CO.stage.dom.dialogueText.textContent = `${ch.name}：「今天已经一起复习过一道题啦，留点精力接新工单吧，明天再来！」`;
      return;
    }

    const allSteps = CO.stage.getChaptersSorted().flatMap((chap) => chap.steps);
    let candidates = allSteps.filter((st) => st.speaker === ch.id && CO.state.solvedSteps[st.id]);
    if (candidates.length === 0) {
      candidates = allSteps.filter((st) => CO.state.solvedSteps[st.id]);
    }
    if (candidates.length === 0) {
      CO.SFX.click();
      CO.stage.dom.dialogueText.textContent = `${ch.name}：「你还没有完成过主线工单呢，先坐上 💻 你的工位完成几道题再来找我切磋复习吧！」`;
      return;
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    CO.state.officeReviewedToday[ch.id] = true;
    CO.ach.unlock("helper_review");
    CO.ephemeral.reviewStep = { charId: ch.id, step: picked };
    stopLoop();
    CO.stage.setPhase("review");
    CO.saveGame();
    CO.stage.renderCurrentPhase();
  }

  function startOrResumeToday() {
    CO.SFX.click();
    closePopover();
    stopLoop();
    const resume = CO.ephemeral.lastOfficeReturnPhase;
    CO.ephemeral.lastOfficeReturnPhase = null;
    CO.stage.setPhase(resume || "intro");
    CO.saveGame();
    CO.stage.renderCurrentPhase();
  }

  CO.office = {
    enter: enterOffice,
    render: renderOffice,
    closePopover,
    startOrResumeToday,
    openStoryDialog,
    switchRoom,
    toggleRoom,
    isServerRoomUnlocked,
    refreshRails: renderRoomRails,
    getActiveRoom: () => activeRoom,
    resetDaily() {
      waterDrankToday = false;
      hakimiPettedToday = false;
      hakimiTreatedToday = false;
    },
    getEntitiesDebug() {
      return entities.map((e) => ({
        id: e.id,
        room: e.room,
        state: e.state,
        x: Math.round(e.x),
        y: Math.round(e.y),
        station: e.targetStation ? e.targetStation.id : null,
        slot: e.stationSlotIdx,
      }));
    },
    getHakimiDebug() {
      if (!hakimi) return null;
      return {
        room: hakimi.room,
        state: hakimi.state,
        x: Math.round(hakimi.x),
        y: Math.round(hakimi.y),
        goal: hakimi.targetGoal,
        desk: hakimi.targetDeskOwner,
      };
    },
    forceEncounterDebug(idA, idB, stationId = "window") {
      const a = entities.find((e) => e.id === idA);
      const b = entities.find((e) => e.id === idB);
      const st = getAvailableStations(activeVariant).find((s) => s.id === stationId);
      if (!a || !b || !st) return false;
      const p0 = getStationSlotPos(st, 0);
      const p1 = getStationSlotPos(st, 1);
      a.room = "office";
      a.pendingRoom = null;
      a.targetStation = st;
      a.stationSlotIdx = 0;
      a.x = a.tx = p0.x;
      a.y = a.ty = p0.y;
      a.state = "visiting";
      a.stateTimer = 8;

      b.room = "office";
      b.pendingRoom = null;
      b.targetStation = st;
      b.stationSlotIdx = 1;
      b.x = b.tx = p1.x;
      b.y = b.ty = p1.y;
      b.state = "visiting";
      b.stateTimer = 8;

      triggerStationEncounter(b, a, st);
      renderRoomRails();
      return true;
    },
    forceMoveToServerRoomDebug(charId) {
      if (!isServerRoomUnlocked()) return false;
      const srStations = getServerRoomStations();
      if (charId === "__hakimi__" && hakimi) {
        hakimi.room = "serverroom";
        hakimi.pendingRoom = null;
        hakimi.srVisits = 0;
        hakimi.x = hakimi.tx = 50;
        hakimi.y = hakimi.ty = 62;
        hakimi.state = "napping";
        hakimi.stateTimer = 8;
        hakimi.imgEl.src = "assets/office/hakimi_nap.png";
        hakimi.bubbleEl.textContent = "喵~ 在独立机房服务器暖风口美滋滋烤肚皮🐾";
        syncHakimiVisual();
        renderRoomRails();
        return true;
      }
      const ent = entities.find((e) => e.id === charId);
      if (!ent) return false;
      ent.room = "serverroom";
      ent.pendingRoom = null;
      const alloc = pickNonOverlappingStation(ent, srStations, "serverroom");
      if (alloc) {
        ent.targetStation = alloc.station;
        ent.stationSlotIdx = alloc.slotIdx;
        ent.x = ent.tx = alloc.tx;
        ent.y = ent.ty = alloc.ty;
        ent.state = "visiting";
        ent.stateTimer = 9;
        const msg = pickBubbleForStation(ent.id, alloc.station);
        setEntityBubble(ent, msg, "");
      } else {
        ent.x = ent.tx = 50;
        ent.y = ent.ty = 60;
        ent.state = "visiting";
        ent.stateTimer = 9;
        setEntityBubble(ent, "正在独立机房冷通道巡检机柜与链路指示灯🟢", "");
      }
      syncEntityVisual(ent);
      renderRoomRails();
      return true;
    },
  };
})();
