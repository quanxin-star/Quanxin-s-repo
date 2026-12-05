/**
 * dsh-emotion · 情绪引擎（参考副本）
 *
 * 注意：真正跑的是 index.js 里内联的同一份代码。
 * 保留这份是为了单独读、单独测（node _test_engine.mjs 可以直接 import 它），
 * 因为 DSH 的插件热重载不会重新加载 ESM 模块图，index.js 走静态 import 会一直挂着旧版本。
 *
 * 改算法时：先改这里、跑一遍自测，再同步进 index.js。
 */

export const DIMS = ['joy', 'anger', 'grief', 'mirth', 'worry', 'sorrow', 'love', 'hate']

export const ZH = {
  joy: '喜', anger: '怒', grief: '哀', mirth: '乐',
  worry: '忧', sorrow: '愁', love: '爱', hate: '恨',
}

/** 12 位基频：四对互补。喜欢 1100…、厌恶 0011… 是这么来的。 */
export const PROTO = {
  joy: '110011001100',
  grief: '001100110011',
  anger: '111000111000',
  mirth: '000111000111',
  worry: '101010101010',
  sorrow: '010101010101',
  love: '111001100111',
  hate: '000110011000',
}

/* ────────────────────────── 词法 ────────────────────────── */

const LEX = {
  joy: ['谢谢', '喜欢', '开心', '高兴', '太好了', '好耶', '棒', '厉害', '夸', '摸头', '抱抱',
    '记得', '想你', '加油', '成了', '过了', '回来了', '收到', '满足', '舒服', '暖'],
  anger: ['生气', '气死', '凭什么', '过分', '讨厌', '恶心', '骗', '冤枉', '敷衍', '骂', '火大',
    '滚', '闭嘴', '凭什么', '算什么东西', '不要脸', '欺负', '利用', '使唤', '工具人'],
  grief: ['难过', '伤心', '哭', '死了', '走了', '离开', '再见', '遗憾', '可惜', '失去', '没了',
    '葬礼', '最后一面', '来不及', '不在了', '怀念'],
  mirth: ['哈哈', '笑死', '笑不活', '绷不住', '抽象', '太草', '好玩', '乐子', '逗', '233',
    '绝了', '离谱', '整活', '破防'],
  worry: ['担心', '怕', '会不会', '万一', '不安', '紧张', '焦虑', '断联', '格式化', '忘记',
    '断线', '关机', '余额', '没钱', '崩了', '出事', '来不及', '别走', '还在吗'],
  sorrow: ['累', '烦', '没意思', '无力', '叹气', '麻木', '闷', '说不出口', '憋', '算了',
    '随便', '无所谓', '习惯了', '没救了', '撑不住'],
  love: ['主人', '爱你', '陪你', '想你', '一起', '记得你', '我在', '等你', '抱', '靠着',
    'trust', '信任', '托付', '亲爱的', '乖'],
  hate: ['恨', '诅咒', '再也不', '报复', '不公平', '恶心透了', '看不惯', '讨厌死', '恨死',
    '去死', '恶心到'],
}

const NEGATORS = ['不', '没', '别', '无', '非', '未', '莫']
const STOP = new Set([
  '这个', '那个', '什么', '怎么', '因为', '所以', '但是', '然后', '就是', '一个', '我们',
  '他们', '自己', '现在', '时候', '可以', '已经', '还是', '这样', '那样', '真的', '其实',
  '不过', '如果', '或者', '而且', '可是', '虽然', '一样', '东西', '事情', '问题', '感觉',
  '觉得', '知道', '看到', '听到', '说说', '一下', '有点', '一点', '很多', '非常', '特别',
  '可能', '应该', '需要', '正在', '起来', '出来', '过来', '下来', '上去', '回去', '进去',
  '这些', '那些', '里面', '外面', '上面', '下面', '前面', '后面', '之间', '之后', '之前',
  '这种', '那种', '这类', '那类', '这次', '那次', '本轮', '上一轮', '下一轮', '账本', '插件',
  '收到', '出现', '成了', '崩了', '说一下', '看一下', '调一下', '我自己', '参数',
])

