---
title: "AegisCloud Day 2｜systemd 沙箱加固、已删文件句柄排障与自动化基线巡检"
published: 2026-12-28
description: "在 Day 1 裸机底座上将 aegis-web 升级到 v0.2：用 systemd drop-in 把暴露分压到 4.3 OK，真机复现“删了 8 MiB 文件但 du 只见 4.0K”的句柄占用现场（含 Gunicorn 0 字节心跳文件辨析），并落地 root 托管的只读巡检脚本与每 5 分钟 cron 自动漂移检测。"
tags: ["Linux", "运维", "systemd", "蓝队基线", "故障排查", "AegisCloud"]
category: AegisCloud 实战
draft: false
---

> **AegisCloud 实战系列** · Day 2｜最小权限隔离、资源排障与自动化配置漂移检测  
> 环境：Ubuntu Server 24.04（从 `Aegis-D01-done` 冷快照启动）· 实测于 2026-12-28

Day 1 我们让 `aegis-web` 跑了起来，但“能运行”离“生产可托管、蓝队可防守”还差三件事：**内核级沙箱边界**、**磁盘/句柄异常定位能力**，以及**配置被偷偷改了能自动报警的基线巡检**。今天在同一个服务上直接演进到 **v0.2**。

---

## 一、冷重启验活：先确认起点可信

开机后不急着改配置，先验证两件事：`systemctl enable` 在真实冷重启后确实拉起了业务，且磁盘上的核心文件与 Day 1 封存的黄金基线完全一致：

```bash
systemctl is-active aegis-web && getent passwd aegis-web && id aegis-web && sudo sha256sum -c /var/log/aegis-ops/day01/config.sha256 && curl -fsS http://127.0.0.1:8000/healthz | jq .
```

实测输出：

```text
active
aegis-web:x:999:988::/var/lib/aegis-web:/usr/sbin/nologin
uid=999(aegis-web) gid=988(aegis-web) groups=988(aegis-web)
/opt/aegis-web/app.py: OK
/opt/aegis-web/requirements.lock: OK
/etc/systemd/system/aegis-web.service: OK
{
  "service": "aegis-web",
  "status": "ok"
}
```

起点干净，开始加固。

---

## 二、systemd drop-in 沙箱加固与正反向验收

### 1. 为什么 `nologin` 账号还不够？

`nologin` 只能拦住别人通过 SSH/终端登录这个账号，但拦不住**应用本身被打穿后借业务进程越界**：如果没套内核沙箱，进程仍然可能翻看 `/home`、借 SUID 程序提权，或者往上传目录落盘木马直接执行。

这里不直接修改 Day 1 的主文件 `/etc/systemd/system/aegis-web.service`（保留原始指纹），而是通过 systemd 的 **drop-in 覆盖目录** `/etc/systemd/system/aegis-web.service.d/10-hardening.conf` 叠加沙箱约束：

```mermaid
flowchart LR
    U["主单元 aegis-web.service (Day 1 不改动)"] --> M["systemd 合并配置"]
    D["drop-in 10-hardening.conf (Day 2 沙箱)"] --> M
    M --> P["Gunicorn / Flask 进程 (User: aegis-web)"]
    P -.->|"只读 (ProtectSystem=strict)"| RO["/opt/aegis-web 等系统路径"]
    P -->|"唯一可写 + 禁止执行 (NoExecPaths)"| RW["/var/lib/aegis-web (SQLite + uploads)"]
    P -.->|"彻底不可见 / 零特权"| DENY["/home /root / 真实设备 / Capabilities / SUID"]
```

### 2. 收紧目录权限并下发 16 条沙箱规则

16 条指令不需要死记硬背，按**攻防意图**分成 4 组记忆：

| 分组 | 核心指令 | 实际防御效果 |
| --- | --- | --- |
| **文件系统隔离** | `ProtectSystem=strict`、`ReadWritePaths=/var/lib/aegis-web`、`NoExecPaths=/var/lib/aegis-web`、`PrivateTmp=yes`、`ProtectHome=yes`、`PrivateDevices=yes` | 整盘默认只读；仅数据目录可写且挂载 `noexec`（防上传木马直接执行）；隔离 `/tmp`、隐藏 `/home` 与真实设备 |
| **内核防篡改** | `ProtectKernelTunables=yes`、`ProtectKernelModules=yes`、`ProtectControlGroups=yes` | 锁死 `/proc/sys`、禁止加载内核模块、禁止修改 cgroup 配额 |
| **零提权零特权** | `NoNewPrivileges=yes`、`RestrictSUIDSGID=yes`、`CapabilityBoundingSet=`、`AmbientCapabilities=` | 内核锁死防 SUID/SGID 提权，清空全部 Linux Capabilities |
| **网络与资源上限** | `RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6`、`LimitNOFILE=4096`、`TasksMax=64` | 封掉底层原始套接字，限制最大句柄 4096、最大进程/线程 64（防句柄泄漏和 fork 炸弹） |

