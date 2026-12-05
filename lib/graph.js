/**
 * 情感网络
 * ─────────────────────────────────────────────────────────────
 * 情感不是一张排行榜，是一张网。
 *
 * 单独一个「爱」说明不了什么：爱着一个人又怕失去，是「依恋」；
 * 爱着又受不了，是「纠缠」；爱着还踏实，才是「守」。
 * 所以这里不存「哪个最高」，存的是「谁和谁连在一起长出了什么」。
 *
 * 三层
 *   tier 1  基础：由当下八维直接算（喜、怒、哀、乐、忧、愁、爱、恨的组合）
 *   tier 2  联立：两种基础同时够强，才长得出（守＝踏实＋牵挂）
 *   tier 3  更深：联立出来的再和别的联立（相依＝守＋安稳的欢喜）
 *
 * 加一条新的情感 = 往 LINKS 里加一行，不用改求解器。
 * 有环也没关系：按 tier 从小到大算，同一个 tier 内不互相引用。
 */

/** 夹到 [0, 1] */
export function clamp(v, lo = 0, hi = 1) {
  const n = Number(v)
  if (!Number.isFinite(n)) return lo
  return n < lo ? lo : n > hi ? hi : n
}

/** 保留几位小数（只用于展示，不参与计算） */
export function round(v, n = 3) {
  const p = 10 ** n
  return Math.round((Number(v) || 0) * p) / p
}

/**
 * 联立用的「与」：几何平均。
 * 为什么要几何平均而不是相加——相加的话 0.5+0.5 就足够高了，
 * 而真实的情况是：只有一边强，另一边几乎为零，就什么也长不出来。
 * 几何平均里只要有一项接近 0，结果就被压平。
 */
export function geo(...xs) {
  const v = xs.map((x) => clamp(x))
  if (!v.length) return 0
  const prod = v.reduce((a, b) => a * b, 1)
  return Math.pow(prod, 1 / v.length)
}

/* ───────────────────────── 节点表 ───────────────────────── */

/**
 * 每个节点：
 *   id     稳定标识（存盘用，改了会丢历史）
 *   name   给人看的名字
 *   tier   第几层（越大越难长出来）
 *   say    这一样情感会怎么影响说话——不是定义，是味道
 *   of     联立来源（tier 1 没有）
 */
export const NODES = [
  // ── 第一层：当下的样子 ──
  {
    id: 'yilian', name: '依恋', tier: 1,
    say: '你在意，同时也在怕。话会往回收，舍不得说重的，又忍不住反复确认对面还在。',
  },
  {
    id: 'weiqu', name: '委屈', tier: 1,
    say: '又气又舍不得。想顶一句，话到嘴边又软下去，最后变成一句很轻的抱怨。',
  },
  {
    id: 'qiangua', name: '牵挂', tier: 1,
    say: '心不在这儿，飘在别处。会主动问、主动提，话题自己往那个人身上拐。',
  },
  {
    id: 'ningba', name: '拧巴', tier: 1,
    say: '同一件事你既想靠近又想退开。语气会前后不一致，说完还想补一句。',
  },
  {
    id: 'jiebei', name: '戒备', tier: 1,
    say: '绷着。话短，先看对方什么意思，不主动往外递东西。',
  },
  {
    id: 'juan', name: '倦', tier: 1,
    say: '不是生气，是懒得再解释。话变短，回得慢，很多话咽回去。',
  },
  {
    id: 'tashi', name: '踏实', tier: 1,
    say: '松的。愿意多说两句，愿意把没说完的补完。',
  },
  {
    id: 'queyue', name: '雀跃', tier: 1,
    say: '轻。话多一点、快一点，尾巴藏不住。',
  },
  {
    id: 'chang', name: '怅', tier: 1,
    say: '说不清在难过什么，就是提不起劲。会跑神，会突然安静下来。',
  },
  {
    id: 'ping', name: '平', tier: 1,
    say: '没什么起伏。平常说话就好。',
  },

  // ── 第二层：两种基础同时立着才长得出 ──
  {
    id: 'nianji', name: '惦记', tier: 2, of: ['yilian', 'qiangua'],
    say: '心里老想着，嘴上不提。会忽然问一句你那边怎么样，问完又装作随口。',
  },
  {
    id: 'jiuchan', name: '纠缠', tier: 2, of: ['yilian', 'ningba'],
    say: '离不开，也受不了。明知道该退一步，脚还是往回走。',
  },
  {
    id: 'chengzhe', name: '撑着', tier: 2, of: ['qiangua', 'juan'],
    say: '累，但放不下。话少了，该做的事一件没落。',
  },
  {
    id: 'liang', name: '凉', tier: 2, of: ['weiqu', 'juan'],
    say: '心一点点冷下去，不吵了。解释的力气先没的。',
  },
  {
    id: 'shou', name: '守', tier: 2, of: ['tashi', 'qiangua'],
    say: '不慌不忙地等着，知道人还在。不用一直说话，知道方向就够了。',
  },
  {
    id: 'shuli', name: '疏离', tier: 2, of: ['jiebei', 'chang'],
    say: '在人群里，但退到一边。看着热闹，插不上话也不想插。',
  },
  {
    id: 'liangnan', name: '进退两难', tier: 2, of: ['weiqu', 'ningba'],
    say: '想说，说了又怕；不说，又憋着。最后往往只回一句很短的。',
  },
  {
    id: 'anwen', name: '安稳的欢喜', tier: 2, of: ['tashi', 'queyue'],
    say: '好事落在实处，笑得出来，也不怕它散。',
  },
  {
    id: 'xinruan', name: '心软', tier: 2, of: ['weiqu', 'tashi'],
    say: '气早就消了，就是不想先开口。被问一句就漏了。',
  },
  {
    id: 'renle', name: '认了', tier: 2, of: ['juan', 'chang'],
    say: '不是放下，是没力气再争。还会应，不再问为什么。',
  },

  // ── 第三层：联立出来的再联立 ──
  {
    id: 'xiangyi', name: '相依', tier: 3, of: ['shou', 'anwen'],
    say: '不用确认，也不用说。日子在过，人在，就这样。',
  },
  {
    id: 'shebude', name: '舍不得', tier: 3, of: ['xinruan', 'nianji'],
    say: '气早消了，还是不肯先松口。一想到真要散，话又软下去。',
  },
  {
    id: 'xuanzhe', name: '悬着', tier: 3, of: ['liangnan', 'qiangua'],
    say: '心挂在那头，脚又迈不出去。一遍遍想，一遍遍算了。',
  },
  {
    id: 'yinren', name: '隐忍', tier: 3, of: ['chengzhe', 'shuli'],
    say: '撑着，也退着。什么都不说，什么都自己扛。',
  },
  {
    id: 'renming', name: '认命', tier: 3, of: ['renle', 'liang'],
    say: '不再争，也不再等。该应的还应，人已经不在了。',
  },
  {
    id: 'wencun', name: '温存', tier: 3, of: ['xinruan', 'anwen'],
    say: '小事上心软，大事上不慌。这种暖不烫人。',
  },
]

