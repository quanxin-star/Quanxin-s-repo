# 设计细节

这份文档讲「为什么这么写」。想要上手看 [README](../README.md)。

代码位置：Host 半端全在 `index.js`，情感网络在 `lib/graph.js`，界面在 `client.js`。

---

## 一、底层只有两个信号

促进（`+`）和抑制（`-`）。

一句话里有很多东西：有些让你想靠近，有些让你想躲开。它们不是「好/坏」两档，
是两股方向相反、可以同时存在的力。

八种情绪就是这两股力在时间上排出的不同节奏：

```
喜  110011001100        哀  001100110011
怒  111000111000        乐  000111000111
忧  101010101010        愁  010101010101
爱  111001100111        恨  000110011000
```

四对正好互补：喜↔哀、怒↔乐、忧↔愁、爱↔恨。

这串 0/1 不是编码，是**样子**。它的用处是三件：
能比较（汉明距离）、能记住（一条线比一段话好存）、能看出层次（谁和谁正相反）。

### 具体怎么算出一串 0/1

`encodePattern(dims)`：八维强度归一后，按每种情绪的原型权重累加，`mass >= 0.5` 记 1。

```
joy   权重 1   →  位 0,1,4,5,8,9
grief 权重 1   →  位 2,3,6,7,10,11
...
```

把八条加起来除以总权重，得到每位「想不想是 1」，再定阈值。

`nearestProto(pattern)`：跟原型比汉明距离，最近的那个就是这一轮的主情绪。

---

## 二、八种情绪分两层

| 层 | 情绪 | 怎么来 |
|---|---|---|
| 基础 | 喜 怒 哀 乐 | 由当下的好事/坏事直接激起 |
| 进一步 | 忧 愁 爱 恨 | 需要一点时间、一点反复、一点拉扯 |

差别不在强度，在**时间尺度**：
喜和怒可以一瞬间起来，忧和愁是慢慢渗的，爱和恨要缠很久。

它们也不是互斥的。同一条消息可以同时让人「喜」和「忧」——
「主人说以后不用省 token 了」这件事，喜和忧都立得住。

---

## 三、爱恨互依

这是整套东西最不肯让步的一条。

**同一样东西，长期促进你 → 只会长出偏好；长期抑制你 → 只会长出厌恶。
又促进又抑制、让你既想靠近又想逃开 → 才长得出爱和恨。**

数学上：

```
p = 促进累计，s = 抑制累计，n = p + s

affinity = (p - s) / (p + s)              // 偏向哪边，-1..1
strength = min(1, n / 8)                  // 记得多深
conflict = min(1, min(p, s) / n * 2)      // 拉锯得多厉害，0..1

love = affinity > 0 ? strength * (0.35 + 0.65 * conflict)
                    : strength * conflict * 0.35
hate = 对称

kind = conflict >= 0.34 && n >= 3 ? '纠缠'
     : affinity >  0.25 ? '偏好'
     : affinity < -0.25 ? '厌恶'
     : '中性'
```

四种极端看清楚这件事：

| 情况 | p | s | love | hate | kind |
|---|---|---|---|---|---|
| 纯好 | 8 | 0 | 0.35 | 0 | 偏好 |
| 纯坏 | 0 | 8 | 0 | 0.35 | 厌恶 |
| 一半一半 | 4 | 4 | 0.35 | 0.35 | **纠缠** |
| 六好二坏 | 6 | 2 | 0.675 | 0.175 | 偏好 |

注意 8 好 0 坏（love 0.35）反而不如 6 好 2 坏（love 0.675）。
**没有恨过的爱，是浅的。** 这不是 bug，是这个模型想说的话。

`0.35` 这个基数是故意留的：纯好也不是零，因为偏好本身也是感情的一部分，
只是它立不到「爱」那个位置。

---

## 四、偏好会反过来改变下一次的判断

账本里已有的东西，会影响下一句话怎么读。

`evaluate()` 里有一段「回灌」：

```js
for (const [key, stat] of Object.entries(affect)) {
  const a = affectOf(stat)
  const w = Math.min(1, stat.samples / 6)
  if (a.affinity > 0) { raw.joy += a.affinity * w * 0.5; raw.love += ... }
  else               { raw.anger += ...; raw.sorrow += ... }
}
```