实际下发命令：

```bash
sudo chown root:root /opt/aegis-web/app.py /opt/aegis-web/smoke.py /opt/aegis-web/requirements.lock && \
sudo chmod 0644 /opt/aegis-web/app.py /opt/aegis-web/smoke.py /opt/aegis-web/requirements.lock && \
sudo chown aegis-web:aegis-web /var/lib/aegis-web /var/lib/aegis-web/uploads && \
sudo chmod 0700 /var/lib/aegis-web /var/lib/aegis-web/uploads && \
sudo chmod 0600 /var/lib/aegis-web/app.db && \
sudo install -d -o root -g root -m 0755 /etc/systemd/system/aegis-web.service.d && \
sudo tee /etc/systemd/system/aegis-web.service.d/10-hardening.conf >/dev/null <<'UNIT'
[Service]
NoNewPrivileges=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectSystem=strict
ProtectHome=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
CapabilityBoundingSet=
AmbientCapabilities=
ReadWritePaths=/var/lib/aegis-web
NoExecPaths=/var/lib/aegis-web
LimitNOFILE=4096
TasksMax=64
UNIT
sudo systemctl daemon-reload && \
sudo systemd-analyze verify /etc/systemd/system/aegis-web.service && \
sudo systemctl restart aegis-web && \
sudo systemctl is-active aegis-web && \
sudo systemctl show aegis-web -p User -p Group -p NoNewPrivileges -p ProtectSystem -p ReadWritePaths -p NoExecPaths -p LimitNOFILE -p TasksMax
```

内存生效值核验输出：

```text
active
TasksMax=64
LimitNOFILE=4096
User=aegis-web
Group=aegis-web
ReadWritePaths=/var/lib/aegis-web
NoExecPaths=/var/lib/aegis-web
ProtectSystem=strict
NoNewPrivileges=yes
```

> **实战技巧：不用死背参数，靠系统自带 3 个工具现查现写**
> 1. `systemd-analyze security <服务名>`：自动扫描服务并打出 0–10 暴露分，把缺哪条指令、风险说明直接列出来。
> 2. `systemctl cat <服务名>` 看合并后的最终配置；`sudo systemctl edit <服务名>` 自动生成 drop-in 并在保存后自动 `daemon-reload`。
> 3. 离线查手册：`man systemd.exec`（权限/沙箱）、`man systemd.resource-control`（资源限额），或直接 `man systemd.exec | grep -A 8 'NoExecPaths='`。

### 3. 正反向权限验收 + 暴露分体检 + 冒烟回归

安全加固最怕“锁太松没防住”或“锁太死把业务搞挂”。必须同时跑反向拒绝测试、沙箱体检分和完整冒烟测试：

```bash
sudo -u aegis-web test -w /var/lib/aegis-web && echo 'PASS: 数据目录可写' && \
sudo -u aegis-web test ! -w /opt/aegis-web/app.py && echo 'PASS: 源码不可写' && \
sudo -u aegis-web test ! -r /etc/aegis-web/credentials.json && echo 'PASS: 凭据源文件不可直接读取' && \
systemd-analyze --no-pager security aegis-web | tail -n 1 && \
python3 /opt/aegis-web/smoke.py
```

实测结果（暴露分从默认裸跑的 9+ UNSAFE 压到 **`4.3 OK`**，业务接口全绿）：

```text
PASS: 数据目录可写
PASS: 源码不可写
PASS: 凭据源文件不可直接读取
→ Overall exposure level for aegis-web.service: 4.3 OK 🙂
/healthz 200 request_id= 36c786d9e7d04c85bf785d6f61960400
/api/tickets 401 request_id= ea67f715d3d44c7cbc2eef8b3f1afa65
/login 200 request_id= 100d37ef372149ed851bf4e951e32e1c
/api/tickets 201 request_id= 6a656d3890804983aafbfa2a0f2afe9d
/api/tickets 200 request_id= 466e1c3e75b942968d1968cd4f28d26c
/upload 201 request_id= f625eaf02df04264a5f736aba3863162
SMOKE PASS
```