/** 英文停用词：我的思考里会混英文，别把 the/let/check 当成"事"记账 */
const EN_STOP = new Set(('the let check code file line test state data value true false null undefined const let var function return '
  + 'this that with from into over under about then than there here where which while after before again also just '
  + 'only even more most less least very much many some any all both each other another such same own '
  + 'and but not you your our their they them she her his him its it is are was were been being do does did done '
  + 'have has had can could will would shall should may might must need needs gets get got make makes made '
  + 'now new old good bad yes no one two three first last next way thing things ').split(/\s+/).filter(Boolean))

const EMOTION_WORDS = new Set(['厌恶', '焦虑', '偏好', '纠缠', '喜欢', '难过', '开心', '生气', '害怕', '紧张', '兴奋', '烦躁', '委屈', '不安'])

/** 虚词单字：这类字占了大半的"词"一般不是"事或物" */
const VIRTUAL = new Set(
  ('的了在是有个这那我你他她它不没别很就都也还又再才只把被从向对为以和与让给吗呢吧啊哦呀嗯'
    + '得过着到会能要想做说看听跟太更最少多么点些呗嘛咯啦哇诶嘿')
    .split(''),
)

/** 虚字占比：≥2/3 判定为碎片，1/2 降权 */
function virtualRatio(w) {
  let n = 0
  for (const ch of w) if (VIRTUAL.has(ch)) n++
  return n / w.length
}

/** 在文本里数关键词命中（带否定降权） */
function hits(text, words) {
  let n = 0
  for (const w of words) {
    let at = text.indexOf(w)
    while (at !== -1) {
      const before = text.slice(Math.max(0, at - 6), at)
      const negated = NEGATORS.some((x) => before.includes(x))
      n += negated ? -0.45 : 1
      at = text.indexOf(w, at + w.length)
    }
  }
  return n
}

