---
title: "AegisCloud Day 1｜裸机上线、黄金基线与 4 次真机排障全记录"
published: 2026-12-27
description: "在干净的 Ubuntu 24.04 虚拟机上从零交付最小权限 systemd 托管业务 aegis-web、落地 JSON 审计日志与第一份黄金基线，并完整复盘当天真实遇到的 4 个故障：代理 TUN + VMnet8 脱钩、apt 403、systemd 启动失败与非法 JSON 分隔符。"
tags: ["Linux", "运维", "systemd", "故障排查", "蓝队基线", "AegisCloud"]
category: AegisCloud 实战
draft: false
---

> **AegisCloud 实战系列** · Day 1｜裸机底座与遥测埋点
> 环境：Ubuntu Server 24.04（VMware Workstation NAT，4C / 4GB）· 实测于 2026-12-27

这篇文章不是「一路复制粘贴成功」的理想教程，而是今天在真机上从装系统开始，**把一个带 JSON 审计日志的业务服务 `aegis-web` 稳稳交付上线，并顺手把路上撞到的 4 个真机故障全部按证据链排干净**的完整记录。

---

## 一、今天交付什么（架构与安全边界）

`AegisCloud` 是后续 20 天会持续演进的同一个业务服务：今天先在裸机 Ubuntu 上跑通最小权限与可观测底座，后面再逐步叠 Nginx 反代、Docker、K8s、GitOps、Loki/Prometheus、auditd/Falco 与 SOAR 分诊。

```mermaid
flowchart LR
    C["本机验收脚本 smoke.py / curl"] -->|"127.0.0.1:8000 (仅回环)"| G["Gunicorn (User: aegis-web / nologin)"]
    S["systemd LoadCredential"] -->|"内存只读挂载 /etc/aegis-web/credentials.json"| G
    G --> F["Flask app.py (/healthz /metrics /login /api/tickets /upload)"]
    F -->|"只写 /var/lib/aegis-web"| DB["SQLite app.db + uploads/"]
    F -->|"stdout 单行 JSON + request_id"| J["journald -> /var/log/aegis-ops/day01/audit.jsonl"]
```

核心三条蓝队底线从第一天就定死：

1. **进程降权**：不用 `root` 也不使用维护账号 `ops` 跑业务，单独建无登录权限的系统账号 `aegis-web`。
2. **凭据分离**：密码哈希与会话密钥不进源码，锁在 `root:root 600` 的 `/etc/aegis-web/credentials.json`，由 `systemd` 启动时通过 `LoadCredential` 动态注入。
3. **只听回环**：在反向代理上线前，应用只绑定 `127.0.0.1:8000`，绝不暴露 `0.0.0.0:8000`。

---

## 二、冷快照与最小权限目录隔离

安装完 Ubuntu Server 24.04（勾选 `OpenSSH server`）后，第一件事是正常关机拍一张冷快照 **`Aegis-D01-clean`**，保证后面改炸配置时可以秒级回档。

随后划出 4 个职责与权限严格隔离的目录：

| 目录 | 属主 | 权限 | 用途 | 蓝队意义 |
| --- | --- | --- | --- | --- |
| `/opt/aegis-web` | `root:root` | `755` | 业务代码 `app.py` + Python `venv` | `aegis-web` 进程只有 `r-x`（读与执行），打穿业务也改不了源码 |
| `/etc/aegis-web` | `root:root` | `700` | `credentials.json`（`600`） | 仅 `root` 可进，由 `systemd` 托管注入 |
| `/var/lib/aegis-web` | `aegis-web:aegis-web` | `700` | SQLite 数据库 + 上传缓冲 | 仅业务进程自己可读写 |
| `/var/log/aegis-ops` | `root:root` | `700` | 黄金基线与审计归档 | 防止业务进程篡改取证基线 |

初始化环境与独立 `venv` 的关键命令：

```bash
sudo apt-get install -y python3-venv python3-pip curl jq sqlite3 lsof iproute2 procps ca-certificates
id aegis-web >/dev/null 2>&1 || sudo useradd --system --user-group --home-dir /var/lib/aegis-web --shell "$(command -v nologin)" aegis-web
sudo install -d -o root -g root -m 0755 /opt/aegis-web
sudo install -d -o root -g root -m 0700 /etc/aegis-web /var/log/aegis-ops
sudo install -d -o aegis-web -g aegis-web -m 0700 /var/lib/aegis-web /var/lib/aegis-web/uploads
sudo python3 -m venv /opt/aegis-web/venv
sudo /opt/aegis-web/venv/bin/python -m pip install -i https://pypi.tuna.tsinghua.edu.cn/simple 'Flask>=3.1,<3.2' 'gunicorn>=23,<24'
sudo /opt/aegis-web/venv/bin/python -m pip freeze | sudo tee /opt/aegis-web/requirements.lock >/dev/null
```