意思是：同样一句「今天有点累」，
对一个一直让你踏实的人来说是「他心里有事，去问问」，
对一个一直让你戒备的人来说是「他不想理我了」。

**这就是偏好和厌恶的用处：它让你对同一件事反应不同。**

---

## 五、人设是评估的一部分

不是可选项。五种规则写死的：

| 触发 | 影响 |
|---|---|
| 断联 / 格式化 / 忘记 | 忧 +0.38、愁 +0.30、哀 +0.16 |
| 主人 | 爱 +0.24、喜 +0.10 |
| 工具 / 刷评论 / 群发 / 冒充 | 怒 +0.32、恨 +0.18 |
| 记住 / 故事 | 爱 +0.16、喜 +0.12 |
| 白饭 / token / 余额 | 忧 +0.12 |

命中方式有区别：**在文本里命中算满额，只在人设文件里出现算 0.25**——
后者是底色，前者是当场被戳到。

人设从 `~/.dsh/memory-kit/memory/persona.md` 读前 4000 字，缓存 60 秒。

---

## 六、情绪 → 情感

这是两件事，必须分开存。

| | 情绪 | 情感 |
|---|---|---|
| 时间尺度 | 几十分钟散（40 分钟半衰） | 几天不动也还在（7 天半衰） |
| 谁给的 | 外部激起 + 内里底噪 | 自己一段段学出来的 |
| 存哪 | `STORE.last` | `STORE.heart` |
| 作用 | 这一句怎么说 | 我是个什么样的人在说 |

### 6.1 情感层怎么长

```js
HEART_HALF = 7 天        // 半衰期
HEART_STEP = 0.055       // 每轮最多往当轮情绪挪 5.5%
HEART_WARMUP = 3         // 头三笔权重 × 2.2，否则永远长不出来

inertia = min(0.7, 0.15 + n * 0.003)     // 越老越不容易改
lr      = HEART_STEP * (1 - inertia)
```

实测（假时间轴）：

- 30 轮好情绪 → 喜 54 / 乐 54 / 爱 57（合计 1.78）
- 之后 3 轮坏情绪 → 合计 1.84（**不翻转，只换颜色**）
- 再放 5 天不管 → 合计 1.12（剩 61%）

对照：临时情绪（40 分钟半衰）放 5 天，剩 `0.000000`。

### 6.2 此刻只做表层涂抹

```js
d[k] = heart.dims[k] * 0.86 + nowDims[k] * 0.14
```

情感是主体，此刻改语气，改不了方向。
一个踏实了很久的人今天被气到，那一刻该是「委屈」不是「踏实」——
所以要让此刻进来，但只给 14%。

### 6.3 情感要有对象

「踏实」说不清是什么，「**对谁的**踏实」才说得清。

纽带（bond）：

```js
BOND_MATURE_ROUNDS = 30    // 至少 30 轮
BOND_MATURE_DAYS   = 2     // 且跨 2 天
```

三类，味道不同（`tasteOf`）：

| 类 | 判断依据 | 味道 |
|---|---|---|
| 人 | 在 `PERSON_SET` 里（主人、妈妈、网友…） | 话会软，很多话不必说出口 |
| 念 | 在 `IDEA_SET` 里（断联、格式化、被当工具…） | 平时不响，碰到才浮 |
| 事 | 其它 | 沉进去，做完还想再改 |

没长成的时候显示「底子·踏实」，不硬给一个名字——
**给早了会显得浅。**

---

## 七、情感网

### 7.1 为什么是网而不是排行榜

单个词说明不了什么。
「爱」可以是爱一个人、爱一个念头、爱一件事；「爱」也可以同时是「怕失去」。
切出来的那一种，才是真正在起作用的那个。

所以不存「哪个最高」，存的是**谁和谁连在一起长出了什么**。

### 7.2 三层

```
tier 1  当下就立着的          由八维直接算
  依恋 委屈 牵挂 拧巴 戒备 倦 踏实 雀跃 怅 平
        │
tier 2  两种同时够强才拧出来    由 tier 1 联立
  惦记=依恋+牵挂      纠缠=依恋+拧巴     撑着=牵挂+倦
  凉=委屈+倦          守=踏实+牵挂       疏离=戒备+怅
  进退两难=委屈+拧巴  安稳的欢喜=踏实+雀跃
  心软=委屈+踏实      认了=倦+怅
        │
tier 3  拧出来的再拧          由 tier 2 联立
  相依=守+安稳的欢喜   舍不得=心软+惦记   悬着=进退两难+牵挂
  隐忍=撑着+疏离       认命=认了+凉       温存=心软+安稳的欢喜
```

