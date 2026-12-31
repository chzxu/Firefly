---
title: "AegisCloud Day 3｜小学生也能懂的抓包与防火墙：一个请求的旅行"
published: 2026-12-31
description: "用大白话讲清 Day 3：门牌号（IP）、导航（路由）、通讯录（名称解析）、窗口（TCP 端口）和办事语言（HTTP）各管什么；只抓 4 个控制报文看懂一次连接的握手与关闭；按 systemd cgroup 查出连接属于谁，并用 firewalld 只给管理客户端 192.168.121.1 预留 443、对其他来源拒绝 443 和 8000。全部输出来自真机。"
tags: ["Linux", "运维", "网络排障", "tcpdump", "firewalld", "蓝队", "AegisCloud"]
category: AegisCloud 实战
draft: false
---

> **AegisCloud 实战系列** · Day 3｜TCP/IP 分层排障、tcpdump 抓包取证与防火墙最小放行  
> 环境：Ubuntu Server 24.04（从 `Aegis-D02-done` 冷快照启动）· 实测于 2026-12-31

> **一分钟版本**：本机检查健康 → 200；抓包看到一次“敲门—答应—告别”；属于业务的连接清单里没有对外连接；防火墙只给管理客户端 `192.168.121.1` 预留 443，其他来源访问 443 和 8000 都拒绝；服务中途被 Ubuntu 自动更新重启过一次，查清楚不是故障也不是入侵。

今天的目标只有两个：

1. 当一个“网络侦探”：网页打不开时，知道从哪一层开始查，并且拿出证据。
2. 当一个“小区门卫”：只给被批准的客人开一个门，其他门关好，内部办事窗口不暴露。

下面尽量不用难词；每个命令先告诉你它在“问什么问题”。

---

## 一、把网络想成一个小区

| 网络里的词 | 小学生版比喻 | 今天在我们家里的样子 |
| --- | --- | --- |
| IP 地址 | 门牌号 | `ens33` 是 `192.168.121.128`，`lo` 是 `127.0.0.1` |
| 路由 | 导航路线 | 去外面的世界走默认门 `192.168.121.2`；去 `127.0.0.1` 走自己（`dev lo`） |
| 名称解析 | 查通讯录 | 把 `localhost` 翻译成地址；本机 `getent hosts localhost` 返回 `::1 localhost.localdomain` |
| 端口 | 大楼里的办事窗口 | 网站窗口是 `8000`，而且只在“本机内部”开放：`127.0.0.1:8000` |
| TCP | 先问“能通话吗”，再说话 | 抓包抓到 ``[S]``、``[S.]``、``[F.]`` 这些控制报文 |
| HTTP | 见面后说的业务语言 | 健康检查返回 JSON：`service: aegis-web, status: ok` |
| 防火墙 | 小区门卫 | `firewalld` 的 `public` 区，只放行指定客人 |

今天结束时的网络边界长这样（虚线是“明天才实际测试的路径”）：

```mermaid
flowchart LR
    HOST["管理客户端<br/>192.168.121.1"] -.->|"Day 4 才实际验证 HTTPS 443"| FW["firewalld 门卫<br/>默认 zone: public"]
    OTHERS["其他客户端"] -.->|"443 和 8000 被拒绝"| FW
    FW -.->|"只允许 192.168.121.1 访问 443（今天先预留）"| NGINX["Nginx 443<br/>Day 4 才安装，今天无监听"]
    NGINX -.->|"Day 4 的计划路径"| APP["aegis-web 127.0.0.1:8000"]
    LOCAL["本机健康检查 curl"] -->|"回环 lo：127.0.0.1:8000"| APP
    APP --> DB["本机 SQLite /var/lib/aegis-web/app.db"]
```

一句话：**门卫放不放行，和门里面有没有人办公，是两回事。** 今天只完成了“门卫规则”；443 房间还没开门（Nginx 明天才装），明天要真的走一遍才算验收通过。

---

## 二、一层一层点名：请求到底卡在哪？