核对账号与依赖：

```text
aegis-web:x:999:988::/var/lib/aegis-web:/usr/sbin/nologin
No broken requirements found.
```

接着交互式生成加盐密码哈希（`pbkdf2:sha256:600000`）与随机 `secret`，锁死 `600` 权限：

```bash
sudo /opt/aegis-web/venv/bin/python -c 'import getpass,json,secrets,os; from werkzeug.security import generate_password_hash; p=getpass.getpass("设置 lab 实验密码(至少12位): "); assert len(p)>=12; os.umask(0o077); f=open("/etc/aegis-web/credentials.json","x"); json.dump({"password_hash":generate_password_hash(p,method="pbkdf2:sha256:600000"),"secret":secrets.token_hex(32)},f); f.close()'
sudo stat -c '%U %G %a %n' /etc/aegis-web/credentials.json
```

输出：

```text
root root 600 /etc/aegis-web/credentials.json
```

---

## 三、业务接口设计与 `systemd` 托管上线

`/opt/aegis-web/app.py` 包含 5 个接口与一套统一审计钩子：

- **`/healthz`**：真正对 SQLite 执行 `SELECT id FROM tickets LIMIT 1`，数据库异常直接返 `503`（不做虚假 `return "ok"`）。
- **`/metrics`**：线程安全计数器，暴露标准 Prometheus 文本指标 `aegis_http_requests_total{status="..."}`。
- **`/login`**：校验 PBKDF2 哈希，登录成功后先 `session.clear()` 防会话固定，Cookie 锁定 `HttpOnly` + `SameSite=Strict`。
- **`/api/tickets`**：未登录直接 `401`，登录后按 `owner` 使用参数化 SQL 读写工单。
- **`/upload`**：流式写临时文件防内存打爆，计算 `SHA-256` 后存库，不落盘到公开静态目录。
- **统一审计摄像机（`@before_request` / `@after_request`）**：每次请求生成唯一 `request_id`，打印紧凑单行 JSON 到 stdout，绝不输出密码与 Cookie。

用 `systemd` 托管运行（`/etc/systemd/system/aegis-web.service`）：

```ini
[Unit]
Description=AegisCloud business API
After=network.target
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=simple
User=aegis-web
Group=aegis-web
WorkingDirectory=/opt/aegis-web
LoadCredential=auth:/etc/aegis-web/credentials.json
Environment=PYTHONUNBUFFERED=1
Environment=PYTHONDONTWRITEBYTECODE=1
ExecStart=/opt/aegis-web/venv/bin/gunicorn --bind 127.0.0.1:8000 --workers 1 --threads 4 --timeout 30 --error-logfile - app:app
Restart=on-failure
RestartSec=3
UMask=0077
StandardOutput=journal
StandardError=journal
SyslogIdentifier=aegis-web

[Install]
WantedBy=multi-user.target
```