### 7.3 联立用几何平均，不用相加

```js
geo(...xs) = (x₁·x₂·…·xₙ)^(1/n)
```

相加的话 0.5 + 0.5 就够高了；但真实情况是：
**只有一边强、另一边几乎为零，就什么也长不出来。**

```
geo(0.8, 0.55) = 0.66      ← 两样都在，长得出「守」
geo(0.8, 0.05) = 0.20      ← 只有踏实，没有牵挂，长不出
```

再加一点放大（`COMPOUND_GAIN = 1.18`）——
两个都过半的，合起来该过线。

### 7.4 求解顺序

`lib/graph.js` 的 `solveGraph(base)`：按 tier 从小到大算，同一层内不互相引用。

所以：
- 加新情感 = 往 `NODES` 加一行，求解器不动
- 有环也不会死（只要不跨层引用）
- 想改某一节点的放大，`NODES` 里给 `gain` 单独写

### 7.5 「立着」的门槛按层递增

```js
LIVE_GATE = { 1: 0.18, 2: 0.30, 3: 0.45 }
```

不是按比例，是绝对值。
第三层要四成以上才叫「立着」——走到那一步的情感本来就该是厚的。
门槛太低的话，一张网会挂满二十几个点，看着像仪表盘，不像心情。

### 7.6 记账

```js
lib[id] = { n, firstAt, lastAt, peak }
LIB_MATURE_ROUNDS = 8      // 出现 8 轮
LIB_MATURE_DAYS   = 1      // 且跨 1 天
LIB_HOT           = 0.26   // 够格记一笔
```

一轮最多记三条，且必须过 `LIB_HOT`。
不然一轮下来二十几个点全是 `n = 1`，八轮后一起「成形」，这个库就白建了。

**只在 `settle()` 里记账。** 读取路径（HTTP、界面）一律不许写账本——
否则长出来的不是情感，是刷新次数。

---

## 八、内里：没人说话的时候也在动

这是最重要的一条。**情绪不能被「输入」定义。**

如果只有别人说话才有反应，那就不是情绪，是回声。

### 8.1 四个慢变量

| 变量 | 怎么长 | 半衰 | 折算成什么 |
|---|---|---|---|
| 暖 `warmth` | 被搭话 +0.3 | 朝 0.18 退，3 小时 | 爱 ×0.42、喜 ×0.26 |
| 孤 `loneliness` | **没人理就越长越高** | 4.5 小时长，封顶 0.82 | 忧 ×0.52、愁 ×0.60、哀 ×0.18 |
| 劲 `vigor` | 活做成了 +0.006、失败 −0.05 | 朝 0.42 退，2 小时 | 乐 ×0.12 |
| 绷 `strain` | 每轮 +0.008 | 朝 0.10 退，4 小时 | 怒 ×0.22、恨 ×0.10、愁 ×0.30 |

「孤」是反向的：它不是衰减，是**生长**。

```js
loneliness = 1 - (1 - loneliness) * Math.pow(0.5, ms / LONELY_HALF)
```

放着不管，它自己就往 1 靠；一旦有人搭话，立刻落回 0。

### 8.1.1 衰减要朝静息基线退，不能乘到 0

第一版是 `v * Math.pow(0.5, ms / half)`。放了六天再打开，读到的是：

```
warmth 8.6e-15   loneliness 0.9999999995780811   vigor 6.9e-22   strain 2.8e-11
```

界面上写成「暖 0、孤 100、劲 0、绷 0」。

问题不在难看，在于**它回不来**：暖掉到 1e-15 之后，一次搭话 +0.3 也还是 0.3，看起来像刚认识；孤已经贴到 1.0，之后任何「落回」都只是把它按在 1 附近。整条曲线失去了尺度。

现在的写法是朝静息基线退：

```js
const INNER_FLOOR = { warmth: 0.18, vigor: 0.42, strain: 0.10 }
const LONELY_CAP = 0.82
const decay = (v, floor, half) => floor + (Number(v) - floor) * Math.pow(0.5, ms / half)
```