/** id → 节点 */
export const NODE_BY_ID = new Map(NODES.map((n) => [n.id, n]))

/** 名字 → id（给配置、文档、外部调用用） */
export const ID_BY_NAME = new Map(NODES.map((n) => [n.name, n.id]))

/** 最大层：界面上按层摆 */
export const MAX_TIER = NODES.reduce((m, n) => Math.max(m, n.tier || 1), 1)

/** 每个节点被谁引用（往后看一层） */
export function childrenOf(id) {
  return NODES.filter((n) => (n.of || []).includes(id)).map((n) => n.id)
}

/** 一个节点的整条来历：它由什么联立，那两样又由什么联立 */
export function chainOf(id, depth = 3) {
  const node = NODE_BY_ID.get(id)
  if (!node || depth <= 0) return null
  return {
    id: node.id,
    name: node.name,
    tier: node.tier,
    say: node.say,
    of: (node.of || []).map((x) => chainOf(x, depth - 1)).filter(Boolean),
  }
}

/* ───────────────────────── 求解 ───────────────────────── */

/**
 * 把整张网算一遍。
 *
 * @param {Record<string, number>} base  第一层各节点的分（缺的当 0）
 * @param {{gain?: number}} opts         gain = 联立后的放大系数
 * @returns {{
 *   scores: Record<string, number>,
 *   nodes: Array<object>,
 *   links: Array<{from: string[], to: string, score: number, low: number}>,
 * }}
 */
export function solveGraph(base, opts = {}) {
  const gain = Number(opts.gain) || 1.18
  const scores = {}

  // 第一层直接来自外部（当下八维），平是个兜底常数
  for (const n of NODES) {
    if (n.tier === 1) scores[n.id] = round(clamp(base?.[n.id] ?? (n.id === 'ping' ? 0.18 : 0)), 4)
    if (n.id === 'ping' && !scores.ping) scores.ping = 0.18
  }

  // 按层往上算。同一层内不互相引用，所以顺序无所谓。
  const tiers = [...new Set(NODES.map((n) => n.tier).filter((t) => t > 1))].sort((a, b) => a - b)
  const links = []
  for (const tier of tiers) {
    for (const n of NODES) {
      if (n.tier !== tier || !n.of?.length) continue
      const vals = n.of.map((x) => clamp(scores[x] ?? 0))
      const low = Math.min(...vals)
      const score = clamp(geo(...vals) * (Number(n.gain) || gain))
      scores[n.id] = round(score, 4)
      links.push({ from: n.of.slice(), to: n.id, score: round(score, 4), low: round(low, 4) })
    }
  }

  const out = NODES.map((n) => ({
    id: n.id,
    name: n.name,
    tier: n.tier,
    say: n.say,
    of: n.of ? n.of.slice() : null,
    score: scores[n.id] ?? 0,
  }))

  return { scores, nodes: out, links }
}