**为什么要分层？** 网页打不开可能是门牌号写错、导航不通、通讯录查不到、窗口没人，或者对方已经回话但说“我现在办不了”。一层层问，才不会一上来就瞎猜。

先看机器和监听窗口：

```bash
hostnamectl --static
ip -br -4 address
ip route get 127.0.0.1
getent hosts localhost
sudo -n ss -lntp 'sport = :8000'
```

真实输出（节选，省略号表示中间还有当时打印的其他行）：

```text
aegis-web
lo               UNKNOWN        127.0.0.1/8
ens33            UP             192.168.121.128/24 metric 100
local 127.0.0.1 dev lo src 127.0.0.1 uid 1000
::1             localhost.localdomain
State     Recv-Q    Send-Q       Local Address:Port       Peer Address:Port    Process
LISTEN    0         2048             127.0.0.1:8000            0.0.0.0:*        users:(("gunicorn",pid=1235,fd=5),("gunicorn",pid=855,fd=5))
```

逐条翻译：

- `ip -br -4 address`：看看自己有哪些门牌号。`ens33` 是 `192.168.121.128/24`，`lo` 是回环。
- `ip route get 127.0.0.1`：问“去 `127.0.0.1` 该怎么走”。回答 `local ... dev lo`——**在家串门，不出大门**。
- `getent hosts localhost`：用系统自己的通讯录查 `localhost`，返回 `::1 localhost.localdomain`。本机的名字往往先由 `/etc/hosts` 或系统解析器回答；`dig localhost A` 问的是 DNS 服务器，两者不是一回事。本次实操留下实测结果的是 `getent`，不能因为 DNS 工具没有给答案就判断业务故障。
- `ss -lntp 'sport = :8000'`：看看 8000 这个窗口谁在值班、听哪个地址。结果：**只监听 `127.0.0.1:8000`**，值班的是 `gunicorn`（当时主进程 855、工作进程 1235）。这表示只有“本机内部”能来这个窗口。

再模拟一次访问：

```bash
curl --noproxy '*' --connect-timeout 3 --max-time 5 \
  --resolve aegis.test:8000:127.0.0.1 -sS -o /dev/null \
  -w 'http=%{http_code} remote=%{remote_ip} connect=%{time_connect}s first_byte=%{time_starttransfer}s total=%{time_total}s\n' \
  http://aegis.test:8000/healthz
curl --noproxy '*' -fsS http://127.0.0.1:8000/healthz | jq .
```

真实输出：

```text
http=200 remote=127.0.0.1 connect=0.000299s first_byte=0.003536s total=0.003563s
{
  "service": "aegis-web",
  "status": "ok"
}
```

这里有两个小技巧：

- `--resolve aegis.test:8000:127.0.0.1`：不改 DNS、不改 hosts，只告诉这一次 `curl`：“找 `aegis.test:8000` 就直接去 `127.0.0.1`”。用来区分“名字”和“连接地址”。
- `-w`：不看网页内容，只打印我们关心的数字。`http=200` 说明应用回了“成功”；`remote=127.0.0.1` 说明连的是本机；`connect` 是握手耗时，`first_byte` 是拿到第一个字节的耗时，`total` 是总耗时。

**这一层的结论**：门牌有、导航对、本机通讯录查得到、8000 窗口有人、应用回答 200。问题不在这一层。

### 今天的一个小坑：`getent` 后面要写 `hosts`

我当时把 `hosts` 写成了单数 `host`，得到：