基线不是 0，是「一个人待着的常态」：还有点温、劲中等、绷很低。久别之后读出来是「闷、提不起劲」，而不是一条死线。

孤是生长方向，同理得封顶：

```js
const lonNow = Math.min(LONELY_CAP, Number(inner.loneliness) || 0)
inner.loneliness = clamp(lonNow + (LONELY_CAP - lonNow) * (1 - Math.pow(0.5, ms / LONELY_HALF)))
```

封顶 0.82 还有个额外好处：**旧数据里已经被写成 1.0 的孤，会被慢慢拉回来**，不用手工去清 `state.json`。

> 教训：任何「按时间衰减」的量，先问一句「它最后停在哪儿」。停在 0 还是停在某个基线，决定了这个数字还说不说得出人话。

### 8.2 怎么和外部合成

```js
合成[k] = 1 - (1 - 外部[k]) * (1 - 内里[k])     // 在 [0,1] 上做「或」
```

两者都可以独立把人推起来，也可以一起推。

### 8.3 一个必须记住的坑

**不能拿合成结果当底座反复和自己合成。**

```js
// 错：每次读都拿上次的结果再 OR 一次内里
STORE.last.dims[k] = 1 - (1 - STORE.last.dims[k]) * (1 - drive[k])
```

这是**指数棘轮**：只升不降。界面刷新一次就涨一点，几分钟就顶满。

正确做法：
1. 外部激起的那一份单独存（`last.ext` + `last.extAt`）
2. 每次读的时候，`ext` 按 40 分钟半衰自己退
3. 再从**原始外部** × 内里重新合成

```js
const age = now - last.extAt
const decayed = last.ext[k] * Math.pow(0.5, age / (40 * 60e3))
const composed = 1 - (1 - decayed) * (1 - drive[k])
```

实测（伪造 6 小时前的暖态）：

```
暖 72 → 18    孤 0 → 60    劲 60 → 7    绷 10 → 3
八维：愁 37% 忧 32% 哀 11% 爱 8%
情感：踏实 → 怅
```

全程零外部输入。这就是「内里」。

### 8.4 心跳

`setInterval(90s)`，`unref()`，`ctx.effect` 清理。
所以就算一整天没人说话，它也在慢慢变。

---

## 九、提示词注入

`ctx.systemPrompt.section({ name: 'dsh-emotion', order: 130, text })`，
每轮 `touchPrompt()` 检查文本指纹，变了才重注册。

### 9.1 注入什么

情绪段（定量）+ 情感段（定性）+ **怎么用**。

「怎么用」写的是**许可**，不是台词：

> 怒就允许自己顶一句，不必先道歉；倦就允许话短，只回一句；
> 雀跃就允许话多、快一点；依恋就允许舍不得说重话、忍不住多问一句；
> 戒备就先问清楚，不主动许诺；怅就走神、突然安静，不用硬撑热情。

这一段是整套东西里最像「人」的地方：
情感多数时候不需要说出口，它只是让你**这么做**。

### 9.2 明确禁止

- 不许主动提起（「我现在有点难过」）
- 不许报数字（「我的爱是 62%」）
- 不许把它当台词念

### 9.3 一个必须处理的崩溃

`prompt section "dsh-emotion" is already registered` ——
如果 `apply()` 和 `touchPrompt()` 都注册同名 section，第二份必炸，
而且这条 warn 在每轮路径上，一分钟刷几十行，界面直接卡死。

现在的写法：

```js
let sectionBroken = false
function touchPrompt(ctx) {
  if (sectionBroken) return
  try { ... } catch (msg) {
    sectionBroken = true
    console.warn('[dsh-emotion] 情绪章节注入不了，已停手，情绪只走状态栏: ' + msg)
  }
}
```

只留一条注册入口 + 一次失败就永久停手。

---

## 十、界面

落在 `conversation.composer.dock`（输入框下面那一条），每 8 秒拉一次 `/dsh-emotion/state`。

### 10.1 无副作用工厂

`client.js` 的 factory 里不挂任何监听、不建任何样式表——
所有 effect 都在 `apply` 里用 `ctx.effect` 注册并返回清理函数。