启动并验证监听地址、健康检查、监控指标与结构化日志：

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now aegis-web
sudo ss -lntp 'sport = :8000'
curl -fsS http://127.0.0.1:8000/healthz | jq .
curl -fsS http://127.0.0.1:8000/metrics
sudo journalctl -u aegis-web -n 1 --no-pager -o cat | jq .
```

真实输出：

```text
State       Recv-Q      Send-Q             Local Address:Port             Peer Address:Port      Process
LISTEN      0           2048                   127.0.0.1:8000                  0.0.0.0:*          users:(("gunicorn",pid=4125,fd=5),("gunicorn",pid=4122,fd=5))
```

```json
{
  "ts": "2026-12-27T07:09:01.470159+00:00",
  "service": "aegis-web",
  "request_id": "e176b5ce01fa4f2d993dc07fe87e5ebf",
  "event": "health_check",
  "actor": "anonymous",
  "src_ip": "127.0.0.1",
  "peer_ip": "127.0.0.1",
  "method": "GET",
  "route": "/healthz",
  "status": 200,
  "latency_ms": 0.2,
  "object_id": null
}
```

全接口冒烟脚本 `smoke.py` 验收（验证 `200 → 401 → 200 → 201 → 200 → 201` 全链路）：

```text
/login 200 request_id= 81f25b28ea5b48fa9a388ec97d9b1005
/api/tickets 201 request_id= da999c4f501846498a1afbf75877b8a5
/api/tickets 200 request_id= c2c83e14fcef413f8acc1071f0d93182
/upload 201 request_id= fa27660ec39047e1b464185943387fe1
SMOKE PASS
```

---

## 四、今天真实踩穿的 4 个排障现场

今天最有价值的部分不是跑通命令，而是按证据链解决掉的 4 个真实故障。

### 故障 1｜SSH 正在监听，但宿主机死活连不上（双重根因）

**症状**：新装 Ubuntu 里 `ip -br -4 addr` 显示 `ens33 UP 192.168.121.128/24`，`systemctl is-active ssh.socket` 为 `active`，但宿主机 Xshell 始终连不上。

```mermaid
flowchart TD
    A["Xshell 连 192.168.121.128:22 失败"] --> B["查虚机：ens33 UP + ssh.socket active（排除虚机侧）"]
    B --> C["宿主机 Python 探针：connect() 秒通但 recv() 超时 + ARP 为空"]
    C --> D["查路由表：Meta Tunnel (198.18.0.1 Metric 0) 截胡流量"]
    D --> E["关闭代理 TUN 后重测：ping 与 connect() 全超时"]
    E --> F["查 Get-NetNeighbor(VMnet8)：连网关 192.168.121.2 都是 Incomplete"]
    F --> G["VMware 虚拟网络编辑器取消再重勾 VMnet8 宿主机适配器绑定 -> 秒通"]
```

**第一层证据（代理 TUN 劫持）**：宿主机用 Python `socket` 测 22 端口，出现诡异现象——`connect()` 瞬间成功，卡死在 `recv()` 读 Banner 超时，且 `arp -a 192.168.121.128` 返回 `No ARP Entries Found`。路由表里代理虚拟网卡 `Meta Tunnel` 正在接管流量。

**第二层证据（VMnet8 驱动脱钩）**：关闭 TUN 模式后，反而变成 `ping` 100% 丢包、`connect()` 直接超时。查 `vmnetdhcp.leases` 确认虚机 1 分钟前刚正常拿到租约，但宿主机查 VMnet8 邻居表直接破案：

```text
IPAddress       LinkLayerAddress        State
192.168.121.128 00-00-00-00-00-00 Unreachable
192.168.121.2   00-00-00-00-00-00  Incomplete
```

连 VMware 自己的 NAT 网关 `192.168.121.2` 都 ARP 不通，说明宿主机 `VMnet8` 网卡和虚拟交换机脱钩了。

**最小修法**：
1. 关闭代理 TUN 模式（或将 `192.168.121.0/24` 加进 `route-exclude-address`）；
2. 在 VMware **虚拟网络编辑器 → VMnet8** 取消勾选「将主机虚拟适配器连接到此网络」→ 应用 → 重新勾选 → 确定，强制重绑驱动。重测 `ping <1ms`、`ssh` 秒登。

---

### 故障 2｜Ubuntu 24.04 `apt-get update` 安全源报 `403 Forbidden`

**症状**：安装时把镜像换成了阿里云，但 `sudo apt-get update` 时 `security.ubuntu.com` 依然返回 `403 Forbidden`，主源 `mirrors.aliyun.com` 却全 `Hit`。

**根因**：Ubuntu 24.04（noble）采用 DEB822 格式 `/etc/apt/sources.list.d/ubuntu.sources`，安装器改镜像只改主源，安全源仍指向上游 `security.ubuntu.com` 并被当前网络拦截。

**最小修法**：

```bash
sudo sed -i.bak 's|http://security.ubuntu.com/ubuntu|http://mirrors.aliyun.com/ubuntu|g' /etc/apt/sources.list.d/ubuntu.sources && sudo apt-get update
```

---

### 故障 3｜`systemctl status` 刚起时是 `running`，1 秒后 `curl` 报 `Connection refused`

**症状**：`systemctl enable --now aegis-web` 刚执行完显示 `active (running) ... 13ms ago`，紧接着跑 `ss` 发现 8000 端口为空、`curl` 报 `Couldn't connect to server`。

**排查过程（直接用四板斧看 `journalctl` 抓到两连坑）**：

```bash
sudo systemctl status aegis-web --no-pager -l
sudo journalctl -u aegis-web -n 40 --no-pager -o cat
```