```text
Unknown database: host
Try `getent --help' or `getent --usage' for more information.
```

`getent` 第一个参数是“数据库名”，必须是 `hosts`（复数）。改回 `getent hosts localhost` 就正常了。

---

## 三、抓包：只在门口拍“敲门”和“再见”

**为什么抓包？** `ss` 只能告诉你“现在谁在听”，看不到一次连接是怎么开始、怎么结束的。抓包就像在门口架一台只拍“敲门、开门、告别”的摄像机，能留下证据证明连接确实发生过。

先解释这条过滤规则：

```text
tcp port 8000 and (tcp[tcpflags] & (tcp-syn|tcp-fin|tcp-rst) != 0)
```

意思不是“把 8000 的所有谈话都录下来”，而是：**只看 8000 端口，而且只保留带 SYN、FIN、RST 标志的报文**。普通确认（ACK）不带这些标志，就不会被抓进来。

实际执行的抓包脚本在 `/var/log/aegis-ops/day03/`，核心是：

```bash
timeout -s INT 8 tcpdump -Z root -i lo -nn -s 96 -c 20 \
  -w /var/log/aegis-ops/day03/health-20261231T140521Z.pcap \
  'tcp port 8000 and (tcp[tcpflags] & (tcp-syn|tcp-fin|tcp-rst) != 0)' &