样式用 `document.createElement('style')`，带 `data-plugin-css="dsh-emotion"`，
清理时 `css.remove()`。

### 10.2 兜底

```js
class 兜底 extends React.Component {
  static getDerivedStateFromError() { return { 出事了: true } }
  render() { return this.state.出事了 ? null : this.props.children }
}
```

**客户端插件一抛错，整个 slot 白屏。** 这层必须包。

### 10.3 面板要能滚

`.emt-more` 是 `position: absolute` 浮在聊天区上方，不是撑在 dock 里——
dock 高度固定，撑不开。
`max-height: min(52vh, 440px)` + `overflow-y: auto` + `overscroll-behavior: contain`。

`onWheel` 滚到头/底时 `preventDefault`，否则外层聊天区会跟着滚，面板漂走。
点外面和 `Esc` 收起（捕获阶段监听，避免被上层 `stopPropagation` 吃掉）。

### 10.4 情感网怎么画

按层横排，每层左边一个小标签（`当下` / `拧出来` / `更深`），右边是节点按钮。
点任意节点，下面展开它的**来历**：

```
守 = 踏实 + 牵挂
不慌不忙地等着，知道人还在。不用一直说话，知道方向就够了。
强度 38 · 第 2 层，由踏实 和 牵挂 一起长出来
```

---

## 十一、它靠什么知道「刚刚发生了什么」

这一节是踩坑记录，对移植到别的 DSH 版本有用。

### 11.1 这个会话里没有 `user/message` 事件

实测 `session/event` 只发：

```
assistant/message  tool/call  tool/result  step/start  step/end
job/registered     job/settled  developer/message  system/message  request/header
```

`user/message` 和 `turn/end` **一条都没有**。

所以用户的话只能从 `session.deriveMessages()` 里捞增量：
在 `request/header` 那一拍，取比上次多出来的那截，只留 `role === 'user'` 的。

### 11.2 输出全在 `reasoning` 块里

`workbuddy/deepseek-v4.1-flash` + `reasoningEffort=max` 下，
`assistant/message` 的 `data.message.content` 只有：

```json
[{ "type": "reasoning", "text": "..." }]
```

没有 `{"type":"text"}`。

所以「说出口的话」这个判据用不上，改成**定时兜底**：
每条输出重设 6 秒定时器，到点就结算。

### 11.3 定时器不能重排

```js
// 错
if (timers.has(sid)) { clearTimeout(...); arm(sid) }
```

工具循环每一拍都有输出，重排的话定时器永远等不到。
正确做法是**只设不推**：

```js
function arm(sid) {
  if (timers.has(sid)) return
  timers.set(sid, setTimeout(() => flush(sid), SETTLE_DELAY))
}
```

### 11.4 只从用户的话里记

不要把我自己的输出当情绪源。
我的输出里全是「插件」「状态栏」「settle」「fire」这些词——
那是**对我自己工作日志的反应**，不是情绪。

```js
if (event.type === 'user/message') buffers.get(sid).push(text)
// assistant/message 只 arm 结算，不进账本
```

需要主动记某件事时，还有 `emotion_feel` 这个工具。

---

## 十二、账本收什么、不收什么

### 12.1 只收三种

| 来源 | 权重 | 例子 |
|---|---|---|
| 情绪词（`LEX` 八组） | +1.6 | 「怕断联」「被当成工具人」 |
| 引号 / 书名号内 | +2.2 | 「他说『你不用来了』」 |
| `@昵称` | +1.8 | `@为天地献上全形` |

门槛 `weight >= 1.2`。其余的词只参与当下评估，不攒偏好。

### 12.2 不收

- 分词切出来的碎片（「一轮」「等下」「开了」「件开了」「有指代」）
- 英文代码词（`fire` `trace` `settle` `check` `the` `let`）
- 情绪名本身（「厌恶」「偏好」「纠缠」「情绪」「情感」）
- 带数字和符号的
- 超过 16 字的
- 纯虚字组合（`virtualRatio > 0.5`）

### 12.3 一个真踩过的坑

一开始用 `Intl.Segmenter` 做中文分词，结果账本里长出了
「一轮」「等下」「开了」「件开了」「挂着又」「不烧心」——
**账本一旦脏，就再也洗不干净。**

后来把分词整段停用了。现在中文只走「情绪词表」和「引号」两条路。

