/* ============================================================================
 * 《机房物语：云端筑梦录》 — 10 首 3 分钟原创 8-Bit / 16-Bit Chiptune BGM 曲库
 * 注：每首均包含完整的多段落编曲（Intro → Verse → Buildup → Drop/Chorus →
 * Breakdown → Bridge → Final Drop → Outro），单曲时长约 3:00，无缝循环！
 * ============================================================================ */
window.CO_CONTENT = window.CO_CONTENT || { chapters: [] };

(() => {
  "use strict";

  // 辅助函数：将空格分隔的 16 分音符乐句字符串转为数组（每小节 16 步；"."休止，"~"延音）
  const p = (str) => str.trim().split(/\s+/);

  // 辅助函数：把 16 步/小节的多个小节拼成完整段落
  const joinBars = (...bars) => bars.flatMap((b) => (typeof b === "string" ? p(b) : b));

  // 辅助函数：根据和弦列表生成指定长度的和弦进行（每个和弦占 1 小节）
  const chords = (...list) => list;

  // 常用音高工具：按半音移调（用于副歌升八度 / 变奏加花，让 3 分钟绝不单调）
  const NOTE_MAP = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  function shiftNote(tok, semis) {
    if (!tok || tok === "." || tok === "~") return tok;
    const m = /^([A-G][#b]?)(-?\d)$/.exec(tok);
    if (!m) return tok;
    const midi = (parseInt(m[2], 10) + 1) * 12 + NOTE_MAP[m[1]] + semis;
    const oct = Math.floor(midi / 12) - 1;
    return NAMES[((midi % 12) + 12) % 12] + oct;
  }
  const octUp = (arr) => arr.map((t) => shiftNote(t, 12));
  const octDown = (arr) => arr.map((t) => shiftNote(t, -12));

  // ============================================================================
  // TRACK 01: Alone in the Server Room（致敬棉花糖 Marshmello《Alone》风格 · 原创 Future 8-Bit）
  // E Major | 142 BPM | 108 Bars = 182.5s (03:02)
  // 标志性特色：高音甜脆 12.5% 脉冲主音 + 强侧链抽吸 Future Bass Supersaw 块状和弦 +
  // 半拍 Trap 808 鼓组 + 1/16 军鼓滚奏 Buildup + 梦幻八音盒 Breakdown + 双重高潮 Drop！
  // ============================================================================
  const t1ChordsMain = chords(
    ["A3", "C#4", "E4", "G#4"], // IVmaj7 (Amaj7)
    ["B3", "D#4", "F#4", "B4"], // V (B)
    ["C#4", "E4", "G#4", "B4"], // vi7 (C#m7)
    ["G#3", "B3", "D#4", "F#4"] // iii7 (G#m7)
  );
  const t1ChordsLift = chords(
    ["A3", "C#4", "E4", "B4"],  // Aadd9
    ["B3", "D#4", "F#4", "C#5"],// Badd9
    ["E4", "G#4", "B4", "E5"],  // I (E)
    ["B3", "D#4", "F#4", "B4"]  // V (B)
  );
  const t1LeadIntro = joinBars(
    "E5 . G#5 . B5 ~ . G#5 E5 . . . G#5 . B5 .",
    "F#5 . B5 . D#6 ~ . B5 F#5 . . . D#5 . F#5 .",
    "G#5 . B5 . E6 ~ . C#6 B5 . G#5 . E5 . G#5 .",
    "B5 . D#5 . F#5 ~ . G#5 F#5 . . . . . . ."
  );
  const t1LeadVerse = joinBars(
    "E5 . G#5 . B5 . C#6 ~ B5 . G#5 . E5 ~ . .",
    "D#5 . F#5 . B5 . C#6 ~ B5 . F#5 . D#5 ~ . .",
    "E5 . G#5 . C#6 . E6 ~ D#6 . C#6 . B5 ~ G#5 .",
    "B5 . G#5 . F#5 . G#5 ~ F#5 . . . E5 . G#5 ."
  );
  const t1LeadDropA = joinBars(
    "E6 ~ C#6 . B5 . G#5 . A5 . B5 . C#6 ~ E6 .",
    "F#6 ~ D#6 . B5 . F#5 . B5 . C#6 . D#6 ~ B5 .",
    "E6 ~ G#6 . F#6 . E6 . C#6 . B5 . G#5 ~ C#6 .",
    "B5 ~ D#6 . F#6 . D#6 . B5 . G#5 . F#5 . G#5 ."
  );
  const t1LeadDropB = joinBars(
    "A6 ~ E6 . C#6 . E6 . G#6 . F#6 . E6 ~ C#6 .",
    "F#6 ~ D#6 . B5 . D#6 . F#6 . G#6 . F#6 ~ D#6 .",
    "G#6 ~ E6 . C#6 . E6 . B6 . G#6 . F#6 ~ E6 .",
    "D#6 ~ B5 . F#5 . B5 . D#6 . E6 . F#6 ~ D#6 ."
  );
  const t1Counter = joinBars(
    "C#5 ~ . . E5 ~ . . A4 ~ . . C#5 ~ . .",
    "D#5 ~ . . F#5 ~ . . B4 ~ . . D#5 ~ . .",
    "E5 ~ . . G#5 ~ . . C#5 ~ . . E5 ~ . .",
    "D#5 ~ . . B4 ~ . . F#4 ~ . . B4 ~ . ."
  );
  const t1Build = joinBars(
    "E5 . E5 . G#5 . G#5 . B5 . B5 . C#6 . C#6 .",
    "F#5 . F#5 . B5 . B5 . D#6 . D#6 . F#6 . F#6 .",
    "E6 E6 G#6 G#6 F#6 F#6 E6 E6 D#6 D#6 C#6 C#6 B5 B5 C#6 C#6",
    "D#6 D#6 E6 E6 F#6 F#6 G#6 G#6 A6 . G#6 . F#6 . . ."
  );
  const t1BassDrop = joinBars(
    "A2 ~ . . . . A2 . . . A2 ~ . . G#2 .",
    "B2 ~ . . . . B2 . . . B2 ~ . . A2 .",
    "C#2 ~ . . . . C#2 . . . C#2 ~ . . B2 .",
    "G#2 ~ . . . . G#2 . B2 . . . F#2 . G#2 ."
  );
  const t1BassVerse = joinBars(
    "A2 ~ ~ ~ . . A2 . A2 ~ . . E2 . A2 .",
    "B2 ~ ~ ~ . . B2 . B2 ~ . . F#2 . B2 .",
    "C#3 ~ ~ ~ . . C#3 . C#3 ~ . . G#2 . C#3 .",
    "G#2 ~ ~ ~ . . G#2 . B2 ~ . . F#2 . . ."
  );

  const track01 = {
    id: "alone_8bit",
    num: 1,
    title: "Alone in the Server Room",
    subtitle: "孤灯机房 · 致敬棉花糖风 Future 8-Bit",
    genre: "Future Bass × 8-Bit",
    mood: "燃系治愈 · 电子律动",
    bpm: 142,
    key: "E Major",
    accent: "#38bdf8",
    sceneTag: "主打招牌曲 / 标题界面",
    timbre: {
      lead: "pulse12",
      counter: "pulse25",
      arp: "pulse12",
      bass: "sub808",
      pad: "supersaw",
      sidechain: 0.72,
      delayWet: 0.24,
      leadVol: 0.22,
      padVol: 0.2,
      arpVol: 0.11,
      bassVol: 0.28,
      drumVol: 0.32,
    },
    sections: {
      intro: { bars: 4, chords: t1ChordsMain, lead: t1LeadIntro, bass: null, arp: "up16", pad: "soft", drums: "none" },
      intro2: { bars: 4, chords: t1ChordsMain, lead: t1LeadIntro, counter: t1Counter, bass: t1BassVerse, arp: "up16", pad: "soft", drums: "hatsOnly" },
      verseA: { bars: 4, chords: t1ChordsMain, lead: t1LeadVerse, bass: t1BassVerse, arp: "upDown16", pad: "soft", drums: "halfTimeSoft" },
      verseB: { bars: 4, chords: t1ChordsLift, lead: t1LeadVerse, counter: t1Counter, bass: t1BassVerse, arp: "up16", pad: "pump", drums: "halfTimeTrap" },
      buildup: { bars: 4, chords: t1ChordsMain, lead: t1Build, bass: t1BassDrop, arp: "fast16", pad: "pump", drums: "buildSnare", riser: true },
      dropA: { bars: 4, chords: t1ChordsMain, lead: t1LeadDropA, counter: t1Counter, bass: t1BassDrop, arp: "up16", pad: "futureChop", drums: "halfTimeTrap", crash: true },
      dropB: { bars: 4, chords: t1ChordsLift, lead: t1LeadDropB, counter: t1Counter, bass: t1BassDrop, arp: "upDown16", pad: "futureChop", drums: "trapDouble" },
      breakdown: { bars: 4, chords: t1ChordsMain, lead: t1LeadIntro, bass: null, arp: "sparkle8", pad: "soft", drums: "none" },
      bridge: { bars: 4, chords: t1ChordsLift, lead: t1LeadVerse, counter: t1Counter, bass: t1BassVerse, arp: "up16", pad: "pump", drums: "fourOnFloor" },
      finalDropA: { bars: 4, chords: t1ChordsMain, lead: t1LeadDropA, counter: octUp(t1Counter), bass: t1BassDrop, arp: "fast16", pad: "futureChop", drums: "trapDouble", crash: true },
      finalDropB: { bars: 4, chords: t1ChordsLift, lead: t1LeadDropB, counter: octUp(t1Counter), bass: t1BassDrop, arp: "fast16", pad: "futureChop", drums: "trapDouble" },
      outro: { bars: 4, chords: t1ChordsMain, lead: t1LeadIntro, bass: null, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
    },
    // 27 sections × 4 bars = 108 bars @ 142 BPM = 182.5s (03:02)
    arrangement: [
      "intro", "intro2",
      "verseA", "verseB",
      "buildup",
      "dropA", "dropB", "dropA", "dropB",
      "breakdown", "intro2",
      "verseA", "verseB",
      "bridge", "buildup",
      "finalDropA", "finalDropB", "finalDropA", "finalDropB",
      "dropA", "dropB",
      "breakdown", "bridge",
      "buildup", "finalDropB",
      "intro2", "outro",
    ],
  };

  // ============================================================================
  // TRACK 02: 黄昏出租屋的铁架灯 (Garage Sunset Lo-Fi 8-Bit)
  // F Major | 96 BPM | 72 Bars = 180.0s (03:00)
  // ============================================================================
  const t2ChordsA = chords(
    ["F3", "A3", "C4", "E4"],  // Fmaj7
    ["G3", "B3", "D4", "F4"],  // G7 / Dm/G
    ["E3", "G3", "B3", "D4"],  // Em7
    ["A3", "C4", "E4", "G4"]   // Am7
  );
  const t2ChordsB = chords(
    ["Bb3", "D4", "F4", "A4"], // Bbmaj7
    ["C4", "E4", "G4", "Bb4"], // C7
    ["A3", "C4", "E4", "G4"],  // Am7
    ["D3", "F3", "A3", "C4"]   // Dm7
  );
  const t2LeadA = joinBars(
    "A4 . C5 . E5 ~ . D5 C5 ~ . . A4 . G4 .",
    "F4 . A4 . C5 ~ . D5 E5 ~ . . D5 . C5 .",
    "G4 . B4 . D5 ~ . E5 G5 ~ . . E5 . D5 .",
    "C5 ~ . A4 E4 ~ . G4 A4 ~ . . . . . ."
  );
  const t2LeadB = joinBars(
    "F5 ~ . D5 C5 . A4 . D5 ~ . C5 A4 . G4 .",
    "E5 ~ . C5 G4 . C5 . D5 ~ . E5 G5 . F5 .",
    "E5 . D5 . C5 ~ . A4 G4 . A4 . C5 ~ . .",
    "D5 ~ . C5 A4 ~ . F4 G4 ~ . . . . . ."
  );
  const t2LeadSolo = joinBars(
    "A5 . G5 . F5 . E5 . D5 . C5 . A4 . C5 .",
    "D5 . F5 . A5 . G5 ~ E5 . D5 . C5 ~ . .",
    "G5 . E5 . D5 . C5 . B4 . D5 . G5 ~ . .",
    "E5 . C5 . A4 . G4 ~ A4 ~ . . . . . ."
  );
  const t2BassA = joinBars(
    "F2 ~ . . . . C2 . F2 ~ . . C2 . E2 .",
    "G2 ~ . . . . D2 . G2 ~ . . D2 . F2 .",
    "E2 ~ . . . . B2 . E2 ~ . . B2 . D2 .",
    "A2 ~ . . . . E2 . A2 ~ . . G2 . E2 ."
  );
  const t2BassB = joinBars(
    "Bb2 ~ . . . . F2 . Bb2 ~ . . F2 . A2 .",
    "C3 ~ . . . . G2 . C3 ~ . . G2 . Bb2 .",
    "A2 ~ . . . . E2 . A2 ~ . . E2 . G2 .",
    "D2 ~ . . . . A2 . D2 ~ . . C2 . A2 ."
  );

  const track02 = {
    id: "garage_sunset",
    num: 2,
    title: "黄昏出租屋的铁架灯",
    subtitle: "Garage Sunset · 暖调 Lo-Fi 8-Bit",
    genre: "Lo-Fi Chiptune",
    mood: "温暖松弛 · 专注刷题",
    bpm: 96,
    key: "F Major",
    accent: "#fbbf24",
    sceneTag: "序章 / Linux 基础 / 深夜学习",
    timbre: {
      lead: "pulse50",
      counter: "triBell",
      arp: "triBell",
      bass: "nesTri",
      pad: "warmSquare",
      sidechain: 0.25,
      delayWet: 0.2,
      leadVol: 0.19,
      padVol: 0.14,
      arpVol: 0.08,
      bassVol: 0.27,
      drumVol: 0.24,
    },
    sections: {
      intro: { bars: 4, chords: t2ChordsA, lead: t2LeadA, bass: null, arp: "sparkle8", pad: "soft", drums: "none" },
      chillA: { bars: 4, chords: t2ChordsA, lead: t2LeadA, bass: t2BassA, arp: "sparkle8", pad: "soft", drums: "lofiBoom" },
      chillB: { bars: 4, chords: t2ChordsB, lead: t2LeadB, bass: t2BassB, arp: "up8", pad: "soft", drums: "lofiBoom" },
      soloA: { bars: 4, chords: t2ChordsA, lead: t2LeadSolo, counter: octDown(t2LeadA), bass: t2BassA, arp: "upDown16", pad: "pump", drums: "lofiBoom" },
      soloB: { bars: 4, chords: t2ChordsB, lead: octUp(t2LeadB), bass: t2BassB, arp: "up8", pad: "pump", drums: "lofiBoom" },
      rest: { bars: 4, chords: t2ChordsA, lead: null, bass: t2BassA, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
      outro: { bars: 4, chords: t2ChordsA, lead: t2LeadA, bass: null, arp: "sparkle8", pad: "soft", drums: "none" },
    },
    // 18 × 4 = 72 bars @ 96 BPM = 180.0s (03:00)
    arrangement: [
      "intro", "chillA", "chillB", "chillA", "chillB",
      "soloA", "soloB", "rest",
      "chillA", "chillB", "soloA", "soloB",
      "chillA", "chillB", "soloA", "rest",
      "chillA", "outro",
    ],
  };

  // ============================================================================
  // TRACK 03: Root 权限冲刺 (NES Power Action 8-Bit)
  // D Minor | 152 BPM | 114 Bars ≈ 180.0s (03:00)
  // ============================================================================
  const t3ChordsA = chords(
    ["D3", "F3", "A3"],   // Dm
    ["Bb2", "D3", "F3"],  // Bb
    ["C3", "E3", "G3"],   // C
    ["A2", "C#3", "E3"]   // A
  );
  const t3ChordsB = chords(
    ["G3", "Bb3", "D4"],  // Gm
    ["D3", "F3", "A3"],   // Dm
    ["E3", "G3", "Bb3"],  // Edim
    ["A3", "C#4", "E4"]   // A
  );
  const t3LeadA = joinBars(
    "D5 . F5 . A5 ~ D6 . C6 . A5 . F5 . A5 .",
    "Bb5 ~ A5 . G5 . F5 . G5 ~ F5 . D5 . F5 .",
    "C5 . E5 . G5 ~ C6 . Bb5 . G5 . E5 . G5 .",
    "A5 ~ G5 . F5 . E5 . C#5 ~ . . A4 . C#5 ."
  );
  const t3LeadB = joinBars(
    "G5 . Bb5 . D6 ~ . C6 Bb5 . A5 . G5 . F5 .",
    "A5 ~ . F5 D5 . F5 . A5 ~ . G5 F5 . E5 .",
    "G5 . Bb5 . E6 ~ . D6 C#6 . Bb5 . G5 . E5 .",
    "A5 ~ . C#6 E6 ~ . G6 A6 ~ . . . . . ."
  );
  const t3BassA = joinBars(
    "D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 D2 C2 D2 F2 A2",
    "Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 F2 D2 Bb1 D2",
    "C2 C2 C3 C2 C2 C2 C3 C2 C2 C2 C3 C2 G2 E2 C2 E2",
    "A1 A1 A2 A1 A1 A1 A2 A1 A1 C#2 E2 A2 G2 F2 E2 C#2"
  );
  const t3BassB = joinBars(
    "G2 G2 G3 G2 G2 G2 G3 G2 G2 G2 G3 G2 F2 G2 Bb2 D3",
    "D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 D2 A2 F2 D2 F2",
    "E2 E2 E3 E2 E2 E2 E3 E2 E2 E2 E3 E2 G2 Bb2 G2 E2",
    "A1 A1 A2 A1 A1 A1 A2 A1 A2 G2 F2 E2 D2 C#2 B1 A1"
  );
  const t3Bridge = joinBars(
    "D6 . C6 . Bb5 . A5 . G5 . F5 . E5 . D5 .",
    "Bb5 . A5 . G5 . F5 . E5 . D5 . C5 . D5 .",
    "C6 . Bb5 . A5 . G5 . F5 . E5 . D5 . C5 .",
    "A5 ~ G5 ~ F5 ~ E5 ~ C#5 ~ E5 ~ A5 ~ . ."
  );

  const track03 = {
    id: "root_shell_rush",
    num: 3,
    title: "Root 权限冲刺",
    subtitle: "NES Power Action · 经典红白机热血",
    genre: "Classic NES Action",
    mood: "热血冲刺 · 经典 8-Bit",
    bpm: 152,
    key: "D Minor",
    accent: "#3de0a8",
    sceneTag: "Linux 排障 / Shell & Git 闯关",
    timbre: {
      lead: "pulse25",
      counter: "pulse12",
      arp: "pulse12",
      bass: "nesTri",
      pad: "none",
      sidechain: 0.15,
      delayWet: 0.12,
      leadVol: 0.22,
      padVol: 0,
      arpVol: 0.12,
      bassVol: 0.29,
      drumVol: 0.3,
    },
    sections: {
      intro: { bars: 2, chords: t3ChordsA.slice(0, 2), lead: t3LeadA.slice(0, 32), bass: t3BassA.slice(0, 32), arp: "fast16", drums: "rockDrive" },
      mainA: { bars: 4, chords: t3ChordsA, lead: t3LeadA, bass: t3BassA, arp: "up16", drums: "rockDrive", crash: true },
      mainB: { bars: 4, chords: t3ChordsB, lead: t3LeadB, bass: t3BassB, arp: "upDown16", drums: "rockDrive" },
      mainA2: { bars: 4, chords: t3ChordsA, lead: t3LeadA, counter: octDown(t3LeadA), bass: t3BassA, arp: "fast16", drums: "rockDrive" },
      bridge: { bars: 4, chords: t3ChordsA, lead: t3Bridge, bass: t3BassA, arp: "up16", drums: "halfTimeTrap" },
      build: { bars: 4, chords: t3ChordsB, lead: t3LeadB, bass: t3BassB, arp: "fast16", drums: "buildSnare", riser: true },
      climaxA: { bars: 4, chords: t3ChordsA, lead: octUp(t3LeadA), counter: t3LeadA, bass: t3BassA, arp: "fast16", drums: "rockDrive", crash: true },
      climaxB: { bars: 4, chords: t3ChordsB, lead: t3LeadB, counter: t3Bridge, bass: t3BassB, arp: "fast16", drums: "rockDrive" },
    },
    // 2 + 28*4 = 114 bars @ 152 BPM = 180.0s (03:00)
    arrangement: [
      "intro", "mainA", "mainA2", "mainB", "mainA",
      "mainB", "bridge", "build",
      "climaxA", "climaxB", "mainA2", "mainB",
      "bridge", "mainA", "mainB", "mainA2",
      "build", "climaxA", "climaxB", "climaxA",
      "mainA", "mainB", "bridge", "build",
      "climaxA", "climaxB", "mainA2", "mainA", "mainB",
    ],
  };

  // ============================================================================
  // TRACK 04: 逆向代理霓虹夜 (Synthwave Outrun 16-Bit)
  // A Minor | 124 BPM | 92 Bars = 178.1s (02:58)
  // ============================================================================
  const t4ChordsA = chords(
    ["A3", "C4", "E4", "G4"], // Am7
    ["F3", "A3", "C4", "E4"], // Fmaj7
    ["C4", "E4", "G4", "B4"], // Cmaj7
    ["G3", "B3", "D4", "G4"]  // G
  );
  const t4ChordsB = chords(
    ["D3", "F3", "A3", "C4"], // Dm7
    ["E3", "G3", "B3", "D4"], // Em7
    ["F3", "A3", "C4", "E4"], // Fmaj7
    ["G3", "B3", "D4", "F#4"] // Gmaj7
  );
  const t4LeadA = joinBars(
    "E5 ~ . C5 A4 ~ . C5 E5 ~ G5 . E5 ~ . .",
    "F5 ~ . E5 C5 ~ . A4 C5 ~ E5 . D5 ~ . .",
    "G5 ~ . E5 C5 ~ . D5 E5 ~ G5 . A5 ~ G5 .",
    "D5 ~ . B4 G4 ~ . B4 D5 ~ . . . . . ."
  );
  const t4LeadB = joinBars(
    "A5 ~ . F5 D5 ~ . F5 A5 ~ G5 . F5 ~ E5 .",
    "G5 ~ . E5 B4 ~ . E5 G5 ~ F5 . E5 ~ D5 .",
    "A5 ~ . G5 E5 ~ . C5 E5 ~ G5 . A5 ~ B5 .",
    "B5 ~ . A5 G5 ~ . D5 G5 ~ . . . . . ."
  );
  const t4BassA = joinBars(
    "A1 . A1 . A1 . A1 . A1 . A1 . A2 . G1 .",
    "F1 . F1 . F1 . F1 . F1 . F1 . F2 . E1 .",
    "C2 . C2 . C2 . C2 . C2 . C2 . C3 . B1 .",
    "G1 . G1 . G1 . G1 . G1 . G1 . B1 . G1 ."
  );
  const t4BassB = joinBars(
    "D2 . D2 . D2 . D2 . D2 . D2 . D3 . C2 .",
    "E2 . E2 . E2 . E2 . E2 . E2 . E3 . D2 .",
    "F1 . F1 . F1 . F1 . F1 . F1 . F2 . E1 .",
    "G1 . G1 . G1 . G1 . G1 . G1 . G2 . F#1 ."
  );

  const track04 = {
    id: "nginx_neon_drift",
    num: 4,
    title: "逆向代理霓虹夜",
    subtitle: "Synthwave Outrun · 80s 霓虹公路 16-Bit",
    genre: "Synthwave 16-Bit",
    mood: "酷炫赛博 · 深夜兜风",
    bpm: 124,
    key: "A Minor",
    accent: "#fb7185",
    sceneTag: "Nginx / MySQL / Redis / VPN 篇",
    timbre: {
      lead: "sawLead",
      counter: "pulse25",
      arp: "pulse12",
      bass: "synthBass",
      pad: "supersaw",
      sidechain: 0.55,
      delayWet: 0.28,
      leadVol: 0.2,
      padVol: 0.16,
      arpVol: 0.1,
      bassVol: 0.27,
      drumVol: 0.3,
    },
    sections: {
      intro: { bars: 4, chords: t4ChordsA, lead: null, bass: t4BassA, arp: "up16", pad: "soft", drums: "hatsOnly" },
      cruiseA: { bars: 4, chords: t4ChordsA, lead: t4LeadA, bass: t4BassA, arp: "up16", pad: "pump", drums: "synthwave" },
      cruiseB: { bars: 4, chords: t4ChordsB, lead: t4LeadB, bass: t4BassB, arp: "upDown16", pad: "pump", drums: "synthwave" },
      driveA: { bars: 4, chords: t4ChordsA, lead: octUp(t4LeadA), counter: t4LeadA, bass: t4BassA, arp: "fast16", pad: "pump", drums: "synthwave", crash: true },
      driveB: { bars: 4, chords: t4ChordsB, lead: octUp(t4LeadB), counter: t4LeadB, bass: t4BassB, arp: "fast16", pad: "pump", drums: "synthwave" },
      neonBreak: { bars: 4, chords: t4ChordsA, lead: t4LeadA, bass: null, arp: "up16", pad: "soft", drums: "none" },
      build: { bars: 4, chords: t4ChordsB, lead: t4LeadB, bass: t4BassB, arp: "fast16", pad: "pump", drums: "buildSnare", riser: true },
      outro: { bars: 4, chords: t4ChordsA, lead: null, bass: t4BassA, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
    },
    // 23 × 4 = 92 bars @ 124 BPM = 178.1s (02:58)
    arrangement: [
      "intro", "intro", "cruiseA", "cruiseB", "cruiseA", "cruiseB",
      "build", "driveA", "driveB", "driveA", "driveB",
      "neonBreak", "intro", "cruiseA", "cruiseB",
      "build", "driveA", "driveB", "driveA", "driveB",
      "cruiseA", "neonBreak", "outro",
    ],
  };

  // ============================================================================
  // TRACK 05: 蓝鲸起航！容器海洋 (Kawaii Electro-Pop Chiptune · Aoi's Theme)
  // C Major | 132 BPM | 100 Bars = 181.8s (03:02)
  // ============================================================================
  const t5ChordsA = chords(
    ["C4", "E4", "G4", "B4"], // Cmaj7
    ["G3", "B3", "D4", "G4"], // G
    ["A3", "C4", "E4", "G4"], // Am7
    ["F3", "A3", "C4", "E4"]  // Fmaj7
  );
  const t5ChordsB = chords(
    ["F3", "A3", "C4", "E4"], // Fmaj7
    ["G3", "B3", "D4", "F4"], // G7
    ["E3", "G3", "B3", "D4"], // Em7
    ["A3", "C4", "E4", "G4"]  // Am7
  );
  const t5LeadA = joinBars(
    "G5 . E5 . C5 . G5 ~ E5 . G5 . A5 . G5 .",
    "D5 . G5 . B5 . A5 ~ G5 . F5 . E5 . D5 .",
    "E5 . C5 . A4 . E5 ~ C5 . E5 . G5 . E5 .",
    "F5 . A5 . C6 ~ . B5 A5 . G5 . F5 . E5 ."
  );
  const t5LeadB = joinBars(
    "A5 . C6 . F6 ~ . E6 D6 . C6 . A5 . C6 .",
    "B5 . D6 . G6 ~ . F6 E6 . D6 . B5 . G5 .",
    "G5 . B5 . E6 ~ . D6 C6 . B5 . G5 . E5 .",
    "A5 . C6 . E6 ~ . G6 E6 . C6 . A5 . G5 ."
  );
  const t5BassA = joinBars(
    "C2 . . C2 G2 . C2 . C3 . . C2 G2 . C2 .",
    "G1 . . G1 D2 . G1 . G2 . . G1 D2 . G1 .",
    "A1 . . A1 E2 . A1 . A2 . . A1 E2 . A1 .",
    "F1 . . F1 C2 . F1 . F2 . . F1 C2 . G1 ."
  );
  const t5BassB = joinBars(
    "F1 . . F1 C2 . F1 . F2 . . F1 C2 . F1 .",
    "G1 . . G1 D2 . G1 . G2 . . G1 D2 . G1 .",
    "E1 . . E1 B1 . E1 . E2 . . E1 B1 . E1 .",
    "A1 . . A1 E2 . A1 . A2 . G2 . E2 . C2 ."
  );

  const track05 = {
    id: "blue_whale_voyage",
    num: 5,
    title: "蓝鲸起航！容器海洋",
    subtitle: "Kawaii Electro-Pop · 蓝鲸·葵主题曲",
    genre: "Kawaii Chiptune",
    mood: "元气雀跃 · 轻快明朗",
    bpm: 132,
    key: "C Major",
    accent: "#38bdf8",
    sceneTag: "Docker 容器化 / K8s 入门 (Ch.11-14)",
    timbre: {
      lead: "pulse12",
      counter: "triBell",
      arp: "pulse25",
      bass: "nesTri",
      pad: "warmSquare",
      sidechain: 0.45,
      delayWet: 0.18,
      leadVol: 0.21,
      padVol: 0.13,
      arpVol: 0.11,
      bassVol: 0.28,
      drumVol: 0.28,
    },
    sections: {
      intro: { bars: 4, chords: t5ChordsA, lead: t5LeadA, bass: null, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
      popA: { bars: 4, chords: t5ChordsA, lead: t5LeadA, bass: t5BassA, arp: "up16", pad: "pump", drums: "fourOnFloor" },
      popB: { bars: 4, chords: t5ChordsB, lead: t5LeadB, bass: t5BassB, arp: "upDown16", pad: "pump", drums: "fourOnFloor" },
      build: { bars: 4, chords: t5ChordsB, lead: t5LeadB, bass: t5BassB, arp: "fast16", pad: "pump", drums: "buildSnare", riser: true },
      chorusA: { bars: 4, chords: t5ChordsA, lead: octUp(t5LeadA), counter: t5LeadA, bass: t5BassA, arp: "fast16", pad: "futureChop", drums: "fourOnFloor", crash: true },
      chorusB: { bars: 4, chords: t5ChordsB, lead: t5LeadB, counter: octDown(t5LeadB), bass: t5BassB, arp: "fast16", pad: "futureChop", drums: "fourOnFloor" },
      cuteBreak: { bars: 4, chords: t5ChordsA, lead: t5LeadA, bass: null, arp: "sparkle8", pad: "soft", drums: "none" },
      outro: { bars: 4, chords: t5ChordsA, lead: t5LeadA, bass: t5BassA, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
    },
    // 25 × 4 = 100 bars @ 132 BPM = 181.8s (03:02)
    arrangement: [
      "intro", "popA", "popB", "popA", "popB",
      "build", "chorusA", "chorusB", "chorusA", "chorusB",
      "cuteBreak", "popA", "popB",
      "build", "chorusA", "chorusB", "chorusA", "chorusB",
      "popA", "popB", "build", "chorusA", "chorusB",
      "cuteBreak", "outro",
    ],
  };

  // ============================================================================
  // TRACK 06: K8s 集群超频 (Cyber Electro-House 8-Bit)
  // F# Minor | 136 BPM | 102 Bars = 180.0s (03:00)
  // ============================================================================
  const t6ChordsA = chords(
    ["F#3", "A3", "C#4"], // F#m
    ["D3", "F#3", "A3"],  // D
    ["E3", "G#3", "B3"],  // E
    ["C#3", "E3", "G#3"]  // C#m
  );
  const t6ChordsB = chords(
    ["B3", "D4", "F#4"],  // Bm
    ["C#4", "E4", "G#4"], // C#m
    ["D4", "F#4", "A4"],  // D
    ["E4", "G#4", "B4"]   // E
  );
  const t6LeadA = joinBars(
    "F#5 . . A5 C#6 . A5 . F#5 . E5 . F#5 . A5 .",
    "D5 . . F#5 A5 . F#5 . D5 . E5 . F#5 . A5 .",
    "E5 . . G#5 B5 . G#5 . E5 . F#5 . G#5 . B5 .",
    "C#6 . B5 . A5 . G#5 . F#5 . E5 . C#5 ~ . ."
  );
  const t6LeadB = joinBars(
    "B5 . D6 . F#6 ~ E6 . D6 . C#6 . B5 . A5 .",
    "C#6 . E6 . G#6 ~ F#6 . E6 . D6 . C#6 . B5 .",
    "D6 . F#6 . A6 ~ G#6 . F#6 . E6 . D6 . C#6 .",
    "E6 ~ G#6 . B6 ~ . . G#6 . F#6 . E6 . C#6 ."
  );
  const t6BassA = joinBars(
    "F#1 . F#2 . F#1 . F#2 . F#1 . F#2 . E1 . F#1 .",
    "D1 . D2 . D1 . D2 . D1 . D2 . C#1 . D1 .",
    "E1 . E2 . E1 . E2 . E1 . E2 . D1 . E1 .",
    "C#1 . C#2 . C#1 . C#2 . C#1 . G#1 . B1 . C#2 ."
  );
  const t6BassB = joinBars(
    "B1 . B2 . B1 . B2 . B1 . B2 . A1 . B1 .",
    "C#2 . C#3 . C#2 . C#3 . C#2 . C#3 . B1 . C#2 .",
    "D2 . D3 . D2 . D3 . D2 . D3 . C#2 . D2 .",
    "E2 . E3 . E2 . E3 . E2 . D2 . C#2 . B1 ."
  );

  const track06 = {
    id: "cluster_hyperdrive",
    num: 6,
    title: "K8s 集群超频",
    subtitle: "Cyber Electro-House · 容器云机房主旋律",
    genre: "Electro-House 8-Bit",
    mood: "带感电音 · 高速调度",
    bpm: 136,
    key: "F# Minor",
    accent: "#22d3ee",
    sceneTag: "K8s 故障排查 / 调度小游戏 (Ch.15)",
    timbre: {
      lead: "sawLead",
      counter: "pulse12",
      arp: "pulse12",
      bass: "acidSaw",
      pad: "supersaw",
      sidechain: 0.78,
      delayWet: 0.2,
      leadVol: 0.2,
      padVol: 0.17,
      arpVol: 0.11,
      bassVol: 0.26,
      drumVol: 0.34,
    },
    sections: {
      intro2: { bars: 2, chords: t6ChordsA.slice(0, 2), lead: null, bass: t6BassA.slice(0, 32), arp: "fast16", pad: "pump", drums: "fourOnFloor" },
      verseA: { bars: 4, chords: t6ChordsA, lead: t6LeadA, bass: t6BassA, arp: "up16", pad: "pump", drums: "fourOnFloor" },
      verseB: { bars: 4, chords: t6ChordsB, lead: t6LeadB, bass: t6BassB, arp: "upDown16", pad: "pump", drums: "fourOnFloor" },
      build: { bars: 4, chords: t6ChordsB, lead: t6LeadB, bass: t6BassB, arp: "fast16", pad: "pump", drums: "buildSnare", riser: true },
      dropA: { bars: 4, chords: t6ChordsA, lead: octUp(t6LeadA), counter: t6LeadA, bass: t6BassA, arp: "fast16", pad: "futureChop", drums: "fourOnFloor", crash: true },
      dropB: { bars: 4, chords: t6ChordsB, lead: t6LeadB, counter: octDown(t6LeadB), bass: t6BassB, arp: "fast16", pad: "futureChop", drums: "fourOnFloor" },
      cyberBreak: { bars: 4, chords: t6ChordsA, lead: t6LeadA, bass: null, arp: "up16", pad: "soft", drums: "hatsOnly" },
    },
    // 2 + 25*4 = 102 bars @ 136 BPM = 180.0s (03:00)
    arrangement: [
      "intro2", "verseA", "verseB", "build",
      "dropA", "dropB", "dropA", "dropB",
      "cyberBreak", "verseA", "verseB", "build",
      "dropA", "dropB", "dropA", "dropB",
      "cyberBreak", "verseB", "build",
      "dropA", "dropB", "dropA", "dropB",
      "verseA", "verseB", "cyberBreak",
    ],
  };

  // ============================================================================
  // TRACK 07: 永动机 CI/CD 工厂 (Chiptune Funk & Breakbeat · Chen Mo's Theme)
  // G Minor Dorian | 118 BPM | 88 Bars = 179.0s (02:59)
  // ============================================================================
  const t7ChordsA = chords(
    ["G3", "Bb3", "D4", "F4"], // Gm7
    ["C4", "E4", "G4", "Bb4"], // C7 (Dorian!)
    ["G3", "Bb3", "D4", "F4"], // Gm7
    ["F3", "A3", "C4", "E4"]   // Fmaj7
  );
  const t7ChordsB = chords(
    ["Eb3", "G3", "Bb3", "D4"],// Ebmaj7
    ["D3", "F3", "A3", "C4"],  // Dm7
    ["C3", "E3", "G3", "Bb3"], // C7
    ["D3", "F#3", "A3", "C4"]  // D7
  );
  const t7LeadA = joinBars(
    "G5 . . F5 D5 . C5 . Bb4 . D5 . G5 . . .",
    "E5 . G5 . Bb5 . A5 . G5 . E5 . C5 . . .",
    "G5 . . A5 Bb5 . A5 . G5 . F5 . D5 . C5 .",
    "F5 . A5 . C6 ~ . A5 G5 . F5 . D5 . . ."
  );
  const t7LeadB = joinBars(
    "G5 . Bb5 . D6 . C6 . Bb5 . G5 . Eb5 . . .",
    "F5 . A5 . C6 . Bb5 . A5 . F5 . D5 . . .",
    "E5 . G5 . Bb5 . A5 . G5 . E5 . C5 . E5 .",
    "F#5 . A5 . D6 ~ . C6 A5 . F#5 . D5 . . ."
  );
  const t7BassA = joinBars(
    "G1 . . G1 . G2 F2 . G1 . Bb1 . C2 . D2 .",
    "C2 . . C2 . C3 Bb2 . C2 . E2 . G2 . E2 .",
    "G1 . . G1 . G2 F2 . G1 . D2 . F2 . D2 .",
    "F1 . . F1 . F2 E2 . F1 . A1 . C2 . D2 ."
  );
  const t7BassB = joinBars(
    "Eb2 . . Eb2 . Eb3 D3 . Eb2 . G2 . Bb2 . G2 .",
    "D2 . . D2 . D3 C3 . D2 . F2 . A2 . F2 .",
    "C2 . . C2 . C3 Bb2 . C2 . E2 . G2 . E2 .",
    "D2 . . D2 . F#2 A2 . D3 . C3 . A2 . F#2 ."
  );

  const track07 = {
    id: "pipeline_groove",
    num: 7,
    title: "永动机 CI/CD 工厂",
    subtitle: "Chiptune Funk · 陈默自动化主题曲",
    genre: "8-Bit Funk Breakbeat",
    mood: "律动洗脑 · 工业节奏",
    bpm: 118,
    key: "G Dorian",
    accent: "#f57c2a",
    sceneTag: "Ansible / Jenkins / Helm (Ch.17-19)",
    timbre: {
      lead: "pulse25",
      counter: "pulse50",
      arp: "pulse12",
      bass: "synthBass",
      pad: "warmSquare",
      sidechain: 0.38,
      delayWet: 0.14,
      leadVol: 0.21,
      padVol: 0.12,
      arpVol: 0.09,
      bassVol: 0.3,
      drumVol: 0.32,
    },
    sections: {
      intro: { bars: 4, chords: t7ChordsA, lead: null, bass: t7BassA, arp: "sparkle8", pad: "offbeatStab", drums: "funkBreak" },
      funkA: { bars: 4, chords: t7ChordsA, lead: t7LeadA, bass: t7BassA, arp: "up8", pad: "offbeatStab", drums: "funkBreak" },
      funkB: { bars: 4, chords: t7ChordsB, lead: t7LeadB, bass: t7BassB, arp: "up16", pad: "offbeatStab", drums: "funkBreak" },
      jamA: { bars: 4, chords: t7ChordsA, lead: octUp(t7LeadA), counter: t7LeadA, bass: t7BassA, arp: "upDown16", pad: "offbeatStab", drums: "funkBreak", crash: true },
      jamB: { bars: 4, chords: t7ChordsB, lead: t7LeadB, counter: octDown(t7LeadB), bass: t7BassB, arp: "fast16", pad: "offbeatStab", drums: "funkBreak" },
      bassBreak: { bars: 4, chords: t7ChordsA, lead: null, bass: t7BassA, arp: null, pad: "none", drums: "funkBreak" },
      outro: { bars: 4, chords: t7ChordsA, lead: t7LeadA, bass: t7BassA, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
    },
    // 22 × 4 = 88 bars @ 118 BPM = 179.0s (02:59)
    arrangement: [
      "intro", "funkA", "funkB", "funkA", "funkB",
      "jamA", "jamB", "bassBreak",
      "funkA", "funkB", "jamA", "jamB", "jamA", "jamB",
      "bassBreak", "funkA", "funkB", "jamA", "jamB",
      "funkA", "funkB", "outro",
    ],
  };

  // ============================================================================
  // TRACK 08: 凌晨两点的 Grafana 曲线 (Cyberpunk Ambient 16-Bit · Mo Li's Theme)
  // C Minor | 108 BPM | 82 Bars = 182.2s (03:02)
  // ============================================================================
  const t8ChordsA = chords(
    ["C3", "Eb3", "G3", "D4"],  // Cm9
    ["Ab2", "C3", "Eb3", "G3"], // Abmaj7
    ["F3", "Ab3", "C4", "G4"],  // Fm9
    ["G3", "B3", "D4", "F4"]    // G7
  );
  const t8ChordsB = chords(
    ["Eb3", "G3", "Bb3", "D4"], // Ebmaj7
    ["Bb2", "D3", "F3", "A3"],  // Bbmaj7
    ["Ab2", "C3", "Eb3", "G3"], // Abmaj7
    ["G2", "B2", "D3", "G3"]    // G
  );
  const t8LeadA = joinBars(
    "G5 ~ . Eb5 D5 ~ . C5 G4 ~ . . . . C5 .",
    "Eb5 ~ . D5 C5 ~ . Bb4 Ab4 ~ . . . . G4 .",
    "F5 ~ . Eb5 D5 ~ . C5 Ab4 ~ . C5 D5 ~ Eb5 .",
    "D5 ~ . B4 G4 ~ . . . . . . . . . ."
  );
  const t8LeadB = joinBars(
    "G5 ~ . Bb5 C6 ~ . Bb5 G5 ~ . Eb5 F5 ~ G5 .",
    "F5 ~ . D5 Bb4 ~ . D5 F5 ~ . G5 Ab5 ~ F5 .",
    "Eb5 ~ . C5 Ab4 ~ . C5 Eb5 ~ . F5 G5 ~ Eb5 .",
    "D5 ~ . G5 B5 ~ . G5 D5 ~ . . . . . ."
  );
  const t8BassA = joinBars(
    "C2 ~ ~ ~ . . C2 . G1 . C2 ~ . . G1 .",
    "Ab1 ~ ~ ~ . . Ab1 . Eb1 . Ab1 ~ . . G1 .",
    "F1 ~ ~ ~ . . F1 . C2 . F1 ~ . . Eb1 .",
    "G1 ~ ~ ~ . . G1 . B1 . D2 ~ . . G1 ."
  );
  const t8BassB = joinBars(
    "Eb2 ~ ~ ~ . . Eb2 . Bb1 . Eb2 ~ . . D2 .",
    "Bb1 ~ ~ ~ . . Bb1 . F1 . Bb1 ~ . . A1 .",
    "Ab1 ~ ~ ~ . . Ab1 . Eb1 . Ab1 ~ . . F1 .",
    "G1 ~ ~ ~ . . G1 . D2 . G1 ~ . . B1 ."
  );

  const track08 = {
    id: "midnight_grafana",
    num: 8,
    title: "凌晨两点的 Grafana 曲线",
    subtitle: "Cyberpunk Night Watch · 墨璃安全夜班曲",
    genre: "Dark Synth 16-Bit",
    mood: "冷静神秘 · 深度沉浸",
    bpm: 108,
    key: "C Minor",
    accent: "#a855f7",
    sceneTag: "K8s 安全基线 / Prometheus & Loki (Ch.16/20)",
    timbre: {
      lead: "fmBell",
      counter: "pulse50",
      arp: "pulse12",
      bass: "sub808",
      pad: "supersaw",
      sidechain: 0.42,
      delayWet: 0.34,
      leadVol: 0.21,
      padVol: 0.15,
      arpVol: 0.09,
      bassVol: 0.28,
      drumVol: 0.25,
    },
    sections: {
      intro2: { bars: 2, chords: t8ChordsA.slice(0, 2), lead: null, bass: null, arp: "up16", pad: "soft", drums: "none" },
      watchA: { bars: 4, chords: t8ChordsA, lead: t8LeadA, bass: t8BassA, arp: "up16", pad: "soft", drums: "halfTimeSoft" },
      watchB: { bars: 4, chords: t8ChordsB, lead: t8LeadB, bass: t8BassB, arp: "upDown16", pad: "pump", drums: "halfTimeSoft" },
      scanA: { bars: 4, chords: t8ChordsA, lead: octUp(t8LeadA), counter: t8LeadA, bass: t8BassA, arp: "fast16", pad: "pump", drums: "synthwave" },
      scanB: { bars: 4, chords: t8ChordsB, lead: t8LeadB, counter: octDown(t8LeadB), bass: t8BassB, arp: "fast16", pad: "pump", drums: "synthwave" },
      pulseRest: { bars: 4, chords: t8ChordsA, lead: null, bass: t8BassA, arp: "up16", pad: "soft", drums: "hatsOnly" },
    },
    // 2 + 20*4 = 82 bars @ 108 BPM = 182.2s (03:02)
    arrangement: [
      "intro2", "watchA", "watchB", "watchA", "watchB",
      "scanA", "scanB", "pulseRest",
      "watchA", "watchB", "scanA", "scanB", "scanA", "scanB",
      "pulseRest", "watchA", "watchB", "scanA", "scanB",
      "watchA", "pulseRest",
    ],
  };

  // ============================================================================
  // TRACK 09: 橘子的猫咖办公日 (Cozy Life-Sim Swing 8-Bit · Mikan & Office Theme)
  // G Major | 112 BPM | 84 Bars = 180.0s (03:00)
  // ============================================================================
  const t9ChordsA = chords(
    ["G3", "B3", "D4", "F#4"], // Gmaj7
    ["E3", "G3", "B3", "D4"],  // Em7
    ["A3", "C4", "E4", "G4"],  // Am7
    ["D3", "F#3", "A3", "C4"]  // D7
  );
  const t9ChordsB = chords(
    ["C4", "E4", "G4", "B4"],  // Cmaj7
    ["B3", "D4", "F#4", "A4"], // Bm7
    ["A3", "C4", "E4", "G4"],  // Am7
    ["D3", "F#3", "A3", "C4"]  // D7
  );
  const t9LeadA = joinBars(
    "B4 . D5 . G5 . F#5 . E5 . D5 . B4 . G4 .",
    "E5 . G5 . B5 ~ . A5 G5 . E5 . D5 . B4 .",
    "C5 . E5 . A5 . G5 . F#5 . E5 . C5 . A4 .",
    "D5 . F#5 . A5 ~ . G5 F#5 . E5 . D5 . . ."
  );
  const t9LeadB = joinBars(
    "E5 . G5 . C6 ~ . B5 A5 . G5 . E5 . C5 .",
    "D5 . F#5 . B5 ~ . A5 G5 . F#5 . D5 . B4 .",
    "C5 . E5 . A5 . B5 . C6 . A5 . E5 . C5 .",
    "D5 . F#5 . A5 . C6 . B5 . A5 . F#5 . D5 ."
  );
  const t9BassA = joinBars(
    "G2 . . . B2 . . . D3 . . . B2 . D2 .",
    "E2 . . . G2 . . . B2 . . . G2 . E2 .",
    "A2 . . . C3 . . . E3 . . . C3 . A2 .",
    "D2 . . . F#2 . . . A2 . . . F#2 . D2 ."
  );
  const t9BassB = joinBars(
    "C2 . . . E2 . . . G2 . . . E2 . C2 .",
    "B1 . . . D2 . . . F#2 . . . D2 . B1 .",
    "A1 . . . C2 . . . E2 . . . C2 . A1 .",
    "D2 . . . F#2 . . . A2 . C3 . A2 . F#2 ."
  );

  const track09 = {
    id: "coffee_break_bossa",
    num: 9,
    title: "橘子的猫咖办公日",
    subtitle: "Cozy Life-Sim Swing · 办公室与商店主题",
    genre: "Life-Sim 8-Bit Pop",
    mood: "轻松治愈 · 摸鱼撸猫",
    bpm: 112,
    key: "G Major",
    accent: "#fbbf24",
    sceneTag: "办公室工位 / 商店 / 伙伴聊天",
    timbre: {
      lead: "triBell",
      counter: "pulse25",
      arp: "pulse12",
      bass: "nesTri",
      pad: "warmSquare",
      sidechain: 0.15,
      delayWet: 0.15,
      leadVol: 0.23,
      padVol: 0.11,
      arpVol: 0.08,
      bassVol: 0.28,
      drumVol: 0.22,
    },
    sections: {
      intro: { bars: 4, chords: t9ChordsA, lead: t9LeadA, bass: null, arp: "sparkle8", pad: "soft", drums: "none" },
      dayA: { bars: 4, chords: t9ChordsA, lead: t9LeadA, bass: t9BassA, arp: "sparkle8", pad: "soft", drums: "bossaSwing" },
      dayB: { bars: 4, chords: t9ChordsB, lead: t9LeadB, bass: t9BassB, arp: "up8", pad: "soft", drums: "bossaSwing" },
      happyA: { bars: 4, chords: t9ChordsA, lead: octUp(t9LeadA), counter: t9LeadA, bass: t9BassA, arp: "up8", pad: "offbeatStab", drums: "bossaSwing" },
      happyB: { bars: 4, chords: t9ChordsB, lead: t9LeadB, counter: octDown(t9LeadB), bass: t9BassB, arp: "up16", pad: "offbeatStab", drums: "bossaSwing" },
      teaBreak: { bars: 4, chords: t9ChordsA, lead: null, bass: t9BassA, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
    },
    // 21 × 4 = 84 bars @ 112 BPM = 180.0s (03:00)
    arrangement: [
      "intro", "dayA", "dayB", "dayA", "dayB",
      "happyA", "happyB", "teaBreak",
      "dayA", "dayB", "happyA", "happyB",
      "dayA", "dayB", "teaBreak",
      "happyA", "happyB", "dayA", "dayB",
      "happyA", "intro",
    ],
  };

  // ============================================================================
  // TRACK 10: P0 零点防卫战 (Undertale-Style Boss Rush 8-Bit)
  // E Minor | 164 BPM | 124 Bars = 181.5s (03:01)
  // ============================================================================
  const t10ChordsA = chords(
    ["E3", "G3", "B3"],   // Em
    ["C3", "E3", "G3"],   // C
    ["D3", "F#3", "A3"],  // D
    ["B2", "D#3", "F#3"]  // B7
  );
  const t10ChordsB = chords(
    ["A3", "C4", "E4"],   // Am
    ["E3", "G3", "B3"],   // Em
    ["C3", "E3", "G3"],   // C
    ["B2", "D#3", "F#3"]  // B
  );
  const t10ChordsHero = chords(
    ["G3", "B3", "D4"],   // G
    ["D3", "F#3", "A3"],  // D
    ["C3", "E3", "G3"],   // C
    ["B2", "D#3", "F#3"]  // B
  );
  const t10LeadA = joinBars(
    "E5 . G5 . B5 . E6 ~ D6 . B5 . G5 . B5 .",
    "C6 ~ B5 . A5 . G5 . E5 . G5 . C6 . B5 .",
    "A5 ~ G5 . F#5 . D5 . F#5 . A5 . D6 . C6 .",
    "B5 ~ A5 . G5 . F#5 . D#5 ~ F#5 . B5 . . ."
  );
  const t10LeadB = joinBars(
    "A5 . C6 . E6 . A6 ~ G6 . E6 . C6 . E6 .",
    "G6 ~ F#6 . E6 . B5 . E6 . G6 . B6 . A6 .",
    "G6 ~ E6 . C6 . E6 . G6 . F#6 . E6 . C6 .",
    "F#6 ~ D#6 . B5 . D#6 . F#6 . G6 . A6 . B6 ."
  );
  const t10LeadHero = joinBars(
    "G5 ~ B5 . D6 ~ G6 . F#6 . D6 . B5 . G5 .",
    "A5 ~ D6 . F#6 ~ A6 . G6 . F#6 . D6 . A5 .",
    "E6 ~ G6 . C7 ~ B6 . A6 . G6 . E6 . C6 .",
    "B6 ~ A6 . G6 . F#6 . D#6 ~ F#6 . B6 ~ . ."
  );
  const t10BassA = joinBars(
    "E2 E2 E3 E2 E2 E2 E3 E2 E2 E2 E3 E2 D2 E2 G2 B2",
    "C2 C2 C3 C2 C2 C2 C3 C2 C2 C2 C3 C2 G2 E2 C2 E2",
    "D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 D2 A2 F#2 D2 F#2",
    "B1 B1 B2 B1 B1 B1 B2 B1 B1 D#2 F#2 B2 A2 G2 F#2 D#2"
  );
  const t10BassB = joinBars(
    "A1 A1 A2 A1 A1 A1 A2 A1 A1 C2 E2 A2 G2 E2 C2 A1",
    "E2 E2 E3 E2 E2 E2 E3 E2 E2 G2 B2 E3 D3 B2 G2 E2",
    "C2 C2 C3 C2 C2 C2 C3 C2 C2 E2 G2 C3 B2 G2 E2 C2",
    "B1 B1 B2 B1 B1 D#2 F#2 B2 B1 D#2 F#2 B2 A2 G2 F#2 D#2"
  );

  const track10 = {
    id: "p0_final_boss",
    num: 10,
    title: "P0 零点防卫战",
    subtitle: "Boss Rush Chiptune · 双十一故障决战",
    genre: "JRPG Boss 8-Bit",
    mood: "史诗高燃 · 肾上腺素",
    bpm: 164,
    key: "E Minor",
    accent: "#fb5678",
    sceneTag: "突发事故 / 章节 BOSS / Ch.21 终章",
    timbre: {
      lead: "pulse25",
      counter: "sawLead",
      arp: "pulse12",
      bass: "acidSaw",
      pad: "supersaw",
      sidechain: 0.4,
      delayWet: 0.16,
      leadVol: 0.22,
      padVol: 0.14,
      arpVol: 0.13,
      bassVol: 0.27,
      drumVol: 0.34,
    },
    sections: {
      intro: { bars: 4, chords: t10ChordsA, lead: t10LeadA, bass: t10BassA, arp: "fast16", pad: "none", drums: "buildSnare", riser: true },
      phaseA: { bars: 4, chords: t10ChordsA, lead: t10LeadA, bass: t10BassA, arp: "fast16", pad: "pump", drums: "bossDouble", crash: true },
      phaseB: { bars: 4, chords: t10ChordsB, lead: t10LeadB, bass: t10BassB, arp: "fast16", pad: "pump", drums: "bossDouble" },
      heroic: { bars: 4, chords: t10ChordsHero, lead: t10LeadHero, counter: t10LeadA, bass: t10BassA, arp: "upDown16", pad: "futureChop", drums: "bossDouble", crash: true },
      tension: { bars: 4, chords: t10ChordsA, lead: null, bass: t10BassA, arp: "fast16", pad: "soft", drums: "hatsOnly" },
      climaxA: { bars: 4, chords: t10ChordsA, lead: octUp(t10LeadA), counter: t10LeadA, bass: t10BassA, arp: "fast16", pad: "futureChop", drums: "bossDouble", crash: true },
      climaxB: { bars: 4, chords: t10ChordsB, lead: t10LeadB, counter: t10LeadHero, bass: t10BassB, arp: "fast16", pad: "futureChop", drums: "bossDouble" },
    },
    // 31 × 4 = 124 bars @ 164 BPM = 181.5s (03:01)
    arrangement: [
      "intro", "phaseA", "phaseB", "phaseA", "phaseB",
      "heroic", "heroic", "tension",
      "intro", "phaseA", "phaseB", "climaxA", "climaxB",
      "heroic", "heroic", "phaseA", "phaseB",
      "tension", "intro", "climaxA", "climaxB",
      "climaxA", "climaxB", "heroic", "heroic",
      "phaseA", "phaseB", "climaxA", "climaxB",
      "heroic", "phaseA",
    ],
  };

  // ============================================================================
  // SECRET TRACK SP: Happy Birthday, Cloud-Ops!（12·06 隐藏彩蛋曲 · 8-Bit 派对变奏《生日快乐》）
  // C Major -> D Major (+2 semitones finale!) | 128 BPM | 96 Bars = 180.0s (03:00)
  // ============================================================================
  const shiftArr = (arr, semis) => arr.map((t) => shiftNote(t, semis));
  const shiftChords = (chList, semis) => chList.map((c) => c.map((n) => shiftNote(n, semis)));

  const spChords8 = chords(
    ["C4", "E4", "G4", "C5"],  // C
    ["G3", "B3", "D4", "G4"],  // G
    ["G3", "B3", "D4", "F4"],  // G7
    ["C4", "E4", "G4", "C5"],  // C
    ["C4", "E4", "G4", "Bb4"], // C7
    ["F3", "A3", "C4", "F4"],  // F
    ["G3", "B3", "D4", "F4"],  // G7
    ["C4", "E4", "G4", "C5"]   // C
  );
  const spChordsBreak4 = chords(
    ["A3", "C4", "E4", "G4"],  // Am7
    ["F3", "A3", "C4", "E4"],  // Fmaj7
    ["G3", "B3", "D4", "G4"],  // G
    ["C4", "E4", "G4", "C5"]   // C
  );
  const spTheme8 = joinBars(
    "G4 . . G4 A4 ~ . . G4 ~ . . C5 ~ . .",
    "B4 ~ ~ ~ ~ ~ . . . . . . . . . .",
    "G4 . . G4 A4 ~ . . G4 ~ . . D5 ~ . .",
    "C5 ~ ~ ~ ~ ~ . . . . . . . . . .",
    "G4 . . G4 G5 ~ . . E5 ~ . . C5 ~ . .",
    "B4 ~ ~ . A4 ~ ~ ~ ~ . . . . . . .",
    "F5 . . F5 E5 ~ . . C5 ~ . . D5 ~ . .",
    "C5 ~ ~ ~ ~ ~ ~ ~ . . . . . . . ."
  );
  const spPartyLead8 = joinBars(
    "G5 . . G5 A5 ~ . . G5 ~ . . C6 ~ . .",
    "B5 ~ ~ ~ . . G5 . B5 . D6 . G6 . D6 .",
    "G5 . . G5 A5 ~ . . G5 ~ . . D6 ~ . .",
    "C6 ~ ~ ~ . . G5 . C6 . E6 . G6 . E6 .",
    "G5 . . G5 G6 ~ . . E6 ~ . . C6 ~ . .",
    "B5 ~ ~ . A5 ~ ~ ~ . . C6 . F6 . C6 .",
    "F6 . . F6 E6 ~ . . C6 ~ . . D6 ~ . .",
    "C6 ~ ~ ~ ~ ~ . . E6 . G6 . C7 ~ . ."
  );
  const spCounter8 = joinBars(
    "E5 ~ . . F5 ~ . . E5 ~ . . G5 ~ . .",
    "D5 ~ ~ ~ . . . . G5 . B5 . D6 ~ . .",
    "D5 ~ . . F5 ~ . . D5 ~ . . B5 ~ . .",
    "E5 ~ ~ ~ . . . . G5 . C6 . E6 ~ . .",
    "E5 ~ . . Bb5 ~ . . G5 ~ . . E5 ~ . .",
    "F5 ~ ~ . C5 ~ ~ ~ . . A5 . C6 ~ . .",
    "B5 ~ . . G5 ~ . . E5 ~ . . F5 ~ . .",
    "E5 ~ ~ ~ ~ ~ . . G5 . C6 . E6 ~ . ."
  );
  const spSolo4 = joinBars(
    "A5 . C6 . E6 . G6 ~ E6 . C6 . A5 . C6 .",
    "F5 . A5 . C6 . F6 ~ E6 . C6 . A5 . F5 .",
    "G5 . B5 . D6 . G6 ~ F6 . D6 . B5 . D6 .",
    "E6 . G6 . C7 . B6 . G6 . E6 . C6 ~ . ."
  );
  const spBuild4 = joinBars(
    "G5 . G5 . A5 . A5 . B5 . B5 . C6 . C6 .",
    "D6 . D6 . E6 . E6 . F6 . F6 . G6 . G6 .",
    "C6 C6 E6 E6 G6 G6 C7 C7 B6 B6 G6 G6 E6 E6 G6 G6",
    "D6 D6 F6 F6 G6 G6 B6 B6 C7 . G6 . E6 . . ."
  );
  const spBass8 = joinBars(
    "C2 ~ C3 . C2 ~ C3 . C2 ~ C3 . C2 . G2 .",
    "G2 ~ G3 . G2 ~ G3 . G2 ~ G3 . G2 . B2 .",
    "G2 ~ G3 . G2 ~ G3 . G2 ~ G3 . F2 . D2 .",
    "C2 ~ C3 . C2 ~ C3 . C2 ~ C3 . G2 . E2 .",
    "C2 ~ C3 . C2 ~ C3 . C2 ~ Bb2 . G2 . E2 .",
    "F2 ~ F3 . F2 ~ F3 . F2 ~ F3 . F2 . A2 .",
    "G2 ~ G3 . G2 ~ G3 . G2 ~ F2 . D2 . G2 .",
    "C2 ~ C3 . C2 ~ C3 . C2 . G2 . C3 ~ . ."
  );
  const spBassBreak4 = joinBars(
    "A2 ~ A3 . A2 ~ A3 . A2 ~ A3 . G2 . E2 .",
    "F2 ~ F3 . F2 ~ F3 . F2 ~ F3 . E2 . C2 .",
    "G2 ~ G3 . G2 ~ G3 . G2 ~ G3 . B2 . D3 .",
    "C2 ~ C3 . C2 ~ C3 . C2 . G2 . C3 ~ . ."
  );
  const spOutro4 = joinBars(
    "A5 . . A5 B5 ~ . . A5 ~ . . D6 ~ . .",
    "C#6 ~ ~ ~ . . . . A5 . . A5 B5 ~ . .",
    "G6 . . G6 F#6 ~ . . D6 ~ . . E6 ~ . .",
    "D6 ~ ~ ~ ~ ~ ~ ~ . . . . . . . ."
  );
  const spOutroChords4 = chords(
    ["D4", "F#4", "A4", "D5"],
    ["A3", "C#4", "E4", "A4"],
    ["A3", "C#4", "E4", "G4"],
    ["D4", "F#4", "A4", "D5"]
  );

  // Key-change (+2 semitones -> D Major) for the celebratory finale!
  const spChords8D = shiftChords(spChords8, 2);
  const spChordsBreak4D = shiftChords(spChordsBreak4, 2);
  const spPartyLead8D = shiftArr(spPartyLead8, 2);
  const spCounter8D = shiftArr(spCounter8, 2);
  const spSolo4D = shiftArr(spSolo4, 2);
  const spBass8D = shiftArr(spBass8, 2);
  const spBassBreak4D = shiftArr(spBassBreak4, 2);

  const trackSecretBday = {
    id: "gemini_bday_8bit",
    num: 11,
    badgeNum: "🎂",
    secret: true,
    title: "Happy Birthday, Cloud-Ops! 🎂",
    subtitle: "12·06 隐藏彩蛋曲 · 8-Bit 派对电音变奏《生日快乐》",
    genre: "8-Bit Party Remix",
    mood: "彩带礼花 · 生日快乐",
    bpm: 128,
    key: "C → D Major",
    accent: "#fbbf24",
    sceneTag: "12·06 Gemini 生日彩蛋",
    timbre: {
      lead: "pulse12",
      counter: "triBell",
      arp: "pulse12",
      bass: "nesTri",
      pad: "supersaw",
      sidechain: 0.62,
      delayWet: 0.24,
      leadVol: 0.23,
      padVol: 0.18,
      arpVol: 0.11,
      bassVol: 0.27,
      drumVol: 0.31,
    },
    sections: {
      musicBox: { bars: 8, chords: spChords8, lead: octUp(spTheme8), bass: null, arp: "sparkle8", pad: "soft", drums: "none" },
      verse: { bars: 8, chords: spChords8, lead: spPartyLead8, bass: spBass8, arp: "up8", pad: "soft", drums: "fourOnFloor" },
      buildup: { bars: 4, chords: spChordsBreak4, lead: spBuild4, bass: spBassBreak4, arp: "fast16", pad: "pump", drums: "buildSnare", riser: true },
      partyDrop: { bars: 8, chords: spChords8, lead: spPartyLead8, counter: spCounter8, bass: spBass8, arp: "up16", pad: "futureChop", drums: "fourOnFloor", crash: true },
      partyDrop2: { bars: 8, chords: spChords8, lead: spPartyLead8, counter: spCounter8, bass: spBass8, arp: "upDown16", pad: "futureChop", drums: "trapDouble" },
      solo: { bars: 4, chords: spChordsBreak4, lead: spSolo4, bass: spBassBreak4, arp: "up16", pad: "pump", drums: "fourOnFloor" },
      soloHi: { bars: 4, chords: spChordsBreak4, lead: octUp(spSolo4), counter: spSolo4, bass: spBassBreak4, arp: "fast16", pad: "futureChop", drums: "fourOnFloor" },
      musicBox2: { bars: 8, chords: spChords8, lead: octUp(spTheme8), counter: spCounter8, bass: null, arp: "sparkle8", pad: "soft", drums: "hatsOnly" },
      buildupMod: { bars: 4, chords: spChordsBreak4, lead: spBuild4, bass: spBassBreak4, arp: "fast16", pad: "pump", drums: "buildSnare", riser: true },
      finaleD1: { bars: 8, chords: spChords8D, lead: spPartyLead8D, counter: spCounter8D, bass: spBass8D, arp: "up16", pad: "futureChop", drums: "fourOnFloor", crash: true },
      finaleD2: { bars: 8, chords: spChords8D, lead: spPartyLead8D, counter: spCounter8D, bass: spBass8D, arp: "fast16", pad: "futureChop", drums: "trapDouble" },
      soloD: { bars: 4, chords: spChordsBreak4D, lead: spSolo4D, counter: spSolo4D, bass: spBassBreak4D, arp: "upDown16", pad: "futureChop", drums: "fourOnFloor", crash: true },
      outroBox: { bars: 4, chords: spOutroChords4, lead: spOutro4, bass: null, arp: "sparkle8", pad: "soft", drums: "none" },
    },
    // 8+8+4+8+8 + 4+4+8+8 + 4+8+8+4+8+4 = 96 bars @ 128 BPM = 180.0s (03:00)
    arrangement: [
      "musicBox", "verse", "buildup", "partyDrop", "partyDrop2",
      "solo", "soloHi", "musicBox2", "verse",
      "buildupMod", "finaleD1", "finaleD2", "soloD", "finaleD2", "outroBox",
    ],
  };

  window.CO_CONTENT.bgmTracks = [
    track01,
    track02,
    track03,
    track04,
    track05,
    track06,
    track07,
    track08,
    track09,
    track10,
    trackSecretBday,
  ];
})();