sleep 2
curl --noproxy '*' --http1.1 -H 'Connection: close' -fsS http://127.0.0.1:8000/healthz
```

也就是：在 `lo`（回环）上抓最多 20 个包、最多 8 秒；2 秒后发一次不带密码的健康检查，并要求连接用完就关（`Connection: close`），方便看到关闭报文。

把 PCAP 读成文字，再校验它有没有被改过（真实输出）：

```text
reading from file /var/log/aegis-ops/day03/health-20261231T140521Z.pcap, link-type EN10MB (Ethernet), snapshot length 96
2026-12-31 14:05:23.038132 IP 127.0.0.1.55970 > 127.0.0.1.8000: Flags [S], seq 1788325149, win 65495, options [mss 65495,sackOK,TS val 2666420086 ecr 0,nop,wscale 7], length 0
2026-12-31 14:05:23.038146 IP 127.0.0.1.8000 > 127.0.0.1.55970: Flags [S.], seq 3290363080, ack 1788325150, win 65483, options [mss 65495,sackOK,TS val 2383373801 ecr 2666420086,nop,wscale 7], length 0
2026-12-31 14:05:23.039503 IP 127.0.0.1.8000 > 127.0.0.1.55970: Flags [F.], seq 246, ack 104, win 512, options [nop,nop,TS val 2383373802 ecr 2666420087], length 0
2026-12-31 14:05:23.039568 IP 127.0.0.1.55970 > 127.0.0.1.8000: Flags [F.], seq 104, ack 247, win 512, options [nop,nop,TS val 2666420087 ecr 2383373802], length 0
/var/log/aegis-ops/day03/health-20261231T140521Z.pcap: OK
tcpdump: listening on lo, link-type EN10MB (Ethernet), snapshot length 96 bytes
4 packets captured
8 packets received by filter
0 packets dropped by kernel
```

看不懂每个字段没关系，先抓住 4 个关键点：

| 你看到的 | 意思 |
| --- | --- |
| `127.0.0.1.55970 > 127.0.0.1.8000` | 源：本机临时端口 55970；目的：服务端口 8000。方向像“客人 → 窗口” |
| `Flags [S]` | SYN：敲门，“我能建立连接吗？” |
| `Flags [S.]` | SYN+ACK：里面回答，“可以，来吧” |
| `Flags [F.]` | FIN+ACK：一方说，“我这边说完了，要挂断了” |
| `length 0` | 这些只是控制报文，没有携带业务内容（所以不会泄露账号密码） |

故事顺序：**客人敲门 `[S]` → 里面答应 `[S.]` → 服务窗口先说“我这边结束” `[F.]` → 客人也说“我这边结束” `[F.]`**。完整握手还差一个普通的确认 ACK，但它不带 SYN/FIN/RST，被过滤规则排除了，所以这里看不到。`4 packets captured` 是最终写进文件的 4 条；`0 packets dropped by kernel` 说明内核没有因为忙不过来而丢包。

### TIME_WAIT 和 CLOSE_WAIT：一个像“挂电话后等几秒”

抓完再看连接状态：

```text
TCP:   9 (estab 1, closed 1, orphaned 0, timewait 1)
...
0      0      127.0.0.1:8000 127.0.0.1:55970
```

- 上面那一行 `timewait 1` 是**整台机器**的 TCP 状态汇总，不是某个服务的专属数字（`ss -s` 看全机）。
- 下面 `127.0.0.1:8000 → 127.0.0.1:55970` 正好对应刚才那次抓包。因为这次是**服务端 8000 先发 FIN**，主动挂断的一方要进入 `TIME_WAIT`，等一会儿确认旧报文都消失了再彻底释放端口。偶尔出现完全正常。
- `CLOSE_WAIT` 表示“对方已经说完了，本地程序还没挂电话”。这次 `ss ... state close-wait` 查出来是空的，说明程序很快把连接关掉了。如果 `CLOSE_WAIT` 一直涨，才要查程序是不是忘了关闭连接。

日志也印证了这次请求：

```json
{"ts":"2026-12-31T14:05:23.039196+00:00","request_id":"8c2fe82badc145d4941e25c790feaf80","src_ip":"127.0.0.1","status":200,"latency_ms":0.33}
```

**这一层的结论**：抓到一次真实的连接生命周期；应用层 `status: 200`，`src_ip=127.0.0.1`，与抓包中的客户端地址一致。原始 PCAP 和 SHA-256 校验值只保存在 root 专属目录 `/var/log/aegis-ops/day03/`。

---

## 四、给连接查个“户口”：哪些连接真的是 aegis-web 的？

**为什么不能直接看 `ss` 所有连接？** 因为整台机器上很多进程都有网络连接，不一定属于 `aegis-web`。要先用 systemd 的 **ControlGroup（cgroup）** 拿到这个服务的全部进程 PID，再用 PID 去匹配 socket。

```bash
CG=$(systemctl show aegis-web -p ControlGroup --value)
cat "/sys/fs/cgroup$CG/cgroup.procs"
ss -Hntp state established
```

当时的真实输出：`service-pids.txt` 是 `855`、`1235` 两行（Gunicorn 主进程 + 工作进程），而 `aegis-connections.txt` 是空的——服务空闲时没有已建立的 TCP 连接，符合预期。`aegis-listener.txt` 记录：

```text
LISTEN 0      2048   127.0.0.1:8000 0.0.0.0:* users:(("gunicorn",pid=3354,fd=5),("gunicorn",pid=3352,fd=5))
```

（这份监听快照是后来刷新过的，原因见下一节“插曲”。）

接着给服务写一张“允许通信名单”：

```json
{"service":"aegis-web","listen":"127.0.0.1:8000","approved_outbound_tcp":[],"database":"local-sqlite","future_proxy":"nginx:443"}
```

翻译：

- 只听 `127.0.0.1:8000`；
- `approved_outbound_tcp` 是空列表：**当前业务没有批准任何主动向外发起的 TCP 连接**；
- 数据库是本机 SQLite，没有远程数据库，也没有第三方 API；
- `future_proxy` 是明天计划中的 Nginx 入口 443。

然后用三条**离线编造的教学样本**练分类（`192.0.2.10` 是文档专用地址，**从未真的去连它**）：

```text
{"sample":true,"service":"aegis-web","direction":"inbound","peer":"127.0.0.1","local_port":8000,"state":"ESTABLISHED","review":"符合当前入口模型"}
{"sample":true,"service":"aegis-web","direction":"outbound","peer":"192.0.2.10","remote_port":443,"state":"ESTABLISHED","review":"核对外连授权与进程归属"}
{"sample":true,"service":"aegis-web","direction":"inbound","peer":"127.0.0.1","local_port":8000,"state":"CLOSE_WAIT","review":"观察持续时间与数量趋势"}
```

三条样本分别教我们：

1. 本机回环进 8000 且已建立：符合现在的入口模型。
2. 一条 8000 之外的主动外连：先去核对“业务批不批准 + 到底是哪个进程”。**看到目的端口是 443 不能直接当成正常 HTTPS**，端口只是一个属性。
3. 回环进的 `CLOSE_WAIT`：不急着报警，先看它持续多久、数量是否持续增长。

### 这里又踩了一个小坑：为什么 `jq` 说没权限？

第一次直接以 `ops` 跑 `jq` 读取文件时报：

```text
jq: error: Could not open file /var/log/aegis-ops/day03/offline-events.jsonl: Permission denied
```

原因是 `/var/log/aegis-ops/day03` 是 `root:root 700`（有意设计：只有 root 能进证据目录）。加 `sudo` 重跑同一条 `jq` 命令就成功了。不是文件坏了。

---

## 五、请门卫：firewalld 只留一个窗口

**为什么还要防火墙？** Day 2 已经让应用只监听 `127.0.0.1:8000`，但主机还有别的端口和别的来源。防火墙是在网卡入口再加一道“谁能进哪个门”的规则，而且要为明天的 443 入口提前做最小权限准备。

先看现场：443 没有监听；`firewalld` 没启用；`ufw` 装了但状态是 `inactive`；`nftables` 也没启用。

```text
inactive
Status: inactive
inactive
```

所以脚本没有去动未启用的 UFW，而是安装并启用了 `firewalld`，然后在默认 zone `public` 里加三条 rich rule。规则长这样（真实输出节选）：

```text
public (default, active)
  target: default
  services: dhcpv6-client ssh
  rich rules:
	rule priority="-30" family="ipv4" source address="192.168.121.1/32" destination address="192.168.121.128/32" port port="443" protocol="tcp" accept
	rule priority="-20" family="ipv4" destination address="192.168.121.128/32" port port="8000" protocol="tcp" reject
	rule priority="-20" family="ipv4" destination address="192.168.121.128/32" port port="443" protocol="tcp" reject
