# 游戏模组本地化工具 · ModLocal

**旧译通顺，游戏更新以后却少了一个数字。**

[下载离线交互演示（ZIP）](https://github.com/likenneth2378/investment-research-ai/raw/refs/heads/main/docs/projects/modlocal/ModLocal.zip)　·　[查看演示源码](ModLocal.html)　·　[全部作品](../README.md)

解压后，用浏览器打开 ModLocal.html。虚构的“渡口驿站”有四条文本，更新后两条能复用，一条改了，一条是新增的。试着在「货运任务」中直接确认旧译文。

| 货运任务 `ferry.cargo` | 文本 |
| --- | --- |
| 旧版原文 | Deliver the crates to {PORT}. |
| 新版原文 | Deliver **{COUNT}** crates to {PORT}. |
| 旧译文 | 把木箱送到{PORT}。 |
| 一种可用的改法 | 把 **{COUNT}** 箱货送到{PORT}。 |

游戏运行时会把 `{COUNT}` 换成箱数。同一个文本编号，原文发生了变化，继续沿用旧译就会漏掉任务数量。

在「船票结算」里可以交换两个变量的顺序再校验。中英文语序不同，只要每个变量的名字和出现次数一致，就能通过这项检查。把“支付”改成“收到”也能通过，译文的意思仍要由人判断。

## 从案例到实际工具

面向《骑马与砍杀 2》模组的本地原型采用以下流程。

1. 按本地化编号对照语言资源，找出缺译项。原文未变时复用同一目标语言下已校验的译文。
2. 用户选好条目并确认后，再交给翻译模型。把模型调用留给需要翻译的文本。
3. 检查占位符和 XML 结构，允许重试或人工处理。可试导出独立语言包，保留原模组文件。跨模组、跨版本兼容性仍需实测。

本页公开的是一份独立制作的交互小样，使用原创模拟数据。它只演示版本差异、译文复用和变量校验。它不访问本机游戏文件、不请求模型，也不导出语言包。

---

**ModLocal · Game mod localisation**  
A game update added a quantity to an existing line. See why the old translation now hides part of the task. [Download the offline example](https://github.com/likenneth2378/investment-research-ai/raw/refs/heads/main/docs/projects/modlocal/ModLocal.zip) and unzip it. Open ModLocal.html in a browser. This Chinese-language demo uses four synthetic strings. It runs without game files or a translation service.
