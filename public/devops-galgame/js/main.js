/* ============================================================================
 * 《机房物语：云端筑梦录》v2 — 初始化、事件绑定、快捷键与 ?debug=1 钩子
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const $ = (id) => document.getElementById(id);

  function installClosedByFallback() {
    if ("closedBy" in HTMLDialogElement.prototype) return;
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }

  function startNewGame() {
    CO.SFX.click();
    const prevBgm = CO.state
      ? {
          bgmVolume: CO.state.bgmVolume,
          bgmTrackId: CO.state.bgmTrackId,
          bgmLoopMode: CO.state.bgmLoopMode,
          bgmAutoScene: CO.state.bgmAutoScene,
          bgmSecretUnlocked: CO.state.bgmSecretUnlocked,
        }
      : {};
    CO.state = { ...CO.createFreshState(), ...prevBgm };
    CO.stage.enterGame({ phase: "intro", chapterIdx: 0, introIdx: 0, stepIdx: 0 });
    if (CO.bgm) CO.bgm.autoStartOnGameEnter();
  }

  function continueSavedGame() {
    const saved = CO.loadSavedGame();
    if (!saved) return;
    CO.SFX.click();
    CO.state = saved;
    if (CO.state.phase === "complete") {
      CO.state.phase = "office";
    }
    CO.stage.enterGame({});
    if (CO.bgm) CO.bgm.autoStartOnGameEnter();
  }

  function bindEvents() {
    $("btn-start-new").addEventListener("click", startNewGame);
    $("btn-continue").addEventListener("click", continueSavedGame);
    $("btn-title-map").addEventListener("click", CO.dialogs.openMap);
    const titleCgBtn = $("btn-title-cg");
    if (titleCgBtn && CO.cg) {
      titleCgBtn.addEventListener("click", () => CO.cg.openGallery("all"));
    }
    $("btn-title-bgm").addEventListener("click", () => {
      CO.SFX.click();
      if (CO.bgm) CO.bgm.openJukebox("alone_8bit");
    });
    $("btn-open-bgm").addEventListener("click", () => {
      CO.SFX.click();
      if (CO.bgm) CO.bgm.openJukebox();
    });

    $("btn-open-office").addEventListener("click", () => {
      if (CO.state.phase === "title") return;
      CO.SFX.click();
      CO.office.enter();
    });
    $("btn-open-shop").addEventListener("click", () => CO.dialogs.openShop());
    $("btn-intermission-shop").addEventListener("click", () => CO.dialogs.openShop());
    $("btn-open-crew").addEventListener("click", CO.dialogs.openCrew);
    $("btn-open-codex").addEventListener("click", () => CO.dialogs.openCodex());
    $("btn-open-ach").addEventListener("click", CO.dialogs.openAchievements);
    $("btn-open-map").addEventListener("click", CO.dialogs.openMap);
    $("btn-open-settings").addEventListener("click", CO.dialogs.openSettings);
    $("btn-open-arcade").addEventListener("click", CO.dialogs.openArcade);
    const bountyBtn = $("btn-open-bounty");
    if (bountyBtn && CO.bounties) {
      bountyBtn.addEventListener("click", () => CO.bounties.openDialog());
    }
    const artBtn = $("btn-toggle-art");
    if (artBtn) {
      artBtn.addEventListener("click", () => CO.stage.toggleArtStyle());
    }
    const openCgBtn = $("btn-open-cg");
    if (openCgBtn && CO.cg) {
      openCgBtn.addEventListener("click", () => CO.cg.openGallery("all"));
    }
    const galCgBtn = $("btn-gal-cg");
    if (galCgBtn && CO.cg) {
      galCgBtn.addEventListener("click", () => CO.cg.openGallery("all"));
    }
    const galBacklogBtn = $("btn-gal-backlog");
    if (galBacklogBtn) {
      galBacklogBtn.addEventListener("click", () => CO.stage.openBacklog());
    }
    const galHideBtn = $("btn-gal-hideui");
    if (galHideBtn) {
      galHideBtn.addEventListener("click", () => CO.stage.toggleHideUI());
    }
    const restoreUiBtn = $("btn-restore-ui");
    if (restoreUiBtn) {
      restoreUiBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        CO.stage.toggleHideUI(false);
      });
    }
    const toggleTermBtn = $("btn-toggle-term");
    if (toggleTermBtn) {
      toggleTermBtn.addEventListener("click", () => CO.stage.toggleTerminalCollapse());
    }
    const mapDrillBtn = $("btn-map-drill");
    if (mapDrillBtn) {
      mapDrillBtn.addEventListener("click", () => {
        $("map-dialog").close();
        if (CO.incidents && CO.incidents.triggerRandomDrill) CO.incidents.triggerRandomDrill();
      });
    }
    document.querySelectorAll(".title-cast [data-char]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (CO.portrait) CO.portrait.open(btn.dataset.char);
      });
    });

    $("btn-office-start-day").addEventListener("click", CO.office.startOrResumeToday);
    $("btn-office-resume").addEventListener("click", CO.office.startOrResumeToday);
    const timeCycleBtn = $("btn-office-cycle-time");
    if (timeCycleBtn) {
      timeCycleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        CO.SFX.click();
        if (CO.time) {
          const slot = CO.time.cycleManual();
          const feed = $("office-live-feed");
          if (feed) feed.textContent = `${slot.icon} 已切换至 ${slot.clock} ${slot.label}（${slot.weather}）`;
        }
      });
    }
    const switchRoomBtn = $("btn-office-switch-room");
    if (switchRoomBtn) {
      switchRoomBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (CO.office && CO.office.toggleRoom) CO.office.toggleRoom();
      });
    }

    $("btn-toggle-sfx").addEventListener("click", () => {
      const on = CO.SFX.toggle();
      CO.state.sfxEnabled = on;
      $("btn-toggle-sfx").textContent = on ? "🔊" : "🔇";
      $("btn-toggle-sfx").setAttribute("aria-pressed", String(on));
      CO.saveGame();
    });

    $("btn-teach-ready").addEventListener("click", CO.stage.onTeachReady);
    $("btn-open-teach-mini").addEventListener("click", CO.stage.onToggleMiniTeach);
    $("btn-use-hint").addEventListener("click", CO.stage.onUseHint);
    $("btn-next").addEventListener("click", CO.stage.advanceFlow);

    const toggleCliBtn = $("btn-toggle-cli");
    if (toggleCliBtn) toggleCliBtn.addEventListener("click", CO.stage.toggleCliMode);
    const cliSub = $("cli-submit");
    if (cliSub) cliSub.addEventListener("click", CO.stage.submitCliCommand);
    const cliHint = $("cli-hint-btn");
    if (cliHint) cliHint.addEventListener("click", CO.stage.showCliHint);
    const cliFallback = $("cli-fallback-btn");
    if (cliFallback) cliFallback.addEventListener("click", CO.stage.toggleCliMode);
    const cliInp = $("cli-input");
    if (cliInp) {
      cliInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          CO.stage.submitCliCommand();
        }
      });
    }
    const copyCmdBtn = $("btn-copy-cmd");
    if (copyCmdBtn) {
      copyCmdBtn.addEventListener("click", async () => {
        const cmd = copyCmdBtn.dataset.cmd || $("explain-cmd").textContent;
        const ok = await CO.copyText(cmd);
        if (ok) {
          copyCmdBtn.textContent = "✓ 已复制";
          CO.SFX.click();
          window.setTimeout(() => { copyCmdBtn.textContent = "📋 复制"; }, 1400);
        }
      });
    }

    // Clickable characters on stage
    $("speaker-img").addEventListener("click", () => CO.stage.onSpriteClick("speaker"));
    $("companion-img").addEventListener("click", () => CO.stage.onSpriteClick("companion"));

    // Dialogue click skips typewriter (unless clicking a .term button)
    $("dialogue-text").addEventListener("click", (e) => {
      if (e.target.closest(".term")) return;
      CO.stage.finishTypewriterNow();
    });

    // Global delegated handler for Glossary Term buttons + closing popovers + Hide UI restore
    document.addEventListener("click", (e) => {
      if (document.body.classList.contains("ui-hidden") && !document.querySelector("dialog[open]")) {
        CO.stage.toggleHideUI(false);
        return;
      }
      const termBtn = e.target.closest("button.term");
      if (termBtn) {
        e.stopPropagation();
        CO.stage.showTermPopover(termBtn.dataset.term, termBtn);
        return;
      }
      if (!e.target.closest("#term-popover")) {
        CO.stage.hideTermPopover();
      }
      if (!e.target.closest("#stage-char-menu") && !e.target.closest(".clickable-sprite")) {
        CO.stage.closeCharMenu();
      }
      if (
        CO.state.phase === "office" &&
        !e.target.closest("#office-action-popover") &&
        !e.target.closest(".desk-hotspot") &&
        !e.target.closest(".office-entity") &&
        !e.target.closest(".office-hakimi")
      ) {
        CO.office.closePopover();
      }
    });
    $("term-pop-close").addEventListener("click", CO.stage.hideTermPopover);

    // Clear returnValue on dialog close + animated top-layer close on cancel (Modern Web Guidance)
    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("close", () => {
        d.returnValue = "";
        d.removeAttribute("data-closing");
      });
      if (d.getAttribute("closedby") !== "none") {
        d.addEventListener("cancel", (e) => {
          e.preventDefault();
          if (CO.closeDialogAnimated) CO.closeDialogAnimated(d);
          else d.close();
        });
      }
    });

    CO.dialogs.bindTabListeners();

    // Global keyboard shortcuts (disabled while typing in inputs or while any modal dialog is open)
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        CO.stage.hideTermPopover();
        CO.stage.closeCharMenu();
        CO.office.closePopover();
        if (document.body.classList.contains("ui-hidden")) {
          CO.stage.toggleHideUI(false);
          return;
        }
      }
      if (e.target && e.target.matches && e.target.matches("input, textarea, select")) return;
      if (document.querySelector("dialog[open]")) return;
      if (CO.state.phase === "title") return;

      if ((e.key === "h" || e.key === "H") && CO.state.phase !== "office") {
        e.preventDefault();
        CO.stage.toggleHideUI();
        return;
      }

      if (["1", "2", "3", "4"].includes(e.key)) {
        const grid = CO.stage.dom.choicesGrid;
        if (!grid.hidden && !CO.ephemeral.stepLocked && CO.ephemeral.teachDismissed) {
          const idx = Number(e.key) - 1;
          if (idx < CO.ephemeral.shuffledOptions.length) {
            e.preventDefault();
            CO.stage.handleChoice(idx);
          }
        }
        return;
      }

      if (e.key === "Enter" || e.key === " ") {
        if (CO.stage.isTyping) {
          e.preventDefault();
          CO.stage.finishTypewriterNow();
        } else if (!CO.stage.dom.teachCard.hidden && !CO.ephemeral.teachDismissed) {
          e.preventDefault();
          CO.stage.onTeachReady();
        } else if (!CO.stage.dom.btnNext.hidden) {
          e.preventDefault();
          CO.stage.advanceFlow();
        }
      }
    });
  }

  function installDebugHooks() {
    if (!window.location.search.includes("debug=1")) return;
    CO.debug = {
      setState(patch) {
        Object.assign(CO.state, patch);
        CO.stage.renderHUD();
        CO.saveGame();
      },
      gotoChapter(idx) {
        CO.stage.enterGame({
          chapterIdx: idx,
          phase: "intro",
          introIdx: 0,
          stepIdx: 0,
          chapterFreeHintUsed: false,
          chapterNoDamage: true,
          chapterAllFirstTry: true,
        });
      },
      correctIndex() {
        return CO.ephemeral.shuffledOptions.findIndex((o) => o.correct);
      },
      triggerIncident(id) {
        CO.incidents.trigger(id);
      },
      openMinigame(id) {
        CO.minigames.open(id);
      },
      addMoney(n) {
        CO.econ.addMoney(n);
        CO.stage.renderHUD();
        CO.saveGame();
      },
      addXp(n) {
        CO.econ.addXp(n);
        CO.stage.renderHUD();
        CO.saveGame();
      },
    };
  }

  function init() {
    CO.state = CO.loadSavedGame() || CO.createFreshState();
    CO.state.phase = "title";
    document.body.dataset.phase = "title";
    CO.SFX.setEnabled(CO.state.sfxEnabled !== false);
    $("btn-toggle-sfx").textContent = CO.SFX.isEnabled() ? "🔊" : "🔇";

    const saved = CO.loadSavedGame();
    if (saved && saved.started) {
      $("btn-continue").hidden = false;
    }

    installClosedByFallback();
    bindEvents();
    if (CO.bounties) CO.bounties.ensureToday();
    if (CO.cg) CO.cg.checkUnlocks();
    if (CO.time) CO.time.applyAtmosphere();
    if (CO.bgm) CO.bgm.initUI();
    installDebugHooks();
    CO.stage.renderHUD();
  }

  init();
})();