VMIP=192.168.121.128
CLIENT=192.168.121.1
MODE=firewalld
```

用大白话读一遍：

- **门卫默认策略**：`target: default`，没有明确允许的入站，就不让进。
- **SSH 还在白名单里**：`services: dhcpv6-client ssh`，所以远程管理不会被自己关在门外。
- **特批通行证（priority -30）**：只允许 `192.168.121.1` 这位客人访问 `192.168.121.128` 的 `443/tcp`。
- **两块“其他人禁止”牌（priority -20）**：其他来源访问本机 `443/tcp` 或 `8000/tcp`，一律 `reject`（拒绝）。

**priority 是什么意思？** 数字越小，排得越前，先被检查。`-30` 比 `-20` 小，所以“特批的 443”先匹配；匹配上了就放行。没匹配上的，再落到后面的 `443 reject`。显示列表里的行顺序不等于匹配顺序，看 `priority` 才准。`8000` 的拒绝规则管的是从 `ens33` 进来的外部访问；本机回环访问不受影响，所以内部健康检查一直是 200。

脚本对每条规则都做了“运行时添加 + 永久配置添加 + 分别回查”，所以控制台里会出现三组：

```text
success
success
yes
yes
success
success
yes
yes
success
success
yes
yes
success
```

前面是添加成功（`success`），随后是回查确认（`yes`），最后一个是 `firewall-cmd --check-config` 的 `success`。

改完再验证（真实输出节选）：

```text
public (default)
no zone
rule priority="-20" family="ipv4" destination address="192.168.121.128/32" port port="8000" protocol="tcp" reject
rule priority="-20" family="ipv4" destination address="192.168.121.128/32" port port="443" protocol="tcp" reject
rule priority="-30" family="ipv4" source address="192.168.121.1/32" destination address="192.168.121.128/32" port port="443" protocol="tcp" accept
...（永久配置里的三条规则与之相同）...
success
VMIP=192.168.121.128
CLIENT=192.168.121.1
MODE=firewalld
600 root:root /var/log/aegis-ops/day03/edge.env
```

这里有个容易误会的输出：`--get-zone-of-interface=ens33` 会显示 `no zone`。这不代表没有保护：firewalld 会把**没有显式绑定 zone 的接口**交给默认 zone 处理，而默认 zone 就是 `public`，三条规则都加在 `public` 里。运行时和 permanent 两份规则都已核对一致，`--check-config` 通过，`edge.env` 权限 `600 root:root`。改完 `curl` 健康检查仍是 200，`ss` 显示 8000 仍只监听回环。

**今天 443 还不能验收**：防火墙的“允许”只是把门打开，门后面还没有 Nginx 在 443 值班。明天必须做两件事才算闭环：

- 从获准的管理客户端 `192.168.121.1` 实际访问 HTTPS，确认成功；
- 用另一台受管实验客户端访问，确认被拒绝。

---

## 六、插曲：服务的“工号”怎么突然变了？

改防火墙时，我们注意到 `gunicorn` 的 PID 从原来的 `855/1235` 变成了 `3352/3354`。证据不能靠猜，于是查了三处日志，真实输出如下：

```text
MainPID=3352
NRestarts=0
ExecMainStartTimestamp=Thu 2026-12-31 14:19:46 UTC
ControlGroup=/system.slice/aegis-web.service
```

```text
2026-12-31T14:19:45+00:00 aegis-web systemd[1]: Stopping aegis-web.service - AegisCloud business API...
2026-12-31T14:19:45+00:00 aegis-web aegis-web[855]: [2026-12-31 14:19:45 +0000] [855] [INFO] Handling signal: term
2026-12-31T14:19:46+00:00 aegis-web aegis-web[1235]: [2026-12-31 14:19:46 +0000] [1235] [INFO] Worker exiting (pid: 1235)
2026-12-31T14:19:46+00:00 aegis-web systemd[1]: Stopped aegis-web.service - AegisCloud business API.
2026-12-31T14:19:46+00:00 aegis-web systemd[1]: Started aegis-web.service - AegisCloud business API.
2026-12-31T14:19:46+00:00 aegis-web aegis-web[3352]: [2026-12-31 14:19:46 +0000] [3352] [INFO] Starting gunicorn 23.0.0
```

再看自动更新和防火墙安装的时间线：

```text
Start-Date: 2026-12-31  14:19:44
Commandline: /usr/bin/unattended-upgrade
Upgrade: libsqlite3-0:amd64 (3.45.1-1ubuntu2.12, 3.45.1-1ubuntu2.15), sqlite3:amd64 (3.45.1-1ubuntu2.12, 3.45.1-1ubuntu2.15)
End-Date: 2026-12-31  14:19:44
...
Start-Date: 2026-12-31  14:24:27
Commandline: apt-get install -y firewalld
Requested-By: ops (1000)
```

以及在 unattended-upgrade 的 dpkg 日志里找到一行：

```text
Restarting services...
 systemctl restart aegis-web.service fwupd-refresh.service fwupd.service packagekit.service
