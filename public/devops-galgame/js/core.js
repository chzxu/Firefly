/* ============================================================================
 * 《机房物语：云端筑梦录》v2 — Core State, Save/Load, Economy, Combo, Achievements
 * ============================================================================ */
(() => {
  "use strict";

  const C = window.CO_CONTENT;
  const SAVE_KEY = "cloud_ops_galgame_save_v2";
  const BASE_MAX_HP = 10;
  const DIFF_REWARD = { 1: 80, 2: 150, 3: 260 };

  const CO = (window.CO = {
    C,
    SAVE_KEY,
    BASE_MAX_HP,
    DIFF_REWARD,
    state: null,
    ephemeral: {
      shuffledOptions: [],
      wrongIndices: new Set(),
      stepLocked: false,
      teachDismissed: false,
      hintUsedThisStep: false,
      bossTimerId: null,
      bossSecondsLeft: 90,
      incidentQueue: null, // active incident steps
      reviewStep: null, // active office coworker review question
      lastOfficeReturnPhase: null,
      minigameCallback: null,
    },
  });

  // ==================== 8-BIT WEB AUDIO SYNTHESIZER ====================
  const SFX = (() => {
    let ctx = null;
    let enabled = true;

    function ac() {
      if (!enabled) return null;
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctx = new AudioCtx();
      }
      if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }

    function tone(freq, dur, type = "square", vol = 0.05, delay = 0) {
      const a = ac();
      if (!a) return;
      const now = a.currentTime + delay;
      const osc = a.createOscillator();
      const g = a.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g);
      g.connect(a.destination);
      osc.start(now);
      osc.stop(now + dur);
    }

    return {
      isEnabled: () => enabled,
      setEnabled(v) { enabled = !!v; },
      toggle() {
        enabled = !enabled;
        if (enabled) tone(660, 0.06, "square", 0.04);
        return enabled;
      },
      click: () => tone(520, 0.045, "square", 0.035),
      coin: () => {
        tone(988, 0.08, "square", 0.055, 0);
        tone(1319, 0.16, "square", 0.055, 0.08);
      },
      error: () => {
        tone(220, 0.12, "sawtooth", 0.06, 0);
        tone(155, 0.18, "sawtooth", 0.06, 0.1);
      },
      shield: () => {
        tone(440, 0.07, "triangle", 0.07, 0);
        tone(660, 0.12, "triangle", 0.07, 0.06);
      },
      buy: () => {
        tone(587, 0.06, "square", 0.05, 0);
        tone(880, 0.1, "square", 0.05, 0.06);
      },
      gift: () => {
        tone(523, 0.07, "triangle", 0.065, 0);
        tone(659, 0.07, "triangle", 0.065, 0.07);
        tone(784, 0.14, "triangle", 0.065, 0.14);
      },
      alarm: () => {
        tone(880, 0.12, "sawtooth", 0.06, 0);
        tone(620, 0.12, "sawtooth", 0.06, 0.14);
        tone(880, 0.14, "sawtooth", 0.06, 0.28);
      },
      meow: () => {
        tone(780, 0.09, "triangle", 0.06, 0);
        tone(920, 0.14, "triangle", 0.055, 0.07);
      },
      chapterClear: () => {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.13, "square", 0.05, i * 0.085));
      },
    };
  })();
  CO.SFX = SFX;

  // ==================== UTILITIES ====================
  CO.escapeHtml = (str) =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  CO.formatInlineMarkdown = (text) =>
    CO.escapeHtml(text)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

  // Single-pass longest-match glossary term linking AFTER escapeHtml (never matches inside HTML tags)
  const sortedGlossaryKeys = (C.glossary || [])
    .map((g) => g.key)
    .sort((a, b) => b.length - a.length);

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  CO.linkGlossaryTerms = (rawText, preferredTerms = []) => {
    const html = CO.formatInlineMarkdown(rawText);
    const linked = new Set();
    const parts = html.split(/(<code>[\s\S]*?<\/code>|<[^>]+>)/g);
    const candidateKeys = Array.from(new Set([...(preferredTerms || []), ...sortedGlossaryKeys])).sort(
      (a, b) => b.length - a.length
    );
    if (candidateKeys.length === 0) return html;
    const pattern = new RegExp(candidateKeys.map((k) => escapeRegex(CO.escapeHtml(k))).join("|"), "g");
    const escToRaw = new Map(candidateKeys.map((k) => [CO.escapeHtml(k), k]));

    return parts
      .map((part) => {
        if (!part || part.startsWith("<")) return part;
        return part.replace(pattern, (matched) => {
          const rawKey = escToRaw.get(matched) || matched;
          if (linked.has(rawKey)) return matched;
          linked.add(rawKey);
          return `<button type="button" class="term" data-term="${CO.escapeHtml(rawKey)}">${matched}</button>`;
        });
      })
      .join("");
  };

  CO.shuffleArray = (arr) => {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  // ==================== COMMAND NORMALIZER, ANATOMY & CLIPBOARD ====================
  function tokenizeShellSimple(str) {
    const tokens = [];
    let cur = "";
    let quote = "";
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (ch === quote) {
          quote = "";
          cur += '"';
        } else {
          cur += ch;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        cur += '"';
      } else if (/\s/.test(ch)) {
        if (cur) {
          tokens.push(cur);
          cur = "";
        }
      } else {
        cur += ch;
      }
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  CO.normalizeCmd = (str) => {
    const cleaned = String(str || "")
      .trim()
      .replace(/^\$\s+/, "")
      .replace(/\s*\|\s*/g, " | ")
      .replace(/\s*&&\s*/g, " && ")
      .replace(/\s*>\s*/g, " > ")
      .replace(/\s+/g, " ");
    if (!cleaned) return "";
    const tokens = tokenizeShellSimple(cleaned);
    const norm = tokens.map((tok) => {
      // Canonicalize combined single-letter short flags (e.g. -al -> -la sorted, -ti -> -it)
      if (/^-[a-zA-Z]{2,6}$/.test(tok)) {
        return "-" + tok.slice(1).split("").sort().join("");
      }
      return tok;
    });
    return norm.join(" ");
  };

  const CMD_DICT = {
    // Core binaries
    pwd: { kind: "bin", tip: "Print Working Directory：打印当前工作目录绝对路径" },
    ls: { kind: "bin", tip: "列出目录内容" },
    cd: { kind: "bin", tip: "切换当前工作目录" },
    cat: { kind: "bin", tip: "拼接并打印文本文件内容" },
    less: { kind: "bin", tip: "分页浏览大文件（支持 / 搜索）" },
    head: { kind: "bin", tip: "查看文件前几行（默认 10 行）" },
    tail: { kind: "bin", tip: "查看文件末尾内容" },
    grep: { kind: "bin", tip: "按模式过滤搜索文本行" },
    awk: { kind: "bin", tip: "按列提取/统计结构化文本" },
    sed: { kind: "bin", tip: "流编辑器，用于替换或删改文本" },
    find: { kind: "bin", tip: "按文件名、类型、时间或大小递归查找文件" },
    xargs: { kind: "bin", tip: "把标准输入转为后续命令的参数" },
    sort: { kind: "bin", tip: "对文本行进行排序" },
    uniq: { kind: "bin", tip: "去除相邻重复行（常配合 -c 计数）" },
    wc: { kind: "bin", tip: "统计行数/单词数/字节数" },
    mkdir: { kind: "bin", tip: "创建目录" },
    cp: { kind: "bin", tip: "复制文件或目录" },
    mv: { kind: "bin", tip: "移动或重命名文件" },
    rm: { kind: "bin", tip: "删除文件或目录（谨慎使用）" },
    ln: { kind: "bin", tip: "创建硬链接或软链接" },
    tar: { kind: "bin", tip: "打包与压缩/解压归档文件" },
    chmod: { kind: "bin", tip: "修改文件或目录的 rwx 访问权限" },
    chown: { kind: "bin", tip: "修改文件所属用户与用户组" },
    ps: { kind: "bin", tip: "查看进程快照" },
    top: { kind: "bin", tip: "实时监控系统负载与进程资源" },
    htop: { kind: "bin", tip: "增强版交互式进程监控器" },
    kill: { kind: "bin", tip: "向指定 PID 进程发送信号" },
    pkill: { kind: "bin", tip: "按进程名发送信号" },
    pgrep: { kind: "bin", tip: "按名称查找匹配进程 PID" },
    lsof: { kind: "bin", tip: "列出进程打开的文件句柄与端口" },
    df: { kind: "bin", tip: "查看文件系统磁盘空间或 inode 占用" },
    du: { kind: "bin", tip: "统计指定目录或文件占用的磁盘体积" },
    free: { kind: "bin", tip: "查看物理内存与 Swap 占用" },
    vmstat: { kind: "bin", tip: "监控虚拟内存、IO 与 CPU 上下文切换" },
    iostat: { kind: "bin", tip: "排查磁盘 I/O 读写吞吐与延迟瓶颈" },
    systemctl: { kind: "bin", tip: "systemd 服务与守护进程管理主命令" },
    journalctl: { kind: "bin", tip: "查询 systemd 结构化系统与服务日志" },
    ss: { kind: "bin", tip: "现代 Socket 状态与端口监听查询工具（替代 netstat）" },
    ip: { kind: "bin", tip: "配置与查看网卡 IP、路由表与链路" },
    curl: { kind: "bin", tip: "命令行 HTTP/HTTPS 请求与接口调试工具" },
    dig: { kind: "bin", tip: "DNS 域名解析链路详细查询工具" },
    nslookup: { kind: "bin", tip: "快速查询域名 DNS 解析记录" },
    tcpdump: { kind: "bin", tip: "命令行网络抓包分析利器" },
    ping: { kind: "bin", tip: "发送 ICMP Echo 探测网络连通性与往返延迟" },
    traceroute: { kind: "bin", tip: "追踪数据包到达目标所经的每一跳路由器" },
    mtr: { kind: "bin", tip: "结合 ping 与 traceroute 的持续链路丢包诊断工具" },
    ufw: { kind: "bin", tip: "Ubuntu 简易防火墙管理前端" },
    iptables: { kind: "bin", tip: "Linux 内核 Netfilter 防火墙与 NAT 规则工具" },
    ssh: { kind: "bin", tip: "加密远程登录目标主机" },
    scp: { kind: "bin", tip: "基于 SSH 的安全文件传输" },
    rsync: { kind: "bin", tip: "增量高效文件同步与备份工具" },
    crontab: { kind: "bin", tip: "管理用户周期性定时任务" },
    nginx: { kind: "bin", tip: "Nginx Web/反向代理服务控制命令" },
    mysqldump: { kind: "bin", tip: "MySQL 逻辑导出与备份工具" },
    "redis-cli": { kind: "bin", tip: "Redis 交互式与命令行客户端" },
    git: { kind: "bin", tip: "分布式版本控制系统" },
    docker: { kind: "bin", tip: "Docker 容器与镜像管理 CLI" },
    kubectl: { kind: "bin", tip: "Kubernetes 集群声明式控制主命令行" },
    helm: { kind: "bin", tip: "Kubernetes 应用包（Chart）管理与发布工具" },
    kubeadm: { kind: "bin", tip: "Kubernetes 集群初始化与节点升级工具" },
    crictl: { kind: "bin", tip: "CRI 容器运行时底层排障调试 CLI" },
    ansible: { kind: "bin", tip: "无代理批量自动化运维执行器" },
    "ansible-playbook": { kind: "bin", tip: "运行声明式 YAML 自动化剧本" },
    terraform: { kind: "bin", tip: "基础设施即代码（IaC）编排工具" },
    promtool: { kind: "bin", tip: "Prometheus 配置与告警规则语法校验工具" },
    etcdctl: { kind: "bin", tip: "Kubernetes 核心键值库 etcd 的运维与快照工具" },
    // Common subcommands & operators
    "|": { kind: "op", tip: "管道符：把前一条命令的标准输出交给下一条命令作为输入" },
    "&&": { kind: "op", tip: "逻辑与：前一条命令成功（退出码 0）后才执行下一条" },
    ">": { kind: "op", tip: "覆盖重定向：把输出写入目标文件" },
    ">>": { kind: "op", tip: "追加重定向：把输出追加到文件末尾" },
    get: { kind: "sub", tip: "获取并列出 K8s 资源对象列表" },
    describe: { kind: "sub", tip: "查看资源详细配置与关键 Events 排障事件" },
    logs: { kind: "sub", tip: "拉取容器/Pod 标准输出与错误日志" },
    exec: { kind: "sub", tip: "进入正在运行的容器内部执行命令" },
    apply: { kind: "sub", tip: "按 YAML 清单声明式创建或更新资源" },
    rollout: { kind: "sub", tip: "管理 Deployment 滚动更新进度与历史回滚" },
    top: { kind: "sub", tip: "查看节点或容器实时资源占用" },
    // Frequent flags
    "-l": { kind: "flag", tip: "长列表/标签选择器（如 ls -l 或 kubectl -l app=web）" },
    "-a": { kind: "flag", tip: "显示全部对象（含隐藏文件或已停止容器）" },
    "-la": { kind: "flag", tip: "长列表 + 显示以 . 开头的隐藏文件" },
    "-al": { kind: "flag", tip: "长列表 + 显示以 . 开头的隐藏文件" },
    "-f": { kind: "flag", tip: "持续跟踪输出(-f) 或 指定清单文件(-f file.yaml)" },
    "-n": { kind: "flag", tip: "指定 Kubernetes Namespace 命名空间 / 显示行数或数字端口" },
    "-A": { kind: "flag", tip: "查看所有命名空间（--all-namespaces）" },
    "--all-namespaces": { kind: "flag", tip: "跨越全部命名空间查询资源" },
    "-o": { kind: "flag", tip: "指定输出格式（如 -o wide / -o yaml / -o json）" },
    "-p": { kind: "flag", tip: "端口映射宿主:容器(-p) / 保留权限(-p) / 打印进程(-p)" },
    "-v": { kind: "flag", tip: "挂载数据卷(-v 宿主:容器) / 显示详细过程" },
    "-e": { kind: "flag", tip: "向容器注入环境变量(-e KEY=VAL)" },
    "-d": { kind: "flag", tip: "后台守护运行(Detached)" },
    "-it": { kind: "flag", tip: "分配交互式伪终端（-i 保持输入 + -t 分配 TTY）" },
    "--rm": { kind: "flag", tip: "容器退出后自动清理临时容器文件系统" },
    "-tulnp": { kind: "flag", tip: "查看 TCP(-t)/UDP(-u)/监听(-l)/数字端口(-n)/对应进程(-p)" },
    "-i": { kind: "flag", tip: "忽略大小写 / 查看 inode / 指定网卡或私钥" },
    "-r": { kind: "flag", tip: "递归处理子目录" },
    "-R": { kind: "flag", tip: "递归处理整个目录树" },
    "-h": { kind: "flag", tip: "人类可读单位显示（KB/MB/GB）" },
    "-t": { kind: "flag", tip: "测试配置文件语法（如 nginx -t）" },
    "-u": { kind: "flag", tip: "按 systemd unit 服务名过滤" },
    "--dry-run=client": { kind: "flag", tip: "仅客户端预演生成 YAML，不真正提交到集群" },
    "--atomic": { kind: "flag", tip: "升级失败时自动原子回滚到上一版本" },
    "--check": { kind: "flag", tip: "仅预演检查变更影响，不实际修改目标主机" },
  };

  CO.cmdAnatomy = (cmdStr) => {
    const raw = String(cmdStr || "").trim();
    if (!raw) return [];
    const tokens = raw.split(/\s+/);
    const out = [];
    tokens.forEach((tok, idx) => {
      let info = CMD_DICT[tok];
      if (!info && idx === 0 && tok.startsWith("sudo")) {
        info = { kind: "bin", tip: "以管理员（root）特权执行后续命令" };
      } else if (!info && tok.startsWith("--")) {
        const baseFlag = tok.split("=")[0];
        info = CMD_DICT[baseFlag] || { kind: "flag", tip: "长格式具名开关/参数" };
      } else if (!info && tok.startsWith("-") && tok.length > 1) {
        info = { kind: "flag", tip: "短格式命令开关参数" };
      } else if (!info && (tok.startsWith("/") || tok.startsWith("./") || tok.startsWith("~"))) {
        info = { kind: "arg", tip: "目标文件或目录路径" };
      } else if (!info) {
        info = idx === 0
          ? { kind: "bin", tip: "主执行命令或指令动作" }
          : { kind: "arg", tip: "目标对象、镜像名或参数值" };
      }
      out.push({ token: tok, kind: info.kind, tip: info.tip });
    });
    return out;
  };

  CO.copyText = async (text) => {
    const str = String(text || "");
    if (!str) return false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch {
      // Fallback below for file:// environments
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch {
      return false;
    }
  };

  // ==================== TOP-LAYER DIALOG ANIMATION (MODERN WEB GUIDANCE) ====================
  let supportsDisplayTransitionCache;
  function canTransitionDisplay() {
    if (supportsDisplayTransitionCache !== undefined) return supportsDisplayTransitionCache;
    if (!window.CSS || !window.CSS.supports || !window.CSS.supports("transition-behavior", "allow-discrete") || !document.body) {
      return false;
    }
    const probe = document.createElement("div");
    probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
    document.body.appendChild(probe);
    window.getComputedStyle(probe).display;
    probe.style.display = "none";
    supportsDisplayTransitionCache = window.getComputedStyle(probe).display === "block";
    probe.remove();
    return supportsDisplayTransitionCache;
  }

  function supportsTopLayerExit() {
    return !!(window.CSS && window.CSS.supports && window.CSS.supports("overlay", "auto") && canTransitionDisplay());
  }

  CO.closeDialogAnimated = async (dialog) => {
    if (!dialog || !dialog.open) return;
    if (!supportsTopLayerExit()) {
      if (dialog.hasAttribute("data-closing")) return;
      dialog.setAttribute("data-closing", "");
      const animations = typeof dialog.getAnimations === "function" ? dialog.getAnimations({ subtree: true }) : [];
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => window.setTimeout(r, 450)),
        ]);
      }
      if (!dialog.hasAttribute("data-closing")) return;
      dialog.removeAttribute("data-closing");
    }
    if (dialog.open) dialog.close();
  };

  // ==================== STATE & SAVE ====================
  CO.createFreshState = () => ({
    started: false,
    phase: "title", // 'title' | 'intro' | 'step' | 'outro' | 'office' | 'incident' | 'review' | 'complete'
    chapterIdx: 0,
    introIdx: 0,
    stepIdx: 0,
    day: 1,
    timeSlot: 4, // 0=08:30清晨, 1=10:30上午, 2=12:30午休, 3=15:00午后, 4=18:00黄昏, 5=21:30夜晚, 6=00:30深夜
    stepTimeTicks: 0,
    hp: BASE_MAX_HP,
    money: 0,
    totalEarned: 0,
    todayEarned: 0,
    xp: 0,
    shields: 0,
    combo: 0,
    maxCombo: 0,
    hintCards: 1, // start with 1 free hint card so beginners can try 💡
    chapterFreeHintUsed: false,
    dailyHintUsed: false,
    dailyCatPetted: false,
    advancedMode: false,
    artStyle: "pixel", // 'pixel' (像素小人舞台，默认) | 'hd' (2D 精绘立绘舞台)
    artStyleUserSet: false,
    typingChallengeMode: false,
    sfxEnabled: true,
    bgmVolume: 0.65,
    bgmTrackId: "alone_8bit",
    bgmLoopMode: "single",
    bgmAutoScene: false,
    bgmSecretUnlocked: false,

    ownedPermanent: [], // hardware + furniture + permanent tools
    bag: { coffee_711: 0, energy: 0, noodle: 0, latte: 0, bento: 0, takeout: 0, massage: 0 },
    gifts: {},
    dailyBought: {}, // itemId -> count today
    bonds: { linxi: 10, mikan: 15, chenmo: 10, xiaozhou: 10, aoi: 10, suqing: 10, moli: 10, wangzong: 10 },
    tapBondUsedChapter: {}, // charId -> count in current chapter
    officeChattedToday: {},
    officeReviewedToday: {},
    giftTypesSent: [],

    solvedSteps: {}, // stepId -> { status: 'first'|'retry'|'rescue' }
    clearedChapters: [],
    chapterNoDamage: true,
    chapterAllFirstTry: true,
    stepsSinceIncident: 0,
    incidentsThisChapter: 0,
    incidentsResolved: 0,

    minigamePlaysToday: 0,
    minigamesPlayedTypes: [],
    dinoHighScore: 0,
    viewedTerms: [],
    viewedPortraits: [],
    cliTypedCount: 0,
    wrongHistory: {}, // stepId -> { wrongs: number, mastered: boolean }
    mistakesCleared: 0,
    dailyBounties: null,
    bountiesClaimed: 0,
    unlockedCGs: [],
    watchedCGs: [],
    dailyGalPoke: {},
    storyCleared: [],
    achievements: [],
    stats: { firstTry: 0, retryWin: 0, rescue: 0, wrongCount: 0 },
  });

  CO.saveGame = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(CO.state));
    } catch {
      // Ignore storage quota errors
    }
  };

  CO.loadSavedGame = () => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.hp !== "number") return null;
      const fresh = CO.createFreshState();
      return {
        ...fresh,
        ...parsed,
        artStyle: parsed.artStyleUserSet ? (parsed.artStyle || "pixel") : "pixel",
        artStyleUserSet: !!parsed.artStyleUserSet,
        bag: { ...fresh.bag, ...(parsed.bag || {}) },
        bonds: { ...fresh.bonds, ...(parsed.bonds || {}) },
        stats: { ...fresh.stats, ...(parsed.stats || {}) },
        wrongHistory: parsed.wrongHistory || {},
        viewedPortraits: Array.isArray(parsed.viewedPortraits) ? parsed.viewedPortraits : [],
        unlockedCGs: Array.isArray(parsed.unlockedCGs) ? parsed.unlockedCGs : [],
        watchedCGs: Array.isArray(parsed.watchedCGs) ? parsed.watchedCGs : [],
        dailyGalPoke: parsed.dailyGalPoke || {},
      };
    } catch {
      return null;
    }
  };

  // ==================== ECONOMY & COMPANY LEVEL ENGINE ====================
  CO.econ = {
    effects() {
      const res = {
        bonusPct: 0,
        xpPct: 0,
        shieldPerDay: 0,
        maxHp: BASE_MAX_HP,
        dailyIncome: 0,
        freeHintPerChapter: 0,
        dailyHint: 0,
        dailyFreeHeal: 0,
        minigameExtraPlays: 0,
        minigameRewardPct: 0,
        immune: new Set(),
        backup: false,
        router4g: false,
        catDailyHeal: 0,
      };
      for (const id of CO.state.ownedPermanent) {
        const it = C.items.find((x) => x.id === id);
        if (!it || !it.effects) continue;
        const e = it.effects;
        if (e.bonusPct) res.bonusPct += e.bonusPct;
        if (e.xpPct) res.xpPct += e.xpPct;
        if (e.shieldPerDay) res.shieldPerDay += e.shieldPerDay;
        if (e.maxHp) res.maxHp += e.maxHp;
        if (e.dailyIncome) res.dailyIncome += e.dailyIncome;
        if (e.freeHintPerChapter) res.freeHintPerChapter += e.freeHintPerChapter;
        if (e.dailyHint) res.dailyHint += e.dailyHint;
        if (e.dailyFreeHeal) res.dailyFreeHeal += e.dailyFreeHeal;
        if (e.minigameExtraPlays) res.minigameExtraPlays += e.minigameExtraPlays;
        if (e.minigameRewardPct) res.minigameRewardPct += e.minigameRewardPct;
        if (e.catDailyHeal) res.catDailyHeal += e.catDailyHeal;
        if (e.backup) res.backup = true;
        if (e.router4g) res.router4g = true;
        if (Array.isArray(e.immune)) e.immune.forEach((incId) => res.immune.add(incId));
      }
      return res;
    },

    maxHp() {
      return CO.econ.effects().maxHp;
    },

    comboBonusPct(combo) {
      if (combo >= 12) return 0.5;
      if (combo >= 8) return 0.4;
      if (combo >= 5) return 0.25;
      if (combo >= 3) return 0.1;
      return 0;
    },

    getCompanyLevelInfo() {
      const levels = C.office.levels;
      let cur = levels[0];
      let next = levels[1] || null;
      for (let i = 0; i < levels.length; i++) {
        if (CO.state.xp >= levels[i].minXp) {
          cur = levels[i];
          next = levels[i + 1] || null;
        }
      }
      const pct = next
        ? Math.min(100, Math.round(((CO.state.xp - cur.minXp) / (next.minXp - cur.minXp)) * 100))
        : 100;
      return { cur, next, pct };
    },

    getOfficeVariant() {
      const lv = CO.econ.getCompanyLevelInfo().cur.level;
      let rank = lv >= 4 ? 2 : lv >= 3 ? 1 : 0;
      // Ensure desk space for all currently joined employees
      const maxSlotJoined = Object.values(C.characters).reduce((mx, ch) => {
        if (ch.joinChapter >= 0 && CO.state.chapterIdx >= ch.joinChapter && ch.deskSlot > mx) {
          return ch.deskSlot;
        }
        return mx;
      }, 0);
      if (maxSlotJoined >= 6) rank = Math.max(rank, 2);
      else if (maxSlotJoined >= 4) rank = Math.max(rank, 1);
      return rank === 2 ? "company" : rank === 1 ? "startup" : "studio";
    },

    addMoney(amount) {
      CO.state.money = Math.max(0, CO.state.money + amount);
      if (amount > 0) {
        CO.state.totalEarned += amount;
        CO.state.todayEarned += amount;
      }
      CO.ach.checkAll();
    },

    addXp(rawXp) {
      const prevLv = CO.econ.getCompanyLevelInfo().cur.level;
      const mult = 1 + CO.econ.effects().xpPct;
      const gain = Math.round(rawXp * mult);
      CO.state.xp += gain;
      const nextLvInfo = CO.econ.getCompanyLevelInfo().cur;
      if (nextLvInfo.level > prevLv) {
        CO.toast("🏢 公司升级！", `恭喜晋升为「Lv.${nextLvInfo.level} ${nextLvInfo.name}」！`, "ach");
      }
      CO.ach.checkAll();
      return gain;
    },

    addBond(charId, delta) {
      if (!CO.state.bonds[charId] && CO.state.bonds[charId] !== 0) CO.state.bonds[charId] = 10;
      CO.state.bonds[charId] += delta;
      if (CO.cg && CO.cg.checkUnlocks) CO.cg.checkUnlocks();
      CO.ach.checkAll();
    },

    getBondLevel(val) {
      if (val >= 170) return { lv: 5, label: "Lv.5 永恒羁绊" };
      if (val >= 120) return { lv: 4, label: "Lv.4 挚友" };
      if (val >= 75) return { lv: 3, label: "Lv.3 生死战友" };
      if (val >= 40) return { lv: 2, label: "Lv.2 默契搭档" };
      return { lv: 1, label: "Lv.1 同行新人" };
    },

    rewardForStep(step, isFirstTry, isRescue) {
      const eff = CO.econ.effects();
      const diff = step.difficulty || 1;
      if (isRescue) {
        const xpGain = CO.econ.addXp(5);
        return { money: 0, xp: xpGain, milestoneMsg: "" };
      }

      let comboVal = CO.state.combo;
      if (isFirstTry) {
        comboVal = CO.state.combo + 1;
        CO.state.combo = comboVal;
        if (comboVal > CO.state.maxCombo) CO.state.maxCombo = comboVal;
      } else {
        CO.state.combo = 0;
        CO.state.chapterAllFirstTry = false;
      }

      const base = DIFF_REWARD[diff] || 80;
      const retryMult = isFirstTry ? 1 : 0.5;
      const comboPct = isFirstTry ? CO.econ.comboBonusPct(comboVal) : 0;
      const advPct = CO.state.advancedMode ? 0.2 : 0;
      const money = Math.round(base * retryMult * (1 + comboPct + eff.bonusPct + advPct));

      CO.econ.addMoney(money);
      const xpGain = CO.econ.addXp(20 * diff);

      let milestoneMsg = "";
      if (isFirstTry) {
        milestoneMsg = CO.econ.handleComboMilestone(comboVal);
      }
      CO.ach.checkAll();
      return { money, xp: xpGain, milestoneMsg };
    },

    handleComboMilestone(combo) {
      if (combo === 3) {
        CO.econ.addMoney(50);
        CO.state.bag.coffee_711 = (CO.state.bag.coffee_711 || 0) + 1;
        CO.ach.unlock("combo_3");
        CO.toast("🔥 3 连击达成！", "林夕请你喝冰美式！额外 +¥50，背包 +1 便利店冰美式！", "combo");
        return "3 连击里程碑：+¥50 + 冰美式×1";
      }
      if (combo === 5) {
        CO.econ.addMoney(150);
        CO.state.hintCards += 1;
        CO.state.shields += 1;
        CO.ach.unlock("combo_5");
        CO.toast("🔥 5 连击达成！", "手感火热！额外 +¥150、请教券 +1、护盾 +1！", "combo");
        return "5 连击里程碑：+¥150 + 请教券×1 + 护盾×1";
      }
      if (combo === 8) {
        CO.econ.addMoney(400);
        const giftPool = C.items.filter((i) => i.category === "gift");
        const rndGift = giftPool[Math.floor(Math.random() * giftPool.length)];
        if (rndGift) CO.state.gifts[rndGift.id] = (CO.state.gifts[rndGift.id] || 0) + 1;
        CO.econ.addXp(150);
        CO.ach.unlock("combo_8");
        CO.toast("🔥 8 连击机房神枪手！", `+¥400、XP +150，掉落礼物「${rndGift ? rndGift.name : "奶茶"}」！`, "combo");
        return "8 连击里程碑：+¥400 + 随机礼物 + 150 XP";
      }
      if (combo === 12) {
        CO.econ.addMoney(800);
        Object.values(C.characters).forEach((ch) => {
          if (ch.joinChapter >= 0 && CO.state.chapterIdx >= ch.joinChapter) {
            CO.econ.addBond(ch.id, 5);
          }
        });
        CO.ach.unlock("combo_12");
        CO.toast("🏅 12 连击 · 金色工牌！", "额外 +¥800，全体在场同事好感 +5！", "combo");
        return "12 连击里程碑：+¥800 + 全员好感 +5";
      }
      if (combo === 20) {
        CO.econ.addMoney(2000);
        CO.ach.unlock("combo_20");
        CO.toast("👑 20 连击 · 运维之神！", "全机房起立鼓掌！狂奖 +¥2000！", "combo");
        return "20 连击传说里程碑：+¥2000！";
      }
      return "";
    },

    minigameDailyMax() {
      return 3 + CO.econ.effects().minigameExtraPlays;
    },

    minigameRemainingPlays() {
      return Math.max(0, CO.econ.minigameDailyMax() - CO.state.minigamePlaysToday);
    },
  };

  // ==================== IN-GAME TIME & ATMOSPHERE ENGINE ====================
  const TIME_SLOTS = [
    { id: "morning", clock: "08:30", label: "清晨", icon: "🌅", talkKey: "morning", weather: "朝霞微风" },
    { id: "forenoon", clock: "10:30", label: "上午", icon: "🌤️", talkKey: "morning", weather: "晴空万里" },
    { id: "noon", clock: "12:30", label: "午休", icon: "☀️", talkKey: "noon", weather: "晴朗暖阳" },
    { id: "afternoon", clock: "15:00", label: "午后", icon: "⛅", talkKey: "afternoon", weather: "云淡风轻" },
    { id: "evening", clock: "18:00", label: "黄昏", icon: "🌇", talkKey: "evening", weather: "橘色晚霞" },
    { id: "night", clock: "21:30", label: "夜晚", icon: "🌃", talkKey: "night", weather: "星河霓虹" },
    { id: "midnight", clock: "00:30", label: "深夜", icon: "🌙", talkKey: "night", weather: "静谧守夜" },
  ];

  CO.time = {
    SLOTS: TIME_SLOTS,
    getSlot() {
      const idx = CO.state && typeof CO.state.timeSlot === "number" ? CO.state.timeSlot : 4;
      return TIME_SLOTS[((idx % TIME_SLOTS.length) + TIME_SLOTS.length) % TIME_SLOTS.length];
    },
    setSlot(idx) {
      if (!CO.state) return;
      CO.state.timeSlot = ((idx % TIME_SLOTS.length) + TIME_SLOTS.length) % TIME_SLOTS.length;
      if (CO.state.timeSlot === 6 && CO.state.phase === "office") CO.ach.unlock("night_watch");
      CO.time.applyAtmosphere();
      CO.saveGame();
    },
    advance(ticks = 1) {
      if (!CO.state) return;
      CO.state.stepTimeTicks = (CO.state.stepTimeTicks || 0) + ticks;
      if (CO.state.stepTimeTicks >= 2) {
        const steps = Math.floor(CO.state.stepTimeTicks / 2);
        CO.state.stepTimeTicks %= 2;
        CO.state.timeSlot = ((CO.state.timeSlot || 0) + steps) % TIME_SLOTS.length;
      }
      CO.time.applyAtmosphere();
    },
    cycleManual() {
      if (!CO.state) return;
      CO.time.setSlot((CO.state.timeSlot || 0) + 1);
      return CO.time.getSlot();
    },
    applyAtmosphere() {
      const slot = CO.time.getSlot();
      document.body.dataset.time = slot.id;
      const hudDay = document.getElementById("hud-day");
      if (hudDay && CO.state) {
        hudDay.textContent = `DAY ${CO.state.day} · ${slot.icon} ${slot.clock} ${slot.label}`;
      }
      const offClock = document.getElementById("office-clock-pill");
      if (offClock && CO.state) {
        offClock.textContent = `${slot.icon} DAY ${CO.state.day} · ${slot.clock} ${slot.label}（${slot.weather}）`;
      }
      const lightsPill = document.getElementById("office-lights-pill");
      if (lightsPill) {
        lightsPill.hidden = !["evening", "night", "midnight"].includes(slot.id);
      }
      if (CO.state && CO.state.phase === "office" && CO.office && CO.office.refreshRails) {
        CO.office.refreshRails();
      }
    },
  };

  // ==================== ACHIEVEMENTS & TOASTS ====================
  CO.toast = (title, body, kind = "") => {
    const stack = document.getElementById("toast-stack");
    if (!stack) return;
    while (stack.children.length >= 3) {
      stack.firstElementChild.remove();
    }
    const el = document.createElement("div");
    el.className = `toast-item ${kind}`;
    el.innerHTML = `<strong>${CO.escapeHtml(title)}</strong><div style="margin-top:2px;font-size:12px">${CO.escapeHtml(body)}</div>`;
    stack.appendChild(el);
    window.setTimeout(() => el.remove(), 3800);
  };

  CO.ach = {
    unlock(id) {
      if (CO.state.achievements.includes(id)) return false;
      const meta = C.achievements.find((a) => a.id === id);
      if (!meta) return false;
      CO.state.achievements.push(id);
      CO.toast(`${meta.icon} 成就解锁：${meta.name}`, meta.desc, "ach");
      return true;
    },

    checkAll() {
      const s = CO.state;
      const solvedCnt = Object.keys(s.solvedSteps).length;
      if (solvedCnt >= 1) CO.ach.unlock("first_win");
      if (solvedCnt >= 150) CO.ach.unlock("solved_150");
      if (solvedCnt >= 350) CO.ach.unlock("solved_350");
      if (solvedCnt >= 500) CO.ach.unlock("solved_500");
      if (s.money >= 5000) CO.ach.unlock("rich_5000");
      if (s.money >= 20000) CO.ach.unlock("rich_20000");
      if (s.dinoHighScore >= 500) CO.ach.unlock("dino_500");
      if (s.dinoHighScore >= 1000) CO.ach.unlock("dino_1000");
      if (s.incidentsResolved >= 1) CO.ach.unlock("incident_1");
      if (s.incidentsResolved >= 10) CO.ach.unlock("incident_10");
      if (s.incidentsResolved >= 20) CO.ach.unlock("incident_20");
      if (s.viewedTerms.length >= 30) CO.ach.unlock("terms_30");
      if (s.viewedTerms.length >= 100) CO.ach.unlock("terms_100");
      if (s.minigamesPlayedTypes.length >= 10) CO.ach.unlock("all_minigames");
      if (s.giftTypesSent.length >= 1) CO.ach.unlock("gift_first");
      if (s.giftTypesSent.length >= 8) CO.ach.unlock("gift_all");
      const storiesDone = (s.storyCleared || []).length;
      if (storiesDone >= 1) CO.ach.unlock("story_first");
      if (storiesDone >= 10) CO.ach.unlock("story_10");
      if (storiesDone >= 25) CO.ach.unlock("story_25");

      const lv = CO.econ.getCompanyLevelInfo().cur.level;
      if (lv >= 2) CO.ach.unlock("lv2_company");
      if (lv >= 3) CO.ach.unlock("lv3_company");
      if (lv >= 4) CO.ach.unlock("lv4_company");
      if (lv >= 5) CO.ach.unlock("lv5_company");

      const hasHw = s.ownedPermanent.some((id) => {
        const it = C.items.find((x) => x.id === id);
        return it && it.category === "hardware";
      });
      if (hasHw) CO.ach.unlock("first_hw");

      const hasFurn = s.ownedPermanent.some((id) => {
        const it = C.items.find((x) => x.id === id);
        return it && it.category === "furniture";
      });
      if (hasFurn) CO.ach.unlock("first_furn");

      // Check chapter milestone achievements
      const cleared = new Set(s.clearedChapters);
      if ([0, 1, 2, 3, 4, 5].every((n) => cleared.has(`ch0${n}`))) CO.ach.unlock("ch_linux");
      if (["ch11", "ch12", "ch13", "ch14", "ch15", "ch16"].every((id) => cleared.has(id))) {
        CO.ach.unlock("ch_docker_k8s");
      }
      if (["ch17", "ch18", "ch19", "ch20"].every((id) => cleared.has(id))) {
        CO.ach.unlock("ch_devops");
      }
      if (cleared.has("ch21")) CO.ach.unlock("game_clear");
      if (["ch22", "ch23", "ch24", "ch25"].every((id) => cleared.has(id))) CO.ach.unlock("ch_deep_sys");
      if (["ch26", "ch27", "ch28", "ch29"].every((id) => cleared.has(id))) CO.ach.unlock("ch_deep_mw");
      if (["ch30", "ch31", "ch32", "ch33"].every((id) => cleared.has(id))) CO.ach.unlock("ch_deep_k8s");
      if (cleared.has("ch35")) CO.ach.unlock("master_all_36");

      // Check all 7 employees at Lv.3 (>=75)
      const staff = Object.values(C.characters).filter((c) => c.joinChapter >= 0);
      if (staff.every((c) => (s.bonds[c.id] || 0) >= 75)) CO.ach.unlock("bond_lv3_all");

      // New v4 achievements (portraits, CLI typing, mistake drill, bounties)
      const viewedP = s.viewedPortraits || [];
      if (viewedP.length >= 4) CO.ach.unlock("portrait_collector");
      if (Object.keys(C.characters).every((cid) => viewedP.includes(cid))) CO.ach.unlock("portrait_all");
      if ((s.cliTypedCount || 0) >= 1) CO.ach.unlock("cli_typist");
      if ((s.cliTypedCount || 0) >= 10) CO.ach.unlock("cli_master_10");
      if ((s.mistakesCleared || 0) >= 3) CO.ach.unlock("mistake_clear");
      if ((s.bountiesClaimed || 0) >= 5) CO.ach.unlock("bounty_hunter");
      const watched = s.watchedCGs || [];
      if (watched.length >= 1) CO.ach.unlock("cg_first");
      if (watched.length >= 6) CO.ach.unlock("cg_collector");
      if (watched.length >= 18) CO.ach.unlock("cg_master");
    },
  };
})();