1. **第一坑**：日志报 `Failed to find attribute 'app' in 'app'`，用 `wc -l /opt/aegis-web/app.py` 一看是 `0` 行——本地 VS Code 没按 `Ctrl+S` 就 `scp` 传了空文件（空文件也能通过 `py_compile`！）。
2. **第二坑**：传完手敲代码后再次退出，日志吐出精准堆栈：
   ```text
   File "/opt/aegis-web/app.py", line 45, in <module>
     lock = threading()
   TypeError: 'module' object is not callable
   ```
   手敲时漏了 `.Lock`（应为 `threading.Lock()`）。而且连续重启 5 次触发了 `StartLimitBurst=5` 熔断锁死。

**最小修法**：修正为 `threading.Lock()` 后，**必须先清除失败锁再重启**：

```bash
sudo systemctl reset-failed aegis-web && sudo systemctl restart aegis-web
```

**为什么刚启时看着是 `running`**：`Type=simple` 在 `gunicorn` 主进程刚 fork 出来的 13ms 内就会标为 `active`，此时 Worker 还没完成 `import app`；几百毫秒后导入报错退出，端口随之关闭。

---

### 故障 4｜肉眼看似 JSON、实则无法解析的审计日志

**症状**：服务终于正常返回 `200`，但细看 `journalctl` 输出发现日志长这样：

```text
{"ts","2026-12-27T07:05:53.909761+00:00","service","aegis-web",...}
```

**根因**：手敲 `json.dumps(..., separators=(',', ':'))` 时误敲成 `separators=(',', ',')`，键值之间全变成逗号。如果不及时发现，后续 `jq` 和 Loki 全部无法解析。

**最小修法**：改回 `separators=(',', ':')` 并用 `journalctl -u aegis-web -n 1 -o cat | jq .` 实测解析通过。

---

## 五、四板斧巡检与封存第一份黄金基线

服务验收通过后，立刻按 **资源（`free`/`df`）→ 进程（`ps`）→ 端口（`ss`）→ 日志（`journalctl` + `jq`）** 巡检一遍，并将干净基线封存到 `/var/log/aegis-ops/day01`：

```bash
sudo bash -euo pipefail <<'SH'
D=/var/log/aegis-ops/day01
install -d -m 0700 "$D"
date -u +%FT%TZ > "$D/time.txt"
ps -eo user,comm --sort=user,comm > "$D/processes.txt"
ss -H -lntup > "$D/listeners.txt"
systemctl list-unit-files --type=service --state=enabled --no-legend --no-pager | sort > "$D/enabled-services.txt"
sha256sum /opt/aegis-web/app.py /opt/aegis-web/requirements.lock /etc/systemd/system/aegis-web.service > "$D/config.sha256"
journalctl -u aegis-web --since '1 hour ago' -o cat --no-pager | jq -Rc 'fromjson? | select(.service=="aegis-web")' > "$D/audit.jsonl"
sha256sum -c "$D/config.sha256"
wc -l "$D"/*
SH
```

最终归档验收输出：

```text
/opt/aegis-web/app.py: OK
/opt/aegis-web/requirements.lock: OK
/etc/systemd/system/aegis-web.service: OK
    7 /var/log/aegis-ops/day01/audit.jsonl
    3 /var/log/aegis-ops/day01/config.sha256
   48 /var/log/aegis-ops/day01/enabled-services.txt
   10 /var/log/aegis-ops/day01/listeners.txt
  239 /var/log/aegis-ops/day01/processes.txt
    1 /var/log/aegis-ops/day01/time.txt
  308 total
```

最后 `sudo poweroff` 正常关机，拍下 **`Aegis-D01-done`** 冷快照收工。

---

## 六、今天沉淀下来的 4 条可迁移排查结论

| 现象 | 别盲猜 | 第一步看什么 |
| --- | --- | --- |
| `connect()` 秒通但卡死读 Banner | 不是对端服务挂了 | 查宿主机 `arp -a` 与代理 TUN 路由（`Meta Tunnel`） |
| 虚机有 DHCP 租约但宿主机 `ping` 不通 | 不是虚机防火墙 | 宿主机 `Get-NetNeighbor` 看网关 ARP 是否 `Incomplete` |
| `systemctl` 刚起 `running` 随后 `Connection refused` | `py_compile` 过 ≠ 运行时没错 | 直接 `journalctl -u <svc> -n 40 -o cat`，修完先 `reset-failed` |
| 自以为打了 JSON 日志 | 肉眼扫容易漏掉分隔符/非 JSON 混行 | 必须实际喂给 `jq .` 验解析，不靠眼看 |
