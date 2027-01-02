(() => {
  "use strict";

  const IS_LOCAL = ["127.0.0.1", "localhost", ""].includes(window.location.hostname);
  const REFRESH_MS = IS_LOCAL ? 5000 : 30000;

  const state = {
    snap: null,
    autoRefresh: true,
    timerId: null,
    activeView: "overview",
    fullPageMode: false,
    cmpMode: "equity",
    cmpShowSh: true,
    cmpDetailsOpen: true,
    marginBannerExpanded: false,
    activeBuyTab: "chinext",
    activeNewsFilter: "important",
    activeWireFilter: "official",
    newsSearch: "",
    activeFactorCat: "全部",
    factorSort: "mb_desc",
    activeMarginFilter: "all",
    highlightedPipeLayer: null,
  };

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtMoney(v, signed = false) {
    const n = Number(v || 0);
    const sign = signed ? (n > 0 ? "+" : n < 0 ? "-" : "") : (n < 0 ? "-" : "");
    return `${sign}¥${Math.abs(n).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function fmtWan(v) {
    const n = Number(v || 0);
    return `¥${(n / 10000).toFixed(2)}万`;
  }

  function fmtPct(v, signed = true, digits = 2) {
    if (v == null || Number.isNaN(Number(v))) return "--";
    const n = Number(v);
    const sign = signed && n > 0 ? "+" : "";
    return `${sign}${n.toFixed(digits)}%`;
  }

  // A-Share color convention: >0 Red (up), <0 Green (down)
  function dirClass(v) {
    const n = Number(v || 0);
    if (n > 0.0001) return "text-up";
    if (n < -0.0001) return "text-down";
    return "text-muted";
  }

  function dirBadge(v) {
    const n = Number(v || 0);
    if (n > 0.0001) return "badge-up";
    if (n < -0.0001) return "badge-down";
    return "badge-muted";
  }

  function renderIndicesAndHealth(snap) {
    const idxHtml = (snap.indices || []).map((ix) => {
      const cls = dirClass(ix.chg_pct);
      return `<span class="idx-item">
        <span class="idx-name">${esc(ix.label)}</span>
        <span class="idx-px mono">${ix.price ? ix.price.toFixed(2) : "--"}</span>
        <span class="mono ${cls}" style="font-weight:700;">${fmtPct(ix.chg_pct)}</span>
      </span>`;
    }).join("");
    $("indicesStrip").innerHTML = idxHtml;

    const ag = snap.system?.agents || {};
    const at = ag["local.ashare.autotrader"] || {};
    const vm = ag["local.ashare.orientvm"] || {};
    const ax = snap.system?.ax || {};
    const errB = snap.system?.stderr_bytes ?? 0;

    $("healthStrip").innerHTML = `
      <span class="badge ${at.running ? "badge-down" : "badge-up"}">引擎 ${at.running ? "在线 PID " + at.pid : "离线"}</span>
      <span class="badge ${vm.running ? "badge-down" : "badge-up"}">虚拟机 ${vm.running ? "运行中" : "停止"}</span>
      <span class="badge ${ax.warmup_ok ? "badge-ok" : "badge-warn"}">AX v${esc(ax.version || "5.5")} ${ax.persistent ? "常驻" : ""}</span>
      <span class="badge ${errB === 0 ? "badge-down" : "badge-up"}">错误日志 ${errB} B</span>
    `;
  }

  function renderHeroAndKPI(snap) {
    const ph = snap.phase || {};
    const pb = $("phaseBadge");
    pb.textContent = ph.label || "监控中";
    pb.className = `badge ${ph.live_trading ? "badge-up" : "badge-ok"}`;

    $("strategyBadge").textContent = snap.narration?.strategy_badge || "OrientQuant v8.4";
    if ($("lastUpdateText")) $("lastUpdateText").textContent = `同步于 ${snap.generated_at}`;
    $("nowDoingText").textContent = snap.narration?.now_doing || "";
    $("nextActionText").textContent = snap.narration?.next_action || "";
    $("nextTdPill").textContent = `下个交易日: ${snap.next_trading_date || "--"}`;

    const a = snap.account || {};
    const r = snap.risk || {};
    const reg = r.market_regime || {};
    const mg = r.macro_guard || {};
    const shIdx = (snap.indices || []).find((x) => x.symbol === "sh000001");
    const excessToday = shIdx ? (a.today_pnl_pct - shIdx.chg_pct) : null;
    const resPctTxt = a.cash_reserve_pct != null ? `${Number(a.cash_reserve_pct).toFixed(1).replace(/\.0$/, "")}% 安全垫` : "现金安全垫";

    $("kpiGrid").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label"><span>可交易总净值</span><span class="badge badge-muted">023 独控</span></div>
        <div class="kpi-value mono">${fmtMoney(a.tradable_equity)}</div>
        <div class="kpi-sub"><span>持仓 ${fmtWan(a.holdings_mv)} (${a.position_pct}%)</span></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>今日盈亏</span><span class="badge ${dirBadge(a.today_pnl_yuan)}">${fmtPct(a.today_pnl_pct)}</span></div>
        <div class="kpi-value mono ${dirClass(a.today_pnl_yuan)}">${fmtMoney(a.today_pnl_yuan, true)}</div>
        <div class="kpi-sub">${excessToday != null ? `跑赢上证 <b class="mono ${dirClass(excessToday)}">${fmtPct(excessToday)}</b>` : "相对昨收基线"}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>两周累计实盘盈亏</span><span class="badge ${dirBadge(a.cum_pnl_yuan)}">${fmtPct(a.cum_pnl_pct)}</span></div>
        <div class="kpi-value mono ${dirClass(a.cum_pnl_yuan)}">${fmtMoney(a.cum_pnl_yuan, true)}</div>
        <div class="kpi-sub">基线 ${fmtMoney(a.initial_equity)} (12-14起)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>可用现金 / 安全垫</span><span class="badge badge-ok">${esc(resPctTxt)}</span></div>
        <div class="kpi-value mono">${fmtMoney(a.available_cash)}</div>
        <div class="kpi-sub">可花 <b class="mono">${fmtWan(a.spendable_cash)}</b> · 保留垫 <b class="mono">${fmtMoney(a.cash_reserve_yuan)}</b></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>实盘持仓槽位</span><span class="badge ${a.slots_used < a.slots_max ? "badge-up" : "badge-accent"}">${a.slots_used < a.slots_max ? `空余 ${a.slots_max - a.slots_used} 席` : "满额运行"}</span></div>
        <div class="kpi-value mono">${a.slots_used} <span style="font-size:14px;color:var(--muted);font-weight:600;">/ ${a.slots_max} 仓</span></div>
        <div class="kpi-sub">${esc(snap.narration?.slot_summary || "")}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>大盘择时 &amp; 隔夜宏观</span><span class="badge ${reg.risk_off ? "badge-warn" : "badge-ok"}">${reg.risk_off ? "RISK_OFF 避险" : "正常进攻"}</span></div>
        <div class="kpi-value mono" style="font-size:18px;">宽度 ${reg.breadth_pct ?? "--"}%</div>
        <div class="kpi-sub">${reg.risk_off && reg.sh_live_gap_ma60_pct != null ? `实时距MA60 <b class="mono">${reg.sh_live_gap_ma60_pct > 0 ? "+" : ""}${Number(reg.sh_live_gap_ma60_pct).toFixed(2)}%</b> · 解锁需≥42%/52%` : `宏观门禁 <b class="${mg.level === "GREEN" ? "text-down" : "text-warn"}">${esc(mg.level || "GREEN")}</b> · 选股日 ${esc(reg.picks_as_of || "--")}`}</div>
      </div>
    `;
  }

  function renderTwoWeekComparison(snap) {
    const cmp = snap?.two_week_comparison;
    if (!cmp || !$("cmpHeroCards")) return;

    const q = cmp.quant || {};
    const u = cmp.untouched || {};
    const sp = cmp.spread || {};
    const sh = cmp.benchmark_sh || {};
    const series = Array.isArray(cmp.series) ? cmp.series : [];

    if ($("cmpPeriodBadge")) {
      $("cmpPeriodBadge").textContent = `运行第 ${cmp.weeks_elapsed || 2} 周 · ${cmp.trading_days || 0} 个交易日 (${cmp.latest_date || "--"})`;
    }
    if ($("cmpAuditBadge")) {
      const gaps = cmp.incomplete_marks?.length || cmp.unconfirmed_sessions?.length;
      $("cmpAuditBadge").textContent = gaps ? "缺价或待核 · 截至最近完整时点"
        : cmp.is_live_intraday ? "盘中实时估算" : "券商收盘净值 · 交易归因另核";
      $("cmpAuditBadge").className = "badge " + (gaps || cmp.is_live_intraday ? "badge-warn" : "badge-accent");
    }
    if ($("cmpSummaryCallout")) {
      $("cmpSummaryCallout").textContent = cmp.executive_summary_cn || "";
    }

    const alphaPos = Number(sp.yuan || 0) >= 0;
    $("cmpHeroCards").innerHTML = `
      <div class="cmp-card card-quant">
        <div class="cmp-card-head">
          <span class="cmp-card-label"><i class="cmp-dot quant"></i>使用六层量化系统（实际结果）</span>
          <span class="badge badge-accent">${q.slots_count ?? "待核"} 仓 · 当前持仓</span>
        </div>
        <div class="cmp-card-figure">
          <span class="cmp-big-num mono">${fmtMoney(q.current_equity)}</span>
          <span class="cmp-delta-pill badge ${dirBadge(q.pnl_yuan)} mono">${fmtPct(q.pnl_pct)}</span>
        </div>
        <div class="cmp-meta-row">
          <span>较起初 <b class="mono ${dirClass(q.pnl_yuan)}">${fmtMoney(q.pnl_yuan, true)}</b></span>
          <span>峰值 <b class="mono">${fmtWan(q.peak_equity)}</b> (${fmtPct(q.peak_pct)})</span>
          <span>当前单票最大 <b class="mono">${q.max_single_weight_pct ?? "--"}%</b></span>
        </div>
      </div>

      <div class="cmp-card card-orig">
        <div class="cmp-card-head">
          <span class="cmp-card-label"><i class="cmp-dot orig"></i>不用量化系统（保持原持仓不变）</span>
          <span class="badge badge-muted">${u.slots_count || 4} 只旧仓 · 零换仓</span>
        </div>
        <div class="cmp-card-figure">
          <span class="cmp-big-num mono">${fmtMoney(u.current_equity)}</span>
          <span class="cmp-delta-pill badge ${dirBadge(u.pnl_yuan)} mono">${fmtPct(u.pnl_pct)}</span>
        </div>
        <div class="cmp-meta-row">
          <span>较起初 <b class="mono ${dirClass(u.pnl_yuan)}">${fmtMoney(u.pnl_yuan, true)}</b></span>
          <span>峰值 <b class="mono">${fmtWan(u.peak_equity)}</b> (${fmtPct(u.peak_pct)})</span>
          <span>单票集中 <b class="mono text-warn">${u.max_single_weight_pct ?? 74.6}%</b></span>
        </div>
      </div>

      <div class="cmp-card ${alphaPos ? "card-alpha-pos" : "card-alpha-neg"}">
        <div class="cmp-card-head">
          <span class="cmp-card-label"><i class="cmp-dot alpha" style="background:${alphaPos ? "var(--up)" : "var(--down)"};"></i>量化系统净超额收益（Alpha 价值）</span>
          <span class="badge ${alphaPos ? "badge-up" : "badge-down"}">${alphaPos ? "跑赢原持仓" : "暂落后原持仓"}</span>
        </div>
        <div class="cmp-card-figure">
          <span class="cmp-big-num mono ${dirClass(sp.yuan)}">${fmtMoney(sp.yuan, true)}</span>
          <span class="cmp-delta-pill badge ${dirBadge(sp.yuan)} mono">${fmtPct(sp.pct)}</span>
        </div>
        <div class="cmp-meta-row">
          <span>跑赢上证 <b class="mono ${dirClass(sp.vs_sh_pct)}">${fmtPct(sp.vs_sh_pct)}</b></span>
          <span>逐日跑赢 <b class="mono">${sp.win_days || 0}/${sp.total_days || 0} 日</b>${sp.cum_lead_days != null ? ` (净值领先 ${sp.cum_lead_days}/${sp.total_days})` : ""}</span>
          <span>峰值超额 <b class="mono ${dirClass(sp.peak_spread_yuan)}">${fmtMoney(sp.peak_spread_yuan, true)}</b></span>
        </div>
      </div>
    `;

    // Sync mode tabs & SH legend visibility
    const shLeg = $("cmpShLegendItem");
    if (shLeg) shLeg.style.display = (state.cmpMode !== "spread" && state.cmpShowSh) ? "inline-flex" : "none";
    const shTogWrap = $("cmpShowShToggle")?.closest("label");
    if (shTogWrap) shTogWrap.style.opacity = state.cmpMode === "spread" ? "0.45" : "1";

    renderTwoWeekSvgChart(cmp, series);

    // Daily Comparison Table
    const tbody = $("cmpDailyTbody");
    if (tbody) {
      tbody.innerHTML = series.map((pt, idx) => {
        const isBase = idx === 0;
        const isLast = idx === series.length - 1;
        const wkCls = String(pt.week_tag || "").startsWith("W2") || String(pt.week_tag || "").startsWith("W3") ? "wk-pill w2" : "wk-pill";
        const rowCls = isLast ? "row-live" : "";
        return `<tr class="${rowCls}">
          <td style="white-space:nowrap;">
            <span class="${wkCls}">${esc(pt.week_tag)}</span>
            <b class="mono">${esc(pt.short_date)}</b>
            <span class="text-muted" style="font-size:11px;margin-left:3px;">${esc(pt.weekday_cn)}</span>
          </td>
          <td class="num-col">
            <div class="mono" style="font-weight:600;">${fmtMoney(pt.untouched_equity)}</div>
            <div class="mono ${dirClass(pt.untouched_ret_pct)}" style="font-size:11px;">${isBase ? "基准 0.00%" : fmtPct(pt.untouched_ret_pct)}</div>
          </td>
          <td class="num-col">
            <div class="mono" style="font-weight:700;">${fmtMoney(pt.quant_equity)}</div>
            <div class="mono ${dirClass(pt.quant_ret_pct)}" style="font-size:11px;">${isBase ? "基准 0.00%" : fmtPct(pt.quant_ret_pct)}</div>
          </td>
          <td class="num-col">
            <div class="mono ${dirClass(pt.spread_yuan)}" style="font-weight:700;">${isBase ? "¥0.00" : fmtMoney(pt.spread_yuan, true)}</div>
            <div class="mono ${dirClass(pt.spread_pct)}" style="font-size:11px;">${isBase ? "0.00%" : fmtPct(pt.spread_pct)}</div>
          </td>
          <td class="num-col mono ${dirClass(pt.sh_ret_pct)}" style="font-weight:600;">${isBase ? "0.00%" : fmtPct(pt.sh_ret_pct)}</td>
        </tr>`;
      }).join("");
    }

    // Legacy 4 Holdings Breakdown Table
    const legTbody = $("cmpLegacyTbody");
    if (legTbody) {
      const rows = cmp.legacy_holdings_breakdown || [];
      const rowsHtml = rows.map((r) => `
        <tr>
          <td>
            <div style="font-weight:700;color:var(--ink);">${esc(r.name)} <span class="badge badge-muted" style="font-size:10px;padding:1px 5px;">${esc(r.board_cn)}</span></div>
            <div class="mono text-muted" style="font-size:11px;">${esc(r.code)}</div>
          </td>
          <td class="num-col">
            <div class="mono" style="font-weight:600;">${Number(r.shares).toLocaleString()}股</div>
            <div class="mono text-muted" style="font-size:11px;">占 ${r.init_weight_pct}%</div>
          </td>
          <td class="num-col mono">¥${Number(r.init_price).toFixed(2)} → <b>¥${Number(r.current_price).toFixed(2)}</b></td>
          <td class="num-col mono ${dirClass(r.pnl_pct)}" style="font-weight:700;">${fmtPct(r.pnl_pct)}</td>
          <td class="num-col">
            <div class="mono ${dirClass(r.pnl_yuan)}" style="font-weight:700;">${fmtMoney(r.pnl_yuan, true)}</div>
            <div class="mono text-muted" style="font-size:11px;">现值 ${fmtWan(r.current_mv)}</div>
          </td>
        </tr>
      `).join("");
      const cashHtml = `
        <tr>
          <td><span style="font-weight:600;color:var(--ink-2);">原账户留存可用现金</span></td>
          <td class="num-col mono text-muted">占 ${(Number(cmp.initial_cash || 0) / Math.max(1, cmp.initial_equity) * 100).toFixed(2)}%</td>
          <td class="num-col mono text-muted">不变</td>
          <td class="num-col mono text-muted">0.00%</td>
          <td class="num-col mono" style="font-weight:600;">${fmtMoney(cmp.initial_cash)}</td>
        </tr>
        <tr class="row-live">
          <td><b>保持原持仓合计</b></td>
          <td class="num-col mono"><b>4 股 + 现金</b></td>
          <td class="num-col mono text-muted">基线 ${fmtMoney(cmp.initial_equity)}</td>
          <td class="num-col mono ${dirClass(u.pnl_pct)}" style="font-weight:800;">${fmtPct(u.pnl_pct)}</td>
          <td class="num-col">
            <div class="mono" style="font-weight:800;">${fmtMoney(u.current_equity)}</div>
            <div class="mono ${dirClass(u.pnl_yuan)}" style="font-size:11px;font-weight:700;">${fmtMoney(u.pnl_yuan, true)}</div>
          </td>
        </tr>
      `;
      legTbody.innerHTML = rowsHtml + cashHtml;
    }

    if ($("cmpMethodNote")) {
      $("cmpMethodNote").textContent = cmp.methodology_note || "";
    }
  }

  function renderTwoWeekSvgChart(cmp, series) {
    const svgBox = $("cmpChartSvg");
    const tipBox = $("cmpChartTooltip");
    if (!svgBox || series.length < 2) return;

    const W = 1160, H = 278, padL = 74, padR = 96, padT = 28, padB = 36;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const n = series.length;
    const mode = state.cmpMode || "equity";
    const showSh = Boolean(state.cmpShowSh);
    const xOf = (i) => padL + (i / Math.max(1, n - 1)) * innerW;

    let svgBody = "";
    if (mode === "spread") {
      // Diverging Alpha Bar Chart (Quant - Untouched ¥)
      const vals = series.map((p) => Number(p.spread_yuan || 0));
      const maxAbs = Math.max(1500, ...vals.map((v) => Math.abs(v))) * 1.18;
      const yOf = (v) => padT + ((maxAbs - v) / (2 * maxAbs)) * innerH;
      const yZero = yOf(0);
      const ticks = [maxAbs * 0.85, maxAbs * 0.425, 0, -maxAbs * 0.425, -maxAbs * 0.85];
      const grid = ticks.map((tv) => {
        const y = yOf(tv);
        const isZ = Math.abs(tv) < 1;
        const lblT = isZ ? "¥0" : `${tv > 0 ? "+" : "-"}¥${Math.round(Math.abs(tv)).toLocaleString()}`;
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${isZ ? "var(--border-strong)" : "var(--border)"}" stroke-width="${isZ ? 1.5 : 1}" stroke-dasharray="${isZ ? "" : "3,4"}"/>
                <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11.5" fill="var(--muted)" font-family="SF Mono,monospace">${lblT}</text>`;
      }).join("");

      const barW = Math.min(54, Math.max(20, (innerW / Math.max(1, n)) * 0.52));
      const bars = series.map((pt, i) => {
        const v = Number(pt.spread_yuan || 0);
        const cx = xOf(i);
        const yV = yOf(v);
        const top = Math.min(yV, yZero);
        const bh = Math.max(2, Math.abs(yV - yZero));
        const col = v >= 0 ? "#dc2626" : "#059669";
        const lblY = v >= 0 ? top - 8 : top + bh + 14;
        const valText = i === 0 ? "" : `<text x="${cx.toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${col}" font-family="SF Mono,monospace">${v >= 0 ? "+" : "-"}¥${Math.round(Math.abs(v)).toLocaleString()}</text>`;
        return `<g>
          ${i === 0 ? "" : `<rect x="${(cx - barW / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="5" fill="${col}" fill-opacity="0.88"/>`}
          ${valText}
          <text x="${cx.toFixed(1)}" y="${H - 11}" text-anchor="middle" font-size="11.5" fill="${i === n - 1 ? "var(--ink)" : "var(--muted)"}" font-weight="${i === n - 1 ? "700" : "500"}">${esc(pt.short_date)}</text>
        </g>`;
      }).join("");

      svgBody = `${grid}${bars}`;
    } else {
      // Dual-curve Trajectory Chart (Equity ¥ or Return %)
      const getQ = (p) => (mode === "pct" ? Number(p.quant_ret_pct || 0) : Number(p.quant_equity || 0));
      const getU = (p) => (mode === "pct" ? Number(p.untouched_ret_pct || 0) : Number(p.untouched_equity || 0));
      const getS = (p) => (mode === "pct" ? Number(p.sh_ret_pct || 0) : Number(p.sh_equity || 0));

      const allVals = [];
      series.forEach((p) => {
        allVals.push(getQ(p), getU(p));
        if (showSh) allVals.push(getS(p));
      });
      const rawMin = Math.min(...allVals);
      const rawMax = Math.max(...allVals);
      const padSpan = Math.max(mode === "pct" ? 0.6 : 2200, (rawMax - rawMin) * 0.16);
      const minV = rawMin - padSpan;
      const maxV = rawMax + padSpan;
      const span = Math.max(1e-6, maxV - minV);
      const yOf = (v) => padT + (1 - (v - minV) / span) * innerH;

      const qPts = series.map((p, i) => [xOf(i), yOf(getQ(p))]);
      const uPts = series.map((p, i) => [xOf(i), yOf(getU(p))]);
      const sPts = series.map((p, i) => [xOf(i), yOf(getS(p))]);

      const toPath = (pts) => pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      const qLine = toPath(qPts);
      const uLine = toPath(uPts);
      const sLine = toPath(sPts);

      // Soft ribbon polygons between Quant & Untouched segment by segment
      let ribbons = "";
      for (let i = 0; i < n - 1; i++) {
        const diffAvg = ((getQ(series[i]) - getU(series[i])) + (getQ(series[i + 1]) - getU(series[i + 1]))) / 2;
        const fill = diffAvg >= 0 ? "rgba(37, 99, 235, 0.10)" : "rgba(217, 119, 6, 0.10)";
        ribbons += `<polygon points="${qPts[i][0].toFixed(1)},${qPts[i][1].toFixed(1)} ${qPts[i + 1][0].toFixed(1)},${qPts[i + 1][1].toFixed(1)} ${uPts[i + 1][0].toFixed(1)},${uPts[i + 1][1].toFixed(1)} ${uPts[i][0].toFixed(1)},${uPts[i][1].toFixed(1)}" fill="${fill}"/>`;
      }

      // Horizontal Gridlines
      const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padT + t * innerH;
        const val = maxV - t * span;
        const lbl = mode === "pct" ? `${val >= 0 ? "+" : ""}${val.toFixed(2)}%` : `${(val / 10000).toFixed(2)}万`;
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3,4"/>
                <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--muted)" font-family="SF Mono,monospace">${lbl}</text>`;
      }).join("");

      // Baseline reference line (508,074.73 or 0.00%)
      const baseRefV = mode === "pct" ? 0 : Number(cmp.initial_equity || 508074.73);
      const yBase = yOf(baseRefV);
      const baseLine = (yBase >= padT && yBase <= H - padB)
        ? `<line x1="${padL}" y1="${yBase.toFixed(1)}" x2="${W - padR}" y2="${yBase.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1.25" stroke-dasharray="5,4"/>`
        : "";

      // Peak spread callout
      let peakBadge = "";
      const peakIdx = series.reduce((best, p, i) => (p.spread_yuan > series[best].spread_yuan ? i : best), 0);
      if (peakIdx > 0 && series[peakIdx].spread_yuan > 500) {
        const [px, py] = qPts[peakIdx];
        const tag = `峰值领先 +¥${Math.round(series[peakIdx].spread_yuan).toLocaleString()}`;
        const bx = Math.min(W - padR - 64, Math.max(padL + 64, px));
        const by = Math.max(padT + 14, py - 14);
        peakBadge = `
          <rect x="${(bx - 58).toFixed(1)}" y="${(by - 12).toFixed(1)}" width="116" height="20" rx="10" fill="var(--up-bg)" stroke="var(--up-border)"/>
          <text x="${bx.toFixed(1)}" y="${(by + 2).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--up)" font-family="SF Mono,monospace">${tag}</text>`;
      }

      // Data points & x-axis labels
      const xLabels = series.map((p, i) => {
        const cx = xOf(i);
        return `<text x="${cx.toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="${i === n - 1 ? "var(--ink)" : "var(--muted)"}" font-weight="${i === n - 1 ? "700" : "500"}">${esc(p.short_date)}</text>`;
      }).join("");

      const qDots = qPts.map(([x, y], i) =>
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === n - 1 ? 5 : 3.6}" fill="#2563eb" stroke="var(--surface)" stroke-width="2"/>`
      ).join("");
      const uDots = uPts.map(([x, y], i) =>
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === n - 1 ? 4.5 : 3.2}" fill="#d97706" stroke="var(--surface)" stroke-width="1.8"/>`
      ).join("");

      // End-of-line direct labels (prevent vertical collision)
      const last = series[n - 1];
      let yLabQ = qPts[n - 1][1];
      let yLabU = uPts[n - 1][1];
      if (Math.abs(yLabQ - yLabU) < 16) {
        if (yLabQ <= yLabU) { yLabQ -= 8; yLabU += 9; }
        else { yLabQ += 9; yLabU -= 8; }
      }
      const lblQ = mode === "pct" ? fmtPct(last.quant_ret_pct) : `${(last.quant_equity / 10000).toFixed(2)}万`;
      const lblU = mode === "pct" ? fmtPct(last.untouched_ret_pct) : `${(last.untouched_equity / 10000).toFixed(2)}万`;
      const endLabels = `
        <text x="${(W - padR + 8).toFixed(1)}" y="${(yLabQ + 4).toFixed(1)}" font-size="11.5" font-weight="800" fill="#2563eb" font-family="SF Mono,monospace">量化 ${lblQ}</text>
        <text x="${(W - padR + 8).toFixed(1)}" y="${(yLabU + 4).toFixed(1)}" font-size="11" font-weight="700" fill="#d97706" font-family="SF Mono,monospace">原仓 ${lblU}</text>
      `;

      const shPath = showSh
        ? `<path d="${sLine}" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="3,4" stroke-linejoin="round"/>`
        : "";

      svgBody = `
        ${grid}
        ${baseLine}
        ${ribbons}
        ${shPath}
        <path d="${uLine}" fill="none" stroke="#d97706" stroke-width="2.4" stroke-dasharray="6,4" stroke-linejoin="round"/>
        <path d="${qLine}" fill="none" stroke="#2563eb" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
        ${uDots}
        ${qDots}
        ${peakBadge}
        ${endLabels}
        ${xLabels}
      `;
    }

    // Interactive invisible hit bands & hover crosshair line
    const stepW = innerW / Math.max(1, n - 1);
    const hits = series.map((_, i) => {
      const cx = xOf(i);
      const x0 = i === 0 ? padL - 16 : cx - stepW / 2;
      const rw = i === 0 || i === n - 1 ? stepW / 2 + 16 : stepW;
      return `<rect class="cmp-hit" data-idx="${i}" x="${x0.toFixed(1)}" y="${padT}" width="${rw.toFixed(1)}" height="${innerH}" fill="transparent" style="cursor:crosshair;"/>`;
    }).join("");

    svgBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${svgBody}
      <line id="cmpCrosshair" x1="0" y1="${padT}" x2="0" y2="${H - padB}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="3,3" style="display:none;pointer-events:none;"/>
      ${hits}
    </svg>`;

    const cross = svgBox.querySelector("#cmpCrosshair");
    const showTip = (idx) => {
      const pt = series[idx];
      if (!pt || !tipBox) return;
      const cx = xOf(idx);
      if (cross) {
        cross.setAttribute("x1", cx.toFixed(1));
        cross.setAttribute("x2", cx.toFixed(1));
        cross.style.display = "block";
      }
      const spCol = pt.spread_yuan >= 0 ? "#fca5a5" : "#6ee7b7";
      tipBox.innerHTML = `
        <div class="cmp-tt-head">
          <span>${esc(pt.date)} (${esc(pt.week_tag)} ${esc(pt.weekday_cn)})</span>
          <span class="mono" style="color:${spCol};">超额 ${fmtMoney(pt.spread_yuan, true)}</span>
        </div>
        <div class="cmp-tt-row">
          <span style="color:#93c5fd;">● 六层量化系统</span>
          <span class="mono"><b>${fmtMoney(pt.quant_equity)}</b> (${fmtPct(pt.quant_ret_pct)})</span>
        </div>
        <div class="cmp-tt-row">
          <span style="color:#fcd34d;">● 保持原持仓不变</span>
          <span class="mono"><b>${fmtMoney(pt.untouched_equity)}</b> (${fmtPct(pt.untouched_ret_pct)})</span>
        </div>
        <div class="cmp-tt-row">
          <span style="color:#cbd5e1;">● 上证指数同期</span>
          <span class="mono">${fmtMoney(pt.sh_equity)} (${fmtPct(pt.sh_ret_pct)})</span>
        </div>
      `;
      tipBox.style.display = "block";
      const pctX = (cx / W) * 100;
      if (pctX > 56) {
        tipBox.style.left = "14px";
        tipBox.style.right = "auto";
      } else {
        tipBox.style.left = "auto";
        tipBox.style.right = "14px";
      }
    };

    svgBox.querySelectorAll(".cmp-hit").forEach((el) => {
      const idx = Number(el.getAttribute("data-idx"));
      el.addEventListener("mouseenter", () => showTip(idx));
      el.addEventListener("click", () => showTip(idx));
    });
    svgBox.addEventListener("mouseleave", () => {
      if (cross) cross.style.display = "none";
      if (tipBox) tipBox.style.display = "none";
    });
  }

  function renderBoardsOverview(snap) {
    const html = (snap.boards_overview || []).map((b) => {
      const hasOpen = b.live && b.slots_max > 0 && b.slots_used < b.slots_max && b.key !== "etf";
      const cls = hasOpen ? "board-card open-slot" : (b.live ? "board-card live" : "board-card");
      const statusBadge = b.live
        ? (hasOpen ? `<span class="badge badge-up">待买入 ${b.slots_max - b.slots_used} 席</span>` : `<span class="badge badge-accent">自动买卖已开</span>`)
        : `<span class="badge badge-muted">只读影子观察</span>`;
      const dayTxt = b.day_pct != null ? `<span class="mono ${dirClass(b.day_pct)}" style="font-weight:700;">${fmtPct(b.day_pct)}</span>` : "";
      const slotTxt = b.key === "hk_sh"
        ? `0 / 0 <span style="font-size:11.5px;color:var(--muted);font-weight:500;">(未开实盘)</span>`
        : b.key === "etf"
          ? `${b.slots_used} / ${b.slots_max} <span style="font-size:11.5px;color:var(--muted);font-weight:500;">(熊市待命)</span>`
          : `${b.slots_used} / ${b.slots_max} <span style="font-size:11.5px;color:var(--muted);font-weight:500;">席位</span>`;

      return `<div class="${cls}">
        <div class="board-top">
          <span class="board-name">${esc(b.name)}</span>
          ${statusBadge}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;">
          <div class="board-slots mono">${slotTxt}</div>
          ${dayTxt}
        </div>
        <div class="board-role">${esc(b.role)}</div>
        <div class="board-rule">${esc(b.rule)}</div>
        <div class="mono" style="font-size:11px;color:var(--accent);margin-top:2px;">${esc(b.metric || "")}</div>
      </div>`;
    }).join("");
    $("boardsGrid").innerHTML = html;
  }

  function renderEquityCurveAndRisk(snap) {
    const a = snap.account || {};
    const r = snap.risk || {};
    const curve = a.equity_curve || [];
    $("cumBadge").textContent = `累计 ${fmtPct(a.cum_pnl_pct)} (${fmtMoney(a.cum_pnl_yuan, true)})`;
    $("cumBadge").className = `badge ${dirBadge(a.cum_pnl_yuan)}`;

    // SVG Equity Chart
    if (curve.length >= 2) {
      const W = 620, H = 175, padL = 62, padR = 24, padT = 18, padB = 30;
      const vals = curve.map((c) => c.equity);
      const minV = Math.min(...vals) * 0.9985;
      const maxV = Math.max(...vals) * 1.0015;
      const span = Math.max(1, maxV - minV);
      const xOf = (i) => padL + (i / (curve.length - 1)) * (W - padL - padR);
      const yOf = (v) => padT + (1 - (v - minV) / span) * (H - padT - padB);

      const pts = curve.map((c, i) => [xOf(i), yOf(c.equity)]);
      const lineD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      const areaD = `${lineD} L${pts[pts.length - 1][0].toFixed(1)},${(H - padB).toFixed(1)} L${pts[0][0].toFixed(1)},${(H - padB).toFixed(1)} Z`;
      const isUp = a.cum_pnl_yuan >= 0;
      const strokeCol = isUp ? "#dc2626" : "#059669";

      const gridLines = [0, 0.5, 1].map((t) => {
        const y = padT + t * (H - padT - padB);
        const val = maxV - t * span;
        return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3,3"/>
                <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="var(--muted)" font-family="SF Mono,monospace">${(val / 10000).toFixed(2)}万</text>`;
      }).join("");

      const nodes = curve.map((c, i) => {
        const [x, y] = pts[i];
        const lbl = c.date.replace("2026-", "");
        return `<g>
          <circle cx="${x}" cy="${y}" r="4.5" fill="${strokeCol}" stroke="var(--surface)" stroke-width="2">
            <title>${esc(c.date)}: ${fmtMoney(c.equity)} (${fmtPct(c.ret_pct)})</title>
          </circle>
          <text x="${x}" y="${y - 9}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${strokeCol}" font-family="SF Mono,monospace">${fmtPct(c.ret_pct, true, 2)}</text>
          <text x="${x}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="var(--muted)">${esc(lbl)}</text>
        </g>`;
      }).join("");

      $("equityChart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${strokeCol}" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="${strokeCol}" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${gridLines}
        <path d="${areaD}" fill="url(#eqGrad)"/>
        <path d="${lineD}" fill="none" stroke="${strokeCol}" stroke-width="2.6" stroke-linejoin="round"/>
        ${nodes}
      </svg>`;
    }

    // Stacked Allocation Bar
    const hList = snap.holdings || [];
    const mvMain = hList.filter((h) => h.board === "main").reduce((s, h) => s + h.mv, 0);
    const mvStar = hList.filter((h) => h.board === "star").reduce((s, h) => s + h.mv, 0);
    const mvCn = hList.filter((h) => h.board === "chinext").reduce((s, h) => s + h.mv, 0);
    const tot = Math.max(1, a.tradable_equity || 1);
    const pMain = (mvMain / tot) * 100;
    const pStar = (mvStar / tot) * 100;
    const pCn = (mvCn / tot) * 100;
    const pSpend = (a.spendable_cash / tot) * 100;
    const pRes = (a.cash_reserve_yuan / tot) * 100;

    $("allocSummaryText").textContent = `股票 ${a.position_pct}% · 现金 ${(100 - a.position_pct).toFixed(1)}%`;
    $("allocBar").innerHTML = `
      <div class="stack-seg" style="width:${pMain.toFixed(1)}%;background:#2563eb;" title="主板 ${pMain.toFixed(1)}%"></div>
      <div class="stack-seg" style="width:${pStar.toFixed(1)}%;background:#7c3aed;" title="科创板 ${pStar.toFixed(1)}%"></div>
      <div class="stack-seg" style="width:${pCn.toFixed(1)}%;background:#ec4899;" title="创业板 ${pCn.toFixed(1)}%"></div>
      <div class="stack-seg" style="width:${pSpend.toFixed(1)}%;background:#10b981;" title="可买子弹 ${pSpend.toFixed(1)}%"></div>
      <div class="stack-seg" style="width:${pRes.toFixed(1)}%;background:#94a3b8;" title="现金安全垫 ${pRes.toFixed(1)}%"></div>
    `;
    $("allocLegend").innerHTML = `
      <span><i class="legend-dot" style="background:#2563eb;"></i>主板 ${pMain.toFixed(1)}% (${fmtWan(mvMain)})</span>
      <span><i class="legend-dot" style="background:#7c3aed;"></i>科创板 ${pStar.toFixed(1)}% (${fmtWan(mvStar)})</span>
      <span><i class="legend-dot" style="background:#ec4899;"></i>创业板 ${pCn.toFixed(1)}% (${fmtWan(mvCn)})</span>
      <span><i class="legend-dot" style="background:#10b981;"></i>可花子弹 ${pSpend.toFixed(1)}% (${fmtWan(a.spendable_cash)})</span>
      <span><i class="legend-dot" style="background:#94a3b8;"></i>现金垫 ${pRes.toFixed(1)}% (${fmtWan(a.cash_reserve_yuan)})</span>
    `;

    // Memorial lock box
    const mem = (a.memorial_locked || []).map((m) => `<span class="badge badge-muted">🔒 ${esc(m.code)} ${esc(m.name)}</span>`).join(" ");
    $("memorialBox").innerHTML = `
      <div><b>永久纪念仓四层硬锁：</b>${mem}</div>
      <span class="text-muted">编译级 + Broker + 同步 + 计划四层隔离，绝不买卖、不占槽位</span>
    `;

    // Risk Meters
    const lossToday = Number(r.today_loss_yuan || 0);
    const halt1 = Number(r.daily_entry_halt_yuan || 10000);
    const halt2 = Number(r.daily_circuit_yuan || 25000);
    const dd = Number(r.dd_from_peak_pct || 0);
    const ddHalf = Number(r.b20_dd_half_pct || 8);
    const ddOff = Number(r.b20_dd_disable_pct || 12);

    const anyWarn = r.entry_halt_triggered || r.circuit_halted || r.frozen_unknown_order || dd >= ddHalf;
    $("riskStatusBadge").textContent = anyWarn ? "风控告警中" : "全部在安全区";
    $("riskStatusBadge").className = `badge ${anyWarn ? "badge-up" : "badge-down"}`;

    $("riskMeters").innerHTML = `
      <div class="meter-item">
        <div class="meter-head">
          <span><b>① 日内亏损禁买软刹</b>（亏至 -¥${halt1.toLocaleString()} 停新买、保留全部卖出）</span>
          <span class="mono ${lossToday > 0 ? "text-down" : "text-muted"}">已亏 ¥${lossToday.toLocaleString()} / ¥${halt1.toLocaleString()}</span>
        </div>
        <div class="meter-track"><div class="meter-fill" style="width:${Math.min(100, (lossToday / halt1) * 100).toFixed(1)}%;background:${lossToday >= halt1 ? "#dc2626" : "#10b981"};"></div></div>
      </div>
      <div class="meter-item">
        <div class="meter-head">
          <span><b>② 日内极端熔断红线</b>（亏至 -¥${halt2.toLocaleString()} 全系统保护）</span>
          <span class="mono">已亏 ¥${lossToday.toLocaleString()} / ¥${halt2.toLocaleString()}</span>
        </div>
        <div class="meter-track"><div class="meter-fill" style="width:${Math.min(100, (lossToday / halt2) * 100).toFixed(1)}%;background:${lossToday >= halt2 * 0.7 ? "#dc2626" : "#0284c7"};"></div></div>
      </div>
      <div class="meter-item">
        <div class="meter-head">
          <span><b>③ 峰值回撤 20cm 自动降权/关闭</b>（回撤 ${ddHalf}% 减半 · ${ddOff}% 关闭新买）</span>
          <span class="mono">当前回撤 ${dd.toFixed(2)}% (峰值 ${fmtMoney(r.peak_equity)})</span>
        </div>
        <div class="meter-track"><div class="meter-fill" style="width:${Math.min(100, (dd / ddOff) * 100).toFixed(1)}%;background:${dd >= ddHalf ? "#d97706" : "#7c3aed"};"></div></div>
      </div>
      <div class="meter-item">
        <div class="meter-head">
          <span><b>④ I7 未知委托冻结状态</b>（遇 AX 超时自动锁户防重复下单）</span>
          <span class="badge ${r.frozen_unknown_order ? "badge-up" : "badge-down"}">${r.frozen_unknown_order ? "已冻结需核账" : "畅通无冻结"}</span>
        </div>
      </div>
    `;

    $("sectorPills").innerHTML = (r.sector_exposure || []).map((s) =>
      `<span class="sector-pill ${s.full ? "full" : ""}">${esc(s.sector)} <span class="mono">${s.count}/${s.cap}</span>${s.full ? " 已满" : ""}</span>`
    ).join("");
  }

  function renderHoldings(snap) {
    const hList = snap.holdings || [];
    $("holdingsCountBadge").textContent = snap.public_mode ? "公网版不展示持仓明细" : `当前持仓 ${hList.length} 只`;
    const ro = snap.risk?.market_regime?.risk_off;
    $("regimePill").textContent = ro ? "大盘 RISK_OFF 避险模式" : `大盘正常 (宽度 ${snap.risk?.market_regime?.breadth_pct ?? "--"}%)`;
    $("regimePill").className = `badge ${ro ? "badge-warn" : "badge-ok"}`;

    $("sellRulesGrid").innerHTML = (snap.sell_rules || []).map((sr) => `
      <div class="rule-mini">
        <div class="rule-mini-title">${esc(sr.name)}</div>
        <div class="rule-mini-trig">${esc(sr.trigger)} <span class="text-muted" style="font-weight:400;">· ${esc(sr.window)}</span></div>
        <div class="rule-mini-desc">${esc(sr.desc)}</div>
      </div>
    `).join("");

    const verdictBadge = (lvl, txt) => {
      if (lvl === "danger") return `<span class="badge badge-up">${esc(txt)}</span>`;
      if (lvl === "warn") return `<span class="badge badge-warn">${esc(txt)}</span>`;
      if (lvl === "profit") return `<span class="badge badge-up">${esc(txt)}</span>`;
      if (lvl === "watch") return `<span class="badge badge-ok">${esc(txt)}</span>`;
      return `<span class="badge badge-down">${esc(txt)}</span>`;
    };

    const boardBadge = (b, cn) => {
      if (b === "star") return `<span class="badge badge-purple">${esc(cn)}</span>`;
      if (b === "chinext") return `<span class="badge badge-up">${esc(cn)}</span>`;
      return `<span class="badge badge-accent">${esc(cn)}</span>`;
    };

    $("holdingsTbody").innerHTML = hList.map((h) => {
      const rankHtml = h.cur_rank != null
        ? `<div class="rank-bar-wrap">
            <div style="display:flex;justify-content:space-between;gap:10px;font-size:11.5px;white-space:nowrap;">
              <b class="mono">#${h.cur_rank} <span class="text-muted" style="font-weight:400;">/ ${h.univ_n}</span></b>
              <span class="mono text-muted">Top ${h.rank_pct}%</span>
            </div>
            <div class="rank-bar-track" title="D1 后10% 红线: #${h.d1_cut}">
              <div class="d1-cut-mark"></div>
              <div class="rank-marker" style="left:${Math.min(99, Math.max(2, h.rank_pct))}%;"></div>
            </div>
            <div style="font-size:10.5px;color:var(--muted);margin-top:2px;">D1红线 #${h.d1_cut} (余 ${h.d1_buffer_ranks} 名)</div>
          </div>`
        : `<span class="badge badge-warn">今日&lt;5000万未进池</span><div style="font-size:10.5px;color:var(--muted);margin-top:2px;">防误杀保护 · 不触发D1</div>`;

      const newsBadge = h.news_unknown ? `<span class="badge badge-warn">未核验</span>` : h.news_alert && h.news_alert !== "NONE"
        ? `<span class="badge badge-up">${esc(h.news_alert)}</span>`
        : `<span class="badge badge-down">安全 (${h.news_count}条)</span>`;
      const ma = h.margin_alert;
      let marginInline = "";
      if (ma && ma.level === "RED") {
        const txt = ma.severity === "RED_1D" ? `两融单日 ${fmtPct(ma.chg_1d_pct, true, 1)}` : `两融5日 ${fmtPct(ma.chg_5d_pct, true, 1)}`;
        marginInline = `<div><a href="#sec-margin" class="inline-margin-pill" style="text-decoration:none;">🚨 ${esc(txt)}</a></div>`;
      } else if (ma && ma.level === "YELLOW") {
        marginInline = `<div><a href="#sec-margin" class="inline-margin-pill near" style="text-decoration:none;">⚠ 两融单日 ${fmtPct(ma.chg_1d_pct, true, 1)}</a></div>`;
      }

      return `<tr class="${h.verdict_level === "danger" ? "row-highlight" : ""}">
        <td>
          <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start;">
            <span class="mono" style="font-weight:800;font-size:13px;">第 ${h.sell_priority} 顺位</span>
            ${verdictBadge(h.verdict_level, h.verdict)}
          </div>
        </td>
        <td>
          <div class="stock-cell">
            <div class="stock-name">${esc(h.name)} ${boardBadge(h.board, h.board_cn)}</div>
            <div class="stock-meta"><span class="mono">${esc(h.code)}</span> · <span>${esc(h.sector)}</span></div>
          </div>
        </td>
        <td class="num-col">
          <div class="mono" style="font-weight:700;">${fmtMoney(h.mv)}</div>
          <div class="mono text-muted" style="font-size:11px;">${h.shares.toLocaleString()}股 · 占 ${h.weight_pct}%</div>
        </td>
        <td class="num-col">
          <div class="mono" style="font-weight:700;">¥${h.price.toFixed(2)}</div>
          <div class="mono text-muted" style="font-size:11px;">成本 ¥${h.cost.toFixed(2)}</div>
        </td>
        <td class="num-col mono ${dirClass(h.day_chg_pct)}" style="font-weight:700;">${fmtPct(h.day_chg_pct)}</td>
        <td class="num-col">
          <div class="mono ${dirClass(h.pnl_yuan)}" style="font-weight:700;">${fmtMoney(h.pnl_yuan, true)}</div>
          <div class="mono ${dirClass(h.pnl_pct)}" style="font-size:11.5px;font-weight:600;">${fmtPct(h.pnl_pct)}</div>
        </td>
        <td>${rankHtml}</td>
        <td class="num-col">
          <div class="mono" style="font-weight:700;">已持 ${h.held_td_today} 天</div>
          <div class="mono text-muted" style="font-size:11px;">15日换仓剩 ${h.days_to_cadence} 天</div>
        </td>
        <td style="max-width:265px;font-size:12px;color:var(--ink-2);line-height:1.45;">
          ${esc(h.nearest_trigger)}
        </td>
        <td>${newsBadge}${marginInline}</td>
      </tr>`;
    }).join("");
  }

  function renderBuyQueues(snap) {
    if (snap.public_mode && !snap.buy_queues) {
      $("buyTabs").innerHTML = "";
      $("buyGateBanner").textContent = "公网版不展示候选明细";
      $("buyPanelContent").innerHTML = "";
      return;
    }
    const bq = snap.buy_queues || {};
    const cn = bq.chinext || {};
    const mb = bq.main || {};
    const st = bq.star || {};
    const etf = bq.etf || {};
    const hk = bq.hk_sh || {};

    const tabs = [
      { id: "chinext", label: `创业板 (${cn.cur_slots}/${cn.max_slots})`, badge: cn.open_slots > 0 ? "明日优先买!" : "满仓", hot: cn.open_slots > 0 },
      { id: "main", label: `主板 (${mb.cur_slots}/${mb.max_slots})`, badge: mb.open_slots > 0 ? `空${mb.open_slots}席` : "满仓待腾槽" },
      { id: "star", label: `科创板 (${st.cur_slots}/${st.max_slots})`, badge: st.open_slots > 0 ? `空${st.open_slots}席` : "满仓待腾槽" },
      { id: "etf", label: `避险 ETF`, badge: etf.risk_off_active ? "已激活" : "熊市待命" },
      { id: "hk_sh", label: `沪港通`, badge: "只读观察" },
    ];

    $("buyTabs").innerHTML = tabs.map((t) =>
      `<button class="tab-btn ${state.activeBuyTab === t.id ? "active" : ""}" data-tab="${t.id}">
        ${esc(t.label)}
        <span class="badge ${t.hot ? "badge-up" : "badge-muted"}">${esc(t.badge)}</span>
      </button>`
    ).join("");

    $("buyTabs").querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeBuyTab = btn.dataset.tab;
        renderBuyQueues(state.snap);
      });
    });

    const br = snap.buy_rules || {};
    const tab = state.activeBuyTab;

    if (tab === "chinext" || tab === "main" || tab === "star") {
      const q = bq[tab];
      const gateTxt = tab === "main" ? br.main_gate : br.b20_gate;
      const openStart = (br.window || "09:40").slice(0, 5);
      const isRoActive = Boolean((bq.etf || {}).risk_off_active);
      const openMsg = isRoActive
        ? `<b class="text-warn">当前处于 RISK_OFF 熊市避险状态：暂停全部股票新买（下方候选仅供观察，等大盘解锁后启用）</b>`
        : (q.open_slots > 0
          ? `<b class="text-up">当前空余 ${q.open_slots} 席位！下个交易日 ${esc(openStart)} 后将按下方「第1顺位」自动买入</b>`
          : `<b>当前 ${q.cur_slots}/${q.max_slots} 已满仓</b>：仅当该板块有持仓触发卖出腾出槽位后，按下方顺位自动补入`);
      $("buyGateBanner").innerHTML = `
        <div>${openMsg} · 买入时间窗：<span class="mono">${esc(br.window)}</span> · 优先级：${esc(br.priority)}</div>
        <div style="margin-top:4px;color:var(--muted);">硬门槛：${esc(gateTxt)}</div>
      `;

      const statusBadge = (c) => {
        if (c.status === "ELIGIBLE") {
          const isFirst = c.buy_order === 1 && q.open_slots > 0;
          return isFirst
            ? `<span class="badge badge-up">★ 第1顺位首选</span>`
            : `<span class="badge badge-accent">第 ${c.buy_order} 顺位可买</span>`;
        }
        if (c.status === "HELD") return `<span class="badge badge-purple">已持仓</span>`;
        if (c.status === "VETO_NEWS") return `<span class="badge badge-up">新闻硬否决</span>`;
        if (c.status === "SKIP_SECTOR") return `<span class="badge badge-warn">行业2/2已满跳过</span>`;
        if (c.status === "SKIP_HOT") return `<span class="badge badge-muted">跳过防过热</span>`;
        if (c.status === "SKIP_PRICE") return `<span class="badge badge-muted">超股价上限</span>`;
        return `<span class="badge badge-muted">${esc(c.skip_reason || c.status)}</span>`;
      };

      const rowsHtml = (q.candidates || []).slice(0, 35).map((c) => {
        const hl = c.status === "ELIGIBLE" && c.buy_order === 1 && q.open_slots > 0;
        return `<tr class="${hl ? "row-highlight" : ""}">
          <td class="mono" style="font-weight:700;">#${c.rank}</td>
          <td>${statusBadge(c)}</td>
          <td>
            <div class="stock-cell">
              <div class="stock-name">${esc(c.name)} <span class="mono text-muted" style="font-size:11.5px;font-weight:500;">${esc(c.code)}</span></div>
              <div class="stock-meta">${esc(c.sector)} · 行业占用 ${c.sector_used}/${c.sector_cap}</div>
            </div>
          </td>
          <td class="num-col mono" style="font-weight:700;">¥${c.price.toFixed(2)}</td>
          <td class="num-col mono ${dirClass(c.chg_pct)}" style="font-weight:600;">${fmtPct(c.chg_pct)}</td>
          <td class="num-col mono" style="font-weight:700;color:var(--accent);">${c.score.toFixed(4)}</td>
          <td class="num-col mono text-muted">${c.sym_rk.toFixed(3)} / ${c.lgbm_rk.toFixed(3)}</td>
          <td class="num-col mono text-muted">${c.turnover_rate.toFixed(1)}% · ${c.amount_m.toFixed(0)}M</td>
          <td>${c.news_veto ? `<span class="badge badge-up">否决</span>` : `<span class="badge ${c.news_unknown ? "badge-warn" : "badge-down"}">${c.news_unknown ? "未核验" : `通过 (${c.news_events}条)`}</span>`}</td>
          <td style="font-size:11.5px;color:var(--muted);">${esc(c.skip_reason || (hl ? `明日 ${openStart} 满足涨跌幅与点差即自动买入` : "满足全部门槛，排队候补"))}</td>
        </tr>`;
      }).join("");

      $("buyPanelContent").innerHTML = `
        <div class="table-wrap" style="max-height:460px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);">
          <table>
            <thead>
              <tr>
                <th>模型排名</th>
                <th>买入排队状态</th>
                <th>股票 / 行业占用</th>
                <th class="num-col">现价</th>
                <th class="num-col">今日涨跌</th>
                <th class="num-col">综合得分</th>
                <th class="num-col">Sym / LGBM</th>
                <th class="num-col">换手 / 成交额</th>
                <th>新闻排雷</th>
                <th>系统判定说明</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
    } else if (tab === "etf") {
      const capPct = etf.effective_single_cap_pct != null ? etf.effective_single_cap_pct : 12.0;
      const capYuan = etf.effective_single_cap_yuan != null ? `¥${Number(etf.effective_single_cap_yuan).toLocaleString("zh-CN", {maximumFractionDigits: 0})}` : "¥58,600";
      const bt2 = etf.bond_t2 || {};
      const bt2StateLabel = bt2.state === "ARMED" ? "已启用实盘" : (bt2.state === "STAGED_SHADOW" ? "影子验证中 (0下单)" : "未启用");
      $("buyGateBanner").innerHTML = `
        <div><b>避险 ETF 防御引擎（双层独立配额）：</b>仅当大盘切入 <b>RISK_OFF</b>（上证破 MA60 且宽度 &lt;28%）清仓股票后激活。实盘单只硬上限 <b class="mono">${capPct}% (${capYuan})</b>（严守单笔防乌龙指护栏）：T1 黄金/QDII（最多2只）+ T2 独立十年国债 <code>511260</code>（最多1只，状态：<b>${bt2StateLabel}</b>）。</div>
        <div style="margin-top:4px;color:var(--muted);">溢价防接盘门限：${esc(etf.qdii_guard || "")} · 当前大盘状态：${etf.risk_off_active ? "RISK_OFF 已激活" : "未触发（大盘正常，持续待命）"}</div>
      `;
      const rowsHtml = (etf.rows || []).map((e) => {
        const premTxt = e.iopv_premium_pct != null ? `${Number(e.iopv_premium_pct) >= 0 ? "+" : ""}${Number(e.iopv_premium_pct).toFixed(2)}%` : "--";
        const premCls = e.qdii_blocked ? "text-up" : "text-muted";
        let statusBadge = `<span class="badge badge-muted">不达标 (${esc(e.reason)})</span>`;
        if (e.eligible && e.qdii_blocked) {
          statusBadge = `<span class="badge badge-warn">趋势达标 · ${esc(e.qdii_block_reason || "溢价硬锁拦下")}</span>`;
        } else if (e.eligible) {
          statusBadge = `<span class="badge badge-up">符合避险切入</span>`;
        }
        return `
        <tr>
          <td><div class="stock-name"><span class="badge badge-muted" style="margin-right:6px;">T1</span>${esc(e.name)} <span class="mono text-muted">${esc(e.code)}</span></div></td>
          <td class="num-col mono" style="font-weight:700;">¥${e.price.toFixed(3)}</td>
          <td class="num-col mono ${dirClass(e.day_chg_pct)}">${fmtPct(e.day_chg_pct)}</td>
          <td class="num-col mono ${premCls}" style="font-weight:${e.qdii_blocked ? "700" : "500"};">${premTxt}</td>
          <td class="num-col mono">${e.ma20 != null ? e.ma20.toFixed(3) : "--"} / ${e.ma60 != null ? e.ma60.toFixed(3) : "--"}</td>
          <td class="num-col mono ${dirClass(e.mom20_pct)}">${fmtPct(e.mom20_pct)}</td>
          <td class="num-col mono ${dirClass(e.mom60_pct)}">${fmtPct(e.mom60_pct)}</td>
          <td class="num-col mono">${e.sharpe_mom != null ? e.sharpe_mom.toFixed(3) : "--"}</td>
          <td>${statusBadge}</td>
        </tr>
      `;
      }).join("");
      const bt2RowsHtml = (bt2.rows || []).map((b) => {
        const bPremTxt = b.iopv_premium_pct != null ? `${Number(b.iopv_premium_pct) >= 0 ? "+" : ""}${Number(b.iopv_premium_pct).toFixed(2)}%` : "--";
        return `
        <tr>
          <td><div class="stock-name"><span class="badge badge-accent" style="margin-right:6px;">T2 独立债</span>${esc(b.name)} <span class="mono text-muted">${esc(b.code)}</span></div></td>
          <td class="num-col mono" style="font-weight:700;">¥${Number(b.price || 0).toFixed(3)}</td>
          <td class="num-col mono ${dirClass(b.day_chg_pct)}">${fmtPct(b.day_chg_pct)}</td>
          <td class="num-col mono text-muted">${bPremTxt}</td>
          <td class="num-col mono">${b.ma20 != null ? b.ma20.toFixed(3) : "--"} / ${b.ma60 != null ? b.ma60.toFixed(3) : "--"}</td>
          <td class="num-col mono ${dirClass(b.mom20_pct)}">${fmtPct(b.mom20_pct)}</td>
          <td class="num-col mono text-muted">硬止损 ${bt2.hard_stop_pct ?? -1.0}%</td>
          <td class="num-col mono text-muted">MA60滞回持仓</td>
          <td>${b.entry_eligible ? `<span class="badge badge-ok">趋势达标 (${bt2StateLabel})</span>` : `<span class="badge badge-muted">${esc(b.reason || "待刷新")}</span>`}</td>
        </tr>
      `;
      }).join("");
      $("buyPanelContent").innerHTML = `
        <div class="table-wrap" style="border:1px solid var(--border);border-radius:var(--radius-sm);">
          <table>
            <thead>
              <tr>
                <th>避险 ETF</th><th class="num-col">现价</th><th class="num-col">今日涨跌</th>
                <th class="num-col">实时溢价(IOPV)</th>
                <th class="num-col">MA20 / MA60</th><th class="num-col">20日动量</th><th class="num-col">60日动量/止损</th>
                <th class="num-col">夏普动量/规则</th><th>是否合格</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}${bt2RowsHtml}</tbody>
          </table>
        </div>
      `;
    } else {
      $("buyGateBanner").innerHTML = `
        <div><b>沪港通核心 12 股（只读观察，未开启自动下单）：</b>当前 12 只核心港股站上 MA60 数量仅 <b class="mono">${hk.above_ma60_count ?? 0}/${hk.n_tracked ?? 12}</b>，整体处于弱势下行区，且港股通往返印花税摩擦 ~0.22% + 东方赢家 AX 暂未适配港股下单界面，因此严守安全线不强行实盘。</div>
      `;
      const leaders = (hk.top3_rs_leaders || []).map((x) => `
        <tr>
          <td><div class="stock-name">${esc(x.name)} <span class="mono text-muted">${esc(x.symbol)}</span></div></td>
          <td class="num-col mono">HK$${Number(x.price_hkd || 0).toFixed(2)}</td>
          <td class="num-col mono ${dirClass(x.day_ret_pct)}">${fmtPct(x.day_ret_pct)}</td>
          <td class="num-col mono ${dirClass(x.mom20_pct)}">${fmtPct(x.mom20_pct)}</td>
          <td class="num-col mono ${dirClass(x.mom60_pct)}">${fmtPct(x.mom60_pct)}</td>
          <td>${x.above_ma60 ? `<span class="badge badge-up">站上MA60</span>` : `<span class="badge badge-muted">MA60下方</span>`}</td>
        </tr>
      `).join("");
      $("buyPanelContent").innerHTML = `
        <div class="table-wrap" style="border:1px solid var(--border);border-radius:var(--radius-sm);">
          <table>
            <thead>
              <tr><th>港股通相对强势前3</th><th class="num-col">现价</th><th class="num-col">今日涨跌</th><th class="num-col">20日动量</th><th class="num-col">60日动量</th><th>趋势状态</th></tr>
            </thead>
            <tbody>${leaders}</tbody>
          </table>
        </div>
      `;
    }

    // Dad Watchlist callout
    const dad = snap.dad_watchlist || [];
    if (dad.length) {
      $("dadWatchBox").innerHTML = `
        <div class="memorial-box" style="border-style:solid;border-color:var(--accent-border);background:var(--accent-soft);">
          <div>
            <b>👀 老爸自选股只读异动雷达（仅提醒不自动下单）：</b>
            ${dad.map((d) => `<span class="mono" style="margin-left:8px;"><b>${esc(d.name)}(${esc(d.symbol)})</b> 现价 ¥${d.price.toFixed(2)} (${fmtPct(d.chg_pct)}) · 目标突破 ¥${d.breakout_price.toFixed(2)} (${d.gap_to_breakout_pct != null ? `差 ${d.gap_to_breakout_pct > 0 ? "+" : ""}${d.gap_to_breakout_pct}%` : "--"}) · ${esc(d.note)}</span>`).join("")}
          </div>
        </div>
      `;
    }
  }

  function renderNews(snap) {
    const n = snap.news || {};
    const bc = n.board_counts || {};
    const vetoes = n.veto_count ?? Object.keys(n.confirmed_live_vetoes || {}).length;
    const cov = n.coverage || {};
    const covTxt = cov.all_100pct
      ? `100%全覆盖 (持仓${(cov.holdings||[]).join("/")}, 主${(cov.main_cands||[]).join("/")}, 创${(cov.chinext_cands||[]).join("/")}, 科${(cov.star_cands||[]).join("/")})`
      : `扫描 ${n.total_scanned_symbols || 0} 只`;
    $("newsMetaBadge").textContent = `${covTxt} · 同步 ${n.generated_at || "--"}`;

    $("newsSummaryStrip").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">监控标的数</div>
        <div class="kpi-value mono">${n.total_scanned_symbols || 0} 只</div>
        <div class="kpi-sub">主板${bc.main||0} · 创业${bc.chinext||0} · 科创${bc.star||0} · 港股${bc.hk_sh||0}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">今日归档公告数</div>
        <div class="kpi-value mono">${n.total_ledger_events || 0} 条</div>
        <div class="kpi-sub">官方公告 + 巨潮 + 7×24快讯</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">大模型复核调用</div>
        <div class="kpi-value mono">${n.llm_calls_today || 0} 次</div>
        <div class="kpi-sub">${esc(n.llm_models?.primary || "DeepSeek-Flash")} + ${esc(n.llm_models?.quorum || "HY4-Flash")}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">当前买侧硬否决</div>
        <div class="kpi-value mono ${vetoes > 0 ? "text-up" : "text-down"}">${vetoes} / ${n.max_vetoes_per_day || 3}</div>
        <div class="kpi-sub">${vetoes > 0 ? "已自动拦截暴雷候选" : "目前未记录硬否决"}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">正向追消息加分</div>
        <div class="kpi-value mono">0.0</div>
        <div class="kpi-sub">严防假利好追高，仅做排雷否决</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">LLM 通道熔断</div>
        <div class="kpi-value" style="font-size:17px;">${n.llm_breaker_open ? `<span class="text-up">已熔断(降级放行)</span>` : `<span class="text-down">未熔断</span>`}</div>
        <div class="kpi-sub">核验状态 ${esc(n.health_status || "UNKNOWN")}</div>
      </div>
    `;

    const filters = [
      { id: "important", label: `重要/非例行 (${n.important_count || 0})` },
      { id: "all", label: "全部" },
      { id: "holding", label: "仅持仓" },
      { id: "chinext", label: "创业板" },
      { id: "main", label: "主板" },
      { id: "star", label: "科创板" },
      { id: "hk_sh", label: "港股" },
    ];
    $("newsBoardFilters").innerHTML = filters.map((f) =>
      `<button class="tab-btn ${state.activeNewsFilter === f.id ? "active" : ""}" style="padding:5px 10px;font-size:12px;" data-nf="${f.id}">${esc(f.label)}</button>`
    ).join("");
    $("newsBoardFilters").querySelectorAll(".tab-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.activeNewsFilter = b.dataset.nf;
        renderNewsTableOnly();
        renderNews(state.snap);
      });
    });

    renderNewsTableOnly();

    // 5-tier Media Authority Hierarchy cards
    const authLevels = n.authority_hierarchy || [];
    const tierCnts = n.authority_tier_counts || {};
    const authBadgeCls = (code) => {
      if (code === "L1A") return "badge-up";
      if (code === "L1B") return "badge-purple";
      if (code === "L2") return "badge-accent";
      if (code === "L3") return "badge-ok";
      return "badge-muted";
    };
    $("authorityTiersGrid").innerHTML = authLevels.map((lv) => `
      <div class="board-card ${lv.code === "L1A" || lv.code === "L1B" ? "live" : ""}">
        <div class="board-top">
          <span class="badge ${authBadgeCls(lv.code)}">${esc(lv.code)} · 权重 ${Number(lv.weight).toFixed(2)}</span>
          <span class="mono text-muted" style="font-size:11px;">半衰期 ${lv.half_life_h}h</span>
        </div>
        <div class="board-name" style="font-size:12.5px;">${esc(lv.label)}</div>
        <div class="board-rule">${esc(lv.desc)}</div>
        <div class="mono" style="font-size:11px;color:var(--accent);">本轮要闻捕获: <b>${tierCnts[lv.code] ?? 0}</b> 条</div>
      </div>
    `).join("");

    // Authoritative macro/policy wires filter + render
    const wfBtns = [
      { id: "official", label: "官媒/部委 (L1A+L1B)" },
      { id: "all", label: `全部 (${(n.authority_macro_wires || []).length})` },
      { id: "L2", label: "一线财经 (L2)" },
    ];
    $("wireTierFilters").innerHTML = wfBtns.map((b) =>
      `<button class="tab-btn ${state.activeWireFilter === b.id ? "active" : ""}" style="padding:4px 9px;font-size:11.5px;" data-wf="${b.id}">${esc(b.label)}</button>`
    ).join("");
    $("wireTierFilters").querySelectorAll(".tab-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.activeWireFilter = b.dataset.wf;
        renderNews(state.snap);
      });
    });

    const macroWires = (n.authority_macro_wires || []).filter((w) => {
      if (state.activeWireFilter === "official") return w.authority_code === "L1A" || w.authority_code === "L1B";
      if (state.activeWireFilter === "L2") return w.authority_code === "L2";
      return true;
    });
    $("authorityWiresList").innerHTML = macroWires.length ? macroWires.slice(0, 20).map((w) => `
      <div class="wire-item">
        <div class="wire-meta">
          <span>
            <span class="badge ${authBadgeCls(w.authority_code)}">${esc(w.authority_code)} · 权重 ${Number(w.source_weight || 0).toFixed(2)}</span>
            <b style="margin-left:5px;color:var(--ink);">${esc(w.publisher)}</b>
          </span>
          <span class="mono">${esc((w.display_time || "").slice(0, 16))}</span>
        </div>
        <div class="wire-text">${esc(w.text)}</div>
      </div>
    `).join("") : `<div class="wire-item text-muted">当前筛选级别暂无最新宏观要闻</div>`;

    // TACO wires
    const wires = n.taco_macro_wires || [];
    $("tacoWiresList").innerHTML = wires.length ? wires.map((w) => `
      <div class="wire-item">
        <div class="wire-meta">
          <span><b>${esc((w.publishers || [w.source]).join(" / "))}</b> · ${esc(w.display_time)}</span>
          <span>
            <span class="badge badge-warn">TACO嘴炮风险 ${(Number(w.taco_risk || 0) * 100).toFixed(0)}%</span>
            <span class="badge badge-muted">波动冲击 ${Number(w.volatility_shock || 0).toFixed(2)}</span>
          </span>
        </div>
        <div class="wire-text">${esc(w.text)}</div>
      </div>
    `).join("") : `<div class="wire-item text-muted">今日暂无高 TACO 风险宏观嘴炮事件</div>`;

    // Macro anchors
    const anc = snap.risk?.macro_guard?.anchors || {};
    const us = anc.us || {};
    const anchorItems = [
      ["美股纳指 QQQ", us.usQQQ],
      ["美股标普 SPY", us.usSPY],
      ["费城半导体 SOXX", us.usSOXX],
      ["中概互联 KWEB", us.usKWEB],
      ["富时 A50 期货", anc.hf_CHA50CFD],
      ["纳指期货 NQ", anc.hf_NQ],
      ["国际黄金 GC", anc.hf_GC],
      ["离岸人民币 CNH", anc.USDCNH],
    ];
    $("macroAnchorsGrid").innerHTML = anchorItems.map(([k, v]) => `
      <div class="anchor-pill">
        <span class="anchor-k">${esc(k)}</span>
        <span class="anchor-v mono ${dirClass(v)}">${fmtPct(v)}</span>
      </div>
    `).join("");

    $("newsRuleNote").innerHTML = `
      <div><b>数据源：</b>${esc(n.sources_desc)}</div>
      <div style="margin-top:4px;"><b>运行节奏：</b>${esc(n.schedule_desc)}</div>
    `;
  }

  function renderNewsTableOnly() {
    const items = (state.snap?.news?.recent_items || []).filter((it) => {
      if (state.activeNewsFilter === "important" && !it.is_important) return false;
      if (state.activeNewsFilter === "holding" && !it.is_holding) return false;
      if (!["all", "holding", "important"].includes(state.activeNewsFilter) && it.board !== state.activeNewsFilter) return false;
      if (state.newsSearch) {
        const q = state.newsSearch.toLowerCase();
        const hay = `${it.symbol} ${it.name} ${it.title} ${it.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const authPill = (code, wt) => {
      const cls = code === "L1A" ? "badge-up" : (code === "L1B" ? "badge-purple" : (code === "L2" ? "badge-accent" : (code === "L3" ? "badge-ok" : "badge-muted")));
      return `<span class="badge ${cls}" style="font-size:10.5px;padding:1px 6px;">${esc(code || "L3")} · ${Number(wt || 0).toFixed(2)}</span>`;
    };

    $("newsTbody").innerHTML = items.length ? items.slice(0, 80).map((it) => {
      const vb = it.verdict_level === "danger" ? "badge-up" : (it.verdict_level === "warn" ? "badge-warn" : "badge-down");
      return `<tr>
        <td style="white-space:nowrap;">
          <div class="stock-name" style="font-size:12.5px;">
            ${esc(it.name)}
            ${it.is_holding ? `<span class="badge badge-purple">持仓</span>` : `<span class="badge badge-muted">${esc(it.board_cn)}</span>`}
          </div>
          <div style="margin-top:3px;display:flex;align-items:center;gap:4px;">
            ${authPill(it.authority_code, it.source_weight)}
            <span style="font-size:11px;color:var(--ink-2);">${esc(it.publisher || "")}</span>
          </div>
          <div class="mono text-muted" style="font-size:10.5px;margin-top:2px;">${esc(it.symbol)} · ${esc(it.display_time)}</div>
        </td>
        <td style="max-width:280px;font-weight:500;color:var(--ink);line-height:1.45;">${esc(it.title)}</td>
        <td style="max-width:270px;">
          <div style="display:flex;gap:5px;align-items:center;margin-bottom:3px;flex-wrap:wrap;">
            <span class="badge ${vb}">${esc(it.verdict)}</span>
            <span class="mono text-muted" style="font-size:10.5px;">${esc(it.event_class)}</span>
          </div>
          <div style="font-size:11.5px;color:var(--ink-2);line-height:1.45;">${esc(it.reason)}</div>
        </td>
      </tr>`;
    }).join("") : `<tr><td colspan="3" class="text-muted" style="text-align:center;padding:24px;">当前筛选条件下暂无匹配公告记录</td></tr>`;
  }

  function renderModelsAndFactors(snap) {
    const m = snap.models || {};
    const mb = m.mainboard_model || {};
    const b20 = m.board20cm_model || {};
    $("factorCountBadge").textContent = `全部 ${m.total_factors || 36} 个有效因子 (0隐藏)`;

    $("modelCardsGrid").innerHTML = `
      <div class="board-card live" style="padding:14px 16px;">
        <div class="board-top">
          <span class="board-name" style="font-size:14.5px;">主板核心双树模型 (${m.mb_max_slots ?? 10} 席主力)</span>
          <span class="badge badge-accent">${m.total_factors || 36} 因子 · 实盘运行中</span>
        </div>
        <div class="mono" style="font-size:12px;color:var(--accent);">${esc(mb.winner_id)} + ${esc(mb.lgbm_winner_id)}</div>
        <div style="font-size:12.5px;color:var(--ink-2);">${esc(mb.formula)}</div>
        <div class="kpi-sub mono">
          <span>训练截止: <b>${esc(mb.trained_through)}</b></span> ·
          <span>决策树分裂: <b>${((mb.sym_splits||0)+(mb.lgb_splits||0)).toLocaleString()}</b> 节点</span> ·
          <span>实时覆盖 <b>${(m.mainboard_eligible_count || 0).toLocaleString()}</b> 只股票</span>
        </div>
      </div>
      <div class="board-card live" style="padding:14px 16px;border-color:color-mix(in srgb,var(--purple) 35%,transparent);">
        <div class="board-top">
          <span class="board-name" style="font-size:14.5px;">创业板 + 科创板 20cm Clean-1.195 双树模型 (${m.cn_max_slots ?? 1}创+${m.st_max_slots ?? 1}科)</span>
          <span class="badge badge-purple">${m.total_factors || 36} 因子 · Clean-1.195 实盘</span>
        </div>
        <div class="mono" style="font-size:12px;color:var(--purple);">${esc(b20.winner_id)} + ${esc(b20.lgbm_winner_id)}</div>
        <div style="font-size:12.5px;color:var(--ink-2);">${esc(b20.formula)}</div>
        <div class="kpi-sub mono">
          <span>训练截止: <b>${esc(b20.trained_through)}</b></span> ·
          <span>决策树分裂: <b>${((b20.sym_splits||0)+(b20.lgb_splits||0)).toLocaleString()}</b> 节点</span> ·
          <span>实时覆盖 <b>${(m.b20_eligible_count || 0).toLocaleString()}</b> 只 (创${m.cn_eligible_count || 0}+科${m.st_eligible_count || 0})</span>
        </div>
      </div>
    `;

    // Category filters
    const cats = ["全部", ...Object.keys(m.category_counts || {})];
    $("factorCatFilters").innerHTML = cats.map((c) => {
      const cnt = c === "全部" ? m.total_factors : m.category_counts[c];
      return `<button class="tab-btn ${state.activeFactorCat === c ? "active" : ""}" style="padding:5px 10px;font-size:12px;" data-fcat="${esc(c)}">${esc(c)} (${cnt})</button>`;
    }).join("");
    $("factorCatFilters").querySelectorAll(".tab-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.activeFactorCat = b.dataset.fcat;
        renderModelsAndFactors(state.snap);
      });
    });

    let rows = [...(m.factors || [])];
    if (state.activeFactorCat !== "全部") {
      rows = rows.filter((f) => f.category === state.activeFactorCat);
    }
    if (state.factorSort === "mb_desc") rows.sort((a, b) => b.mb_weight_pct - a.mb_weight_pct);
    else if (state.factorSort === "b20_desc") rows.sort((a, b) => b.b20_weight_pct - a.b20_weight_pct);
    else rows.sort((a, b) => a.idx - b.idx);

    const maxMb = Math.max(1, ...(m.factors || []).map((f) => f.mb_weight_pct));
    const max20 = Math.max(1, ...(m.factors || []).map((f) => f.b20_weight_pct));

    $("factorsTbody").innerHTML = rows.map((f) => `
      <tr>
        <td class="mono text-muted" style="font-weight:700;">${f.idx}</td>
        <td>
          <div class="stock-name" style="font-size:12.5px;">${esc(f.name_cn)}</div>
          <div class="mono text-muted" style="font-size:11px;">${esc(f.code)}</div>
        </td>
        <td><span class="badge badge-muted">${esc(f.category)}</span></td>
        <td style="font-size:12px;color:var(--ink-2);max-width:340px;">${esc(f.desc)}</td>
        <td class="fbar-cell">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;">
            <b class="mono">${f.mb_weight_pct.toFixed(2)}%</b>
            <span class="mono text-muted">#${f.mb_imp_rank}</span>
          </div>
          <div class="fbar-bg"><div class="fbar-fill-mb" style="width:${(f.mb_weight_pct / maxMb * 100).toFixed(1)}%;"></div></div>
        </td>
        <td class="fbar-cell">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;">
            <b class="mono">${f.b20_weight_pct.toFixed(2)}%</b>
            <span class="mono text-muted">#${f.b20_imp_rank}</span>
          </div>
          <div class="fbar-bg"><div class="fbar-fill-20" style="width:${(f.b20_weight_pct / max20 * 100).toFixed(1)}%;"></div></div>
        </td>
      </tr>
    `).join("");

    // Backtest evidence table
    $("backtestTbody").innerHTML = (snap.backtest_evidence || []).map((bt) => `
      <tr class="${bt.is_live ? "row-live" : ""}">
        <td style="font-weight:${bt.is_live ? "700" : "500"};">
          ${bt.is_live ? `<span class="badge badge-accent" style="margin-right:6px;">当前实盘</span>` : ""}
          ${esc(bt.label)}
        </td>
        <td class="num-col mono ${dirClass(bt.ret_pct)}" style="font-weight:700;">${fmtPct(bt.ret_pct)}</td>
        <td class="num-col mono" style="font-weight:600;">${bt.sharpe.toFixed(3)}</td>
        <td class="num-col mono text-down">${fmtPct(bt.max_dd_pct)}</td>
        <td class="num-col mono ${dirClass(bt.bear_pct)}">${fmtPct(bt.bear_pct)}</td>
        <td class="num-col mono ${dirClass(bt.jitter_med_pct)}">${fmtPct(bt.jitter_med_pct)}</td>
        <td class="num-col mono">${esc(bt.jitter_wins)}</td>
        <td class="num-col mono">${bt.trades}</td>
        <td style="font-size:12px;color:var(--ink-2);">${esc(bt.verdict)}</td>
      </tr>
    `).join("");
  }

  function renderSystemAndLogs(snap) {
    const sys = snap.system || {};
    const ag = sys.agents || {};
    const errB = sys.stderr_bytes ?? 0;
    $("stderrBadge").textContent = `stderr: ${errB} B`;
    $("stderrBadge").className = `badge ${errB === 0 ? "badge-down" : "badge-up"}`;
    $("sysCheckedAt").textContent = `状态检查 ${sys.checked_at || "--"}`;

    $("agentsGrid").innerHTML = Object.entries(ag).map(([k, v]) => {
      const ok = v.running || v.status === "scheduled_ok";
      const pill = v.running
        ? `<span class="badge badge-down">运行中 PID ${v.pid}</span>`
        : (v.status === "scheduled_ok" ? `<span class="badge badge-ok">定时就绪 (exit 0)</span>` : `<span class="badge badge-warn">${esc(v.status)}</span>`);
      return `<div class="rule-mini">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span class="rule-mini-title">${esc(v.label)}</span>
          ${pill}
        </div>
        <div class="mono text-muted" style="font-size:11px;">${esc(k)}</div>
      </div>`;
    }).join("");

    // Journal
    const jr = snap.trade_journal || [];
    $("journalTbody").innerHTML = jr.length ? jr.map((j) => `
      <tr>
        <td class="mono" style="font-size:11.5px;white-space:nowrap;">${esc((j.exit_time || j.date || "").replace("T", " "))}</td>
        <td><b>${esc(j.name)}</b> <span class="mono text-muted">${esc(j.code || j.symbol)}</span></td>
        <td class="num-col mono">${Number(j.entry_px || 0).toFixed(2)} → ${Number(j.exit_px || 0).toFixed(2)}</td>
        <td class="num-col mono ${dirClass(j.net_pnl_yuan)}" style="font-weight:700;">${fmtMoney(j.net_pnl_yuan, true)} (${fmtPct(j.net_pct)})</td>
        <td style="font-size:11.5px;color:var(--ink-2);">${esc(j.exit_reason || j.exit_type)}</td>
      </tr>
    `).join("") : `<tr><td colspan="5" class="text-muted" style="text-align:center;padding:16px;">暂无历史平仓记录</td></tr>`;

    // Gate history
    $("gateHistoryWrap").innerHTML = (snap.risk?.gate_history || []).map((g) => `
      <span class="badge ${g.passed ? "badge-down" : "badge-up"}">
        ${esc(g.date)} ${g.passed ? "PASS" : "FAIL"} · 事故 ${g.incidents} · 滑点/缓冲 ${g.shortfall_bps != null ? g.shortfall_bps + "bps" : "--"}
      </span>
    `).join("");

    $("lastHeartbeatBox").textContent = sys.last_phase_line || sys.last_heartbeat || "等待日志心跳...";
    $("logsBox").innerHTML = (sys.recent_logs || []).map((l) => {
      const cls = l.includes("SYNC_OK") || l.includes("DAEMON_WARMUP") || l.includes("passed\": true")
        ? "log-line ok"
        : (l.includes("IDLE_OUTSIDE_MARKET") || l.includes("AUTOTRADER_STARTED") ? "log-line hl" : "log-line");
      return `<div class="${cls}">${esc(l)}</div>`;
    }).join("");
  }

  function renderStabilizationRadar(snap) {
    const box = $("stabSummaryBox");
    const tbody = $("stabFlowTbody");
    if (!box || !tbody) return;
    const sf = snap.stabilization_flow_radar || {};
    const al = sf.alert || {};
    const off = sf.official_daily_flow || {};
    const intra = sf.intraday_pace_proxy || {};
    const anns = sf.announcements || [];
    const tier = al.tier || "NO_DATA";
    const tierBadge = $("stabTierBadge");
    if (tierBadge) {
      const cls = tier === "MEGA_STAB_1000YI" || tier === "STRONG"
        ? "badge-up"
        : (tier === "WATCH" || al.style_divergence_warning ? "badge-warn" : "badge-muted");
      tierBadge.className = `badge ${cls}`;
      tierBadge.textContent = `等级: ${tier}${al.style_divergence_warning ? " · ⚠️风格虹吸" : ""}`;
    }
    const dateBadge = $("stabDateBadge");
    if (dateBadge) {
      dateBadge.textContent = `官方份额日: ${off.stat_date || "--"} (前日 ${off.previous_stat_date || "--"})`;
    }
    const fmtYi = (v) => (v == null ? "--" : `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}亿`);
    const regDistObj = al.regime_exit_distance || {};
    const regDist = regDistObj.summary ? regDistObj.summary : "";
    const liveDistSuffix = (regDistObj.live_sh_price != null && regDistObj.live_gap_to_ma60_pct != null)
      ? ` ｜ 盘中实时上证 ${Number(regDistObj.live_sh_price).toFixed(2)}（距MA60 ${Number(regDistObj.live_gap_to_ma60_pct) > 0 ? "+" : ""}${Number(regDistObj.live_gap_to_ma60_pct).toFixed(2)}%，仅盘中参考，解锁仍按收盘口径）`
      : "";
    const calTags = (al.calendar_distortion_tags || []).length ? ` · 日历提示: ${(al.calendar_distortion_tags || []).join("/")}` : "";
    const annHtml = anns.length
      ? `<div style="margin-top:6px;color:var(--up);font-weight:600;">权威增持公告捕获 (${anns.length}条): ${anns.map((a) => `[${esc(a.entity)}/${esc(a.action_kind)}] ${esc(a.excerpt)}`).join(" | ")}</div>`
      : `<div style="margin-top:4px;color:var(--muted);">权威增持公告(汇金/国新/诚通)：本轮扫描 ${sf.headlines_scanned || 0} 条快讯，命中 0 条。</div>`;
    box.innerHTML = `
      <div>
        <b>官方核心 8 宽基日净申购估算：</b>
        <span class="mono" style="font-weight:700;">合计 ${fmtYi(off.core_8_flow_yi)}</span>
        （大盘 300/50 <b class="mono">${fmtYi(off.large_core_flow_yi)}</b> · 中小盘 500/1000 <b class="mono">${fmtYi(off.smallmid_core_flow_yi)}</b>）
        <span style="margin-left:10px;"><b>盘中分时量比：</b>大盘 <b class="mono">${intra.large_vrp != null ? intra.large_vrp + "x" : "--"}</b> (预估 ${intra.large_proj_yi ?? "--"}亿 / ${esc(intra.large_flow_side || "--")}) · 中小盘 <b class="mono">${intra.smallmid_vrp != null ? intra.smallmid_vrp + "x" : "--"}</b> (预估 ${intra.smallmid_proj_yi ?? "--"}亿 / ${esc(intra.smallmid_flow_side || "--")})</span>
      </div>
      <div style="margin-top:4px;"><b>判读：</b>${esc((al.reasons || []).join("；") || "--")}${esc(calTags)}</div>
      <div style="margin-top:4px;color:var(--muted);"><b>当前实盘状态距离：</b>${esc((regDist || "--") + liveDistSuffix)}</div>
      ${annHtml}
    `;
    const perOff = off.per_etf || {};
    const perIn = intra.per_etf || {};
    const codes = Object.keys(perOff).length ? Object.keys(perOff) : Object.keys(perIn);
    tbody.innerHTML = codes.map((c) => {
      const o = perOff[c] || {};
      const q = perIn[c] || {};
      const bucketCn = o.bucket === "LARGE_CORE" ? "大盘 300/50" : (o.bucket === "SMALLMID_CORE" ? "中小盘 500/1000" : "--");
      const premTxt = q.iopv_prem_pct != null ? `${q.iopv_prem_pct >= 0 ? "+" : ""}${Number(q.iopv_prem_pct).toFixed(2)}%` : "--";
      return `
        <tr>
          <td><div class="stock-name">${esc(o.name || q.name || c)} <span class="mono text-muted">${esc(c)}</span></div></td>
          <td><span class="badge ${o.bucket === "LARGE_CORE" ? "badge-accent" : "badge-purple"}">${bucketCn}</span></td>
          <td class="num-col mono">${o.delta_shares_wan != null ? `${o.delta_shares_wan >= 0 ? "+" : ""}${Number(o.delta_shares_wan).toFixed(0)}` : "--"}</td>
          <td class="num-col mono ${dirClass(o.flow_yi)}" style="font-weight:700;">${o.flow_yi != null ? fmtYi(o.flow_yi) : "--"}</td>
          <td class="num-col mono">${q.cum_amt_yi != null ? Number(q.cum_amt_yi).toFixed(2) : "--"}</td>
          <td class="num-col mono"><span class="${dirClass(q.chg_pct)}">${fmtPct(q.chg_pct)}</span> / ${premTxt}</td>
          <td><span class="badge ${o.status === "OK" ? "badge-ok" : "badge-muted"}">${esc(o.status || "--")}</span></td>
        </tr>
      `;
    }).join("") || `<tr><td colspan="7" class="text-muted" style="text-align:center;padding:12px;">暂无宽基份额数据</td></tr>`;
    const foot = $("stabFootNote");
    if (foot) {
      foot.innerHTML = `<div>${esc(al.historical_base_rate || "")}</div><div style="margin-top:2px;">${esc(al.read_only_disclaimer || "")} · 更新时间: ${esc(sf.generated_at || "--")}</div>`;
    }
  }

  function renderMarginAlerts(snap) {
    const ma = snap.margin_alert || {};
    const sum = ma.summary || {};
    const alerts = ma.alerts || [];
    const items = ma.items || [];
    const overall = (ma.overall_level || "UNKNOWN").toUpperCase();
    const thr = ma.thresholds || { daily_pct: 5, cum5d_pct: 5, near_pct: 4 };

    // Topbar badge counter
    const totalAlerts = Number(sum.red_count || 0) + Number(sum.yellow_count || 0);
    const navBadge = $("navMarginBadge");
    const navLink = $("navMarginLink");
    if (navBadge && navLink) {
      if (totalAlerts > 0) {
        navBadge.textContent = String(totalAlerts);
        navBadge.style.display = "inline-flex";
        navLink.classList.add("nav-margin-hot");
      } else {
        navBadge.style.display = "none";
        navLink.classList.remove("nav-margin-hot");
      }
    }

    // TOP ALERT BANNER (compact single-line by default; expand chips on click so Hero Comparison stays #1 above-the-fold)
    const banner = $("marginTopBanner");
    if (banner) {
      const isAlert = overall === "RED" || overall === "YELLOW";
      const collapseCls = isAlert && !state.marginBannerExpanded ? " is-collapsed-alert" : "";
      const lvlCls = overall === "RED" ? "level-red" : (overall !== "GREEN" ? "level-yellow" : "level-green is-compact");
      banner.className = `margin-top-banner ${lvlCls}${collapseCls}`;
      const kickerText = overall === "UNKNOWN" || (overall === "GREEN" && ma.health_status !== "PASS") ? "⚠️ 两融数据无法核验" : overall === "RED"
        ? `🚨 两融 ±${thr.daily_pct}% 红灯强警示`
        : (overall === "YELLOW" ? `⚠️ 两融临近 ±${thr.daily_pct}% 警戒` : `🟢 两融 ±${thr.daily_pct}% 全线平稳`);

      const chipsHtml = alerts.length > 0 ? `<div class="margin-chip-row">` + alerts.map((a) => {
        const isHold = a.group === "023持仓";
        const metricTxt = a.alert_severity === "RED_1D"
          ? `单日 ${fmtPct(a.chg_1d_pct)}`
          : (a.alert_severity === "RED_5D"
              ? `5日 ${fmtPct(a.chg_5d_pct)} (单日 ${fmtPct(a.chg_1d_pct, true, 1)})`
              : `单日 ${fmtPct(a.chg_1d_pct)} 临近线`);
        const dirArrow = a.alert_direction === "SURGE" ? "杠杆激增 ↑" : (a.alert_direction === "DROP" ? "融资撤出 ↓" : "");
        return `<a href="#sec-margin" class="margin-chip ${isHold ? "is-holding" : ""}" title="${esc(a.alert_reason)}">
          <span class="margin-chip-grp">${esc(a.group)}</span>
          <b>${esc(a.name)}</b>
          <span class="mono" style="opacity:0.85;font-size:11px;">${esc(a.code)}</span>
          <span class="margin-chip-metric mono">${esc(metricTxt)}</span>
          <span style="font-size:11px;font-weight:700;">${esc(dirArrow)}</span>
        </a>`;
      }).join("") + `</div>` : "";

      const toggleBtnHtml = isAlert && alerts.length > 0
        ? `<button type="button" id="marginExpandBtn" class="margin-expand-btn">${state.marginBannerExpanded ? "收起异动标的" : `展开 ${alerts.length} 只异动`}</button>`
        : "";

      banner.innerHTML = `
        <div class="margin-banner-head">
          <div class="margin-banner-title-wrap">
            <span class="siren-dot"></span>
            <span class="margin-banner-kicker">${esc(kickerText)}</span>
            <div class="margin-banner-headline">${esc(ma.headline || "正在加载两融 ±5% 扫描结果...")}</div>
          </div>
          <div class="margin-banner-actions">
            <span class="mono" style="font-size:11.5px;opacity:0.9;">
              披露日 ${esc(ma.latest_data_date || "--")} · 持仓警 ${sum.holdings_alert_count || 0} / 观察警 ${sum.watch_alert_count || 0}
            </span>
            ${toggleBtnHtml}
            <a href="#sec-margin" class="margin-jump-btn">查看全部 ${sum.total_scanned || items.length} 只明细 →</a>
          </div>
        </div>
        ${chipsHtml}
      `;
      const expBtn = $("marginExpandBtn");
      if (expBtn) {
        expBtn.addEventListener("click", () => {
          state.marginBannerExpanded = !state.marginBannerExpanded;
          renderMarginAlerts(state.snap);
        });
      }
    }

    // Section #sec-margin Header & Summary Bar
    if ($("marginDateBadge")) {
      $("marginDateBadge").textContent = `最新两融披露: ${ma.latest_data_date || "--"} · 阈值 ±${thr.daily_pct}%`;
      $("marginDateBadge").className = `badge ${overall === "RED" ? "badge-up" : (overall !== "GREEN" ? "badge-warn" : "badge-down")}`;
    }

    if ($("marginSummaryBar")) {
      $("marginSummaryBar").innerHTML = `
        <div class="margin-stat-box ${Number(sum.red_count || 0) > 0 ? "hot-red" : ""}">
          <div class="margin-stat-label">🔴 破 ±5% 红灯总数</div>
          <div class="margin-stat-val mono ${Number(sum.red_count || 0) > 0 ? "text-up" : ""}">${sum.red_count || 0} 只</div>
          <div class="margin-stat-sub">单日破线 ${sum.red_1d_count || 0} · 5日破线 ${sum.red_5d_count || 0}</div>
        </div>
        <div class="margin-stat-box ${Number(sum.holdings_alert_count || 0) > 0 ? "hot-red" : ""}">
          <div class="margin-stat-label">023 实盘持仓警示</div>
          <div class="margin-stat-val mono ${Number(sum.holdings_alert_count || 0) > 0 ? "text-up" : "text-down"}">${sum.holdings_alert_count || 0} / ${sum.holdings_total || 0}</div>
          <div class="margin-stat-sub">红灯 ${sum.holdings_red || 0} · 黄灯临近 ${sum.holdings_yellow || 0}</div>
        </div>
        <div class="margin-stat-box ${Number(sum.yellow_count || 0) > 0 ? "hot-warn" : ""}">
          <div class="margin-stat-label">🟡 临近 ±4% 警戒</div>
          <div class="margin-stat-val mono" style="color:var(--warn);">${sum.yellow_count || 0} 只</div>
          <div class="margin-stat-sub">单日变动 4%~5% 提前预警</div>
        </div>
        <div class="margin-stat-box">
          <div class="margin-stat-label">🟢 两融平稳安全</div>
          <div class="margin-stat-val mono text-down">${sum.green_count || 0} 只</div>
          <div class="margin-stat-sub">单日与5日均在 ±5% 以内</div>
        </div>
        <div class="margin-stat-box">
          <div class="margin-stat-label">⚪ 非两融标的</div>
          <div class="margin-stat-val mono text-muted">${sum.non_margin_count || 0} 只</div>
          <div class="margin-stat-sub">无融资盘杠杆扰动</div>
        </div>
        <div class="margin-stat-box">
          <div class="margin-stat-label">监控池覆盖总数</div>
          <div class="margin-stat-val mono">${sum.total_scanned || 0} 只</div>
          <div class="margin-stat-sub">两融标的 ${sum.margin_eligible_count || 0} 只</div>
        </div>
      `;
    }

    // Filter tabs
    const fTabs = [
      { k: "all", label: `全部 (${items.length})` },
      { k: "alerts", label: `仅看警示 (${alerts.length})` },
      { k: "023持仓", label: `023持仓 (${items.filter((x) => x.group === "023持仓").length})` },
      { k: "watch", label: `精选与自选 (${items.filter((x) => x.group === "精选观察" || x.group === "爸爸自选").length})` },
      { k: "拟买前排", label: `拟买前排 (${items.filter((x) => x.group === "拟买前排").length})` },
    ];
    if ($("marginFilterTabs")) {
      $("marginFilterTabs").innerHTML = fTabs.map((t) =>
        `<button class="tab-btn ${state.activeMarginFilter === t.k ? "active" : ""}" data-mf="${esc(t.k)}">${esc(t.label)}</button>`
      ).join("");
      $("marginFilterTabs").querySelectorAll(".tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeMarginFilter = btn.dataset.mf;
          renderMarginAlerts(state.snap);
        });
      });
    }

    let filtered = items;
    if (state.activeMarginFilter === "alerts") {
      filtered = items.filter((x) => x.is_alert);
    } else if (state.activeMarginFilter === "watch") {
      filtered = items.filter((x) => x.group === "精选观察" || x.group === "爸爸自选");
    } else if (state.activeMarginFilter !== "all") {
      filtered = items.filter((x) => x.group === state.activeMarginFilter);
    }

    if ($("marginTbody")) {
      $("marginTbody").innerHTML = filtered.length ? filtered.map((r) => {
        const rowCls = r.alert_level === "RED" ? "margin-row-red" : (r.alert_level === "YELLOW" ? "margin-row-yellow" : "");
        let lvlBadge = `<span class="badge badge-muted">非两融</span>`;
        if (r.alert_level === "RED") {
          lvlBadge = `<span class="margin-badge-hot">${esc(r.alert_badge)}</span>`;
        } else if (r.alert_level === "YELLOW") {
          lvlBadge = `<span class="margin-badge-near">${esc(r.alert_badge)}</span>`;
        } else if (r.alert_level === "GREEN") {
          lvlBadge = `<span class="badge badge-down">🟢 平稳安全</span>`;
        } else if (r.alert_level === "ERROR") {
          lvlBadge = `<span class="badge badge-warn">接口暂异常</span>`;
        }

        const grpCls = r.group === "023持仓" ? "badge-accent" : (r.group === "拟买前排" ? "badge-purple" : "badge-muted");
        const c1Cls = r.chg_1d_pct != null && Math.abs(r.chg_1d_pct) >= thr.daily_pct ? "text-up" : dirClass(r.chg_1d_pct);
        const c5Cls = r.chg_5d_pct != null && Math.abs(r.chg_5d_pct) >= thr.cum5d_pct ? "text-up" : dirClass(r.chg_5d_pct);

        const sparkHtml = (r.recent_daily || []).length
          ? `<div class="margin-spark-row">` + r.recent_daily.map((d) => {
              const cls = Math.abs(d.chg_pct) >= thr.daily_pct ? "breach" : (d.chg_pct > 0 ? "pos" : (d.chg_pct < 0 ? "neg" : ""));
              return `<span class="margin-day-pill mono ${cls}">${esc(d.short_date)} ${d.chg_pct > 0 ? "+" : ""}${d.chg_pct.toFixed(1)}%</span>`;
            }).join("") + `</div>`
          : `<span class="text-muted" style="font-size:11.5px;">—</span>`;

        return `<tr class="${rowCls}">
          <td>${lvlBadge}</td>
          <td>
            <div class="stock-cell">
              <div class="stock-name">${esc(r.name)} <span class="badge ${grpCls}">${esc(r.group)}</span></div>
              <div class="stock-meta"><span class="mono">${esc(r.code)}</span>${r.note ? ` · ${esc(r.note)}` : ""}</div>
            </div>
          </td>
          <td class="num-col mono ${c1Cls}" style="font-weight:800;font-size:13.5px;">${r.chg_1d_pct != null ? fmtPct(r.chg_1d_pct) : "--"}</td>
          <td class="num-col mono ${c5Cls}" style="font-weight:800;font-size:13.5px;">${r.chg_5d_pct != null ? fmtPct(r.chg_5d_pct) : "--"}</td>
          <td class="num-col">
            <div class="mono" style="font-weight:700;">${r.rzye_yi != null ? r.rzye_yi.toFixed(2) + " 亿" : "--"}</div>
            <div class="mono text-muted" style="font-size:11px;">${r.rzye_pct_float != null ? "占流通 " + r.rzye_pct_float.toFixed(2) + "%" : ""}</div>
          </td>
          <td class="num-col mono ${dirClass(r.rzjme_wan)}" style="font-weight:700;">${r.rzjme_wan != null ? (r.rzjme_wan > 0 ? "+" : "") + r.rzjme_wan.toFixed(0) + " 万" : "--"}</td>
          <td>${sparkHtml}</td>
          <td style="max-width:280px;font-size:12px;color:var(--ink-2);line-height:1.45;">${esc(r.alert_reason)}</td>
        </tr>`;
      }).join("") : `<tr><td colspan="8" class="text-muted" style="text-align:center;padding:18px;">该筛选下暂无标的</td></tr>`;
    }

    if ($("marginFootNote")) {
      const notif = ma.notification || {};
      const notifTxt = notif.sent ? `桌面醒目提醒已推送 (${notif.title || "OK"})` : `桌面提醒去重状态: ${notif.reason || "就绪"}`;
      $("marginFootNote").innerHTML = `
        <span>${esc(ma.schedule_desc || "")}</span>
        <span class="mono">扫描时间: ${esc((ma.generated_at || "").replace("T", " "))} · ${esc(notifTxt)}</span>
      `;
    }
  }

  function renderPipelineLayers(snap) {
    const flowEl = $("pipelineFlowStrip");
    const gridEl = $("pipelineLayersGrid");
    const badgeEl = $("pipelineSummaryBadge");
    if (!flowEl || !gridEl) return;

    const layers = snap.pipeline_layers || [];
    if (!layers.length) {
      flowEl.innerHTML = `<span class="text-muted">正在加载 6 层全链路状态...</span>`;
      gridEl.innerHTML = "";
      return;
    }

    const warnCnt = layers.filter((l) => l.status !== "ok").length;
    const lblPrefix = layers.length >= 7 ? "6 层实盘 + L7 独立研究" : `${layers.length} 层`;
    if (badgeEl) {
      badgeEl.className = `badge ${warnCnt > 0 ? "badge-warn" : "badge-down"}`;
      badgeEl.textContent = warnCnt > 0 ? `${lblPrefix} · ${warnCnt} 层需关注/优化` : `${lblPrefix}全链路健康运转`;
    }

    flowEl.innerHTML = layers.map((ly, idx) => {
      const stCls = ly.status === "ok" ? "status-ok" : "status-warn";
      const dotCls = ly.status === "ok" ? "ok" : "warn";
      const arrow = idx < layers.length - 1 ? `<span class="pipe-flow-arrow">→</span>` : "";
      return `
        <button type="button" class="pipe-flow-node ${stCls}" data-pipe-id="${esc(ly.id)}">
          <span class="pipe-flow-dot ${dotCls}"></span>
          <span>${esc(ly.title)}</span>
          <span class="badge ${ly.status === "ok" ? "badge-down" : "badge-warn"}" style="font-size:10px;padding:1px 5px;">${esc(ly.status_label || "")}</span>
        </button>${arrow}`;
    }).join("");

    gridEl.innerHTML = layers.map((ly) => {
      const stCls = ly.status === "ok" ? "status-ok" : "status-warn";
      const hiCls = state.highlightedPipeLayer === ly.id ? "highlight" : "";
      const subs = (ly.submodules || []).map((sm) => {
        const smSt = sm.status === "ok" ? "ok" : "warn";
        return `
          <div class="pipe-sub-item status-${smSt}">
            <div class="pipe-sub-top">
              <span class="pipe-sub-name"><span class="pipe-flow-dot ${smSt}"></span>${esc(sm.name)}</span>
              <span class="pipe-sub-pill">${esc(sm.pill || "")}</span>
            </div>
            <div class="pipe-sub-summary">${esc(sm.summary || "")}</div>
          </div>`;
      }).join("");
      return `
        <div id="pipe-card-${esc(ly.id)}" class="pipe-layer-box ${stCls} ${hiCls}">
          <div class="pipe-layer-head">
            <div>
              <div class="pipe-layer-title">${esc(ly.title)}</div>
              <div class="pipe-layer-sub">${esc(ly.subtitle || "")}</div>
            </div>
            <span class="badge ${ly.status === "ok" ? "badge-down" : "badge-warn"}">${esc(ly.status_label || "")}</span>
          </div>
          <div class="pipe-layer-oneliner">${esc(ly.one_liner || "")}</div>
          <div class="pipe-sub-list">${subs}</div>
        </div>`;
    }).join("");

    flowEl.querySelectorAll(".pipe-flow-node").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.getAttribute("data-pipe-id");
        state.highlightedPipeLayer = pid;
        gridEl.querySelectorAll(".pipe-layer-box").forEach((b) => b.classList.remove("highlight"));
        const target = document.getElementById(`pipe-card-${pid}`);
        if (target) {
          target.classList.add("highlight");
          target.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    });
  }

  function switchView(viewName, scrollTargetId = null) {
    state.activeView = viewName;
    const tabs = document.querySelectorAll(".view-tab");
    tabs.forEach((btn) => {
      const isAct = btn.dataset.view === viewName;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", isAct ? "true" : "false");
    });
    const panels = document.querySelectorAll(".view-panel");
    panels.forEach((p) => {
      p.classList.toggle("active", p.dataset.viewPanel === viewName);
    });
    if (scrollTargetId) {
      const el = $(scrollTargetId);
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
      }
    } else if (!state.fullPageMode) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function jumpToIncidents() {
    if (!state.fullPageMode) switchView("ops", "sec-incidents");
    const sec = $("sec-incidents");
    if (!sec) return;
    setTimeout(() => {
      sec.scrollIntoView({ behavior: "smooth", block: "start" });
      sec.classList.remove("incident-flash");
      void sec.offsetWidth;
      sec.classList.add("incident-flash");
    }, 60);
  }

  function isSentinelFresh(sw) {
    const checked = Number(sw.checked_ts) * 1000 ||
      Date.parse(String(sw.checked_at || "").replace(" CST", "+08:00").replace(" ", "T"));
    const age = Date.now() - checked;
    return Number.isFinite(age) && age >= 0 && age <= 180000;
  }

  function renderIncidentDetails(snap) {
    const body = $("incidentDetailsBody");
    const badge = $("incidentStatusBadge");
    if (!body || !badge) return;
    const sw = snap.sentinel_watchdog || {};
    const inc = sw.incident_details || {};
    const incidents = Array.isArray(inc.incidents) ? inc.incidents : [];
    const alerts = Array.isArray(sw.alerts) ? sw.alerts : [];
    const timeline = Array.isArray(inc.timeline) ? inc.timeline : [];
    const activeCnt = Number(inc.active_critical_count || 0);
    const critCnt = Number(inc.critical_incidents_today || 0);
    const hasRedAlert = alerts.some((a) => String(a.severity || "").toUpperCase() === "RED");

    if (hasRedAlert || activeCnt > 0 || snap.risk?.frozen_unknown_order) {
      badge.className = "badge badge-up";
      badge.textContent = `🔴 存在待核查红灯告警（严重事故=${critCnt}）`;
      if ($("navIncidentBadge")) {
        $("navIncidentBadge").textContent = String(Math.max(1, activeCnt || critCnt));
        $("navIncidentBadge").style.display = "inline-flex";
      }
    } else if (critCnt > 0 || incidents.length > 0 || alerts.length > 0) {
      badge.className = "badge badge-warn";
      badge.textContent = `本次快照记录事故 ${Math.max(critCnt, incidents.length)} 起 · 告警 ${alerts.length} 条`;
      if ($("navIncidentBadge")) $("navIncidentBadge").style.display = "none";
    } else {
      badge.className = isSentinelFresh(sw) && sw.severity === "GREEN" ? "badge badge-ok" : "badge badge-warn";
      badge.textContent = sw.checked_at ? "本次快照未列异常" : "待哨兵更新";
      if ($("navIncidentBadge")) $("navIncidentBadge").style.display = "none";
    }

    if (incidents.length === 0 && alerts.length === 0 && timeline.length === 0) {
      body.innerHTML = `<div style="font-size:12.5px;color:var(--down);font-weight:600;">哨兵记录时间 ${esc(sw.checked_at || "未知")}。本次无事故明细，登录和风控状态须单独核验。</div>`;
      return;
    }

    const parts = [];

    if (incidents.length > 0) {
      parts.push(incidents.map((item) => {
        const isActive = item.status !== "resolved";
        const cls = isActive ? "is-active" : "is-resolved";
        const stBadgeCls = isActive ? "badge-up" : "badge-ok";
        const timeRange = item.resolved_at
          ? `${item.started_at || "--"} 触发 → ${item.resolved_at} 解除（历时 ${item.duration_text || "--"}）`
          : `${item.started_at || "--"} 触发（${item.duration_text || "进行中"}）`;
        return `
          <div class="incident-item ${cls}">
            <div class="incident-head">
              <div class="incident-title">${esc(item.title || "异常事件")} <span class="mono text-muted" style="font-size:11.5px;font-weight:500;">${esc(item.id || "")}</span></div>
              <span class="badge ${stBadgeCls}">${esc(item.status_label || (isActive ? "进行中" : "已解除"))}</span>
            </div>
            <div class="incident-meta mono">发生时段：${esc(timeRange)}${item.symbol ? ` · 关联标的：${esc(item.symbol)}` : ""}</div>
            <div class="incident-rows">
              <div><b>发生了什么：</b>${esc(item.what_happened || "--")}</div>
              <div><b>核账与恢复：</b>${esc(item.resolution_note || "--")}</div>
              <div><b>当前影响：</b>${esc(item.impact_cn || "--")}</div>
            </div>
          </div>
        `;
      }).join(""));
    }

    const extraAlerts = alerts.filter((a) => !["R04_INC", "R04_I7"].includes(String(a.rule_id || "")));
    if (extraAlerts.length > 0) {
      parts.push(`
        <div class="incident-item is-active">
          <div class="incident-head">
            <div class="incident-title">其他当前哨兵告警（${extraAlerts.length} 项）</div>
          </div>
          <div class="incident-rows">
            ${extraAlerts.map((a) => `<div><span class="badge ${String(a.severity).toUpperCase() === "RED" ? "badge-up" : "badge-warn"}">${esc(a.severity)}</span> <span class="mono">${esc(a.rule_id)}</span> · ${esc(a.message)}</div>`).join("")}
          </div>
        </div>
      `);
    }

    if (timeline.length > 0) {
      parts.push(`
        <div>
          <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">今日关键执行与异常时间轴（accounts/023 脱敏实盘记录）</div>
          <div class="incident-tl">
            ${timeline.map((t) => `
              <div class="tl-row">
                <span class="tl-time">${esc(t.time || "--:--:--")}</span>
                <span class="tl-dot ${esc(t.level || "info")}"></span>
                <span>${esc(t.summary || t.event || "")}</span>
              </div>
            `).join("")}
          </div>
        </div>
      `);
    }

    body.innerHTML = parts.join("");
  }

  function renderSentinelAndAttribution(snap) {
    const sgEl = $("sentinelGlanceStrip");
    if (sgEl) {
      const sw = snap.sentinel_watchdog || {};
      const g = sw.glance_10s || {};
      const inc = sw.incident_details || {};
      const recent = isSentinelFresh(sw);
      const rawLevel = String(sw.severity || "UNKNOWN").toUpperCase();
      const sev = rawLevel === "RED" ? "RED" : (recent && rawLevel === "GREEN" ? "GREEN" : "YELLOW");
      const safety = sev === "RED" ? (g.safety_line || "哨兵红色告警，待核查")
        : (!recent ? "哨兵快照待更新，不能确认当前交易状态"
          : (sev === "GREEN" ? "本轮未见哨兵告警，不表示已满足买入条件" : (g.safety_line || "哨兵状态待核查")));
      const incidentSummary = (inc.critical_incidents_today || (inc.incidents || []).length || (sw.alerts || []).length)
        ? (g.event_line || "有事件记录，请查看详情") : (sw.checked_at ? "本次快照未列事故" : "暂无事故快照");
      sgEl.className = `sentinel-glance level-${sev.toLowerCase()}`;
      const frozenWarn = snap.risk?.frozen_unknown_order ? " · ⚠️ I7 冻结将暂停自动止损，请核查券商！" : "";
      const genAgeMin = snap.generated_at
        ? Math.max(0, (Date.now() - new Date(snap.generated_at.replace(" ", "T") + "+08:00").getTime()) / 60000)
        : 0;
      const staleNote = (!IS_LOCAL && snap.phase?.live_trading && genAgeMin > 7)
        ? ` · ⚠️ 公网数据已滞后 ${Math.round(genAgeMin)} 分钟`
        : "";
      const hasAlerts = Array.isArray(sw.alerts) && sw.alerts.length > 0;
      const hasIncidents = (Number(inc.critical_incidents_today || 0) > 0) || (Array.isArray(inc.incidents) && inc.incidents.length > 0);
      const jumpCls = sev === "RED" ? "jump-red" : ((sev === "YELLOW" || hasIncidents) ? "jump-warn" : "jump-ok");
      const jumpLabel = sev === "RED"
        ? "点击跳转查看红灯严重事故详情 ↓"
        : ((sev === "YELLOW" || hasIncidents || hasAlerts) ? "点击跳转查看事故经过与恢复详情 ↓" : "查看今日执行与事件时间轴 ↓");
      sgEl.innerHTML = `
        <div class="sg-cell">
          <div class="sg-k">① 开会 10 秒速览 · 安全状态</div>
          <div class="sg-v">${esc(safety)}${esc(frozenWarn)}</div>
        </div>
        <div class="sg-cell sg-cell-clickable" id="sgIncidentCard" role="button" tabindex="0" title="点击跳转到今日异常与严重事故核查详情">
          <div class="sg-k">② 今日异常事件（红灯才唤醒 Agent）</div>
          <div class="sg-v">${esc(incidentSummary)}</div>
          <span class="sg-jump-hint ${jumpCls}">${jumpLabel}</span>
        </div>
        <div class="sg-cell">
          <div class="sg-k">③ 机器存活与延迟自证（静默 ≠ 死机）</div>
          <div class="sg-v mono">${esc(g.machine_line || "暂无进程快照")} · 校验 ${esc(sw.checked_at || "--")}${esc(staleNote)}</div>
        </div>
        <div class="sg-cell">
          <div class="sg-k">④ 止损缓冲 &amp; L4 收缩协方差风险</div>
          <div class="sg-v">${esc(g.risk_line || "暂无风险快照")}</div>
        </div>
      `;
      const incCard = $("sgIncidentCard");
      if (incCard) {
        incCard.addEventListener("click", jumpToIncidents);
        incCard.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            jumpToIncidents();
          }
        });
      }
    }

    renderIncidentDetails(snap);

    const a6El = $("attribution6lCard");
    if (a6El) {
      const a6 = snap.attribution_6l || {};
      const rec = a6.nav_reconciliation;
      const l4 = a6.layers?.L4_portfolio_risk || {};
      const l5 = a6.layers?.L5_trading_decision || {};
      if (!rec) {
        a6El.innerHTML = "";
        return;
      }
      const wasOpen = Boolean(a6El.querySelector("details[data-strategy]")?.open);
      const ev = snap.policy_evidence;
      const fmtEv = (n, unit = "") => n == null || !Number.isFinite(Number(n)) ? "待核" : esc(Number(n).toFixed(2)) + unit;
      const matrix = (rows = {}) => {
        const names = {raw:"原始评分",raw_always:"原评分·无避险",raw_no_refill:"原评分·弱市不补",
          F5:"评分减波动 F5",F5_always:"F5·无避险",F5_no_refill:"F5·弱市不补",F5_taper:"F5·分档仓位",
          F5_risk_budget:"F5·风险预算",F5_fast:"F5·快速换仓",F5_delayed:"F5·延迟一天",
          low_in_band:"候选池低波",low_all:"全池低波",random:"随机对照",cash:"现金"};
        return Object.entries(rows).map(([name,x]) =>
          '<tr><td>'+esc(names[name] || name)+'</td>'+[x.net_pct,x.dd_pct,x.exposure,x.last_pct,x.stress_1_5,x.stress_2].map(n =>
            '<td style="padding:4px 8px;text-align:right">'+fmtEv(n,"%")+'</td>').join("")+
          '<td>'+esc(x.ci_bp?.join(" ~ ") ?? "样本不足")+'</td></tr>').join("");
      };
      const hist = ev?.reports?.historical;
      const paper = ev?.reports?.prospective;
      const diagTable = r => r?.n ? `<div style="overflow:auto"><table style="width:100%;white-space:nowrap">
        <thead><tr><th>主板模拟 · ${esc(r.dates?.join(" 至 "))}</th><th>净收益</th><th>最大回撤</th><th>平均仓位</th><th>末期 ${esc(r.arms?.raw?.last_period)}</th><th>成本×1.5</th><th>成本×2</th><th>比原评分日差 95% 区间 (bp)</th></tr></thead>
        <tbody>${matrix(r.arms)}</tbody></table></div>` : '<div>尚无完整交易日，不能判断收益。</div>';
      const evPanel = ev ? `<div style="margin:10px 0;padding:12px;border:1px solid var(--accent-border);border-radius:10px;font-size:12px;line-height:1.7">
        <b>核验与反例 · ${ev.snapshot_aligned ? "收盘资料同日" : "资料缺失、盘中或日期未对齐"} · 新策略仅模拟</b><br>
        与原仓差 ${fmtEv(ev.since_takeover?.vs_original," 元")} · 与上证等本金差 ${fmtEv(ev.since_takeover?.vs_sh," 元")} · 实盘回撤 ${fmtEv(ev.since_takeover?.dd,"%")} · 原仓回撤 ${fmtEv(ev.since_takeover?.original_dd,"%")}<br>
        主板第 7–36 名次日开盘至收盘毛超额均值 ${fmtEv(ev.buy_band?.H1d,"%")}（${esc(ev.buy_band_n?.H1d ?? "待核")} 日，当日不可卖出） · 开盘至第 5 日 ${fmtEv(ev.buy_band?.H5d,"%")}（${esc(ev.buy_band_n?.H5d ?? "待核")} 期） · 第 10 日 ${fmtEv(ev.buy_band?.H10d,"%")}（${esc(ev.buy_band_n?.H10d ?? "待核")} 期）<br>
        现金与持仓缺证 ${esc(ev.unverified_days?.length ?? "待核")} 日 · 成交到达价往返中位成本 ${fmtEv(ev.costs?.arrival?.median_bps," bp")}（${esc(ev.costs?.arrival?.n ?? "待核")} 个配对片段，费用估算）<br>
        清仓后若原股数不动，与实盘差额（正值为持有更好，未模拟后续卖出）
        ${ev.switch?.hold_minus_live_yuan?.slice(-5).map(r => esc(r.date) + " " + fmtEv(r.delta," 元")).join(" · ") || "待核"}<br>
        提前买入对照 · 同股同量 09:50 足量卖一 ${esc(ev.entry_clock?.covered ?? "待核")}/${esc(ev.entry_clock?.eligible ?? "待核")} 笔 · 早买成本优势 ${fmtEv(ev.entry_clock?.saved_by_earlier_entry_yuan," 元")}（负值为多付，仅比较报价）<br>
        F5 信号前瞻 ${esc(ev.forward_signals ?? "待核")} 日 · 含历史诊断 ${esc(ev.all_diagnostic_signals ?? "待核")} 日 · 成本模拟前瞻 ${esc(paper?.n ?? "待核")} 日 · ${ev.sealed ? "信号已封存" : "信号未核"}
        <br>历史反例 · F5 末期 ${fmtEv(hist?.arms?.F5?.last_pct,"%")}，原评分末期 ${fmtEv(hist?.arms?.raw?.last_pct,"%")}。F5 全期 ${fmtEv(hist?.arms?.F5?.net_pct,"%")}，延迟一天全期 ${fmtEv(hist?.arms?.F5_delayed?.net_pct,"%")}。末期截至 ${esc(hist?.dates?.[1] ?? "待核")}。
        <details data-strategy ${wasOpen ? "open" : ""}><summary style="cursor:pointer;font-weight:600">全部对照，包括跑输组和成本压力</summary>
          <b>前瞻模拟</b>${diagTable(paper)}
          <b>历史诊断，不能当成实盘业绩</b>${diagTable(hist)}
          13 只主板股 · 次日开盘近似成交 · 收盘触发止损 · 未复现盘中盘口、跨板块和全部交易限制。区间未校正多次试验。
        </details></div>` : "";
      const mrcTop = (l4.mrc_top || []).slice(0, 3)
        .map((x) => `${esc(x.name)} ${Number(x.risk_share_pct || 0).toFixed(1)}%`)
        .join(" · ");
      const shEv = l5.shadow_events || {};
      const l7Layer = (snap.pipeline_layers || []).find((ly) => ly.id === "research_shadow_lab");
      const l7V90 = (l7Layer?.submodules || []).find((sm) => String(sm.name || "").includes("v9.0"));
      const ngBanner = l7V90 ? `
        <div style="margin-top:10px;padding:11px 14px;border-radius:10px;background:var(--accent-soft);border:1px solid var(--accent-border);font-size:12px;line-height:1.58;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
            <span style="font-weight:700;color:var(--accent);">🔬 ${esc(l7V90.name)}</span>
            <span class="badge badge-ok">${esc(l7V90.pill)}</span>
          </div>
          <div style="color:var(--ink-2);">${esc(l7V90.summary)}</div>
        </div>
      ` : "";
      a6El.innerHTML = `
        <div class="attr6-header">
          <div style="font-weight:700;font-size:13px;">📊 6 层净值归因 &amp; 科技风险集中度 (MRC)</div>
          <span class="badge badge-warn">净值归因待核 · 未解释 ${fmtEv(rec.unallocated_yuan ?? rec.legacy_and_cash_residual_yuan," 元")} · 区间 ${esc(a6.period_start || "")} ~ ${esc(a6.as_of_date || "")}</span>
        </div>
        ${evPanel}
        <div class="attr6-grid">
          <div class="attr6-box">
            <div class="attr6-box-k">官方券商累计净值变化 (ΔNAV)</div>
            <div class="attr6-box-v mono ${dirClass(rec.official_cum_pnl_yuan)}">${fmtMoney(rec.official_cum_pnl_yuan, true)} (${fmtPct(rec.official_cum_pnl_pct)})</div>
            <div class="attr6-box-s">基线 ¥${Number(rec.baseline_equity_yuan || 0).toLocaleString("zh-CN", {maximumFractionDigits:2})} → 现值 ¥${Number(rec.latest_eod_equity_yuan || 0).toLocaleString("zh-CN", {maximumFractionDigits:2})}</div>
          </div>
          <div class="attr6-box">
            <div class="attr6-box-k">交易日志估计 · 已实现与在手浮盈</div>
            <div class="attr6-box-v mono">${fmtMoney(rec.ml_realized_net_pnl_yuan, true)} / ${fmtMoney(rec.ml_open_unrealized_pnl_yuan, true)}</div>
            <div class="attr6-box-s">ML净计 ${fmtMoney(rec.ml_total_pnl_yuan, true)} · 可用现金 ¥${Number(rec.available_cash_yuan || 0).toLocaleString("zh-CN", {maximumFractionDigits:0})} · 归因未解释 ${fmtEv(rec.legacy_and_cash_residual_yuan, " 元")}</div>
          </div>
          <div class="attr6-box">
            <div class="attr6-box-k">风格风险集中度 (MRC) &amp; PCA 主成分</div>
            <div class="attr6-box-v mono">泛科技 ${Number(l4.tech_cluster_risk_share_pct || 0).toFixed(1)}% · PC1 ${l4.pc1_var_share_pct != null ? Number(l4.pc1_var_share_pct).toFixed(1) + "%" : "--"}</div>
            <div class="attr6-box-s">最大风格 ${esc(l4.max_macro_cluster || "--")} ${l4.max_macro_cluster_risk_share_pct != null ? Number(l4.max_macro_cluster_risk_share_pct).toFixed(1) + "%" : "--"} · 个股有效数 ${esc(l4.effective_bets ?? "--")} / PCA有效数 ${esc(l4.pca_effective_bets ?? "--")} · Top3: ${mrcTop || "--"}</div>
          </div>
          <div class="attr6-box">
            <div class="attr6-box-k">OOS 全局IC vs 头部买区背离监控 &amp; 成交账本</div>
            <div class="attr6-box-v mono">H1 IC ${a6.layers?.L2_L3_alpha_scoring?.untouched_oos_mean_ic_1d != null ? Number(a6.layers.L2_L3_alpha_scoring.untouched_oos_mean_ic_1d).toFixed(4) : "--"} (n=${esc(a6.layers?.L2_L3_alpha_scoring?.untouched_oos_n_1d ?? "待核")}) · Top6累 ${a6.layers?.L2_L3_alpha_scoring?.untouched_oos_top6_cum_h1 != null ? Number(a6.layers.L2_L3_alpha_scoring.untouched_oos_top6_cum_h1).toFixed(1) + "%" : "--"} · ${esc(a6.layers?.L2_L3_alpha_scoring?.buy_band_alert || "待核")}</div>
            <div class="attr6-box-s">D9(10-20%)日均超额 ${a6.layers?.L2_L3_alpha_scoring?.untouched_oos_d9_mean_h1 != null ? Number(a6.layers.L2_L3_alpha_scoring.untouched_oos_d9_mean_h1).toFixed(2) + "%" : "--"} · β_SOXX ${l4.portfolio_beta_us_soxx ?? "--"} · L1体检 全度${esc(a6.layers?.L1_data_index?.hygiene_scores?.completeness_score ?? "--")}/准度${esc(a6.layers?.L1_data_index?.hygiene_scores?.accuracy_score ?? "--")} · 账本 ${esc(a6.layers?.L6_execution_reconcile?.realized_source || "journal_estimate_fallback")} · 影子(${l5.shadow_telemetry_sessions || 0}日): E1=${shEv.E1_LU_FADE_SHADOW || 0}/E4=${shEv.E4_COND_NTZ_REVIEW || 0}/E7=${shEv.E7_GAP_FADE_SHADOW || 0}</div>
          </div>
        </div>
        ${ngBanner}
      `;
    }
  }

  function renderWeekendWhitebox(snap) {
    const wk = snap.weekend_intel || {};
    const rd = snap.whitebox_readiness || {};
    const badge = $("weekendStatusBadge");
    const layersGrid = $("whiteboxLayersGrid");
    const cmGrid = $("weekendCrossMarketGrid");
    const tabsWrap = $("weekendTierTabs");
    const evList = $("weekendEventsList");
    const impHead = $("weekendImpactHead");
    const impBody = $("weekendImpactTbody");
    const ksWrap = $("whiteboxKillSwitchList");
    if (!badge || !layersGrid) return;

    const ovSt = String(rd.overall_status || wk.status || "UNKNOWN").toUpperCase();
    const badgeCls = ovSt === "PASS" ? "badge-ok" : (ovSt === "FAIL" ? "badge-up" : "badge-warn");
    badge.className = `badge ${badgeCls}`;
    const cutS = wk.cutoff_ts ? String(wk.cutoff_ts).slice(5, 16).replace("T"," ") : "待更新";
    badge.textContent = `盘前核验 ${ovSt} · 新闻 ${cutS} · 目标 ${rd.target_open_date || wk.target_open_date || "--"}`;

    // 1. L1..L6 explicit readiness cards (PASS/WARN/FAIL/STALE/UNKNOWN — zero false greens)
    const layers = Array.isArray(rd.layers) ? rd.layers : [];
    layersGrid.innerHTML = layers.length
      ? layers.map((ly) => {
          const st = String(ly.status || "UNKNOWN").toUpperCase();
          const stCls = st === "PASS" ? "badge-ok" : (st === "FAIL" ? "badge-up" : "badge-warn");
          return `
            <div class="kpi-card">
              <div class="kpi-label" style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span>${esc(ly.layer)} · ${esc(ly.name)}</span>
                <span class="badge ${stCls}">${esc(st)}</span>
              </div>
              <div class="kpi-sub" style="margin-top:6px;line-height:1.45;">${esc(ly.evidence || "--")}</div>
            </div>
          `;
        }).join("")
      : `<div class="text-muted">尚未生成白盒盘前就绪快照。</div>`;

    // 2. Orthogonal Cross-Market Vector + A50 vs Tech Diagnostic
    const cmf = wk.cross_market_factors || (wk.cross_market && wk.cross_market.factors) || {};
    const div = wk.diagnostic_a50_vs_tech || (wk.cross_market && wk.cross_market.diagnostic_a50_vs_tech) || {};
    const fmtPct = (v) => (v == null || Number.isNaN(Number(v)) ? "N/A" : `${Number(v) >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`);
    const cmCards = [
      ["富时A50(旧经济锚)", cmf.china_old_economy_a50_pct],
      ["中概ADR(HXC/KWEB/FXI)", cmf.china_tech_adr_pct],
      ["美股科技半导(SOXX/NVDA)", cmf.us_tech_semi_pct],
      ["离岸人民币升值(-CNH)", cmf.cnh_strength_pct],
      ["能源(WTI原油)", cmf.energy_wti_pct],
      ["工业金属(美铜HG)", cmf.industrial_metals_copper_pct],
      ["黄金避险(纽约金GC)", cmf.gold_safe_haven_pct],
      ["美债久期(20Y+ TLT)", cmf.us_rates_tlt_pct],
      [`A50-科技分化(${div.flag || "UNKNOWN"})`, div.divergence_pct],
    ];
    cmGrid.innerHTML = cmCards.map(([label, val]) => {
      const cls = val == null ? "text-muted" : (Number(val) > 0 ? "text-up" : (Number(val) < 0 ? "text-down" : ""));
      return `<div class="anchor-item"><div class="anchor-k">${esc(label)}</div><div class="anchor-v mono ${cls}">${esc(fmtPct(val))}</div></div>`;
    }).join("");

    // 3. T1 / T2 / T3 Decoupled Events Tabs
    if (!state.weekendTier) state.weekendTier = "T2";
    const t1Arr = Array.isArray(wk.t1_events) ? wk.t1_events : (Array.isArray(wk.t1_headlines) ? wk.t1_headlines : []);
    const t2Arr = Array.isArray(wk.t2_events) ? wk.t2_events : (Array.isArray(wk.t2_headlines) ? wk.t2_headlines : []);
    const t3Arr = Array.isArray(wk.t3_rumors) ? wk.t3_rumors : (Array.isArray(wk.t3_rumor_summary) ? wk.t3_rumor_summary : []);
    const cnts = wk.counts || {};
    const newsCount = value => wk.cutoff_ts ? value : "待更新";
    const tabDefs = [
      ["T1", `T1 官方 (${newsCount(cnts.t1_official ?? t1Arr.length)})`],
      ["T2", `T2 权威 (${newsCount(cnts.t2_authoritative ?? t2Arr.length)})`],
      ["T3", `T3 小作文风险轨 (${newsCount(cnts.t3_rumors_decoupled ?? t3Arr.length)})`],
    ];
    tabsWrap.innerHTML = tabDefs.map(([k, lbl]) =>
      `<button class="tab-btn ${state.weekendTier === k ? "active" : ""}" data-wktier="${k}">${esc(lbl)}</button>`
    ).join("");
    tabsWrap.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.weekendTier = btn.getAttribute("data-wktier");
        renderWeekendWhitebox(state.snap);
      });
    });

    const activeList = state.weekendTier === "T1" ? t1Arr : (state.weekendTier === "T3" ? t3Arr : t2Arr);
    evList.innerHTML = activeList.length
      ? activeList.slice(0, 12).map((e) => {
          const ts = esc(String(e.t_origin || "").slice(5, 16));
          const src = esc(e.publisher || e.domain || "--");
          const ttl = esc(e.title || "--");
          const dec = e.decay && e.decay.decay != null ? e.decay.decay : e.decay;
          const priced = e.priced_in_recap_only || e.priced_in;
          let metaTag = "";
          if (state.weekendTier === "T3") {
            metaTag = `alpha_w=0.0 · 拥挤度 ${esc(e.rumor_crowding_risk ?? "--")} · ${esc(e.verification_state || "unverified")} · ${e.gap_fade_warning ? "⚠️防高开回补" : esc(e.coverage_status || "观察")}`;
          } else {
            metaTag = `${priced ? "已计入美股收盘(仅解释)" : `衰减 ${dec != null ? Number(dec).toFixed(2) : "--"}`} · 主题 ${esc((e.affected_themes || e.themes || []).join(",") || "宏观")}`;
          }
          return `
            <div class="wire-card" style="padding:8px 10px;border:1px solid var(--border);border-radius:var(--radius-sm);">
              <div style="display:flex;justify-content:space-between;gap:8px;font-size:11.5px;" class="text-muted">
                <span>${ts} · ${src}</span>
                <span>${metaTag}</span>
              </div>
              <div style="font-size:12.5px;margin-top:4px;line-height:1.4;">${ttl}</div>
            </div>
          `;
        }).join("")
      : `<div class="text-muted" style="padding:10px;">${wk.cutoff_ts ? "当前分轨暂无通过时间校验的记录。" : "本次开盘的新闻数据待更新。"}</div>`;

    // 4. Causal Impact Table (Exact holdings on local; anonymized sector aggregate on public!)
    const isPub = Boolean(snap.public_mode);
    const holdRows = (!isPub && Array.isArray(wk.holding_impacts)) ? wk.holding_impacts : [];
    const secRows = Array.isArray(wk.sector_summary) ? wk.sector_summary : [];
    if (holdRows.length > 0) {
      impHead.innerHTML = `<th>持仓 / 申万行业(主/副)</th><th class="num-col">价格通道</th><th class="num-col">周末新闻</th><th class="num-col">综合影子</th><th>风控警示</th>`;
      impBody.innerHTML = holdRows.map((h) => {
        const sw = `${h.primary_sw1 || "未映射"}${h.secondary_sw1 ? "/" + h.secondary_sw1 : ""}`;
        const sig = h.combined_shadow_gap_signal;
        const sigCls = sig == null ? "" : (Number(sig) > 0.15 ? "text-up" : (Number(sig) < -0.15 ? "text-down" : ""));
        const warnTxt = h.shadow_veto_flag ? "🔴影子尾险" : (h.shadow_gap_fade_warning ? "⚠️防高开回补" : "正常");
        return `<tr>
          <td><b>${esc(h.name || h.symbol)}</b> <span class="text-muted mono" style="font-size:11px;">${esc(h.symbol)} · ${esc(sw)}</span></td>
          <td class="num-col mono">${h.price_channel_score != null ? Number(h.price_channel_score).toFixed(2) : "--"}</td>
          <td class="num-col mono">${h.novel_news_score != null ? Number(h.novel_news_score).toFixed(2) : "--"}</td>
          <td class="num-col mono ${sigCls}">${sig != null ? Number(sig).toFixed(2) : "--"}</td>
          <td>${esc(warnTxt)}</td>
        </tr>`;
      }).join("");
    } else if (secRows.length > 0) {
      impHead.innerHTML = `<th>申万行业(公网脱敏聚合)</th><th class="num-col">价格均值</th><th class="num-col">新闻均值</th><th class="num-col">综合信号</th><th>回补预警数</th>`;
      impBody.innerHTML = secRows.map((s) => `<tr>
        <td><b>${esc(s.sector)}</b> <span class="text-muted">(${esc(s.tracked_count)}股)</span></td>
        <td class="num-col mono">${s.avg_price_score != null ? Number(s.avg_price_score).toFixed(2) : "--"}</td>
        <td class="num-col mono">${s.avg_novel_news_score != null ? Number(s.avg_novel_news_score).toFixed(2) : "--"}</td>
        <td class="num-col mono">${s.avg_combined_signal != null ? Number(s.avg_combined_signal).toFixed(2) : "--"}</td>
        <td>${Number(s.gap_fade_warnings || 0) > 0 ? `⚠️ ${esc(s.gap_fade_warnings)}` : "正常"}</td>
      </tr>`).join("");
    } else {
      impBody.innerHTML = `<tr><td colspan="5" class="text-muted">等待首轮周末因果传导快照...</td></tr>`;
    }

    // 5. Kill-Switch Matrix + Promotion Gate
    const ksList = Array.isArray(rd.kill_switches) ? rd.kill_switches : [];
    const pg = rd.promotion_gate || wk.promotion_gate || {};
    ksWrap.innerHTML = ksList.map((ks) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 9px;border:1px solid var(--border);border-radius:var(--radius-sm);font-size:12px;">
        <div><b>${esc(ks.name)}</b> <span class="text-muted">· ${esc(ks.impact || "")}</span></div>
        <span class="badge badge-accent">${esc(ks.state)}</span>
      </div>
    `).join("") + `
      <div class="gate-banner" style="margin:4px 0 0;font-size:12px;">
        <b>周末新闻模拟评估：</b>独立样本外 ${esc(pg.current_oos_independent_days ?? "--")} / ${esc(pg.required_oos_independent_days ?? 60)} 交易日 ·
        需满足 DSR ≥ ${esc(pg.required_dsr ?? 0.95)} 且安慰剂对照 ΔPrecision 95%CI > 0（不得自动上线，与选股策略前瞻分开统计）。
      </div>
    `;
  }

  function renderAll(snap) {
    state.snap = snap;
    renderIndicesAndHealth(snap);
    renderStabilizationRadar(snap);
    renderMarginAlerts(snap);
    renderTwoWeekComparison(snap);
    renderSentinelAndAttribution(snap);
    renderHeroAndKPI(snap);
    renderPipelineLayers(snap);
    renderBoardsOverview(snap);
    renderEquityCurveAndRisk(snap);
    renderHoldings(snap);
    renderBuyQueues(snap);
    renderWeekendWhitebox(snap);
    renderNews(snap);
    renderModelsAndFactors(snap);
    renderSystemAndLogs(snap);
  }

  async function fetchSnapshot() {
    try {
      const url = IS_LOCAL ? "/api/snapshot" : `./data/snapshot.json?t=${Date.now()}`;
      const resp = await fetch(url, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      renderAll(data);
    } catch (err) {
      $("nowDoingText").textContent = `数据拉取暂遇波动（${err.message}），稍后自动重试...`;
    }
  }

  function startLoop() {
    if (state.timerId) clearInterval(state.timerId);
    state.timerId = setInterval(() => {
      if (state.autoRefresh) fetchSnapshot();
    }, REFRESH_MS);
  }

  // Adapt labels cleanly when running on public GitHub Pages family board
  if (!IS_LOCAL) {
    const subEl = $("brandSubText");
    if (subEl) subEl.textContent = "023 独控 · 六层全自动量化 · 公网脱敏只读同步";
    const rtEl = $("autoRefreshText");
    if (rtEl) rtEl.textContent = "30秒同步";
  }

  // Executive Workspace Tabs & Full-Page Mode
  document.querySelectorAll(".view-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.fullPageMode) {
        state.fullPageMode = false;
        $("dashboardMain")?.classList.remove("full-page-mode");
        $("fullPageBtn")?.classList.remove("active");
        if ($("fullPageBtn")) $("fullPageBtn").textContent = "全部展开";
      }
      switchView(btn.dataset.view);
    });
  });

  if ($("fullPageBtn")) {
    $("fullPageBtn").addEventListener("click", () => {
      state.fullPageMode = !state.fullPageMode;
      $("dashboardMain")?.classList.toggle("full-page-mode", state.fullPageMode);
      $("fullPageBtn").classList.toggle("active", state.fullPageMode);
      $("fullPageBtn").textContent = state.fullPageMode ? "分页聚焦" : "全部展开";
    });
  }

  // Two-Week Comparison Controls
  document.querySelectorAll("#cmpModeTabs .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.cmpMode = btn.dataset.cmpmode || "equity";
      document.querySelectorAll("#cmpModeTabs .seg-btn").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      if (state.snap) renderTwoWeekComparison(state.snap);
    });
  });
  if ($("cmpShowShToggle")) {
    $("cmpShowShToggle").addEventListener("change", (e) => {
      state.cmpShowSh = Boolean(e.target.checked);
      if (state.snap) renderTwoWeekComparison(state.snap);
    });
  }
  if ($("cmpDetailsToggleBtn")) {
    $("cmpDetailsToggleBtn").addEventListener("click", () => {
      state.cmpDetailsOpen = !state.cmpDetailsOpen;
      $("cmpDetailsGrid")?.classList.toggle("collapsed", !state.cmpDetailsOpen);
      $("cmpDetailsToggleBtn").textContent = state.cmpDetailsOpen ? "收起明细" : "展开明细";
    });
  }

  // Delegate anchor jumps across tabs (e.g. clicking #sec-margin from banner or holding row)
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#sec-"]');
    if (!a) return;
    const targetId = a.getAttribute("href").slice(1);
    const panel = $(targetId)?.closest(".view-panel");
    if (panel && !state.fullPageMode) {
      e.preventDefault();
      switchView(panel.dataset.viewPanel, targetId);
    }
  });

  // Support URL hash direct navigation (e.g. #sec-holdings)
  const hashId = (window.location.hash || "").replace(/^#/, "");
  if (hashId) {
    const targetPanel = $(hashId)?.closest(".view-panel");
    if (targetPanel) switchView(targetPanel.dataset.viewPanel, hashId);
  }

  // Event bindings
  $("refreshNowBtn").addEventListener("click", () => fetchSnapshot());
  $("autoRefreshBtn").addEventListener("click", () => {
    state.autoRefresh = !state.autoRefresh;
    $("autoRefreshBtn").classList.toggle("active", state.autoRefresh);
    $("pulseDot").classList.toggle("paused", !state.autoRefresh);
    $("autoRefreshText").textContent = state.autoRefresh ? (IS_LOCAL ? "5秒刷新" : "30秒同步") : "已暂停";
  });

  // Theme toggle
  const savedTheme = localStorage.getItem("oq_dash_theme") || "light";
  if (savedTheme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    $("themeToggleBtn").textContent = "浅色";
  }
  $("themeToggleBtn").addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("oq_dash_theme", "light");
      $("themeToggleBtn").textContent = "深色";
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem("oq_dash_theme", "dark");
      $("themeToggleBtn").textContent = "浅色";
    }
  });

  $("newsSearchInput").addEventListener("input", (e) => {
    state.newsSearch = e.target.value.trim();
    renderNewsTableOnly();
  });
  $("factorSortSelect").addEventListener("change", (e) => {
    state.factorSort = e.target.value;
    renderModelsAndFactors(state.snap);
  });

  fetchSnapshot();
  startLoop();
})();