```

拼起来就是答案：

- 14:19:44，Ubuntu 自动安全更新升级了 `libsqlite3-0` 和 `sqlite3`；
- 14:19:45~46，`needrestart` 钩子自动重启了使用这个共享库的 `aegis-web` 等几个服务，日志明确列出 `systemctl restart aegis-web.service`；
- 14:24:27 才轮到我们装 `firewalld`，比重启晚了近 5 分钟。

所以这不是崩溃、不是入侵，也不是防火墙脚本干的，而是系统自动更新后正常重启服务。`NRestarts=0` 也符合“外部显式 stop/start”，不是 systemd 因故障自动重启。我们把旧快照留成 `service-pids.pre-restart.txt`（855/1235），把当前快照刷新成 `service-pids.txt`（3352/3354）。同时 `aegis-inspect` 巡检在这前后仍显示 `baseline=OK`，因为 Day 2 的基线不跟踪防火墙规则，也不跟踪 PID。

---

## 七、今天最该记住的 5 句话

| 问题 | 一句话答案 |
| --- | --- |
| 本机 `curl` 返回 200，别人就能访问吗？ | 不一定。`aegis-web` 只监听 `127.0.0.1`，这是“只在内部接待”；外面想访问要等 Day 4 的 Nginx，而且要先过门卫。 |
| 防火墙放行了 443，为什么现在还是打不开 HTTPS？ | 放行只是在门卫那里“允许进门”，门里还得有服务在 443 值班。今天没有监听 443 是预期，Day 4 才装 Nginx。 |
| “连接被拒绝”“连接超时”“HTTP 503”怎么分？ | 拒绝：门口明确说“不让进”（对方回了 RST / ICMP 拒绝）；超时：敲门没回音（包被丢或路不通）；503：已经进门、话也说上了，只是应用自己说“我现在办不了”。 |
| `TIME_WAIT` 和 `CLOSE_WAIT` 哪个更值得紧张？ | 偶尔的 `TIME_WAIT` 是主动挂电话后等几秒，很正常；`CLOSE_WAIT` 如果持续变多，要查程序是不是忘了关连接、卡住了。 |
| 一条陌生的 443 外连一定是正常 HTTPS 吗？ | 不一定。先看方向、进程归属、时间和业务白名单；`aegis-web` 当前没有任何批准的外连，陌生外连要优先核对。 |

---

## 八、今日交付物与封存

以下文件都在 `/var/log/aegis-ops/day03/`（`root:root 700` 目录，普通账号 `ops` 进不去）：

| 文件 | 用途 |
| --- | --- |
| `health-20261231T140521Z.pcap`、`.pcap.txt`、`.pcap.sha256` | 回环健康检查抓包原件、可读文本、SHA-256 校验（`OK`） |
| `capture-summary.txt` | tcpdump 自己的抓包统计 |
| `service-pids.txt`（当前 `3352/3354`）与 `service-pids.pre-restart.txt`（旧 `855/1235`） | 服务进程归属快照，保留重启前后两份 |
| `aegis-connections.txt`、`aegis-connections.pre-restart.txt` | 属于 `aegis-web` 的已建立 TCP 连接（当时为空） |
| `aegis-listener.txt` | 8000 监听地址、进程与 PID |
| `network-policy.json` | 业务通信白名单（无批准外连、本机 SQLite、未来 Nginx 443） |
| `offline-events.jsonl` | 三条离线教学样本的分类结果 |
| `firewall-before.txt`、`firewall-after.txt`、`firewall-apply.sh` | 防火墙变更前后证据与脚本 |
| `edge.env`（`600`） | `VMIP=192.168.121.128`、`CLIENT=192.168.121.1`、`MODE=firewalld` |

收工前正常关机，拍下冷快照 **`Aegis-D03-done`**。明天（Day 4）从这个快照继续：部署 Nginx 安全反向代理，从 `192.168.121.1` 实际验证 HTTPS 443 能通，再用另一台受管客户端验证拒绝，才算这条边界真正端到端成立。

---

## 九、踩坑小便签

| 现象 | 原因 | 最小修法 |
| --- | --- | --- |
| `Unknown database: host` | `getent` 的数据库名写成单数了 | 用 `getent hosts localhost` |
| `jq: error: Could not open file ... Permission denied` | `day03` 是 `root:root 700`，`ops` 进不去 | 用 `sudo -n jq ...` 读；这是受限证据目录的正常表现 |
| `sha256sum: '/var/log/aegis-ops/day03/health-*.pcap.sha256': No such file or directory` | 通配符由 `ops` 的 shell 先展开，没权限匹配到文件 | 用精确文件名 `sudo -n sha256sum -c /var/log/aegis-ops/day03/health-20261231T140521Z.pcap.sha256`，输出 `...pcap: OK` |
| 服务 PID 变了 | Ubuntu 自动更新升级 `libsqlite3-0` 后，`needrestart` 重启服务 | 查 `apt/history.log`、`unattended-upgrades-dpkg.log` 和 `journalctl -u aegis-web`，保留旧 PID 快照并刷新 |