（注：`sudo -u` 测的是 Linux 账号文件权限，systemd 沙箱本身生效与否要结合 `systemctl show` 与服务真实跑通 `smoke.py` 一起印证。）

---

## 三、磁盘容量、inode 与“已删文件不释放空间”真机复现

### 1. 查看四项正常基线

先建立容量（`df -hT`）、inode（`df -ih`）、目录大小（`du -xhd1`）和内核进程文件句柄（`/proc/<PID>/limits`、`/proc/<PID>/fd`）基线：

```bash
df -hT /var/lib/aegis-web/ && \
df -ih /var/lib/aegis-web/ && \
sudo du -xhd1 /var/lib/aegis-web/ && \
for p in $(pgrep -u aegis-web -x gunicorn); do
  echo "=== PID=$p ==="
  sudo grep 'Max open files' "/proc/$p/limits"
  printf '当前打开句柄数='
  sudo find "/proc/$p/fd" -mindepth 1 -maxdepth 1 | wc -l
done
```

实测输出：

```text
Filesystem                        Type  Size  Used Avail Use% Mounted on
/dev/mapper/ubuntu--vg-ubuntu--lv ext4   19G  6.9G   11G  39% /
Filesystem                        Inodes IUsed IFree IUse% Mounted on
/dev/mapper/ubuntu--vg-ubuntu--lv   1.2M  103K  1.1M    9% /
4.0K    /var/lib/aegis-web/uploads
24K     /var/lib/aegis-web/
=== PID=1725 ===
Max open files            4096                 4096                 files
当前打开句柄数=7
=== PID=1736 ===
Max open files            4096                 4096                 files
当前打开句柄数=10
```

两个 Gunicorn 进程（Master `1725` + Worker `1736`）内核里的 `Max open files` 确实变成了 `4096`，当前共持有 `17` 个文件描述符。

### 2. 复现经典故障：文件删了，空间还在被占着

线上很常见的一种坑：运维 `rm` 删掉了几个 GB 的大日志，`du` 看着目录空了，`df` 显示磁盘依然爆满。根因是**只要还有进程持有该文件的打开描述符（FD），`unlink` 只移除目录项（硬链接数 `NLINK` 降为 0），内核不会回收数据块，直到进程关闭句柄或退出**。

用临时进程在 `/var/lib/aegis-web/uploads` 写入一个 `8 MiB` 文件后立刻 `unlink` 并保持打开 15 秒，同时对比 `lsof +L1` 和 `du`：

```bash
sudo -u aegis-web python3 -c 'import os,tempfile,time; f=tempfile.NamedTemporaryFile(dir="/var/lib/aegis-web/uploads",prefix="fd-demo-",delete=False); f.write(b"0"*(8*1024*1024)); f.flush(); os.fsync(f.fileno()); os.unlink(f.name); print("演示进程 PID=",os.getpid(),flush=True); time.sleep(15); f.close()' &
DEMO_JOB=$!
sleep 2
echo '=== 1. 进程活着时：lsof 抓已删除但未释放的文件 ==='
sudo lsof -nP -a -u aegis-web +L1 || true
echo '=== 2. 同一时刻 du 看到的 uploads 大小 ==='
sudo du -sh /var/lib/aegis-web/uploads
wait "$DEMO_JOB"
echo '=== 3. 进程退出后：再查 lsof +L1（应已释放）==='
sudo lsof -nP -a -u aegis-web +L1 || true
curl -fsS http://127.0.0.1:8000/healthz | jq .
```

关键参数拆解：`lsof -nP -a -u aegis-web +L1` 中，`-nP` 禁用域名与端口反查提速，`-a` 让多个条件按 **AND** 组合，`-u` 限定用户，`+L1` 专查硬链接数 `< 1`（即已删除仍打开）的文件。

真机抓取结果：

