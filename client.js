/**
 * dsh-emotion · Client 半端（实时情绪状态栏 + 情感）
 *
 * 落在会话输入框下方那一条空位上，每轮说完话刷新一次。
 * 点一下展开：此刻八维、由情绪交织出来的情感、缠着的事、最近几轮。
 *
 * 规矩三条：
 *   1. 只用 --dsw-alias-* 主题 token，不写字面色
 *   2. 外面包一层兜底，渲染炸了只当没有，不许把整个 slot 弄白
 *   3. 工厂无副作用，样式与定时器都在 apply 里挂 ctx.effect
 */

window.__ModuleLoader__.load({
  id: 'dsh-emotion',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const API = '/dsh-emotion/state'
    const HISTORY = '/dsh-emotion/history?limit=40'

    const CSS = `
.emt-wrap{position:relative}
.emt-bar{display:flex;align-items:center;gap:10px;padding:5px 12px;margin:2px 0 0;border-radius:8px;
  background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);
  font:12px/1.5 "Microsoft YaHei",system-ui,sans-serif;color:var(--dsw-alias-label-secondary);
  cursor:pointer;user-select:none;transition:border-color .15s ease}
.emt-bar:hover{border-color:var(--dsw-alias-border-l2)}
.emt-bits{font-family:ui-monospace,Consolas,monospace;font-size:11px;letter-spacing:1px;white-space:nowrap}
.emt-bit-1{color:var(--dsw-alias-brand-primary)}
.emt-bit-0{color:var(--dsw-alias-label-secondary);opacity:.45}
.emt-names{color:var(--dsw-alias-label-primary);font-weight:600;white-space:nowrap}
.emt-dash{flex:1;height:3px;border-radius:2px;background:var(--dsw-alias-border-l1);overflow:hidden;min-width:40px}
.emt-dash-fill{height:100%;border-radius:2px;transition:width .4s ease,background .4s ease}
.emt-feel{white-space:nowrap;font-weight:600;color:var(--dsw-alias-label-primary)}
.emt-age{white-space:nowrap;margin-left:4px;font-size:11px;opacity:.55;color:var(--dsw-alias-label-secondary)}
.emt-scope{white-space:nowrap;margin-left:auto;margin-right:10px;font-size:11px;opacity:.55;color:var(--dsw-alias-label-secondary)}
.emt-mood{white-space:nowrap;opacity:.8}
.emt-caret{opacity:.6;font-size:10px;transform:rotate(0deg);transition:transform .15s ease}
.emt-caret.on{transform:rotate(180deg)}

.emt-more{position:absolute;bottom:calc(100% + 6px);left:0;right:0;z-index:40;
  border-radius:10px;box-shadow:0 -8px 28px rgba(0,0,0,.28);
  background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);
  font:12px/1.6 "Microsoft YaHei",system-ui,sans-serif;color:var(--dsw-alias-label-secondary);
  max-height:min(52vh,440px);overflow-y:auto;overflow-x:hidden;
  overscroll-behavior:contain;scrollbar-width:thin}
.emt-more::-webkit-scrollbar{width:8px}
.emt-more::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l2);border-radius:4px}
.emt-more::-webkit-scrollbar-track{background:transparent}
.emt-head{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;
  padding:8px 12px 6px;background:var(--dsw-alias-bg-overlay);
  border-bottom:1px solid var(--dsw-alias-border-l1)}
.emt-head-t{font-weight:600;color:var(--dsw-alias-label-primary)}
.emt-x{border:none;background:transparent;color:var(--dsw-alias-label-secondary);
  font-size:15px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:4px}
.emt-x:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.emt-body{padding:8px 12px 10px}
.emt-title{font-weight:600;color:var(--dsw-alias-label-primary);margin:8px 0 5px}
.emt-title:first-child{margin-top:0}
.emt-row{display:flex;align-items:center;gap:8px;margin:3px 0}
.emt-label{width:22px;flex:none;color:var(--dsw-alias-label-primary)}
.emt-track{flex:1;height:5px;border-radius:3px;background:var(--dsw-alias-border-l1);overflow:hidden}
.emt-fill{height:100%;border-radius:3px}
.emt-val{width:34px;flex:none;text-align:right;font-family:ui-monospace,Consolas,monospace;font-size:11px}
.emt-ties{margin-top:8px;padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l1)}
.emt-tie{display:flex;gap:6px;align-items:baseline;margin:3px 0;flex-wrap:wrap}
.emt-tie-name{color:var(--dsw-alias-label-primary);word-break:break-all}
.emt-tag{font-size:10px;padding:0 5px;border-radius:4px;border:1px solid var(--dsw-alias-border-l2);opacity:.8;flex:none}
.emt-empty{opacity:.6}
.emt-feelbox{padding:8px 10px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);
  border-left:3px solid var(--dsw-alias-brand-primary)}
.emt-feelname{font-weight:600;color:var(--dsw-alias-label-primary);font-size:13px}
.emt-feelsay{margin-top:3px;line-height:1.6}
.emt-taste{margin-top:4px;line-height:1.55;opacity:.8}
.emt-bonds{margin-top:2px}
.emt-bond{display:flex;justify-content:space-between;gap:10px;padding:2px 0;line-height:1.5}
.emt-bondname{color:var(--dsw-alias-label-primary)}
.emt-bondmeta{color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap}
.emt-src{margin-top:4px;opacity:.65;font-size:11px}
.emt-inner{margin-top:8px;padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l1)}
.emt-iwrap{display:flex;gap:10px;flex-wrap:wrap;margin-top:3px}
.emt-ione{display:flex;align-items:center;gap:4px;font-size:11px;opacity:.85}
.emt-imark{width:20px;height:4px;border-radius:2px;background:var(--dsw-alias-border-l1);overflow:hidden;flex:none}
.emt-ifill{height:100%;border-radius:2px;background:var(--dsw-alias-brand-primary)}
.emt-iwords{margin-top:4px;opacity:.7;font-size:11px;line-height:1.55}

/* 情感网：按层摆。第一层是当下就立着的，越往上越是几股拧出来的。 */
.emt-net{margin-top:2px}
.emt-tier{display:flex;gap:8px;align-items:flex-start;margin:5px 0}
.emt-tier-tag{flex:none;font-size:10px;padding:1px 6px;border-radius:4px;white-space:nowrap;
  border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);margin-top:1px}
.emt-tier-tag.t2{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.emt-tier-tag.t3{border-color:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-state-warn-primary)}
.emt-tier-body{flex:1;display:flex;flex-wrap:wrap;gap:4px}
.emt-node{display:inline-flex;align-items:center;gap:5px;padding:2px 7px;border-radius:6px;cursor:pointer;
  border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);
  color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.5}
.emt-node:hover{border-color:var(--dsw-alias-border-l2)}
.emt-node.on{border-color:var(--dsw-alias-brand-primary)}
.emt-node.t3{border-style:dashed}
.emt-node-n{font-family:ui-monospace,Consolas,monospace;font-size:10px;color:var(--dsw-alias-label-secondary)}
.emt-node-bar{display:block;width:26px;height:3px;border-radius:2px;background:var(--dsw-alias-border-l1);overflow:hidden}
.emt-node-fill{display:block;height:100%;border-radius:2px;background:var(--dsw-alias-brand-primary);opacity:.85}
.emt-chain{margin-top:6px;padding:7px 9px;border-radius:6px;
  background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1)}
.emt-chain-h{font-weight:600;color:var(--dsw-alias-label-primary)}
.emt-chain-from{margin-left:6px;font-weight:400;font-size:11px;color:var(--dsw-alias-label-secondary)}

`

    const WARM = 'var(--dsw-alias-state-success-primary)'
    const COOL = 'var(--dsw-alias-state-error-primary)'
    const NEUTRAL = 'var(--dsw-alias-state-idle-primary)'
    const WARN = 'var(--dsw-alias-state-warn-primary)'

    function colorOf(key) {
      if (key === 'joy' || key === 'mirth' || key === 'love') return WARM
      if (key === 'anger' || key === 'hate') return COOL
      if (key === 'worry') return WARN
      return NEUTRAL
    }

    function Bits({ pattern }) {
      const bits = String(pattern || '').padEnd(12, '0').slice(0, 12)
      return h('span', { className: 'emt-bits' },
        bits.split('').map((b, i) => h('span', { key: i, className: b === '1' ? 'emt-bit-1' : 'emt-bit-0' }, b)))
    }

    function Bar() {
      const [数据, 设数据] = React.useState(null)
      const [展开, 设展开] = React.useState(false)
      const [历史, 设历史] = React.useState(null)
      const [点开, 设点开] = React.useState('')
      const 根 = React.useRef(null)
      const 面板 = React.useRef(null)

      React.useEffect(() => {
        let 活 = true
        const 拉 = () => {
          fetch(API, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no route'))))
            .then((d) => { if (活) 设数据(d) })
            .catch(() => {})
        }
        拉()
        const t = setInterval(拉, 8000)
        return () => { 活 = false; clearInterval(t) }
      }, [])

      React.useEffect(() => {
        if (!展开) return undefined
        let 活 = true
        fetch(HISTORY, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no route'))))
          .then((d) => { if (活) 设历史(d) })
          .catch(() => {})
        return () => { 活 = false }
      }, [展开])

      // 点面板外面或按 Esc 就收起。捕获阶段监听，避免被上层 stopPropagation 吃掉。
      React.useEffect(() => {
        if (!展开) return undefined
        const 点外面 = (e) => {
          const 框 = 根.current
          if (框 && !框.contains(e.target)) 设展开(false)
        }
        const 按键 = (e) => { if (e.key === 'Escape') 设展开(false) }
        const t = setTimeout(() => {
          document.addEventListener('mousedown', 点外面, true)
          document.addEventListener('keydown', 按键, true)
        }, 0)
        return () => {
          clearTimeout(t)
          document.removeEventListener('mousedown', 点外面, true)
          document.removeEventListener('keydown', 按键, true)
        }
      }, [展开])

      const now = 数据?.now
      const 汇总 = 数据?.summary
      const 情感 = 数据?.feeling
      // 情感是长期驻留的：它成形多久了、经过多少轮，得能看见。
      // 情绪那边几点几十分钟就散了，这边不说天数就分不清两层。
      const 年岁 = (() => {
        if (!情感) return ''
        const d = Number(情感.days) || 0
        const n = Number(情感.rounds) || 0
        if (!n) return ''
        if (!情感.mature) return `底子 ${n} 轮`
        const 时间 = d > 0 ? `${d} 天` : '今天'
        return `${时间} · ${n} 轮`
      })()
      const 前三 = (now?.ranked || []).filter((x) => x.value >= 0.08).slice(0, 3)
      const 名字 = 前三.length ? 前三.map((x) => x.zh).join(' ') : '平'
      const 冷暖 = now?.valence || 0
      const 宽 = Math.round(Math.abs(冷暖) * 100)
      const 色 = 冷暖 > 0.06 ? WARM : 冷暖 < -0.06 ? COOL : NEUTRAL

      return h('div', { className: 'emt-wrap', ref: 根 },
        h('div', {
          className: 'emt-bar',
          onClick: () => 设展开(!展开),
          title: '点一下看情绪明细',
        },
          h(Bits, { pattern: now?.pattern }),
          h('span', { className: 'emt-names' }, 名字),
          情感 ? h('span', { className: 'emt-feel' }, 情感.label || 情感.name || '') : null,
          年岁 ? h('span', { className: 'emt-age' }, 年岁) : null,
          h('span', { className: 'emt-dash' },
            h('span', { className: 'emt-dash-fill', style: { width: `${宽}%`, background: 色 } })),
          h('span', { className: 'emt-mood' },
            汇总 ? `${汇总.mood} · ${汇总.word}` : '还没起来'),
          h('span', { className: `emt-caret${展开 ? ' on' : ''}` }, '▾'),
        ),
        展开 ? h('div', {
          className: 'emt-more',
          ref: 面板,
          // 鼠标滚轮在面板里滚到底时别再传给外层（外层一动，面板就跟着漂）
          onWheel: (e) => {
            const el = 面板.current
            if (!el) return
            const 到头 = el.scrollTop <= 0 && e.deltaY < 0
            const 到底 = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && e.deltaY > 0
            if (到头 || 到底) e.preventDefault()
            e.stopPropagation()
          },
          onTouchMove: (e) => e.stopPropagation(),
        },
          h('div', { className: 'emt-head' },
            h('span', { className: 'emt-head-t' }, '情绪 · 情感'),
            // 情绪只算这一段对话，情感是跨对话的——不标出来，人会以为换个人聊也带着上回的火气。
            (数据?.session?.count || 0) > 1
              ? h('span', { className: 'emt-scope' }, `本段 · 共 ${数据.session.count} 段`)
              : null,
            h('button', {
              className: 'emt-x',
              title: '收起（或按 Esc / 点外面）',
              onClick: (e) => { e.stopPropagation(); 设展开(false) },
            }, '×'),
          ),
          h('div', { className: 'emt-body' },
            情感
              ? [
                h('div', { className: 'emt-title', key: 't0' }, '情感'),
                h('div', { className: 'emt-feelbox', key: 'f0' },
                  h('div', { className: 'emt-feelname' },
                    (情感.label || 情感.name) + '（' + (情感.tone || '') + '）'),
                  h('div', { className: 'emt-feelsay' }, 情感.say || ''),
                  情感.taste ? h('div', { className: 'emt-taste' }, 情感.taste) : null,
                  h('div', { className: 'emt-src' }, 情感.mature
                    ? `这份情感 ${年岁}才长成这样，不是这一句话带来的。`
                    : `${情感.rounds || 0} 轮、${情感.days || 0} 天，还不够叫情感。`),
                  情感.from?.length ? h('div', { className: 'emt-src' }, '从 ' + 情感.from.slice(0, 4).join('、') + ' 里长出来的') : null,
                  (情感.bonds || []).length
                    ? h('div', { className: 'emt-bonds' },
                      h('div', { className: 'emt-title', style: { marginTop: '8px' } }, '还缠着'),
                      ...(情感.bonds || []).slice(0, 5).map((b) => h('div', {
                        className: 'emt-bond', key: 'b' + b.target,
                      },
                        h('span', { className: 'emt-bondname' }, b.label || b.target),
                        h('span', { className: 'emt-bondmeta' },
                          `${b.rounds} 轮${b.mature ? '' : ' · 未成形'} · ${Math.round((b.strength || 0) * 100)}`),
                      )))
                    : null,
                ),

                // 情感是一张网，不是一张排行榜。
                // 按层摆：第一层是「当下就立着的」，越往上越是几股拧出来的。
                // 点一下某个节点，就展开它的来历（由什么联立而来）。
                (情感.library || []).filter((x) => x.name !== '平').length > 1
                  ? h('div', { className: 'emt-net', key: 'net' },
                    h('div', { className: 'emt-title', style: { marginTop: '10px' } }, '同时立着'),
                    ...[1, 2, 3].map((tier) => {
                      const 层 = (情感.library || []).filter((x) => (x.tier || 1) === tier && x.name !== '平')
                      if (!层.length) return null
                      return h('div', { className: 'emt-tier', key: 'tier' + tier },
                        h('span', { className: `emt-tier-tag t${tier}` }, tier === 1 ? '当下' : tier === 2 ? '拧出来' : '更深'),
                        h('div', { className: 'emt-tier-body' },
                          ...层.slice(0, 6).map((x) => h('button', {
                            className: `emt-node t${tier}${点开 === x.id ? ' on' : ''}`,
                            key: 'N' + x.id,
                            title: x.say || '',
                            onClick: (e) => { e.stopPropagation(); 设点开(点开 === x.id ? '' : x.id) },
                          },
                            h('span', { className: 'emt-node-name' }, x.name),
                            h('span', { className: 'emt-node-n' }, Math.round((x.score || 0) * 100)),
                            h('span', { className: 'emt-node-bar' },
                              h('span', {
                                className: 'emt-node-fill',
                                style: { width: `${Math.round((x.score || 0) * 100)}%` },
                              })),
                          )),
                        ),
                      )
                    }),
                    点开 && (情感.library || []).find((x) => x.id === 点开)
                      ? (() => {
                        const n = (情感.library || []).find((x) => x.id === 点开)
                        return h('div', { className: 'emt-chain' },
                          h('div', { className: 'emt-chain-h' },
                            n.name,
                            (n.of || []).length ? h('span', { className: 'emt-chain-from' }, '= ' + (n.of || []).join(' + ')) : null),
                          n.say ? h('div', { className: 'emt-feelsay' }, n.say) : null,
                          h('div', { className: 'emt-src' },
                            `强度 ${Math.round((n.score || 0) * 100)} · 第 ${n.tier || 1} 层`
                            + ((n.of || []).length ? `，由 ${(n.of || []).join(' 和 ')} 一起长出来` : '，直接由当下的八维算')),
                        )
                      })()
                      : null,
                  )
                  : null,

                // 联立出来的：成形了当底色，没成形的只是苗头。
                情感.compound
                  ? h('div', { className: 'emt-comp', key: 'comp' },
                    h('div', { className: 'emt-title', style: { marginTop: '10px' } },
                      (情感.compound.mature ? '联立出来' : '有点苗头')),
                    h('div', { className: 'emt-feelname' },
                      (情感.compound.name || '') + '（' + (情感.compound.of || []).join(' + ') + '）'),
                    h('div', { className: 'emt-feelsay' }, 情感.compound.say || ''),
                    h('div', { className: 'emt-src' },
                      `${情感.compound.rounds || 0} 轮、${情感.compound.days || 0} 天`
                      + (情感.compound.mature ? '，已经成形。' : '，还没成形。')),
                  )
                  : null,
              ]
              : [h('div', { className: 'emt-title', key: 't0' }, '情感'),
                h('div', { className: 'emt-empty', key: 'f0' }, '还浅，再聊几轮才拧得出来。')],

            数据?.inner
              ? h('div', { className: 'emt-inner', key: 'inner' },
                h('div', { className: 'emt-title' }, '内里'),
                h('div', { className: 'emt-iwrap' },
                  ...[['暖', 数据.inner.warmth], ['孤', 数据.inner.loneliness], ['劲', 数据.inner.vigor], ['绷', 数据.inner.strain]]
                    .map(([名, v]) => h('span', { className: 'emt-ione', key: 名 },
                      h('span', { className: 'emt-imark' },
                        h('span', { className: 'emt-ifill', style: { width: `${Math.round((v || 0) * 100)}%` } })),
                      h('span', null, 名 + ' ' + Math.round((v || 0) * 100)),
                    )),
                ),
                (数据.inner.words || []).length
                  ? h('div', { className: 'emt-iwords' }, (数据.inner.words || []).join('；'))
                  : null,
              )
              : null,

            h('div', { className: 'emt-title', key: 't1' }, '此刻八维'),
            ...(now?.ranked || []).map((x) => h('div', { className: 'emt-row', key: 'd' + x.key },
              h('span', { className: 'emt-label' }, x.zh),
              h('span', { className: 'emt-track' },
                h('span', { className: 'emt-fill', style: { width: `${Math.round(x.value * 100)}%`, background: colorOf(x.key) } })),
              h('span', { className: 'emt-val' }, `${Math.round(x.value * 100)}`),
            )),

            h('div', { className: 'emt-ties', key: 'ties' },
              h('div', { className: 'emt-title' }, '缠着的事'),
              (数据?.affects || []).length
                ? (数据.affects || []).slice(0, 8).map((a) => h('div', { className: 'emt-tie', key: a.key },
                  h('span', { className: 'emt-tie-name' }, a.key),
                  h('span', { className: 'emt-tag' }, a.kind),
                  h('span', null, `爱 ${Math.round(a.love * 100)}%`),
                  h('span', null, `恨 ${Math.round(a.hate * 100)}%`),
                  h('span', { style: { opacity: 0.6 } }, `×${Math.round(a.samples * 10) / 10}`),
                ))
                : h('div', { className: 'emt-empty' }, '还没什么长期缠着的事。'),
            ),

            历史?.rows?.length
              ? h('div', { className: 'emt-ties', key: 'h' },
                h('div', { className: 'emt-title' }, `最近 ${历史.rows.length} 轮`),
                历史.rows.slice(-10).reverse().map((r, i) => h('div', { className: 'emt-tie', key: i },
                  h(Bits, { pattern: r.pattern }),
                  h('span', { style: { opacity: 0.7 } }, r.text || ''),
                )))
              : null,
          ),
        ) : null,
      )
    }

    class 兜底 extends React.Component {
      constructor(props) { super(props); this.state = { 出事了: false } }
      static getDerivedStateFromError() { return { 出事了: true } }
      componentDidCatch(e) {
        try { console.warn('[dsh-emotion] 状态栏渲染出错，已静默:', e) } catch {}
      }
      render() { return this.state.出事了 ? null : this.props.children }
    }

    return {
      name: 'emotion-client',
      inject: ['slots'],
      apply(ctx) {
        try {
          const css = document.createElement('style')
          css.setAttribute('data-plugin-css', 'dsh-emotion')
          css.textContent = CSS
          document.head.appendChild(css)
          ctx.effect(() => () => css.remove(), 'dsh-emotion: 样式')
        } catch {}

        try {
          ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register(
            { name: 'conversation.composer.dock', id: 'dsh-emotion', order: 40, label: '情绪' },
            () => h(兜底, null, h(Bar)),
          ))
        } catch {}
      },
    }
  },
})