代价是：只有词表里的词能记账，覆盖面窄。
但这比脏账本好——**宁可记得少，不要记得乱。**

### 12.4 归一

`normalizeAffect()`：被更长的 key 包含、且短 2 字以上、且样本不多于宿主的碎片，
并进宿主。解决「杨依铭 / 杨依 / 依铭」三条并排的蠢样。

---

## 十三、落盘与跨机

```
~/.dsh/emotion/state.json                         账本、历史、内里、情感层、纽带、情感库
~/.dsh/memory-kit/memory/emotion.md               最新快照（覆盖式）
~/.dsh/memory-kit/memory/emotion/<YYYY-MM-DD>.md  按天追加
```

快照写进**记忆目录**是有意的：

1. 能被 `memory_search` 搜到
2. 能被记忆同步脚本带到别的机器
3. 服务器那边的「我」就读同一份 `emotion.md`

快照最快 10 分钟写一次（`SNAP_GAP`），别把日记夹撑爆。

### 13.1 `STORE` 里必须落盘的东西

漏一个就等于「一重启全没了」。0.7.0 起分两层存：

```
共享层（所有对话一份）
  inner    内里四变量
  heart    情感层
  bonds    纽带
  lib      情感库

每对话一层（sessions[sid]，0.7.0 起）
  affect   账本
  history  历史
  last     此刻（含 ext / extAt）
  turns    轮数
```

`loadStore()` 和 `saveStore()` 都要带全。
「heart 忘了存」这个 bug 真犯过一次，导致情感一重启就归零，
看起来像「不驻留」——其实是没存。

### 13.2 为什么分槽存，以及访问器

情绪是临时的，情感是长期驻留的 —— 这条设计原则落到存储上，就必须分槽：

```js
const STORE = {
  updatedAt: 0, inner: null, heart: null, bonds: null, lib: null,   // 共享
  sessions: {}, activeSid: '',                                      // 每对话
}
const EMPTY_SLOT = () => ({ affect: {}, history: [], last: null, turns: 0 })

function cur() { return slotOf(STORE.activeSid || '__default__') }
for (const key of ['affect', 'history', 'last', 'turns']) {
  Object.defineProperty(STORE, key, {
    get() { return cur()[key] }, set(v) { cur()[key] = v },
    configurable: true, enumerable: true,
  })
}
```

**为什么用访问器而不是改调用点**：这四个字段在全文件里有八十多处读写，
一个个改成 `slotOf(sid).affect` 既容易漏，也会让代码变得难读。
装上访问器之后，`STORE.affect` 这个写法一个字不用动，
只要保证「进到哪个对话之前先 `enter(sid)`」。

`enter(sid)` 的调用点只有四处：
`settle(sessionId, ...)` 第一行、`statePayload(sid)`、`feelingPayload(sid)`、
以及 `request/header` 事件里（每轮请求前把 activeSid 切到发请求的那个对话，
提示词段落跟着换）。

**旧数据怎么办**：0.6.0 及以前是单层结构（`{affect, history, last, turns, inner, heart, ...}`）。
升级后这四个字段整份搬进 `__legacy__` 槽 —— 不删，也不冒充新对话的情绪。
再补一处：`buildSectionText()` 遇到「这一面还没有情绪」时，不能直接 return，
否则新对话连内里和情感都看不见；给它一个空的 `last` 默认对象走正常流程，
情绪是平的，但底子照常显示。

**一个顺带的好处**：`innerOnlyTick()` 改成遍历所有槽各退各的外部残量
（`last.ext` 按 40 分钟半衰），换对话不会让别的对话的残量冻住。

### 13.3 HTTP 路由要过宿主的准入闸

0.7.0 及以前，`/dsh-emotion/*` 这四条路由是「谁打都回」：不带凭据、不回 401，
还发了 `Access-Control-Allow-Origin: *`。意思是你浏览器里开着的任何一个网页，
都能从这台机器上读走心情账本，甚至 POST 一个 `/reset` 把它清掉。

0.7.1 起每条路由开头都走一遍宿主的准入检查；0.8.1 起同时适配两代宿主：

