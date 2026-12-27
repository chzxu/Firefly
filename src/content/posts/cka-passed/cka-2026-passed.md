---
title: "CKA 通过记录（2026.12）：实操手速习惯、盲区清单与下一步"
published: 2026-12-27
description: "原定 2027-01-15 参加 CKA，提前 20 天于 2026-12-26 一次通过。记录本地多环境搭建取舍、5 个真正省时间的 kubectl 手速习惯、考纲容易漏掉的 8 块实操盲区，以及拿证后的下一步计划。"
image: "./cka-certificate.jpg"
tags: ["Kubernetes", "CKA", "云原生", "运维", "复盘"]
category: 学习笔记
draft: false
---

> 获证日期：2026-12-26（原计划 2027-01-15，提前 20 天完成）· 全文不含任何考试原题，仅记录公开考纲下的实操方法与环境复盘。

![CKA 证书（已脱敏姓名与编号）](./cka-certificate.jpg)

大三阶段拿下 CNCF **Certified Kubernetes Administrator（CKA）**，算给过去这段时间的 Kubernetes 实机练习画上了一个阶段性句号。整场 2 小时纯命令行实机排障，比背概念更能暴露平时动手到底熟不熟。趁手感还在，把真正帮我省时间、少翻车的几件事记下来，方便自己回看，也给准备考的同学做个参考。

---

## 一、本地练习环境怎么分，才不把宿主机内存撑爆

我本机是 32GB 内存，备考期同时接触了三套环境，最开始贪方便一起开，结果宿主机卡到终端都打不动。后面定了一条硬规则：**Docker Desktop（kind）与 VMware 虚拟机严禁同时开启**。

| 环境 | 用来练什么 | 定位 |
| --- | --- | --- |
| **kind 三节点集群**（Docker Desktop） | Deployment / StatefulSet / DaemonSet / ConfigMap / Secret / RBAC / 探针 / NetworkPolicy | 随便折腾、改坏几秒重建 |
| **本地 VMware 集群** | 控制面静态 Pod、`kubelet`、`crictl`、`etcd` 备份恢复与节点故障排查 | 贴近真实宿主机与节点排障 |
| **限时整场模拟** | 掐 2 小时训练读题节奏、切集群习惯与抗压手感 | 练时间分配，避免前松后紧 |

> **一句经验**：纯 YAML 和 `kubectl` API 对象练习尽量放轻量集群里快进快出；涉及 `systemd`、`kubelet`、`/etc/kubernetes/manifests` 和底层容器运行时排查，一定要在完整 Linux 虚拟机里真敲过。

---

## 二、真正拉高正确率的 5 个实操手速习惯

CKA 考的不是偏门参数，而是在倒计时压力下能不能**稳、准、少返工**。下面这 5 个习惯练成肌肉记忆后，出错率掉了一大截：

### 1. 每道操作起手先确认 Context 与节点状态

```bash
kubectl config use-context <target-context>
kubectl get nodes
```

多集群环境下，**把命令敲对但敲错了集群**是最冤的丢分方式，先切再看节点状态只需 3 秒。

### 2. 绝不从零手写 YAML：先出骨架再微调

```bash
kubectl create deployment web --image=nginx:1.28 --replicas=2 --dry-run=client -o yaml > deploy.yaml
kubectl create role pod-reader --verb=get,list,watch --resource=pods -n demo --dry-run=client -o yaml > role.yaml
```

能用命令行生成器（`create` / `run` / `expose`）配合 `--dry-run=client -o yaml` 导出骨架的，一律先导出再改，少背字段名、少踩缩进坑。

### 3. 小改动优先用命令式命令，减少 `kubectl edit` 翻车

高压下在 `vim` 里改大段 YAML 很容易因为两格缩进不对导致校验失败。能一行完成的局部变更优先用：

- 改镜像：`kubectl set image deploy/<name> <container>=<image>`
- 打标签/注解：`kubectl label` / `kubectl annotate`
- 局部改字段：`kubectl patch`
- 改完顺手 `kubectl rollout status` 验证新副本真的 `Ready`

### 4. 记不清字段层级，直接问 `kubectl explain`