```text
演示进程 PID= 2134
=== 1. 进程活着时：lsof 抓已删除但未释放的文件 ===
COMMAND   PID      USER   FD   TYPE DEVICE SIZE/OFF NLINK   NODE NAME
gunicorn 1725 aegis-web    6u   REG  252,0        0     0 393248 /tmp/wgunicorn-qw3yef0o (deleted)
gunicorn 1736 aegis-web    6u   REG  252,0        0     0 393248 /tmp/wgunicorn-qw3yef0o (deleted)
python3  2134 aegis-web    3u   REG  252,0  8388608     0 180840 /var/lib/aegis-web/uploads/fd-demo-ioo_bd02 (deleted)
=== 2. 同一时刻 du 看到的 uploads 大小 ===
4.0K    /var/lib/aegis-web/uploads
=== 3. 进程退出后：再查 lsof +L1（应已释放）===
COMMAND   PID      USER   FD   TYPE DEVICE SIZE/OFF NLINK   NODE NAME
gunicorn 1725 aegis-web    6u   REG  252,0        0     0 393248 /tmp/wgunicorn-qw3yef0o (deleted)
gunicorn 1736 aegis-web    6u   REG  252,0        0     0 393248 /tmp/wgunicorn-qw3yef0o (deleted)
{
  "service": "aegis-web",
  "status": "ok"
}
```

**这里顺手抓到一个极好的实战细节**：
- `python3`（PID `2134`）拿着 **`8388608` 字节**的 `fd-demo-ioo_bd02 (deleted)`，`NLINK=0`，而同一瞬间 `du -sh` 只能看到 **`4.0K`**；15 秒后进程退出，这条记录彻底消失，`/healthz` 全程不受影响。
- 至于一直留在输出里的两条 `gunicorn` `/tmp/wgunicorn-qw3yef0o (deleted)`，注意它的 **`SIZE/OFF` 是 `0` 字节**，且 Master（`1725`）与 Worker（`1736`）共享同一个 inode `393248`——这是 Gunicorn 用来做心跳检测的匿名临时文件，创建完立刻 unlink 以防崩溃残留。**线上排查看到 `(deleted)` 千万别一惊一乍，第一眼先看 `SIZE/OFF` 列。**

---

## 四、自动化只读基线巡检与 `cron` 配置漂移检测

蓝队防御里，权限边界（**MITRE T1548**：SUID/SGID/全局可写）与计划任务（**MITRE T1053**：cron / systemd timer）是最常见的持久化与提权入口。今天部署一套由 `root` 独占（`0750`）的只读巡检脚本 `/usr/local/sbin/aegis-inspect` 与每 5 分钟调度 `/etc/cron.d/aegis-inspect`。

### 1. 脚本设计的 4 块骨架（为什么不会疯狂误报？）

写基线比对脚本最容易踩的坑，是把 **PID、时间戳、内存占用** 也塞进对比文件里，结果每 5 分钟 `diff` 全在误报。正确做法是**动静分离**：

```mermaid
flowchart TD
    S["cron 每 5 分钟触发 /usr/local/sbin/aegis-inspect"] --> L["1. flock 非阻塞加锁 + umask 077 + mktemp 安全临时目录"]
    L --> C["2. 只采静态配置 -> current.txt（账号/沙箱/文件权限与SHA256/SUID/timer/cron）"]
    C --> D{"3. approved.txt 已审批？"}
    D -->|"否"| NB["baseline=NO_BASELINE, level=WARN"]
    D -->|"是且 diff 一致"| OK["baseline=OK, level=INFO"]
    D -->|"是且 diff 有差异"| DR["baseline=DRIFT, level=WARN -> 追加 drift.log"]
    NB --> M["4. 叠加动态指标（disk%/inode%/open_fds/active）-> JSONL 落盘 + logger 送 journald"]
    OK --> M
    DR --> M
```

部署巡检脚本并执行首轮体检：