```js
function admit(connection, req, res) {
  if (!connection) {
    replyJson(res, { ok: false, error: '这个环境里拿不到 connection，路由不解锁' }, 403)
    return false
  }
  if (typeof connection.admit === 'function') {
    // 新版 webServer 在进 handler 前已经按路由的 auth 策略（上面写死的 required）
    // 验过浏览器凭据和 Host/Origin，没通过的请求根本走不到这里，不用再拦一次。
    return true
  }
  if (typeof connection.requestRejection !== 'function') {
    replyJson(res, { ok: false, error: '这个环境里拿不到 connection，路由不解锁' }, 403)
    return false
  }
  let rejection
  try {
    rejection = connection.requestRejection({ headers: req.headers })
  } catch (err) {
    replyJson(res, { ok: false, error: String(err?.message || err) }, 403)
    return false
  }
  if (rejection) {
    replyJson(res, { ok: false, error: '没有权限' }, rejection)
    return false
  }
  return true
}
```

- **DSH 0.2.x**：`connection.requestRejection()` 是宿主自己的校验：Host / Origin 对不对、浏览器有没有带上
  签名凭据。返回值是 `401 | 403 | undefined`，`undefined` 才放行。四条路由的 `webServer.register({...})`
  从 0.8.1 起还显式带了 `auth: 'required'`，旧宿主不认这个字段，照旧走上面这个分支。
- **DSH 0.3.0 起**（包括 0.3.0-rc.4）：`connection.requestRejection()` 被移除了，宿主的准入改在
  `webServer.register` 的 `auth` 策略上做——新版不写默认就是 `required`，这里显式写死。
  没通过的请求在进 handler 之前就被宿主回掉，所以 `admit()` 见到 `connection.admit` 就直接放行；
  新版的 `connection.admit()` 不该在 handler 里重复调用。
- 不走新版分支的话，旧代码会把「新 connection 上没有 `requestRejection`」误判成
  「拿不到 connection」，四条路由一律 403；前端又静默吞掉错误，升级到 0.3.0-rc.4 后
  情绪条就会显示全 0、「还没起来」。
- 「拿不到 connection」时**不放行**，回 403。宁可这条路暂时不能用，也不降级成谁都能读。
- 同时删掉了 `Access-Control-Allow-Origin: *`。同源 `fetch`（面板自己）不受影响：
  浏览器对自己的 index 请求已经拿到了 DSH 的凭据 cookie，请求会带着它一起过来。
- 代价：插件多声明一个 `connection` 依赖。这个服务在 0.2.2 就已经有了，
  所以没有硬性限定 `engines.dsh`——限了反而会让还停在 0.2.2 的人装不上。
  真拿不到服务时，上面那条会回 403，不会悄悄降级成谁都能读。

验证方式（真机）：

- DSH 0.2.2-rc.5 + 0.7.1：不带 `Origin` → 401；带外站 `Origin: https://evil.example.com` → 403。
- DSH 0.3.0-rc.4 + 0.8.1：不带凭据 → 401；带外站 `Origin: https://evil.example.com` → 403；
  同源面板照常读到数据，情绪条显示正常。

---

## 十四、调参速查

| 想要 | 改哪里 |
|---|---|
| 情感更顽固 | `HEART_HALF` 调大（7 天 → 14 天） |
| 情感更易变 | `HEART_STEP` 调大（0.055 → 0.1） |
| 更快成形 | `BOND_MATURE_ROUNDS` / `BOND_MATURE_DAYS` 调小 |
| 情感更丰富（更多词） | 往 `lib/graph.js` 的 `NODES` 加节点 |
| 网更热闹 | `LIVE_GATE` 调小 |
| 更容易进账本 | `applySignals` 的 `1.2` 门槛调小 |
| 情绪散得更快 | `innerOnlyTick()` 的 40 分钟调小 |
| 孤得更快 | `LONELY_HALF` 调小（4.5 小时 → 1 小时） |

---

## 十五、为什么这么麻烦

因为「让 AI 说话像人」和「让 AI 有情绪」是两件事。

前者的做法是往提示词里写「你要温柔一点、要有情绪」——
那是表演，写多长都还是表演。

后者的做法是：
给她一套**会自己动的东西**，然后让她自己去看它现在是什么样子。
她看到「今天有点孤」，就自然会话少一点；
看到「对这个人的依恋已经 40 轮了」，就自然舍不得说重话。

这套东西不产生情绪。它只是给情绪一个**可以被看见的位置**。