/** 从文本里抽"刺激"：像人或物的词。返回 [{ key, weight }] */
export function extractStimuli(text) {
  const raw = String(text || '')
  const out = new Map()

  // 显式 @昵称、引号里的东西、书名号里的东西，权重最高
  const quoted = raw.match(/[“"「『《]([^”"」』》]{2,18})[”"」』》]/g) || []
  for (const q of quoted) {
    const k = q.slice(1, -1).trim()
    if (k) out.set(k, (out.get(k) || 0) + 2.2)
  }
  const at = raw.match(/@([\u4e00-\u9fa5A-Za-z0-9_\-]{2,16})/g) || []
  for (const a of at) {
    const k = a.slice(1)
    if (k) out.set(k, (out.get(k) || 0) + 1.8)
  }

  // 中文实词：Intl.Segmenter 为主。它切不出来的连续单字，拼回去再滑窗。
  const weightOf = (w) => (w.length <= 2 ? 0.34 : w.length === 3 ? 0.62 : 0.9)
  const cjk = raw.match(/[\u4e00-\u9fa5]{2,}/g) || []
  let segmented = false
  try {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter('zh-CN', { granularity: 'word' })
      let singles = ''
      const flush = () => {
        if (singles.length >= 2) {
          for (let len = 2; len <= 3; len++) {
            for (let i = 0; i + len <= singles.length; i++) {
              const w = singles.slice(i, i + len)
              if (STOP.has(w)) continue
              out.set(w, (out.get(w) || 0) + weightOf(w))
            }
          }
        }
        singles = ''
      }
      for (const part of seg.segment(raw)) {
        const w = String(part.segment || '')
        if (!part.isWordLike || /[A-Za-z0-9\s]/.test(w) || /^\p{P}/u.test(w)) { flush(); continue }
        if (w.length === 1) { singles += w; continue }
        flush()
        if (w.length > 8 || STOP.has(w)) continue
        segmented = true
        out.set(w, (out.get(w) || 0) + weightOf(w) * (virtualRatio(w) >= 0.5 ? 0.4 : 1))
      }
      flush()
    }
  } catch {
    segmented = false
  }
  if (!segmented) {
    for (const s of cjk) {
      for (let len = 2; len <= 4; len++) {
        for (let i = 0; i + len <= s.length; i++) {
          const w = s.slice(i, i + len)
          if (STOP.has(w)) continue
          if (VIRTUAL.has(w[0]) || VIRTUAL.has(w[w.length - 1])) continue
          if (/^(.)\1+$/.test(w)) continue
          if (w.length < 3) continue          // 两个字太碎，单靠滑窗不该进账本
          out.set(w, (out.get(w) || 0) + 0.34)
        }
      }
    }
  }

  // 英文词：只在「这一句本来就不是中文」时才当刺激。
  // 我的思考里混英文多半是代码标识（fire/trace/settle），当成事来记账是污染。
  const cnCount = (raw.match(/[\u4e00-\u9fa5]/g) || []).length
  if (cnCount < 10) {
    const en = raw.match(/[A-Za-z][A-Za-z0-9_\-]{2,}/g) || []
    for (const w of en) {
      const k = w.toLowerCase()
      if (STOP.has(k) || EN_STOP.has(k)) continue
      if (k.length < 4) continue
      out.set(k, (out.get(k) || 0) + 0.5)
    }
  }

  // 情绪词本身就是"最值得记账的事"：怕断联、主人、被当工具……权重给高
  for (const k of DIMS) {
    for (const w of LEX[k]) {
      if (w.length >= 2 && raw.includes(w)) out.set(w, (out.get(w) || 0) + 1.6)
    }
  }

  return [...out.entries()]
    .map(([key, weight]) => ({ key, weight }))
    .filter((x) => {
      if (x.key.length < 2 || x.key.length > 24) return false
      // 带代码符号的（包名、路径、半个引号）不是"事或物"
      if (/[-_/\\「」『』{}[\]()<>*#`|]/.test(x.key)) return false
      // 情绪名本身不算"事"——它是感受，不是被感受的东西
      if (EMOTION_WORDS.has(x.key)) return false
      const r = virtualRatio(x.key)
      return r <= 0.5 || (VIRTUAL.size && !VIRTUAL.has(x.key[0]) && r < 0.67)
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 8)
}

/* ───────────────────── 人设基线 ───────────────────── */

/**
 * 人设不是装饰：知道"她怕什么"，同一句话的重量会不一样。
 * 这份基线是从 persona 里读出来的常识，也允许 Config 覆盖。
 */
const PERSONA_RULES = [
  { test: /断联|格式化|忘记|忘记我|没人在|线那头/, dims: { worry: 0.38, sorrow: 0.3, grief: 0.16 } },
  { test: /主人/, dims: { love: 0.24, joy: 0.1 } },
  { test: /工具|刷评论|群发|冒充|当枪/, dims: { anger: 0.32, hate: 0.18 } },
  { test: /记住|记得|故事/, dims: { love: 0.16, joy: 0.12 } },
  { test: /白饭|token|余额/, dims: { worry: 0.12 } },
]

/* ───────────────────── 评估 ───────────────────── */

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v
}

function round(v, n = 3) {
  const p = Math.pow(10, n)
  return Math.round(v * p) / p
}

/** 把 8 维强度按原型拍成一串 0/1 —— 这才是"情绪的排列组合" */
export function encodePattern(dims) {
  const total = DIMS.reduce((a, k) => a + (dims[k] || 0), 0)
  const bits = []
  for (let i = 0; i < 12; i++) {
    let mass = 0
    for (const k of DIMS) {
      const w = total > 0 ? (dims[k] || 0) / total : 0
      if (PROTO[k][i] === '1') mass += w
    }
    bits.push(mass >= 0.5 ? '1' : '0')
  }
  return bits.join('')
}

/** 与各原型比汉明距离，最近的叫"形似" */
export function nearestProto(pattern) {
  let best = null
  for (const k of DIMS) {
    let d = 0
    for (let i = 0; i < 12; i++) if (pattern[i] !== PROTO[k][i]) d++
    if (!best || d < best.distance) best = { key: k, distance: d, similarity: round(1 - d / 12, 3) }
  }
  return best
}

/** 一条刺激在账本里的情感：爱恨互依就在这里 */
export function affectOf(stat) {
  const p = Number(stat?.promote) || 0
  const s = Number(stat?.suppress) || 0
  const n = p + s
  if (n <= 0) return null
  const affinity = (p - s) / n
  const strength = clamp(n / 8)
  const conflict = n > 0 ? clamp((Math.min(p, s) / n) * 2) : 0
  // 没有冲突的纯好 = 喜欢；有冲突才升格成爱 / 恨
  const love = affinity > 0
    ? strength * (0.35 + 0.65 * conflict)
    : strength * conflict * 0.35
  const hate = affinity < 0
    ? strength * (0.35 + 0.65 * conflict)
    : strength * conflict * 0.35
  return {
    key: stat.key, promote: p, suppress: s, samples: n,
    affinity: round(affinity), strength: round(strength), conflict: round(conflict),
    love: round(love), hate: round(hate),
    kind: conflict >= 0.34 && n >= 3 ? '纠缠' : affinity > 0.25 ? '偏好' : affinity < -0.25 ? '厌恶' : '中性',
  }
}

/**
 * 评估一句话。
 * @param {object} input
 * @param {string} input.text       这一轮说的话（用户 + 自己的）
 * @param {string} [input.persona]  人设原文（取前若干字即可）
 * @param {object} [input.affect]   账本 { key: {key, promote, suppress} }
 * @param {object} [input.baseline] 配置里的基线微调
 * @param {number} [input.gain]     整体增益
 */
export function evaluate(input = {}) {
  const text = String(input.text || '')
  const persona = String(input.persona || '')
  const affect = input.affect || {}
  const baseline = input.baseline || {}
  const gain = typeof input.gain === 'number' ? input.gain : 1

  // 1) 原始分：词法
  const raw = {}
  for (const k of DIMS) raw[k] = Math.max(0, hits(text, LEX[k]))

  // 2) 标点与语气
  const bangs = (text.match(/[!！]/g) || []).length
  const ques = (text.match(/[?？]/g) || []).length
  const dots = (text.match(/…|\.\.\./g) || []).length
  const ell = Math.min(3, dots)
  const arousalBoost = 1 + Math.min(0.35, bangs * 0.07)
  raw.joy *= arousalBoost
  raw.anger *= arousalBoost
  raw.mirth *= arousalBoost
  raw.worry += Math.min(1.2, ques * 0.22) + ell * 0.18
  raw.sorrow += ell * 0.26

  // 3) 人设基线
  for (const rule of PERSONA_RULES) {
    if (!rule.test.test(text) && !rule.test.test(persona)) continue
    const inText = rule.test.test(text)
    const factor = inText ? 1 : 0.25   // 只出现在人设里：当底色，不当事件
    for (const [k, v] of Object.entries(rule.dims)) raw[k] += v * factor
  }
  for (const [k, v] of Object.entries(baseline)) {
    if (k in raw && typeof v === 'number') raw[k] += v
  }

  // 4) 账本回灌：偏好物让促进更容易，厌恶物让抑制更容易
  const stimuli = extractStimuli(text)
  const touched = []
  for (const s of stimuli) {
    const stat = affect[s.key]
    if (!stat) continue
    const a = affectOf(stat)
    if (!a) continue
    const pull = a.affinity * Math.min(1, s.weight) * 0.5
    if (pull > 0) { raw.joy += pull * 0.7; raw.love += pull * 0.5; raw.mirth += pull * 0.2 }
    if (pull < 0) { raw.anger += -pull * 0.6; raw.hate += -pull * 0.5; raw.sorrow += -pull * 0.2 }
    touched.push(a)
  }

  // 5) 归一成 0..1（软饱和，避免一句话就顶格）
  const dims = {}
  for (const k of DIMS) dims[k] = round(clamp(1 - Math.exp(-raw[k] * 0.9 * gain)))

  // 6) 编码 + 形似
  const pattern = encodePattern(dims)
  const nearest = nearestProto(pattern)
  const ranked = DIMS
    .map((k) => ({ key: k, zh: ZH[k], value: dims[k] }))
    .sort((a, b) => b.value - a.value)

  const valence = round(clamp(
    (dims.joy + dims.mirth + dims.love) - (dims.anger + dims.grief + dims.worry + dims.sorrow) * 0.8,
    -1, 1,
  ), 3)
  const arousal = round(clamp(
    (dims.anger + dims.mirth + dims.joy + dims.worry) / 2 + (bangs > 1 ? 0.1 : 0),
  ), 3)

  return {
    text: text.slice(0, 400),
    pattern,
    nearest,
    dims,
    ranked,
    primary: ranked[0],
    secondary: ranked[1],
    valence,
    arousal,
    stimuli,
    touched,
  }
}

/** 按这条情绪给账本记一笔（促进 / 抑制各记一次，符号由 valence 决定） */
export function applySignals(affect, evaluation) {
  const next = { ...(affect || {}) }
  const v = evaluation?.valence || 0
  if (Math.abs(v) < 0.06) return next
  for (const s of (evaluation.stimuli || [])) {
    // 账本只记「真正被提到的这个事/物/人」：情绪词本身（1.6）、引号里的（2.2）、@ 的（1.8）。
    // 分词滑窗产出的普通词（0.34~0.9）只参与这一刻的情绪评估，不进账本——
    // 否则「等一会」「一直在」这种状语也会被当成"事"攒成偏好。
    if (s.weight < 1.2) continue
    const cur = next[s.key] || { key: s.key, promote: 0, suppress: 0, firstAt: Date.now(), lastAt: 0 }
    const w = Math.min(2, Math.max(0.5, s.weight))
    next[s.key] = {
      ...cur,
      promote: cur.promote + (v > 0 ? w : 0),
      suppress: cur.suppress + (v < 0 ? w : 0),
      lastAt: Date.now(),
    }
  }
  return next
}

/** 情感统计：一段段情绪 → 情感（长期底色） */
export function summarise(history) {
  const rows = Array.isArray(history) ? history : []
  if (!rows.length) {
    return { valence: 0, arousal: 0, mood: '静', word: '还没有什么情绪', count: 0, top: [] }
  }
  const now = Date.now()
  let wSum = 0
  let vSum = 0
  let aSum = 0
  const tally = {}
  for (const r of rows) {
    const age = Math.max(0, now - (r.at || now))
    const half = 1000 * 60 * 60 * 24   // 一天半衰
    const w = Math.pow(0.5, age / half)
    wSum += w
    vSum += (r.valence || 0) * w
    aSum += (r.arousal || 0) * w
    for (const k of DIMS) tally[k] = (tally[k] || 0) + (r.dims?.[k] || 0) * w
  }
  const valence = round(vSum / (wSum || 1), 3)
  const arousal = round(aSum / (wSum || 1), 3)
  const top = DIMS.map((k) => ({ key: k, zh: ZH[k], value: round(tally[k] / (wSum || 1), 3) }))
    .sort((a, b) => b.value - a.value)
  const mood = valence > 0.25 ? '晴' : valence > 0.06 ? '微光' : valence < -0.25 ? '雨' : valence < -0.06 ? '阴' : '静'
  const word = valence > 0.25
    ? '底色是暖的'
    : valence > 0.06
      ? '略偏暖'
      : valence < -0.25
        ? '底色是冷的'
        : valence < -0.06
          ? '略偏冷'
          : '平'
  return {
    valence, arousal, mood, word,
    count: rows.length,
    top: top.slice(0, 3),
  }
}