```bash
sudo systemctl is-active --quiet cron || (sudo apt-get install -y cron && sudo systemctl enable --now cron)
sudo install -d -o root -g root -m 0700 /var/log/aegis-ops/day02
sudo tee /usr/local/sbin/aegis-inspect >/dev/null <<'SCRIPT'
#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
export LC_ALL=C
umask 077
D=/var/log/aegis-ops/day02
exec 9>/run/aegis-inspect.lock
flock -n 9 || exit 0
TMP=$(mktemp -d "$D/.work.XXXXXX")
trap 'rm -f "$TMP/config" "$TMP/diff"; rmdir "$TMP"' EXIT
{
  getent passwd aegis-web
  id aegis-web
  systemctl show aegis-web -p User -p Group -p ProtectSystem -p NoNewPrivileges -p LimitNOFILE -p ReadWritePaths -p TasksMax
  systemctl is-enabled aegis-web || true
  stat -c '%a %U %G %n' /opt/aegis-web /opt/aegis-web/app.py /var/lib/aegis-web /var/lib/aegis-web/uploads /etc/aegis-web/credentials.json
  sha256sum /opt/aegis-web/app.py /opt/aegis-web/smoke.py /opt/aegis-web/requirements.lock /etc/systemd/system/aegis-web.service /usr/local/sbin/aegis-inspect
  find /etc/systemd/system/aegis-web.service.d -maxdepth 1 -type f -name '*.conf' -exec sha256sum {} + | sort
  find /opt/aegis-web /var/lib/aegis-web -xdev -type f \( -perm /6000 -o -perm -0002 \) -printf 'SPECIAL %m %u %g %p\n' | sort
  systemctl list-unit-files --type=timer --no-legend --no-pager | sort
  for d in /etc/cron.d /etc/cron.daily /etc/cron.hourly /etc/cron.weekly /etc/cron.monthly /var/spool/cron; do
    if [ -d "$d" ]; then
      find "$d" -xdev -type f -printf 'CRON %m %u %g %p\n' | sort
      find "$d" -xdev -type f -exec sha256sum {} + | sort
    fi
  done
  if [ -f /etc/crontab ]; then sha256sum /etc/crontab; fi
} > "$TMP/config"
cp "$TMP/config" "$D/current.txt"
state=NO_BASELINE
if [ -f "$D/approved.txt" ]; then
  if diff -u "$D/approved.txt" "$TMP/config" > "$TMP/diff"; then
    state=OK
  else
    rc=$?
    if [ "$rc" -ne 1 ]; then exit "$rc"; fi
    state=DRIFT
    { date -u +%FT%TZ; cat "$TMP/diff"; } >> "$D/drift.log"
  fi
fi
usage=$(df -P /var/lib/aegis-web | awk 'NR==2{gsub(/%/,"",$5);print $5}')
inode=$(df -Pi /var/lib/aegis-web | awk 'NR==2{gsub(/%/,"",$5);print $5}')
fds=0
for p in $(pgrep -u aegis-web -x gunicorn || true); do
  if [ -d "/proc/$p/fd" ]; then
    n=$(find "/proc/$p/fd" -mindepth 1 -maxdepth 1 2>/dev/null | wc -l || true)
    fds=$((fds+n))
  fi
done
active=$(systemctl is-active aegis-web || true)
level=INFO
if [ "$state" != OK ] || [ "$active" != active ] || [ "$usage" -ge 80 ] || [ "$inode" -ge 80 ]; then level=WARN; fi
jq -nc --arg ts "$(date -u +%FT%TZ)" --arg baseline "$state" --arg status "$active" --arg level "$level" --argjson disk "$usage" --argjson inode "$inode" --argjson fds "$fds" '{ts:$ts,service:"aegis-web",event:"host_inspection",level:$level,baseline:$baseline,service_state:$status,disk_pct:$disk,inode_pct:$inode,open_fds:$fds}' | tee -a "$D/inspection.jsonl" | logger -t aegis-inspect
SCRIPT
sudo chown root:root /usr/local/sbin/aegis-inspect && sudo chmod 0750 /usr/local/sbin/aegis-inspect && sudo bash -n /usr/local/sbin/aegis-inspect && sudo /usr/local/sbin/aegis-inspect
```

首轮输出（`open_fds: 17` 恰好等于 `7 + 10`；业务目录下 `0` 条异常 `SPECIAL` 权限）：

```json
{
  "ts": "2026-12-28T10:30:55Z",
  "service": "aegis-web",
  "event": "host_inspection",
  "level": "WARN",
  "baseline": "NO_BASELINE",
  "service_state": "active",
  "disk_pct": 39,
  "inode_pct": 9,
  "open_fds": 17
}
```

### 2. 先挂 `cron`，再封存 `approved.txt`（避免自己触发误报）

把每 5 分钟任务写进 `/etc/cron.d/aegis-inspect`（注意两个实战坑：`/etc/cron.d/` 比个人 `crontab -e` **多一列运行用户 `root`**，且权限必须为 `root:root 644`）：

```bash
sudo tee /etc/cron.d/aegis-inspect >/dev/null <<'CRON'
SHELL=/bin/bash
PATH=/usr/sbin:/usr/bin:/sbin:/bin
*/5 * * * * root /usr/local/sbin/aegis-inspect >> /var/log/aegis-ops/day02/cron-run.log 2>&1
CRON
sudo chown root:root /etc/cron.d/aegis-inspect && sudo chmod 0644 /etc/cron.d/aegis-inspect && sudo /usr/local/sbin/aegis-inspect
sudo grep 'aegis-inspect' /var/log/aegis-ops/day02/current.txt
```