```bash
kubectl explain pod.spec.containers.readinessProbe --recursive
kubectl explain networkpolicy.spec.egress
```

比切浏览器翻长文档快得多，而且给出的就是当前集群 API 版本的准确字段。

### 5. 排障坚持固定四步链路，不靠猜

```mermaid
flowchart LR
    A["1. kubectl get / describe<br/>看 Pod/Node Events"] --> B["2. kubectl logs (--previous)<br/>看容器退出前最后报错"]
    B --> C["3. 登节点查运行时<br/>crictl ps -a / crictl logs"]
    C --> D["4. 查宿主机控制面<br/>systemctl status kubelet / journalctl -u kubelet / manifests"]
```

遇到组件起不来，按「API 事件 → 容器日志 → CRI 运行时 → 节点 `kubelet` 与静态 Pod 清单」逐层往下挖，基本都能在几分钟内落到第一条真实报错。

---

## 三、备考最容易漏掉的 8 块公开考纲点

刷高频操作时，下面 8 块基础能力很容易被顺手跳过，但无论考试还是真实线上运维都极其关键，我专门用每天 15 分钟单独过了一遍：

1. **RBAC 最小权限闭环**：`ServiceAccount` + `Role/ClusterRole` + `RoleBinding`，配完一定用 `kubectl auth can-i <verb> <resource> --as=system:serviceaccount:<ns>:<sa>` 验真；
2. **集群版本升级流程**：`kubeadm upgrade plan/apply`、控制面与工作节点先后顺序、`kubelet`/`kubectl` 包升级与重启；
3. **节点维护三连**：`cordon`（停止调度）→ `drain --ignore-daemonsets --delete-emptydir-data`（安全驱逐）→ 维护完 `uncordon`；
4. **三类探针区别**：`startupProbe`（慢启动保护）、`readinessProbe`（控制是否摘除 Service 流量）、`livenessProbe`（死锁重启容器）；
5. **调度约束**：`nodeSelector`、`nodeAffinity`、`taints` 与 `tolerations` 配合；
6. **StatefulSet 核心特征**：稳定有序 Pod 名称、Headless Service 域名、`volumeClaimTemplates` 独立持久化卷；
7. **Job 与 CronJob**：`completions`、`parallelism`、`backoffLimit` 与定时任务并发策略 `concurrencyPolicy`；
8. **Secret 注入与安全细节**：环境变量注入 vs 卷只读挂载（`mountPath` + `readOnly: true`），以及生产中不把明文 Secret 进 Git。

---

## 四、考前环境自检（纯官方流程避坑）

按 Linux Foundation 官方考生手册，这几件小事提前 2–3 天处理完，考当天心态会稳很多：

- **实名核对**：中文身份证与账号姓名顺序在 `Verify Name` 阶段一次核清，启动考试后姓名即锁定；
- **单屏与有线网**：仅保留单显示器，笔记本不要外接副屏，提前跑通 PSI 系统检查且确认无警告；
- **提前 30 分钟进场**：下载/启动 PSI 安全浏览器和清理后台禁用进程往往需要 10–15 分钟，不要卡点；
- **桌面清空与证件原件**：清空桌下杂物、备好身份证原件与透明无标签水杯，全程保证面部在镜头画面内。

---

## 五、拿证之后：接下来做什么

CKA 证明的是「能把一个 Kubernetes 集群管稳、排通常见故障」，但离云原生安全运维实习的完整能力还有两块必须自己补齐：

1. **安全攻防底层**：继续按节奏冲刺 **2027-01-19 的 CISP-PTE**，把 Web 与主机攻防基本功打牢；
2. **把单点技能串成可演示平台**：已经同步启动 **《AegisCloud》20 天实战**，从裸机 `systemd` + JSON 审计基线出发（刚写完 [Day 1 实战与 4 次真机排障记录](/posts/aegiscloud/day01-baremetal-baseline-and-troubleshooting/)），一路打通 Docker、K8s 零信任（PSA / RBAC / NetworkPolicy）、GitOps、Prometheus + Loki、Linux DFIR / `auditd`、Falco eBPF 到 SOAR 保现场隔离与 AI 告警分诊。

证是阶段里程碑，不是终点；继续按一天一个真实交付的节奏往下推。
