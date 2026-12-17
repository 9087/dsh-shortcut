# dsh-shortcut

[English](README.md) | 中文

[![license](https://img.shields.io/github/license/9087/dsh-shortcut)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D20.11-339933)](package.json)
[![DSH](https://img.shields.io/badge/DSH-0.2.0--rc.2-blue)](https://github.com/deepseek-ai/deepseek-harness)

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的「快捷方式」插件：把
**一段发言**和它的**目标**（某个会话，或会话里的某智能体）存成一条快捷方式，点一下就能把内容
发过去。

![左下角的快捷方式菜单](docs/images/shortcut-menu.png)

## 功能

- 侧边栏底部、设置按钮上方新增一行「**快捷方式**」。点开列出全部快捷方式，并按「当前会话」、
  「任意会话」、「其他会话」分组；点一条即把内容发送到它的目标。
- 添加/编辑弹窗里的「**可发送给任意会话**」开关打开后，这条快捷方式不绑定会话：点它时内容会
  发到当前打开的那个对话本身——单独打开的子智能体会话也会收到。开关打开期间目标列表仍显示但
  不可操作，上方的路径条显示「任意会话」。
- 发送后默认打开目标会话；添加/编辑弹窗里的「跳转到该会话」开关可以关掉它，保留原来的纯后台
  发送。
- 目标在弹窗内嵌的树里选择：工作区 → 会话 → 会话的**主智能体**、可继续的**子智能体**或
  **团队成员**。
- 任意一条自己的消息都能「加入快捷方式」（复制按钮左边）；也可在 **设置 → 快捷方式** 里统一
  管理（添加、编辑、改目标、删除）。
- 条目保存在 `$DSH_HOME/shortcut/entries.json`；发送失败会带上具体原因。

![添加或编辑快捷方式](docs/images/shortcut-dialog.png)

## 安装

```sh
dsh plugin --profile web add dsh-shortcut
```

从本地目录安装则把包名换成路径：`dsh plugin --profile web add /path/to/dsh-shortcut`。
然后重启 `dsh web`，刷新页面。

## 用法

1. 把鼠标移到自己的消息上，点「加入快捷方式」；或打开 **设置 → 快捷方式**，点「添加快捷方式」。
2. 在树里选目标——点会话即选它的主智能体，展开会话可选子智能体 / 团队成员——再填提示词并确定。
   名称右边的「从提示词生成」会让模型给这段提示词起一个短标题填进名称框（提示词不为空时才可用；
   没配模型或调用失败时，会退回到取提示词首行的规则，不会卡住）。
3. 点左下角菜单里对应的那条：内容就会发送到它的目标。

## 给智能体的工具

装好之后，智能体（agent）也可以直接用三条工具操作快捷方式：

| 工具 | 作用 |
|---|---|
| `shortcut_list` | 列出所有快捷方式：名称、投递目标、长度和提示词开头 |
| `shortcut_show` | 按名称（或 id）显示某一条的完整内容 |
| `shortcut_send` | 触发某一条：把它的提示词投递到它自己的目标，效果和你在菜单里点一下一样 |

名字**唯一**（不区分大小写、会去掉首尾空白），所以工具按名字寻址即可，不会重名。
两条限制：`shortcut_send` **不能**发送「可发送给任意会话」的记录（那种记录的目标由你当前打开的会话决定，
工具没有这个上下文），也**不能**发到智能体自己正在运行的会话（那会把提示词排成它自己的下一条消息）。

## 注意

- 按 `@deepseek-ai/dsh` **0.2.0-rc.2** 构建与实测。
- 主智能体走宿主的 Session Controller；子智能体 / 团队成员走宿主的 subagent 运行时，因为那是
  寻址子会话的唯一方式。
- 「加入快捷方式」按钮是注入在复制按钮旁的（聊天外壳没有对应插槽），DSH 以后若改动聊天结构，
  可能需要同步更新 `src/client/bubble-capture.ts`。

## 开发

开发环境、测试、E2E 与踩过的坑见 [DEVELOP.md](DEVELOP.md)。发布见 [PUBLISH.md](PUBLISH.md)，
变更记录见 [CHANGELOG.md](CHANGELOG.md)。

## 许可

MIT，见 [LICENSE](LICENSE)。