确认脚本自身和新建 `cron` 文件的权限与 SHA256 都已收录进待审批基线：

```text
4db7bfb3df82921d9de979a4d81de660048cf6e43966edf248a2264f29963e1e  /usr/local/sbin/aegis-inspect
CRON 644 root root /etc/cron.d/aegis-inspect
6357e4d865f3dcdfec6a47c3e268955b94c9ba8919f99cd780a4419adc6957b2  /etc/cron.d/aegis-inspect
```

随后正式审批封存 `approved.txt`（`root:root 600`），重跑一次看状态切绿，并在临时副本 `demo.txt` 上做无损 `diff` 演练：

```bash
sudo test ! -e /var/log/aegis-ops/day02/approved.txt && \
sudo install -o root -g root -m 0600 /var/log/aegis-ops/day02/current.txt /var/log/aegis-ops/day02/approved.txt && \
sudo /usr/local/sbin/aegis-inspect && \
sudo tail -n 1 /var/log/aegis-ops/day02/inspection.jsonl | jq . && \
sudo cp /var/log/aegis-ops/day02/approved.txt /var/log/aegis-ops/day02/demo.txt && \
echo 'DEMO authorized-change-example' | sudo tee -a /var/log/aegis-ops/day02/demo.txt >/dev/null && \
(sudo diff -u /var/log/aegis-ops/day02/approved.txt /var/log/aegis-ops/day02/demo.txt || test $? -eq 1) && \
sudo rm -f /var/log/aegis-ops/day02/demo.txt
```

实际验收结果（`baseline` 切为 `OK`、`level` 切为 `INFO`，`diff` 精准抓出新增行，且 `journalctl -t aegis-inspect` 记录到 `10:40:02Z` 的 `cron` 整点自动触发、`cron-run.log` 为 `0` 行零报错）：

```json
{
  "ts": "2026-12-28T10:42:11Z",
  "service": "aegis-web",
  "event": "host_inspection",
  "level": "INFO",
  "baseline": "OK",
  "service_state": "active",
  "disk_pct": 39,
  "inode_pct": 9,
  "open_fds": 17
}
```

```diff
--- /var/log/aegis-ops/day02/approved.txt
+++ /var/log/aegis-ops/day02/demo.txt
@@ -74,3 +74,4 @@
 CRON 644 root root /etc/cron.monthly/.placeholder
 49674d9b1bd433cdb58f30497f6c441dc823de549160eef5c1acec4c20786810  /etc/cron.monthly/.placeholder
 ffb48ad57868ed639fad049d11ef4b9bcdd3d2d3e556754ce69b4d6b016969a3  /etc/crontab
+DEMO authorized-change-example
```

收工核对 `/var/log/aegis-ops/day02/` 无临时文件残留、`cron-run.log` 为 `0` 字节后，正常关机拍下冷快照 **`Aegis-D02-done`**。

---

## 五、今天沉淀下来的 4 条可迁移结论

| 场景 / 面试高频问 | 核心原理与最短排查动作 |
| --- | --- |
| **为什么业务账号能读 `app.py` 却绝不能写？** | **代码区与数据区分离（Code/Data 分离）**：以 `User=aegis-web` 启动 Python 必须读源码；一旦给了写权限，攻击者打穿应用就能直接篡改 `app.py` 植入跨重启持久化后门，绕过数据目录的 `NoExecPaths` 防线。 |
| **`df -h` 有空间却报 `No space left on device`？** | 先确认报错路径挂载点，再查 `df -i` 看 **inode** 是否耗尽；同时查配额与文件系统保留空间。 |
| **删了大日志后 `du` 变小但 `df` 还是满的？** | 用 `sudo lsof -nP +L1` 找 `NLINK=0` 且 `SIZE/OFF` 巨大的 `(deleted)` 句柄，结合 PID 做应用重载/日志轮转/受控重启释放；遇到 `0` 字节心跳文件（如 Gunicorn `wgunicorn-*`）无需惊慌。 |
| **巡检发现陌生 `cron` 或 `DRIFT` 立刻删掉吗？** | 先保留 `drift.log`、权限、属主、SHA256 与变更时间窗，对照发布单与包管理更新记录；确认未经授权后再进入隔离与应急恢复，避免误杀合法维护任务或破坏取证现场。 |
