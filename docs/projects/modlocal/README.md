# ModLocal · 模组汉化更新助手

**汉化覆盖 100%，招募费却写错了。** 模组更新后，招募一名斥候要花 300 金币，旧译仍显示 100。维护者手里的中文一句没少，玩家却会看到错误的价格。

**[在线体验，无需登录](https://modlocal.likenn2378.chatgpt.site/)**　·　[一页产品案例](ModLocal-case.pdf)　·　[查看评测样本](https://modlocal.likenn2378.chatgpt.site/Evaluation.html)　·　[下载离线包](https://github.com/likenneth2378/investment-research-ai/raw/refs/heads/main/docs/projects/modlocal/ModLocal.zip)　·　[全部作品](../README.md)

[![ModLocal 实际演示界面。招募费从 100 调为 300，待复核的中文仍是旧价格。](ModLocal.png)](https://modlocal.likenn2378.chatgpt.site/)

## 三次判断

| 直接进入任务 | 试试看 |
| --- | --- |
| [斥候招募费改了](https://modlocal.likenn2378.chatgpt.site/#fee) | 把 100 改成 300，看看玩家会读到什么。确认后下载 XML，检查文件里的价格。 |
| [约在几点见？](https://modlocal.likenn2378.chatgpt.site/#noon) | “Meet at noon.” 改成 “Meet at midday.”，你会怎样处理「中午见。」？ |
| [谁击败了谁？](https://modlocal.likenn2378.chatgpt.site/#roles) | 两个变量都在，格式检查也通过了。把小岚和阿川的名字代进去，谁才是赢家？ |

另有两道变量题。删掉动态价格里的 `{COST}`，或修复农场来信里的 `{{name}}`，就能看到哪些错误会阻止下载。

## 哪些决定留给译者

在 46 道预先标注的原创题里，有 15 处原文变化。**4 条旧译仍然准确。** 其余 11 条需要修改，规则提示了其中 8 条，漏掉两次人物关系颠倒和一次语气变化。[逐条查看原文、旧译和提示](https://modlocal.likenn2378.chatgpt.site/Evaluation.html)

因此，工作台把原文变化列入复核，允许保留、修改或暂缓。只有用户选中的缺译或变更项才可以请求 AI 建议，采用前需人工确认。个人负责场景定义、功能取舍与验收标准，Codex 协助开发与测试。

网页使用五道原创题、预置译文和自制插图，不调用翻译模型，不读取游戏目录。每次下载一条 XML 或 JSON 供核对，无法直接安装。已完成三种游戏的文件级验证，尚未验证游戏内加载、真实模型质量或真人效率。

若网络受限，可[下载离线包](https://github.com/likenneth2378/investment-research-ai/raw/refs/heads/main/docs/projects/modlocal/ModLocal.zip)，解压后用浏览器打开 `ModLocal.html`。包内附有一页案例和可筛选的评测报告。

---

**ModLocal · Game localisation review**

A scout now costs 300 gold, but the translation still says 100. [Open the interactive demo](https://modlocal.likenn2378.chatgpt.site/) and select English at the top right. Compare revisions, decide which Chinese lines to keep, preview them and download an XML or JSON file. All five examples use fictional text and preset translations. No game, login or API key required.
