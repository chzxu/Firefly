/* ============================================================================
 * 《机房物语：云端筑梦录》 — 8-Bit / 16-Bit Chiptune Web Audio 实时合成器与点唱机引擎
 *
 * 特性：
 * - 零外链、纯本地 file:// 运行，10 首 ~3:00 原创多段落芯片音乐无缝循环
 * - 自定义傅里叶 PeriodicWave（12.5% / 25% / 50% 脉冲、NES 量化三角波）
 * - Future Bass 侧链抽吸 Supersaw 和弦 + 808 Sub + 2-OP FM 钟琴 + 立体声回声总线
 * - 实时 24 段像素频谱可视化（仅打开点唱机时运行 rAF，关闭自动停止）
 * - 单曲循环 / 10 首列表循环 / 进度条拖拽定位 / 可选随场景自动切歌 / 一键导出 WAV
 * ============================================================================ */
(() => {
  "use strict";

  const CO = window.CO;
  const C = CO.C;
  const $ = (id) => document.getElementById(id);

  const NOTE_SEMI = {
    C: 0, "C#": 1, Db: 1,
    D: 2, "D#": 3, Eb: 3,
    E: 4,
    F: 5, "F#": 6, Gb: 6,
    G: 7, "G#": 8, Ab: 8,
    A: 9, "A#": 10, Bb: 10,
    B: 11,
  };

  function noteToFreq(tok) {
    if (!tok || tok === "." || tok === "~") return 0;
    const m = /^([A-G][#b]?)(-?\d)$/.exec(tok);
    if (!m) return 0;
    const semi = NOTE_SEMI[m[1]];
    if (semi === undefined) return 0;
    const midi = (parseInt(m[2], 10) + 1) * 12 + semi;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  }

  // ==================== TIMELINE COMPILER ====================
  function compileTrack(track) {
    const blocks = [];
    let cursorStep = 0;
    for (let i = 0; i < track.arrangement.length; i++) {
      const secKey = track.arrangement[i];
      const sec = track.sections[secKey];
      if (!sec) continue;
      const steps = (sec.bars || 4) * 16;
      blocks.push({
        index: i,
        name: secKey,
        sec,
        startStep: cursorStep,
        endStep: cursorStep + steps,
      });
      cursorStep += steps;
    }
    const stepDur = 60 / track.bpm / 4; // 16th note duration in seconds
    const totalSteps = cursorStep;
    const totalBars = Math.round(totalSteps / 16);
    const durationSec = totalSteps * stepDur;
    return {
      track,
      blocks,
      totalSteps,
      totalBars,
      stepDur,
      durationSec,
    };
  }

  function findBlockAtStep(compiled, step) {
    const blocks = compiled.blocks;
    let lo = 0;
    let hi = blocks.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const b = blocks[mid];
      if (step < b.startStep) hi = mid - 1;
      else if (step >= b.endStep) lo = mid + 1;
      else return b;
    }
    return blocks[0];
  }

  function countHoldSteps(arr, idx) {
    if (!arr) return 1;
    let count = 1;
    while (idx + count < arr.length && arr[idx + count] === "~") {
      count++;
    }
    return count;
  }

  // ==================== WAVE & NOISE CACHE PER AUDIOCONTEXT ====================
  const ctxAssetsCache = new WeakMap();

  function buildPulseWave(ctx, duty, harmonics = 26) {
    const real = new Float32Array(harmonics + 1);
    const imag = new Float32Array(harmonics + 1);
    for (let n = 1; n <= harmonics; n++) {
      // Gentle high-harmonic rolloff keeps chiptune crisp without ear fatigue
      const roll = 1 / (1 + Math.pow(n / 18, 2));
      imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) * roll;
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  function buildNesTriWave(ctx) {
    // Stepped NES-style triangle with warm odd harmonics
    const harmonics = 19;
    const real = new Float32Array(harmonics + 1);
    const imag = new Float32Array(harmonics + 1);
    for (let n = 1; n <= harmonics; n += 2) {
      const sign = ((n - 1) / 2) % 2 === 0 ? 1 : -1;
      imag[n] = (sign * 8) / (Math.PI * Math.PI * n * n);
    }
    // Add slight quantization grit at 15th/17th harmonic
    imag[15] += 0.015;
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  function buildNoiseBuffer(ctx, durationSec = 2.0) {
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    // Deterministic LFSR-ish retro noise (consistent across live & offline WAV export)
    let lfsr = 0x7fff;
    for (let i = 0; i < len; i++) {
      const bit = ((lfsr >> 0) ^ (lfsr >> 1)) & 1;
      lfsr = (lfsr >> 1) | (bit << 14);
      data[i] = ((lfsr & 0xff) / 127.5) - 1;
    }
    return buf;
  }

  function getCtxAssets(ctx) {
    let assets = ctxAssetsCache.get(ctx);
    if (!assets) {
      assets = {
        pulse12: buildPulseWave(ctx, 0.125, 28),
        pulse25: buildPulseWave(ctx, 0.25, 24),
        pulse50: buildPulseWave(ctx, 0.5, 20),
        nesTri: buildNesTriWave(ctx),
        noiseBuf: buildNoiseBuffer(ctx, 2.0),
      };
      ctxAssetsCache.set(ctx, assets);
    }
    return assets;
  }

  // ==================== GRAPH BUILDER (LIVE & OFFLINE SHARED) ====================
  function createAudioGraph(ctx, volume, delayTimeSec, delayWet, withAnalyser) {
    const masterGain = ctx.createGain();
    masterGain.gain.value = Math.max(0, Math.min(1, volume));

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -13;
    compressor.knee.value = 18;
    compressor.ratio.value = 4.2;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.12;

    const masterFilter = ctx.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.frequency.value = Math.min(11500, ctx.sampleRate * 0.45);
    masterFilter.Q.value = 0.6;

    const synthBus = ctx.createGain();
    synthBus.gain.value = 0.92;

    const padBus = ctx.createGain();
    padBus.gain.value = 1.0;

    const drumBus = ctx.createGain();
    drumBus.gain.value = 0.95;

    // Warm slapback / dotted-8th echo bus for Lead & Arp
    const delayInput = ctx.createGain();
    const delayNode = ctx.createDelay(1.0);
    delayNode.delayTime.value = Math.min(0.45, Math.max(0.12, delayTimeSec || 0.21));
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 3400;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.28;
    const delayWetGain = ctx.createGain();
    delayWetGain.gain.value = delayWet ?? 0.2;

    delayInput.connect(delayNode);
    delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayFilter.connect(delayWetGain);
    delayWetGain.connect(synthBus);

    padBus.connect(synthBus);
    synthBus.connect(masterFilter);
    drumBus.connect(masterFilter);
    masterFilter.connect(compressor);
    compressor.connect(masterGain);

    let analyser = null;
    if (withAnalyser) {
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }

    return {
      ctx,
      assets: getCtxAssets(ctx),
      masterGain,
      synthBus,
      padBus,
      drumBus,
      delayInput,
      delayNode,
      delayWetGain,
      analyser,
    };
  }

  // ==================== VOICE SYNTHESIS PRIMITIVES ====================
  function triggerSidechain(graph, time, amount, releaseSec) {
    if (!amount || amount <= 0.02) return;
    const g = graph.padBus.gain;
    const floor = Math.max(0.14, 1 - amount);
    g.cancelScheduledValues(time);
    g.setValueAtTime(floor, time);
    g.exponentialRampToValueAtTime(1.0, time + Math.max(0.08, releaseSec || 0.2));
  }

  function playLeadVoice(graph, freq, time, dur, vol, voiceType, sendDelay = true, vibrato = false) {
    if (!freq || vol <= 0) return;
    const { ctx, assets } = graph;
    const end = time + Math.max(0.04, dur);

    if (voiceType === "fmBell") {
      // Classic 2-OP Sega Genesis / DX7 Bell
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const env = ctx.createGain();

      carrier.type = "sine";
      carrier.frequency.setValueAtTime(freq, time);
      mod.type = "sine";
      mod.frequency.setValueAtTime(freq * 3.0, time);

      modGain.gain.setValueAtTime(freq * 2.4, time);
      modGain.gain.exponentialRampToValueAtTime(Math.max(1, freq * 0.12), time + Math.min(0.28, dur));

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol * 1.05, time + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0008, end + 0.06);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(env);
      env.connect(graph.synthBus);
      if (sendDelay) env.connect(graph.delayInput);

      mod.start(time);
      carrier.start(time);
      mod.stop(end + 0.08);
      carrier.stop(end + 0.08);
      return;
    }

    if (voiceType === "sawLead") {
      // Detuned twin-saw lead with resonant filter envelope
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const env = ctx.createGain();

      oscA.type = "sawtooth";
      oscB.type = "sawtooth";
      oscA.frequency.setValueAtTime(freq, time);
      oscB.frequency.setValueAtTime(freq, time);
      oscA.detune.value = -7;
      oscB.detune.value = 7;

      filt.type = "lowpass";
      filt.Q.value = 2.0;
      const nyq = ctx.sampleRate * 0.45;
      filt.frequency.setValueAtTime(Math.min(nyq, Math.min(7200, freq * 6)), time);
      filt.frequency.exponentialRampToValueAtTime(Math.min(nyq, Math.max(900, freq * 2.4)), end);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol * 0.72, time + 0.008);
      env.gain.setValueAtTime(vol * 0.64, Math.max(time + 0.015, end - 0.03));
      env.gain.exponentialRampToValueAtTime(0.0008, end + 0.03);

      oscA.connect(filt);
      oscB.connect(filt);
      filt.connect(env);
      env.connect(graph.synthBus);
      if (sendDelay) env.connect(graph.delayInput);

      oscA.start(time);
      oscB.start(time);
      oscA.stop(end + 0.05);
      oscB.stop(end + 0.05);
      return;
    }

    // Pulse12 / Pulse25 / Pulse50 / TriBell
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    if (voiceType === "pulse12") osc.setPeriodicWave(assets.pulse12);
    else if (voiceType === "pulse25") osc.setPeriodicWave(assets.pulse25);
    else if (voiceType === "pulse50") osc.setPeriodicWave(assets.pulse50);
    else osc.type = "triangle";

    osc.frequency.setValueAtTime(freq, time);

    // Expressive vibrato on longer held chiptune notes
    let lfo = null;
    if (vibrato && dur >= 0.24) {
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 5.6;
      lfoGain.gain.setValueAtTime(0, time);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.009, time + 0.14);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(time);
      lfo.stop(end + 0.04);
    }

    const attack = voiceType === "triBell" ? 0.004 : 0.006;
    const peak = voiceType === "triBell" ? vol * 1.15 : vol;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + attack);

    if (voiceType === "triBell") {
      env.gain.exponentialRampToValueAtTime(0.0008, end + 0.05);
    } else {
      const sustain = peak * 0.76;
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, sustain), time + Math.min(0.06, dur * 0.4));
      env.gain.setValueAtTime(Math.max(0.001, sustain), Math.max(time + 0.02, end - 0.025));
      env.gain.exponentialRampToValueAtTime(0.0008, end + 0.025);
    }

    osc.connect(env);
    env.connect(graph.synthBus);
    if (sendDelay) env.connect(graph.delayInput);

    osc.start(time);
    osc.stop(end + 0.06);
  }

  function playBassVoice(graph, freq, time, dur, vol, bassType) {
    if (!freq || vol <= 0) return;
    const { ctx, assets } = graph;
    const end = time + Math.max(0.05, dur);

    if (bassType === "sub808") {
      // Warm Future-Bass 808 Sub with pitch punch + gentle saturation harmonics
      const osc = ctx.createOscillator();
      const subTri = ctx.createOscillator();
      const triGain = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * 1.48, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + 0.032);

      subTri.type = "triangle";
      subTri.frequency.setValueAtTime(freq, time);
      triGain.gain.value = 0.22;

      filt.type = "lowpass";
      filt.frequency.value = 340;

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol * 1.25, time + 0.007);
      env.gain.exponentialRampToValueAtTime(vol * 0.85, time + Math.min(0.12, dur * 0.5));
      env.gain.exponentialRampToValueAtTime(0.001, end + 0.04);

      osc.connect(filt);
      subTri.connect(triGain);
      triGain.connect(filt);
      filt.connect(env);
      env.connect(graph.synthBus);

      osc.start(time);
      subTri.start(time);
      osc.stop(end + 0.06);
      subTri.stop(end + 0.06);
      return;
    }

    if (bassType === "nesTri") {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.setPeriodicWave(assets.nesTri);
      osc.frequency.setValueAtTime(freq, time);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol * 1.15, time + 0.005);
      env.gain.setValueAtTime(vol * 1.0, Math.max(time + 0.015, end - 0.02));
      env.gain.exponentialRampToValueAtTime(0.001, end + 0.02);

      osc.connect(env);
      env.connect(graph.synthBus);
      osc.start(time);
      osc.stop(end + 0.04);
      return;
    }

    // synthBass or acidSaw
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, time);

    filt.type = "lowpass";
    filt.Q.value = bassType === "acidSaw" ? 5.2 : 2.2;
    const peakCut = bassType === "acidSaw" ? 2500 : 1550;
    const baseCut = bassType === "acidSaw" ? 280 : 240;
    filt.frequency.setValueAtTime(peakCut, time);
    filt.frequency.exponentialRampToValueAtTime(baseCut, time + Math.min(0.15, dur));

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol * 0.92, time + 0.005);
    env.gain.setValueAtTime(vol * 0.72, Math.max(time + 0.015, end - 0.02));
    env.gain.exponentialRampToValueAtTime(0.001, end + 0.025);

    osc.connect(filt);
    filt.connect(env);
    env.connect(graph.synthBus);
    osc.start(time);
    osc.stop(end + 0.04);
  }

  function playPadChord(graph, chordNotes, time, dur, vol, padTimbre, padMode) {
    if (!chordNotes || !chordNotes.length || vol <= 0 || padTimbre === "none" || padMode === "none") return;
    const { ctx, assets } = graph;
    const end = time + Math.max(0.08, dur);
    const notes = chordNotes.slice(0, 4);
    const detunes = padTimbre === "supersaw" ? [-10, 0, 10] : [-4, 4];
    const perNoteVol = (vol / Math.sqrt(notes.length) / detunes.length) * (padMode === "futureChop" ? 0.92 : 0.68);
    const nyq = ctx.sampleRate * 0.45;

    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    const env = ctx.createGain();

    if (padMode === "futureChop") {
      // Iconic Marshmello Future-Bass bright supersaw stab envelope
      filt.Q.value = 1.4;
      filt.frequency.setValueAtTime(750, time);
      filt.frequency.exponentialRampToValueAtTime(Math.min(nyq, 5200), time + 0.022);
      filt.frequency.exponentialRampToValueAtTime(1250, end);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(perNoteVol, time + 0.012);
      env.gain.setValueAtTime(perNoteVol * 0.84, Math.max(time + 0.02, end - 0.03));
      env.gain.exponentialRampToValueAtTime(0.0008, end + 0.03);
    } else if (padMode === "offbeatStab") {
      filt.Q.value = 1.6;
      filt.frequency.setValueAtTime(Math.min(nyq, 3400), time);
      filt.frequency.exponentialRampToValueAtTime(900, end);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(perNoteVol * 0.95, time + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0008, end + 0.025);
    } else {
      // soft / pump sustained warm pad
      filt.Q.value = 0.8;
      filt.frequency.setValueAtTime(Math.min(nyq, padTimbre === "supersaw" ? 2600 : 1650), time);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(perNoteVol * 0.78, time + 0.045);
      env.gain.setValueAtTime(perNoteVol * 0.72, Math.max(time + 0.06, end - 0.06));
      env.gain.exponentialRampToValueAtTime(0.0008, end + 0.06);
    }

    filt.connect(env);
    env.connect(graph.padBus);

    for (let i = 0; i < notes.length; i++) {
      const f = noteToFreq(notes[i]);
      if (!f) continue;
      for (let d = 0; d < detunes.length; d++) {
        const osc = ctx.createOscillator();
        if (padTimbre === "supersaw") {
          osc.type = "sawtooth";
        } else {
          osc.setPeriodicWave(d === 0 ? assets.pulse25 : assets.pulse50);
        }
        osc.frequency.setValueAtTime(f, time);
        osc.detune.value = detunes[d];
        osc.connect(filt);
        osc.start(time);
        osc.stop(end + 0.08);
      }
    }
  }

  // ==================== DRUM SYNTHESIZER ====================
  function playKick(graph, time, vol, punch = 1.0) {
    const { ctx } = graph;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(148 * punch, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.078);

    env.gain.setValueAtTime(vol * 1.25, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    osc.connect(env);
    env.connect(graph.drumBus);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  function playSnare(graph, time, vol, style = "snare") {
    const { ctx, assets } = graph;
    // Noise burst
    const hits = style === "clap" ? [0, 0.011] : [0];
    for (let i = 0; i < hits.length; i++) {
      const t = time + hits[i];
      const src = ctx.createBufferSource();
      src.buffer = assets.noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = style === "clap" ? "bandpass" : "highpass";
      filt.frequency.value = style === "clap" ? 1800 : 1250;
      filt.Q.value = style === "clap" ? 1.1 : 0.7;

      const env = ctx.createGain();
      const dur = style === "gated" ? 0.22 : style === "clap" ? 0.14 : 0.12;
      env.gain.setValueAtTime(vol * (style === "clap" ? 0.8 : 0.85), t);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(filt);
      filt.connect(env);
      env.connect(graph.drumBus);
      src.start(t, (i * 0.17) % 1.0, dur + 0.02);
    }

    // Pitched drum body
    if (style !== "clap") {
      const body = ctx.createOscillator();
      const bEnv = ctx.createGain();
      body.type = "triangle";
      body.frequency.setValueAtTime(215, time);
      body.frequency.exponentialRampToValueAtTime(105, time + 0.055);
      bEnv.gain.setValueAtTime(vol * 0.65, time);
      bEnv.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
      body.connect(bEnv);
      bEnv.connect(graph.drumBus);
      body.start(time);
      body.stop(time + 0.1);
    }
  }

  function playHat(graph, time, vol, open = false) {
    const { ctx, assets } = graph;
    const src = ctx.createBufferSource();
    src.buffer = assets.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = "highpass";
    filt.frequency.value = open ? 6200 : 7800;

    const env = ctx.createGain();
    const dur = open ? 0.15 : 0.032;
    env.gain.setValueAtTime(vol * (open ? 0.38 : 0.34), time);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(filt);
    filt.connect(env);
    env.connect(graph.drumBus);
    src.start(time, (time * 3.7) % 1.2, dur + 0.02);
  }

  function playRim(graph, time, vol) {
    const { ctx } = graph;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(920, time);
    osc.frequency.exponentialRampToValueAtTime(420, time + 0.022);
    env.gain.setValueAtTime(vol * 0.45, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
    osc.connect(env);
    env.connect(graph.drumBus);
    osc.start(time);
    osc.stop(time + 0.045);
  }

  function playTom(graph, time, vol, freq = 140) {
    const { ctx } = graph;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, time + 0.11);
    env.gain.setValueAtTime(vol * 0.72, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
    osc.connect(env);
    env.connect(graph.drumBus);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  function playCrash(graph, time, vol) {
    const { ctx, assets } = graph;
    const src = ctx.createBufferSource();
    src.buffer = assets.noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = "highpass";
    filt.frequency.value = 4400;
    const env = ctx.createGain();
    env.gain.setValueAtTime(vol * 0.52, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.95);
    src.connect(filt);
    filt.connect(env);
    env.connect(graph.drumBus);
    src.start(time, 0, 1.0);
  }

  function playRiser(graph, time, durSec, vol) {
    const { ctx, assets } = graph;
    const dur = Math.max(0.5, durSec);
    // Ascending filtered white-noise sweep
    const src = ctx.createBufferSource();
    src.buffer = assets.noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.Q.value = 2.5;
    filt.frequency.setValueAtTime(280, time);
    filt.frequency.exponentialRampToValueAtTime(5800, time + dur * 0.94);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, time);
    env.gain.linearRampToValueAtTime(vol * 0.45, time + dur * 0.92);
    env.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(filt);
    filt.connect(env);
    env.connect(graph.drumBus);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  // ==================== DRUM PATTERN ENGINE (ALL 13 STYLES) ====================
  function scheduleDrums(graph, pattern, stepInBar, barInSec, totalBarsInSec, time, stepDur, vol, sidechain) {
    if (!pattern || pattern === "none" || vol <= 0) return;

    const isLastBar = barInSec === totalBarsInSec - 1;
    let kickHit = false;

    switch (pattern) {
      case "hatsOnly":
        if (stepInBar % 2 === 0) playHat(graph, time, vol * 0.55, stepInBar === 14);
        break;

      case "halfTimeSoft":
        if (stepInBar === 0 || stepInBar === 10) { playKick(graph, time, vol * 0.85, 0.95); kickHit = true; }
        if (stepInBar === 8) playSnare(graph, time, vol * 0.65, "snare");
        if (stepInBar % 2 === 0) playHat(graph, time, vol * 0.45, false);
        break;

      case "halfTimeTrap":
        if (stepInBar === 0 || stepInBar === 10 || (barInSec % 2 === 1 && stepInBar === 14)) {
          playKick(graph, time, vol * 1.05, 1.05);
          kickHit = true;
        }
        if (stepInBar === 8) {
          playSnare(graph, time, vol * 0.95, "clap");
          playSnare(graph, time, vol * 0.55, "snare");
        }
        // Trap hi-hat pattern + 32nd-note micro-rolls on steps 6 & 14
        if (stepInBar % 2 === 0) playHat(graph, time, vol * 0.62, stepInBar === 12);
        if (stepInBar === 6 || stepInBar === 14) {
          playHat(graph, time + stepDur * 0.5, vol * 0.48, false);
        }
        if (isLastBar && stepInBar >= 12) playHat(graph, time, vol * 0.55, false);
        break;

      case "trapDouble":
        if (stepInBar === 0 || stepInBar === 3 || stepInBar === 10 || stepInBar === 14) {
          playKick(graph, time, vol * 1.1, 1.08);
          kickHit = true;
        }
        if (stepInBar === 8) {
          playSnare(graph, time, vol * 1.0, "clap");
          playSnare(graph, time, vol * 0.65, "snare");
        }
        playHat(graph, time, vol * (stepInBar % 2 === 0 ? 0.65 : 0.38), stepInBar === 12);
        if (stepInBar === 7 || stepInBar === 15) {
          playHat(graph, time + stepDur * 0.5, vol * 0.46, false);
        }
        break;

      case "buildSnare": {
        // Classic 4-bar EDM snare buildup with last-beat breathless pause
        const progress = (barInSec * 16 + stepInBar) / Math.max(1, totalBarsInSec * 16);
        const buildVol = vol * (0.45 + progress * 0.65);
        if (barInSec === 0) {
          if (stepInBar % 4 === 0) { playSnare(graph, time, buildVol, "snare"); playKick(graph, time, vol * 0.7); kickHit = true; }
        } else if (barInSec === 1) {
          if (stepInBar % 2 === 0) playSnare(graph, time, buildVol, "snare");
          if (stepInBar % 4 === 0) { playKick(graph, time, vol * 0.72); kickHit = true; }
        } else if (barInSec === 2) {
          playSnare(graph, time, buildVol * (stepInBar % 2 === 0 ? 1.0 : 0.75), "snare");
        } else {
          // Final bar: rapid 16th roll then dramatic pause on beat 4 (steps 12-15)
          if (stepInBar < 12) {
            playSnare(graph, time, buildVol * 1.05, "snare");
            if (stepInBar >= 8) playSnare(graph, time + stepDur * 0.5, buildVol * 0.85, "clap");
          }
        }
        break;
      }

      case "fourOnFloor":
        if (stepInBar % 4 === 0) { playKick(graph, time, vol * 1.02, 1.04); kickHit = true; }
        if (stepInBar === 4 || stepInBar === 12) playSnare(graph, time, vol * 0.82, "clap");
        if (stepInBar % 4 === 2) playHat(graph, time, vol * 0.68, true);
        else if (stepInBar % 2 === 1) playHat(graph, time, vol * 0.34, false);
        if (isLastBar && stepInBar === 14) playSnare(graph, time, vol * 0.6, "snare");
        break;

      case "lofiBoom":
        if (stepInBar === 0 || stepInBar === 7 || stepInBar === 10) { playKick(graph, time, vol * 0.82, 0.85); kickHit = true; }
        if (stepInBar === 4 || stepInBar === 12) playSnare(graph, time, vol * 0.62, "snare");
        if (stepInBar % 2 === 0) playHat(graph, time + (stepInBar % 4 === 2 ? stepDur * 0.14 : 0), vol * 0.42, stepInBar === 14);
        break;

      case "rockDrive":
        if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14) {
          playKick(graph, time, vol * 0.96, 1.0);
          kickHit = true;
        }
        if (stepInBar === 4 || stepInBar === 12) playSnare(graph, time, vol * 0.88, "snare");
        if (stepInBar % 2 === 0) playHat(graph, time, vol * 0.56, stepInBar === 14);
        if (isLastBar && stepInBar >= 12) {
          if (stepInBar === 13) playTom(graph, time, vol * 0.72, 195);
          if (stepInBar === 14) playTom(graph, time, vol * 0.75, 150);
          if (stepInBar === 15) playTom(graph, time, vol * 0.8, 115);
        }
        break;

      case "synthwave":
        if (stepInBar === 0 || stepInBar === 8 || (barInSec % 2 === 1 && stepInBar === 10)) {
          playKick(graph, time, vol * 1.0, 1.02);
          kickHit = true;
        }
        if (stepInBar === 4 || stepInBar === 12) playSnare(graph, time, vol * 0.9, "gated");
        playHat(graph, time, vol * (stepInBar % 2 === 0 ? 0.5 : 0.28), stepInBar === 14);
        if (isLastBar && stepInBar === 13) playTom(graph, time, vol * 0.68, 165);
        if (isLastBar && stepInBar === 15) playTom(graph, time, vol * 0.72, 120);
        break;

      case "funkBreak":
        if (stepInBar === 0 || stepInBar === 3 || stepInBar === 10) { playKick(graph, time, vol * 0.95, 1.02); kickHit = true; }
        if (stepInBar === 4 || stepInBar === 12) playSnare(graph, time, vol * 0.85, "snare");
        if (stepInBar === 7 || stepInBar === 15) playSnare(graph, time, vol * 0.34, "snare"); // ghost notes!
        playHat(graph, time, vol * (stepInBar % 2 === 0 ? 0.54 : 0.3), stepInBar === 10);
        break;

      case "bossaSwing":
        if (stepInBar === 0 || stepInBar === 3 || stepInBar === 8 || stepInBar === 11) {
          playKick(graph, time, vol * 0.72, 0.88);
          kickHit = true;
        }
        if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6 || stepInBar === 10 || stepInBar === 12) {
          playRim(graph, time, vol * 0.62);
        }
        if (stepInBar % 2 === 0) playHat(graph, time + (stepInBar % 4 === 2 ? stepDur * 0.12 : 0), vol * 0.34, false);
        break;

      case "bossDouble":
        if (stepInBar === 0 || stepInBar === 2 || stepInBar === 6 || stepInBar === 8 || stepInBar === 10 || stepInBar === 14) {
          playKick(graph, time, vol * 0.98, 1.06);
          kickHit = true;
        }
        if (stepInBar === 4 || stepInBar === 12) playSnare(graph, time, vol * 0.92, "snare");
        playHat(graph, time, vol * (stepInBar % 2 === 0 ? 0.55 : 0.34), stepInBar === 14);
        if (isLastBar && stepInBar >= 12) {
          playTom(graph, time, vol * 0.72, 230 - (stepInBar - 12) * 32);
        }
        break;
    }

    if (kickHit && sidechain > 0) {
      triggerSidechain(graph, time, sidechain, stepDur * 2.4);
    }
  }

  // ==================== SINGLE-STEP SCHEDULER (SHARED BY LIVE & WAV EXPORT) ====================
  function scheduleStep(graph, compiled, globalStep, time) {
    const { track, stepDur } = compiled;
    const timbre = track.timbre;
    const block = findBlockAtStep(compiled, globalStep);
    const sec = block.sec;
    const stepInSec = globalStep - block.startStep;
    const barInSec = Math.floor(stepInSec / 16);
    const stepInBar = stepInSec % 16;
    const chordList = sec.chords && sec.chords.length ? sec.chords : null;
    const curChord = chordList ? chordList[barInSec % chordList.length] : null;

    // 1. Section entrance effects (Crash & Riser)
    if (stepInSec === 0) {
      if (sec.crash) playCrash(graph, time, timbre.drumVol);
      if (sec.riser) playRiser(graph, time, (sec.bars || 4) * 16 * stepDur, timbre.drumVol);
    }

    // 2. Pad / Future-Bass Chords
    if (curChord && sec.pad && sec.pad !== "none" && timbre.pad !== "none") {
      if (sec.pad === "futureChop") {
        // Marshmello-style bouncy syncopated Future-Bass chord chops (beats: 0, 3, 6, 8, 11, 14)
        const chopMap = { 0: 2.6, 3: 2.5, 6: 1.8, 8: 2.6, 11: 2.5, 14: 1.8 };
        if (chopMap[stepInBar]) {
          playPadChord(graph, curChord, time, chopMap[stepInBar] * stepDur, timbre.padVol, timbre.pad, "futureChop");
        }
      } else if (sec.pad === "offbeatStab") {
        if (stepInBar === 2 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14) {
          playPadChord(graph, curChord, time, 1.5 * stepDur, timbre.padVol, timbre.pad, "offbeatStab");
        }
      } else if (sec.pad === "pump") {
        if (stepInBar === 0 || stepInBar === 8) {
          playPadChord(graph, curChord, time, 7.6 * stepDur, timbre.padVol, timbre.pad, "pump");
        }
      } else if (sec.pad === "soft") {
        if (stepInBar === 0) {
          playPadChord(graph, curChord, time, 15.5 * stepDur, timbre.padVol * 0.85, timbre.pad, "soft");
        }
      }
    }

    // 3. Arpeggiator
    if (curChord && sec.arp) {
      const n = curChord.length;
      let arpTok = null;
      let arpOctShift = 1; // sparkle one octave above chord
      if (sec.arp === "up16") {
        arpTok = curChord[stepInBar % n];
      } else if (sec.arp === "upDown16") {
        const cycle = Math.max(1, n * 2 - 2);
        const pos = stepInBar % cycle;
        const idx = pos < n ? pos : cycle - pos;
        arpTok = curChord[idx];
      } else if (sec.arp === "fast16") {
        arpTok = curChord[(stepInBar * 2 + (barInSec % 2)) % n];
      } else if (sec.arp === "sparkle8") {
        if (stepInBar % 2 === 0) arpTok = curChord[(stepInBar / 2) % n];
      } else if (sec.arp === "up8") {
        if (stepInBar % 2 === 0) {
          arpTok = curChord[(stepInBar / 2) % n];
          arpOctShift = 0;
        }
      }
      if (arpTok) {
        const baseFreq = noteToFreq(arpTok);
        const freq = arpOctShift ? baseFreq * 2 : baseFreq;
        const dur = (sec.arp === "sparkle8" || sec.arp === "up8") ? stepDur * 1.45 : stepDur * 0.72;
        playLeadVoice(graph, freq, time, dur, timbre.arpVol, timbre.arp || "pulse12", true, false);
      }
    }

    // 4. Main Lead Melody
    if (sec.lead && sec.lead.length) {
      const idx = stepInSec % sec.lead.length;
      const tok = sec.lead[idx];
      if (tok && tok !== "." && tok !== "~") {
        const hold = countHoldSteps(sec.lead, idx);
        const freq = noteToFreq(tok);
        playLeadVoice(
          graph,
          freq,
          time,
          hold * stepDur * 0.92,
          timbre.leadVol,
          timbre.lead || "pulse12",
          true,
          hold >= 3
        );
      }
    }

    // 5. Counter-Melody / Harmony
    if (sec.counter && sec.counter.length) {
      const idx = stepInSec % sec.counter.length;
      const tok = sec.counter[idx];
      if (tok && tok !== "." && tok !== "~") {
        const hold = countHoldSteps(sec.counter, idx);
        const freq = noteToFreq(tok);
        playLeadVoice(
          graph,
          freq,
          time,
          hold * stepDur * 0.88,
          timbre.leadVol * 0.56,
          timbre.counter || "pulse25",
          true,
          false
        );
      }
    }

    // 6. Bassline
    if (sec.bass && sec.bass.length) {
      const idx = stepInSec % sec.bass.length;
      const tok = sec.bass[idx];
      if (tok && tok !== "." && tok !== "~") {
        const hold = countHoldSteps(sec.bass, idx);
        const freq = noteToFreq(tok);
        playBassVoice(graph, freq, time, hold * stepDur * 0.92, timbre.bassVol, timbre.bass || "nesTri");
      }
    }

    // 7. Drums & Sidechain Trigger
    scheduleDrums(
      graph,
      sec.drums,
      stepInBar,
      barInSec,
      sec.bars || 4,
      time,
      stepDur,
      timbre.drumVol,
      sec.pad === "pump" || sec.pad === "futureChop" ? timbre.sidechain : timbre.sidechain * 0.35
    );
  }

  // ==================== WAV ENCODER (16-BIT STEREO PCM FROM FLOAT ARRAYS) ====================
  function floatChannelsToWavBlob(left, right, sampleRate) {
    const numChannels = 2;
    const length = left.length;
    const bytesPerSample = 2;
    const blockAlign = numChannels * bytesPerSample;
    const dataSize = length * blockAlign;
    const wavBuf = new ArrayBuffer(44 + dataSize);
    const view = new DataView(wavBuf);

    function writeStr(offset, str) {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    }

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let i = 0; i < length; i++) {
      // Soft-limit overlap-add peaks cleanly without harsh clipping
      const sL = Math.max(-1, Math.min(1, left[i]));
      const sR = Math.max(-1, Math.min(1, right[i]));
      view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
      view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
      offset += 4;
    }
    return new Blob([wavBuf], { type: "audio/wav" });
  }

  // ==================== PLAYER & SEQUENCER CONTROLLER ====================
  const tracks = (C && C.bgmTracks) ? C.bgmTracks : [];
  const compiledMap = new Map();
  tracks.forEach((t) => compiledMap.set(t.id, compileTrack(t)));

  let liveCtx = null;
  let liveGraph = null;
  let schedulerTimer = null;
  let vizRafId = null;
  let uiTickerId = null;

  let isPlaying = false;
  let userPaused = false;
  let currentTrackId = tracks[0] ? tracks[0].id : null;
  let currentStep = 0;
  let nextStepTime = 0;
  let isSeeking = false;
  let isExporting = false;

  // For smooth progress display between scheduled steps
  let lastStepAnchor = 0;
  let lastStepTimeAnchor = 0;

  function getCompiled(id = currentTrackId) {
    return compiledMap.get(id) || (tracks[0] ? compiledMap.get(tracks[0].id) : null);
  }

  function getVolume() {
    if (CO.state && typeof CO.state.bgmVolume === "number") return CO.state.bgmVolume;
    return 0.65;
  }

  function getLoopMode() {
    if (CO.state && (CO.state.bgmLoopMode === "single" || CO.state.bgmLoopMode === "playlist")) {
      return CO.state.bgmLoopMode;
    }
    return "single";
  }

  function getAutoScene() {
    return !!(CO.state && CO.state.bgmAutoScene);
  }

  function ensureLiveGraph() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!liveCtx) {
      liveCtx = new AudioCtx();
    }
    if (liveCtx.state === "suspended") {
      liveCtx.resume().catch(() => {});
    }
    const comp = getCompiled();
    const delayTime = comp ? comp.stepDur * 3 : 0.21; // dotted-8th stereo echo
    const delayWet = comp ? comp.track.timbre.delayWet : 0.2;
    if (!liveGraph) {
      liveGraph = createAudioGraph(liveCtx, getVolume(), delayTime, delayWet, true);
    } else {
      liveGraph.masterGain.gain.setTargetAtTime(getVolume(), liveCtx.currentTime, 0.03);
      liveGraph.delayNode.delayTime.setTargetAtTime(Math.min(0.45, Math.max(0.12, delayTime)), liveCtx.currentTime, 0.04);
      liveGraph.delayWetGain.gain.setTargetAtTime(delayWet ?? 0.2, liveCtx.currentTime, 0.04);
    }
    return liveGraph;
  }

  function getVisibleTracks() {
    const unlocked = !!(CO.state && CO.state.bgmSecretUnlocked);
    return tracks.filter((t) => !t.secret || unlocked);
  }

  function spawnBirthdayConfetti() {
    const dlg = $("bgm-dialog");
    if (!dlg) return;
    const old = dlg.querySelector(".bgm-confetti-layer");
    if (old) old.remove();
    const layer = document.createElement("div");
    layer.className = "bgm-confetti-layer";
    layer.setAttribute("aria-hidden", "true");
    const colors = ["#fbbf24", "#38bdf8", "#3de0a8", "#fb5678", "#a855f7", "#ffffff"];
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement("span");
      bit.className = "bgm-confetti-bit";
      bit.style.left = `${(i * 2.8 + (i % 5) * 3) % 98}%`;
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = `${(i % 9) * 0.06}s`;
      bit.style.animationDuration = `${1.4 + (i % 5) * 0.25}s`;
      layer.appendChild(bit);
    }
    dlg.appendChild(layer);
    window.setTimeout(() => layer.remove(), 2600);
  }

  function unlockAndPlayBirthdaySecret() {
    const secret = tracks.find((t) => t.id === "gemini_bday_8bit");
    if (!secret) return;
    const firstTime = !(CO.state && CO.state.bgmSecretUnlocked);
    if (CO.state) {
      CO.state.bgmSecretUnlocked = true;
      CO.saveGame();
    }
    selectTrack(secret.id, true);
    spawnBirthdayConfetti();
    const statusEl = $("bgm-export-status");
    if (statusEl) {
      statusEl.textContent = "🎂 12·06 隐藏彩蛋曲已点亮！祝 Gemini 三岁生日快乐 · 01:52 之后还有升调大合唱 Drop！";
    }
    if (firstTime && CO.toast) {
      CO.toast("🎂 解锁 12·06 隐藏彩蛋曲！", "《Happy Birthday, Cloud-Ops!》8-Bit 派对电音版已加入点唱机曲库！", "ach");
    }
    renderJukeboxUI();
  }

  function schedulerTick() {
    if (!isPlaying || !liveCtx || !liveGraph) return;
    let comp = getCompiled();
    if (!comp) return;

    const lookAhead = 0.14;
    while (nextStepTime < liveCtx.currentTime + lookAhead) {
      if (currentStep >= comp.totalSteps) {
        const activeList = getVisibleTracks();
        if (getLoopMode() === "playlist" && activeList.length > 1) {
          const curIdx = activeList.findIndex((t) => t.id === currentTrackId);
          const nextTrack = activeList[(curIdx + 1 + activeList.length) % activeList.length];
          currentTrackId = nextTrack.id;
          if (CO.state) {
            CO.state.bgmTrackId = currentTrackId;
            CO.saveGame();
          }
          comp = getCompiled(currentTrackId);
          liveGraph.delayNode.delayTime.setTargetAtTime(
            Math.min(0.45, Math.max(0.12, comp.stepDur * 3)),
            nextStepTime,
            0.04
          );
          liveGraph.delayWetGain.gain.setTargetAtTime(comp.track.timbre.delayWet ?? 0.2, nextStepTime, 0.04);
          currentStep = 0;
          window.setTimeout(renderJukeboxUI, 0);
        } else {
          // Seamless 3-minute loop back to step 0
          currentStep = 0;
        }
      }

      scheduleStep(liveGraph, comp, currentStep, nextStepTime);
      lastStepAnchor = currentStep;
      lastStepTimeAnchor = nextStepTime;
      nextStepTime += comp.stepDur;
      currentStep++;
    }
  }

  function getPlaybackSec() {
    const comp = getCompiled();
    if (!comp) return 0;
    if (!isPlaying || !liveCtx) {
      return Math.min(comp.durationSec, currentStep * comp.stepDur);
    }
    const delta = Math.max(0, liveCtx.currentTime - lastStepTimeAnchor);
    const est = lastStepAnchor * comp.stepDur + delta;
    return Math.max(0, Math.min(comp.durationSec, est));
  }

  function startPlayback() {
    const graph = ensureLiveGraph();
    if (!graph) return false;
    const comp = getCompiled();
    if (!comp) return false;

    isPlaying = true;
    userPaused = false;
    nextStepTime = liveCtx.currentTime + 0.05;
    lastStepAnchor = currentStep;
    lastStepTimeAnchor = nextStepTime;

    if (schedulerTimer) window.clearInterval(schedulerTimer);
    schedulerTimer = window.setInterval(schedulerTick, 25);
    schedulerTick();

    startProgressTicker();
    updateHudButton();
    renderJukeboxUI();
    ensureVisualizerRunning();
    return true;
  }

  function pausePlayback(byUser = true) {
    isPlaying = false;
    if (byUser) userPaused = true;
    if (schedulerTimer) {
      window.clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    // Keep currentStep right at current position so resume continues smoothly
    const comp = getCompiled();
    if (comp) {
      currentStep = Math.min(comp.totalSteps - 1, Math.floor(getPlaybackSec() / comp.stepDur));
    }
    stopProgressTicker();
    updateHudButton();
    renderJukeboxUI();
  }

  function togglePlayback() {
    if (isPlaying) pausePlayback(true);
    else startPlayback();
  }

  function selectTrack(id, autoPlay = true) {
    if (!compiledMap.has(id)) return;
    const wasPlaying = isPlaying;
    currentTrackId = id;
    currentStep = 0;
    if (CO.state) {
      CO.state.bgmTrackId = id;
      CO.saveGame();
    }
    if (autoPlay || wasPlaying) {
      if (liveGraph && liveCtx) {
        const comp = getCompiled(id);
        liveGraph.delayNode.delayTime.setTargetAtTime(
          Math.min(0.45, Math.max(0.12, comp.stepDur * 3)),
          liveCtx.currentTime,
          0.03
        );
        liveGraph.delayWetGain.gain.setTargetAtTime(comp.track.timbre.delayWet ?? 0.2, liveCtx.currentTime, 0.03);
      }
      startPlayback();
    } else {
      updateHudButton();
      renderJukeboxUI();
    }
  }

  function nextTrack(autoPlay = true) {
    const activeList = getVisibleTracks();
    if (!activeList.length) return;
    const idx = activeList.findIndex((t) => t.id === currentTrackId);
    const next = activeList[(idx + 1 + activeList.length) % activeList.length];
    selectTrack(next.id, autoPlay);
  }

  function prevTrack(autoPlay = true) {
    const activeList = getVisibleTracks();
    if (!activeList.length) return;
    const idx = activeList.findIndex((t) => t.id === currentTrackId);
    const prev = activeList[(idx - 1 + activeList.length) % activeList.length];
    selectTrack(prev.id, autoPlay);
  }

  function seekToSec(sec) {
    const comp = getCompiled();
    if (!comp) return;
    const clamped = Math.max(0, Math.min(comp.durationSec - comp.stepDur, sec));
    currentStep = Math.floor(clamped / comp.stepDur);
    if (isPlaying && liveCtx) {
      nextStepTime = liveCtx.currentTime + 0.04;
      lastStepAnchor = currentStep;
      lastStepTimeAnchor = nextStepTime;
    }
    updateProgressDom();
  }

  function setVolume(vol) {
    const v = Math.max(0, Math.min(1, Number(vol)));
    if (CO.state) {
      CO.state.bgmVolume = v;
      CO.saveGame();
    }
    if (liveGraph && liveCtx) {
      liveGraph.masterGain.gain.setTargetAtTime(v, liveCtx.currentTime, 0.02);
    }
    const volText = $("bgm-vol-val");
    if (volText) volText.textContent = `${Math.round(v * 100)}%`;
  }

  function toggleLoopMode() {
    const next = getLoopMode() === "single" ? "playlist" : "single";
    if (CO.state) {
      CO.state.bgmLoopMode = next;
      CO.saveGame();
    }
    renderJukeboxUI();
  }

  function toggleAutoScene() {
    const next = !getAutoScene();
    if (CO.state) {
      CO.state.bgmAutoScene = next;
      CO.saveGame();
    }
    renderJukeboxUI();
    if (next && isPlaying) {
      syncScene(CO.state.phase, CO.state.chapterIdx, false);
    }
  }

  function getRecommendedTrackForScene(phase, chapterIdx, isBoss) {
    if (phase === "title") return "alone_8bit";
    if (phase === "incident" || isBoss) return "p0_final_boss";
    if (phase === "office") return "coffee_break_bossa";
    const ch = Number(chapterIdx) || 0;
    if (ch <= 1) return "garage_sunset";
    if (ch <= 4 || ch === 22 || ch === 24) return "root_shell_rush";
    if (ch <= 8 || ch === 23 || ch === 25) return "nginx_neon_drift";
    if (ch <= 11 || ch === 29) return "blue_whale_voyage";
    if (ch <= 15 || (ch >= 30 && ch <= 33)) return "cluster_hyperdrive";
    if (ch <= 18 || (ch >= 26 && ch <= 28)) return "pipeline_groove";
    if (ch <= 20 || ch === 34) return "midnight_grafana";
    return "p0_final_boss";
  }

  function syncScene(phase, chapterIdx, isBoss = false) {
    if (!getAutoScene() || !isPlaying) return;
    const targetId = getRecommendedTrackForScene(phase, chapterIdx, isBoss);
    if (targetId && targetId !== currentTrackId) {
      selectTrack(targetId, true);
    }
  }

  // ==================== OFFLINE 3-MINUTE WAV EXPORT ====================
  async function exportCurrentTrackWav() {
    if (isExporting) return;
    const comp = getCompiled();
    if (!comp) return;
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const statusEl = $("bgm-export-status");
    const btn = $("bgm-export-wav");

    if (!OfflineCtx) {
      if (statusEl) statusEl.textContent = "⚠️ 当前浏览器不支持离线 WAV 渲染。";
      return;
    }

    isExporting = true;
    if (btn) btn.disabled = true;
    if (statusEl) statusEl.textContent = `⏳ 正在渲染《${comp.track.title}》(${formatTime(comp.durationSec)}) 为 16-bit WAV...`;

    try {
      // Chunked section-by-section OfflineAudioContext overlap-add rendering:
      // Keeps per-graph node count tiny (~150 nodes) so a full 3-min track renders in ~1-2s!
      const sampleRate = 22050;
      const tailSec = 0.7;
      const totalSamples = Math.ceil((comp.durationSec + tailSec) * sampleRate);
      const outL = new Float32Array(totalSamples);
      const outR = new Float32Array(totalSamples);
      const blocks = comp.blocks;

      for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
        const blk = blocks[bIdx];
        const blockSteps = blk.endStep - blk.startStep;
        const blockDur = blockSteps * comp.stepDur;
        const chunkSamples = Math.ceil((blockDur + tailSec) * sampleRate);
        const offCtx = new OfflineCtx(2, chunkSamples, sampleRate);
        const offGraph = createAudioGraph(
          offCtx,
          0.9,
          comp.stepDur * 3,
          comp.track.timbre.delayWet,
          false
        );

        for (let s = blk.startStep; s < blk.endStep; s++) {
          const localTime = (s - blk.startStep) * comp.stepDur;
          scheduleStep(offGraph, comp, s, localTime);
        }

        const rendered = await offCtx.startRendering();
        const chL = rendered.getChannelData(0);
        const chR = rendered.getChannelData(1);
        const dstStart = Math.round(blk.startStep * comp.stepDur * sampleRate);
        const copyLen = Math.min(chL.length, totalSamples - dstStart);
        for (let i = 0; i < copyLen; i++) {
          outL[dstStart + i] += chL[i];
          outR[dstStart + i] += chR[i];
        }

        if (statusEl && (bIdx % 3 === 2 || bIdx === blocks.length - 1)) {
          const pct = Math.round(((bIdx + 1) / blocks.length) * 100);
          statusEl.textContent = `⏳ 正在渲染《${comp.track.title}》(${formatTime(comp.durationSec)}) ... ${pct}%`;
        }
      }

      const blob = floatChannelsToWavBlob(outL, outR, sampleRate);
      const url = URL.createObjectURL(blob);
      const baseId = comp.track.id.endsWith("_8bit") ? comp.track.id : `${comp.track.id}_8bit`;
      const safeName = `${String(comp.track.num).padStart(2, "0")}_${baseId}.wav`;
      const a = document.createElement("a");
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);

      if (statusEl) statusEl.textContent = `✅ 已导出 ${safeName}（${formatTime(comp.durationSec)} 完整循环版）`;
    } catch (err) {
      if (statusEl) statusEl.textContent = `⚠️ 导出失败：${err.message || err}`;
    } finally {
      isExporting = false;
      if (btn) btn.disabled = false;
    }
  }

  // ==================== UI, PROGRESS BAR & 24-BAR PIXEL SPECTRUM ====================
  function updateHudButton() {
    const btn = $("btn-open-bgm");
    if (!btn) return;
    btn.classList.toggle("is-playing", isPlaying);
    const comp = getCompiled();
    const label = comp ? `正在播放：#${comp.track.num} ${comp.track.title}` : "8-Bit 音乐点唱机";
    btn.title = isPlaying ? `${label}（点击打开点唱机）` : "打开 8-Bit 音乐点唱机（10 首 3 分钟循环 BGM）";
  }

  function startProgressTicker() {
    stopProgressTicker();
    uiTickerId = window.setInterval(updateProgressDom, 220);
  }

  function stopProgressTicker() {
    if (uiTickerId) {
      window.clearInterval(uiTickerId);
      uiTickerId = null;
    }
  }

  function updateProgressDom() {
    const dlg = $("bgm-dialog");
    if (!dlg || !dlg.open) return;
    const comp = getCompiled();
    if (!comp) return;

    const curSec = getPlaybackSec();
    const curEl = $("bgm-cur-time");
    const totEl = $("bgm-tot-time");
    const seekEl = $("bgm-seek");
    const secBadge = $("bgm-section-badge");

    if (curEl) curEl.textContent = formatTime(curSec);
    if (totEl) totEl.textContent = formatTime(comp.durationSec);
    if (seekEl && !isSeeking) {
      seekEl.max = String(Math.floor(comp.durationSec));
      seekEl.value = String(Math.floor(curSec));
    }
    if (secBadge) {
      const stepIdx = Math.min(comp.totalSteps - 1, Math.floor(curSec / comp.stepDur));
      const blk = findBlockAtStep(comp, stepIdx);
      secBadge.textContent = `段落 ${blk.index + 1}/${comp.blocks.length} · ${blk.name.toUpperCase()}`;
    }
  }

  function stopVisualizer() {
    if (vizRafId) {
      window.cancelAnimationFrame(vizRafId);
      vizRafId = null;
    }
  }

  function ensureVisualizerRunning() {
    const dlg = $("bgm-dialog");
    const canvas = $("bgm-viz");
    if (!dlg || !dlg.open || !canvas) {
      stopVisualizer();
      return;
    }
    if (vizRafId) return;

    const c2d = canvas.getContext("2d");
    const bars = 24;
    const freqData = new Uint8Array(128);
    let idleTick = 0;

    function drawFrame() {
      if (!dlg.open) {
        vizRafId = null;
        return;
      }
      const w = canvas.width;
      const h = canvas.height;
      c2d.fillStyle = "#080c18";
      c2d.fillRect(0, 0, w, h);

      // Subtle CRT grid lines
      c2d.fillStyle = "rgba(56, 189, 248, 0.08)";
      for (let y = 12; y < h; y += 12) c2d.fillRect(0, y, w, 1);

      const comp = getCompiled();
      const accent = comp ? comp.track.accent : "#38bdf8";

      if (isPlaying && liveGraph && liveGraph.analyser) {
        liveGraph.analyser.getByteFrequencyData(freqData);
      } else {
        idleTick += 0.04;
      }

      const barW = Math.floor((w - 16) / bars);
      for (let i = 0; i < bars; i++) {
        let level = 0;
        if (isPlaying && liveGraph && liveGraph.analyser) {
          // Focus on musical frequency bins (1..68)
          const bin = Math.min(freqData.length - 1, 1 + Math.floor(i * 2.6));
          level = freqData[bin] / 255;
        } else {
          level = 0.08 + 0.05 * Math.sin(idleTick + i * 0.45);
        }

        const blocks = Math.max(1, Math.round(level * 11));
        const x = 8 + i * barW;
        for (let b = 0; b < blocks; b++) {
          const y = h - 6 - (b + 1) * 6;
          if (b >= 9) c2d.fillStyle = "#fb5678";
          else if (b >= 6) c2d.fillStyle = "#fbbf24";
          else c2d.fillStyle = accent;
          c2d.fillRect(x + 1, y, barW - 3, 4);
        }
      }

      vizRafId = window.requestAnimationFrame(drawFrame);
    }

    vizRafId = window.requestAnimationFrame(drawFrame);
  }

  function renderJukeboxUI() {
    const comp = getCompiled();
    if (!comp) return;
    const t = comp.track;

    const titleEl = $("bgm-now-title");
    const subEl = $("bgm-now-sub");
    const metaEl = $("bgm-now-meta");
    const playBtn = $("bgm-play-btn");
    const loopBtn = $("bgm-loop-btn");
    const autoBtn = $("bgm-autoscene-btn");
    const volSlider = $("bgm-vol");
    const volVal = $("bgm-vol-val");
    const deck = $("bgm-deck");

    if (deck) deck.style.setProperty("--track-accent", t.accent || "#38bdf8");
    const prefix = t.secret ? "🎂 SP" : `#${String(t.num).padStart(2, "0")}`;
    if (titleEl) titleEl.textContent = `${prefix}  ${t.title}`;
    if (subEl) subEl.textContent = t.subtitle;
    if (metaEl) {
      metaEl.innerHTML = [
        `<span class="bgm-tag">${CO.escapeHtml(t.genre)}</span>`,
        `<span class="bgm-tag">${t.bpm} BPM</span>`,
        `<span class="bgm-tag">${CO.escapeHtml(t.key)}</span>`,
        `<span class="bgm-tag">${formatTime(comp.durationSec)} 循环</span>`,
        `<span class="bgm-tag bgm-tag-scene">${CO.escapeHtml(t.sceneTag)}</span>`,
      ].join("");
    }
    if (playBtn) {
      playBtn.textContent = isPlaying ? "⏸ 暂停" : "▶ 播放";
      playBtn.classList.toggle("btn-amber", isPlaying);
      playBtn.classList.toggle("btn-emerald", !isPlaying);
    }
    if (loopBtn) {
      const isSingle = getLoopMode() === "single";
      loopBtn.textContent = isSingle ? "🔂 单曲循环" : "🔁 10首连播";
      loopBtn.setAttribute("aria-pressed", String(isSingle));
    }
    if (autoBtn) {
      const on = getAutoScene();
      autoBtn.textContent = on ? "🎬 随场景切歌：开" : "🎬 随场景切歌：关";
      autoBtn.setAttribute("aria-pressed", String(on));
      autoBtn.classList.toggle("btn-cyan", on);
      autoBtn.classList.toggle("btn-slate", !on);
    }
    if (volSlider) volSlider.value = String(getVolume());
    if (volVal) volVal.textContent = `${Math.round(getVolume() * 100)}%`;

    updateProgressDom();

    // Render playlist (10 main tracks + unlocked secret birthday track)
    const listEl = $("bgm-track-list");
    const secretBtn = $("bgm-secret-cake-btn");
    const unlocked = !!(CO.state && CO.state.bgmSecretUnlocked);
    if (secretBtn) {
      secretBtn.classList.toggle("unlocked", unlocked);
      secretBtn.title = unlocked
        ? "播放 12·06 隐藏彩蛋曲：《Happy Birthday, Cloud-Ops!》"
        : "12·06 神秘生日彩蛋 · 点我或在点唱机里键入 1206 试试！";
    }
    if (listEl) {
      const visible = getVisibleTracks();
      listEl.innerHTML = visible
        .map((tr) => {
          const c = compiledMap.get(tr.id);
          const active = tr.id === currentTrackId;
          const badge = tr.id === "alone_8bit"
            ? `<span class="bgm-hot-badge">🔥 棉花糖风</span>`
            : tr.secret
            ? `<span class="bgm-secret-badge">🎉 12·06彩蛋</span>`
            : "";
          const rowNum = active && isPlaying ? "♫" : (tr.badgeNum || String(tr.num).padStart(2, "0"));
          return `
            <button type="button" class="bgm-track-row${tr.secret ? " is-secret" : ""}${active ? " active" : ""}${active && isPlaying ? " playing" : ""}"
              data-track-id="${CO.escapeHtml(tr.id)}" style="--row-accent:${tr.accent}">
              <span class="bgm-row-num">${rowNum}</span>
              <span class="bgm-row-main">
                <strong class="bgm-row-title">${CO.escapeHtml(tr.title)}</strong>
                <small class="bgm-row-sub">${CO.escapeHtml(tr.subtitle)} · ${CO.escapeHtml(tr.mood)}</small>
              </span>
              <span class="bgm-row-meta">
                <span class="bgm-row-tags">${badge}<span class="bgm-row-genre">${CO.escapeHtml(tr.genre)}</span></span>
                <span class="bgm-row-dur">${formatTime(c.durationSec)} · ${tr.bpm} BPM</span>
              </span>
            </button>
          `;
        })
        .join("");
    }
  }

  function openJukebox(autoStartTrackId = null) {
    const dlg = $("bgm-dialog");
    if (!dlg) return;
    if (autoStartTrackId && compiledMap.has(autoStartTrackId)) {
      selectTrack(autoStartTrackId, true);
    }
    renderJukeboxUI();
    if (!dlg.open) dlg.showModal();
    ensureVisualizerRunning();
  }

  function initUI() {
    if (CO.state && CO.state.bgmTrackId && compiledMap.has(CO.state.bgmTrackId)) {
      currentTrackId = CO.state.bgmTrackId;
    }

    const dlg = $("bgm-dialog");
    if (dlg) {
      dlg.addEventListener("close", () => {
        stopVisualizer();
      });
    }

    const playBtn = $("bgm-play-btn");
    if (playBtn) playBtn.addEventListener("click", () => togglePlayback());

    const prevBtn = $("bgm-prev-btn");
    if (prevBtn) prevBtn.addEventListener("click", () => prevTrack(true));

    const nextBtn = $("bgm-next-btn");
    if (nextBtn) nextBtn.addEventListener("click", () => nextTrack(true));

    const loopBtn = $("bgm-loop-btn");
    if (loopBtn) loopBtn.addEventListener("click", () => toggleLoopMode());

    const autoBtn = $("bgm-autoscene-btn");
    if (autoBtn) autoBtn.addEventListener("click", () => toggleAutoScene());

    const exportBtn = $("bgm-export-wav");
    if (exportBtn) exportBtn.addEventListener("click", () => exportCurrentTrackWav());

    const secretBtn = $("bgm-secret-cake-btn");
    if (secretBtn) secretBtn.addEventListener("click", () => unlockAndPlayBirthdaySecret());

    // Hidden keyboard code "1206" while Jukebox is open unlocks the Birthday Remix!
    let keyBuf = "";
    window.addEventListener("keydown", (e) => {
      if (!dlg || !dlg.open) return;
      if (/^[0-9]$/.test(e.key)) {
        keyBuf = (keyBuf + e.key).slice(-4);
        if (keyBuf === "1206") {
          keyBuf = "";
          unlockAndPlayBirthdaySecret();
        }
      }
    });

    const volSlider = $("bgm-vol");
    if (volSlider) {
      volSlider.addEventListener("input", (e) => setVolume(e.target.value));
    }

    const seekSlider = $("bgm-seek");
    if (seekSlider) {
      seekSlider.addEventListener("pointerdown", () => { isSeeking = true; });
      seekSlider.addEventListener("input", (e) => {
        const curEl = $("bgm-cur-time");
        if (curEl) curEl.textContent = formatTime(Number(e.target.value));
      });
      seekSlider.addEventListener("change", (e) => {
        isSeeking = false;
        seekToSec(Number(e.target.value));
      });
    }

    const listEl = $("bgm-track-list");
    if (listEl) {
      listEl.addEventListener("click", (e) => {
        const row = e.target.closest(".bgm-track-row");
        if (!row) return;
        const id = row.dataset.trackId;
        if (id === currentTrackId) togglePlayback();
        else selectTrack(id, true);
      });
    }

    updateHudButton();
    renderJukeboxUI();
  }

  CO.bgm = {
    initUI,
    openJukebox,
    play: startPlayback,
    pause: () => pausePlayback(true),
    toggle: togglePlayback,
    selectTrack,
    next: () => nextTrack(true),
    prev: () => prevTrack(true),
    seekToSec,
    setVolume,
    toggleLoopMode,
    toggleAutoScene,
    syncScene,
    exportCurrentTrackWav,
    unlockBirthdaySecret: unlockAndPlayBirthdaySecret,
    autoStartOnGameEnter() {
      // Gentle UX: start BGM upon user's Start/Continue click unless user explicitly paused
      if (!isPlaying && !userPaused) {
        startPlayback();
      }
    },
    getTracksInfo(includeSecret = false) {
      return tracks
        .filter((t) => includeSecret || !t.secret)
        .map((t) => {
          const c = compiledMap.get(t.id);
          return {
            id: t.id,
            num: t.num,
            secret: !!t.secret,
            title: t.title,
            bpm: t.bpm,
            totalBars: c.totalBars,
            durationSec: Math.round(c.durationSec * 10) / 10,
            durationStr: formatTime(c.durationSec),
          };
        });
    },
    getStatus() {
      const comp = getCompiled();
      return {
        isPlaying,
        currentTrackId,
        currentSec: Math.round(getPlaybackSec() * 10) / 10,
        durationSec: comp ? Math.round(comp.durationSec * 10) / 10 : 0,
        loopMode: getLoopMode(),
        autoScene: getAutoScene(),
        volume: getVolume(),
      };
    },
  };
})();
