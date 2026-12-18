/* FDE 现场交付练兵场 —— 零依赖前端 */
(function () {
  "use strict";

  var state = {
    modules: [],
    module: null,
    filters: {},
    query: "",
    currentRow: null,
    localEvents: {},
    anc: null,
    ancStatus: [],
    ancTimer: null,
    scriptIndex: 0,
    drill: { running: false, index: 0, elapsed: 0, stageElapsed: 0, timer: null, warned: false }
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value === null || value === undefined ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function getJSON(url) {
    return fetch(url, { cache: "no-store" }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.error || "请求失败 " + res.status);
        return data;
      });
    });
  }

  var toastTimer = null;
  function toast(message, type) {
    var el = $("#toast");
    el.textContent = message;
    el.className = "toast show" + (type ? " " + type : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = "toast"; }, 2800);
  }

  function stamp() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function parseMinutes(text) {
    var m = String(text || "").match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  }

  function clock(seconds) {
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  /* ---------- 场景与总览 ---------- */

  function renderModuleSelect() {
    var select = $("#module-select");
    select.innerHTML = state.modules.map(function (m) {
      return '<option value="' + esc(m.id) + '">' + esc(m.name) + "</option>";
    }).join("");
  }

  function setAccent(color) {
    if (!color) return;
    document.documentElement.style.setProperty("--brand", color);
    document.documentElement.style.setProperty("--brand-soft", color + "18");
  }

  function loadModule(id) {
    return getJSON("/api/modules/" + encodeURIComponent(id)).then(function (module) {
      state.module = module;
      state.filters = {};
      state.localEvents = {};
      (module.filters || []).forEach(function (f) { state.filters[f.key] = "全部"; });
      state.query = "";
      $("#search").value = "";
      setAccent(module.accent);
      $("#biz-client").textContent = module.client || "";
      $("#biz-name").textContent = module.name || "";
      $("#biz-tagline").textContent = module.tagline || "";
      $("#module-select").value = module.id;
      renderKpis();
      renderChart();
      renderAlerts();
      renderFilters();
      renderTable();
      renderFootnote();
      document.title = (module.name || "演示") + " · FDE 练兵场";
    });
  }

  function renderKpis() {
    var kpis = state.module.kpis || [];
    $("#kpis").innerHTML = kpis.map(function (k) {
      return '<article class="kpi">' +
        '<p class="kpi-label">' + esc(k.label) + "</p>" +
        '<p class="kpi-value">' + esc(k.value) + "<span>" + esc(k.unit || "") + "</span></p>" +
        '<p class="kpi-delta ' + esc(k.trend || "flat") + '">' + esc(k.delta || "") +
        " <span>" + esc(k.hint || "") + "</span></p>" +
        "</article>";
    }).join("");
  }

  function niceTick(value, range) {
    var span = Math.abs(range[1] - range[0]);
    if (span < 1) return value.toFixed(2);
    if (Math.abs(value) >= 100) return value.toFixed(0);
    return value.toFixed(1);
  }

  function lineChart(chart) {
    var W = 760, H = 280;
    var P = { l: 46, r: 50, t: 16, b: 34 };
    var labels = chart.labels || [];
    var n = labels.length;
    var series = chart.series || [];
    var x = function (i) { return n <= 1 ? P.l + (W - P.l - P.r) / 2 : P.l + (W - P.l - P.r) * i / (n - 1); };

    var ranges = {};
    ["left", "right"].forEach(function (axis) {
      var values = [];
      series.forEach(function (s) {
        if ((s.axis === "right" ? "right" : "left") === axis) {
          values = values.concat(s.values || []);
        }
      });
      if (values.length) {
        var min = Math.min.apply(null, values);
        var max = Math.max.apply(null, values);
        var pad = (max - min || Math.abs(max) || 1) * 0.25;
        ranges[axis] = [min - pad, max + pad];
      }
    });

    var y = function (value, axis) {
      var r = ranges[axis] || [0, 1];
      return P.t + (H - P.t - P.b) * (1 - (value - r[0]) / (r[1] - r[0]));
    };

    var svg = ['<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(chart.title || "趋势图") + '">'];

    for (var i = 0; i <= 4; i++) {
      var gy = P.t + (H - P.t - P.b) * i / 4;
      svg.push('<line x1="' + P.l + '" y1="' + gy + '" x2="' + (W - P.r) + '" y2="' + gy + '" stroke="#edf0ec"/>');
      if (ranges.left) {
        var lv = ranges.left[1] - (ranges.left[1] - ranges.left[0]) * i / 4;
        svg.push('<text x="' + (P.l - 8) + '" y="' + (gy + 4) + '" text-anchor="end" class="axis-text">' + niceTick(lv, ranges.left) + "</text>");
      }
      if (ranges.right) {
        var rv = ranges.right[1] - (ranges.right[1] - ranges.right[0]) * i / 4;
        svg.push('<text x="' + (W - P.r + 8) + '" y="' + (gy + 4) + '" text-anchor="start" class="axis-text">' + niceTick(rv, ranges.right) + "</text>");
      }
    }

    labels.forEach(function (label, index) {
      if (n > 8 && index % 2 === 1) return;
      svg.push('<text x="' + x(index) + '" y="' + (H - 12) + '" text-anchor="middle" class="axis-text">' + esc(label) + "</text>");
    });

    series.forEach(function (s) {
      var axis = s.axis === "right" ? "right" : "left";
      var points = (s.values || []).map(function (v, i) { return [x(i), y(v, axis)]; });
      var path = points.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
      svg.push('<path d="' + path + '" fill="none" stroke="' + esc(s.color) + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>');
      points.forEach(function (p, i) {
        svg.push('<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.4" fill="#fff" stroke="' + esc(s.color) + '" stroke-width="2"><title>' +
          esc(labels[i]) + " · " + esc(s.name) + "：" + esc(s.values[i]) + "</title></circle>");
      });
    });

    svg.push("</svg>");
    return svg.join("");
  }

  function renderChart() {
    var chart = state.module.chart;
    if (!chart) {
      $("#chart").innerHTML = '<p class="empty">这个模块还没有配置趋势图。</p>';
      return;
    }
    $("#chart-title").textContent = chart.title || "";
    $("#chart-sub").textContent = chart.subtitle || "";
    $("#chart-legend").innerHTML = (chart.series || []).map(function (s) {
      return '<span><i style="background:' + esc(s.color) + '"></i>' + esc(s.name) + "</span>";
    }).join("");
    $("#chart").innerHTML = lineChart(chart);
  }

  function renderAlerts() {
    var alerts = state.module.alerts || [];
    $("#alert-count").textContent = alerts.length ? alerts.length + " 条待关注" : "无";
    $("#alerts").innerHTML = alerts.map(function (a) {
      var level = a.level === "高" ? "high" : a.level === "低" ? "low" : "mid";
      return '<div class="alert ' + level + '"><span class="dot"></span><div class="alert-body">' +
        '<p class="alert-title"><span class="alert-level">' + esc(a.level) + "</span>" + esc(a.title) + "</p>" +
        '<p class="alert-meta">' + esc(a.meta || "") + "</p></div>" +
        '<span class="alert-time">' + esc(a.time || "") + "</span></div>";
    }).join("");
  }

  function renderFilters() {
    var groups = state.module.filters || [];
    $("#filters").innerHTML = groups.map(function (group) {
      var current = state.filters[group.key];
      return (group.options || []).map(function (option) {
        return '<button class="chip' + (option === current ? " active" : "") + '" data-filter-key="' + esc(group.key) + '" data-filter-value="' + esc(option) + '">' +
          esc(option) + "</button>";
      }).join("");
    }).join("");
  }

  function badgeClass(value) {
    var v = String(value || "");
    if (["空栏", "停用"].indexOf(v) >= 0) return "muted";
    if (["待出栏", "待生产", "待排产", "待分配", "待复检", "待处理"].indexOf(v) >= 0) return "warn";
    if (["已放行", "已发货"].indexOf(v) >= 0) return "info";
    if (["育肥中", "保育", "生产中", "已完成", "处理中", "正常", "在用"].indexOf(v) >= 0) return "ok";
    return "";
  }

  function cellText(value, column) {
    if (value === null || value === undefined || value === "") return "—";
    if (value === "-") return "-";
    if (column.format === "number" && !isNaN(Number(value))) return Number(value).toLocaleString("zh-CN");
    return String(value) + (column.suffix || "");
  }

  function visibleRows() {
    var table = state.module.table || {};
    var rows = table.rows || [];
    var keys = table.search_keys || [];
    var query = state.query.trim().toLowerCase();
    return rows.filter(function (row) {
      var filterOK = Object.keys(state.filters).every(function (key) {
        var value = state.filters[key];
        return value === "全部" || String(row[key]) === value;
      });
      if (!filterOK) return false;
      if (!query) return true;
      return keys.some(function (key) {
        return String(row[key] === undefined ? "" : row[key]).toLowerCase().indexOf(query) >= 0;
      });
    });
  }

  function renderTable() {
    var table = state.module.table || {};
    var columns = table.columns || [];
    $("#table-title").textContent = table.title || "列表";
    var rows = visibleRows();
    $("#table-hint").textContent = (table.hint ? table.hint + " · " : "") + "共 " + rows.length + " 条";
    $("#table-head").innerHTML = "<tr>" + columns.map(function (c) {
      return '<th class="' + (c.align === "right" ? "right" : "") + '">' + esc(c.label) + "</th>";
    }).join("") + "</tr>";

    $("#table-body").innerHTML = rows.map(function (row) {
      return '<tr data-id="' + esc(row.id) + '" tabindex="0">' + columns.map(function (c) {
        var value = row[c.key];
        if (c.type === "badge") {
          return '<td><span class="badge ' + badgeClass(value) + '">' + esc(value) + "</span></td>";
        }
        return '<td class="' + (c.align === "right" ? "right" : "") + '">' + esc(cellText(value, c)) + "</td>";
      }).join("") + "</tr>";
    }).join("");

    $("#empty").hidden = rows.length > 0;
  }

  function renderFootnote() {
    var notes = state.module.notes || [];
    $("#footnote").textContent = notes.join("  ");
  }

  /* ---------- 详情抽屉 ---------- */

  function showDrawer() {
    $("#overlay").hidden = false;
    $("#drawer").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function hideDrawer() {
    $("#overlay").hidden = true;
    $("#drawer").hidden = true;
    document.body.style.overflow = "";
    state.currentRow = null;
  }

  function addEvent(rowId, text) {
    state.localEvents[rowId] = state.localEvents[rowId] || [];
    state.localEvents[rowId].unshift({ time: stamp(), text: text });
  }

  function openRow(id) {
    var row = (state.module.table.rows || []).filter(function (r) { return String(r.id) === String(id); })[0];
    if (!row) return;
    state.currentRow = row;
    var subtitle = row.house || row.product || row.customer || row.type || "";
    $("#drawer-eyebrow").textContent = (state.module.table.title || "详情") + (subtitle ? " · " + subtitle : "");
    $("#drawer-title").textContent = row.id;

    var actions = state.module.actions || [];
    $("#drawer-actions").innerHTML = actions.map(function (a) {
      return '<button class="btn ' + (a.style === "primary" ? "primary" : "ghost") + ' small" data-action="' + esc(a.key) + '">' + esc(a.label) + "</button>";
    }).join("");

    var detail = row.detail || { fields: [], timeline: [] };
    var fields = detail.fields || [];
    var timeline = (state.localEvents[row.id] || []).concat(detail.timeline || []);

    var html = "";
    if (fields.length) {
      html += '<section class="detail-section"><h3>档案</h3><dl class="field-grid">' +
        fields.map(function (f) {
          return '<div class="field"><dt>' + esc(f.label) + "</dt><dd>" + esc(f.value) + "</dd></div>";
        }).join("") + "</dl></section>";
    }
    if (timeline.length) {
      html += '<section class="detail-section"><h3>时间线</h3><ul class="timeline">' +
        timeline.map(function (t) {
          return "<li><time>" + esc(t.time) + "</time><p>" + esc(t.text) + "</p></li>";
        }).join("") + "</ul></section>";
    }
    $("#drawer-body").innerHTML = html || '<p class="empty">没有更多信息。</p>';
    showDrawer();
  }

  function openRole(id) {
    var role = (state.anc.roles || []).filter(function (r) { return r.id === id; })[0];
    if (!role) return;
    state.currentRow = null;
    $("#drawer-eyebrow").textContent = "岗位契约";
    $("#drawer-title").textContent = role.name + " · " + role.title;
    $("#drawer-actions").innerHTML = "";

    var list = function (items) {
      return "<ul>" + (items || []).map(function (item) { return "<li>" + esc(item) + "</li>"; }).join("") + "</ul>";
    };
    $("#drawer-body").innerHTML =
      '<section class="role-section detail-section"><h3>使命</h3><p>' + esc(role.mission) + "</p></section>" +
      '<section class="role-section detail-section"><h3>触发条件</h3><p>' + esc(role.trigger) + "</p></section>" +
      '<section class="role-section detail-section"><h3>输入</h3>' + list(role.inputs) + "</section>" +
      '<section class="role-section detail-section"><h3>输出</h3>' + list(role.outputs) + "</section>" +
      '<section class="role-section detail-section"><h3>交给谁</h3><p>' + esc(role.handoff) + "</p></section>" +
      '<dl class="role-facts"><div class="fact"><dt>SLA</dt><dd>' + esc(role.sla) + "</dd></div>" +
      '<div class="fact"><dt>人类门</dt><dd>' + esc(role.human_gate) + "</dd></div></dl>";
    showDrawer();
  }

  function runAction(key) {
    var row = state.currentRow;
    if (!row) return;
    var action = (state.module.actions || []).filter(function (a) { return a.key === key; })[0] || {};
    var label = action.label || "操作";

    if (key === "plan") {
      row.status = "待出栏";
      addEvent(row.id, label + "已提交，等待检疫与客户确认（演示）");
      toast("已生成出栏计划，状态更新为“待出栏”");
    } else if (key === "release") {
      row.status = "已放行";
      addEvent(row.id, "质检放行完成（演示）");
      toast("已放行，状态已更新");
    } else if (key === "start") {
      row.status = "生产中";
      addEvent(row.id, "工单已下达，进入生产（演示）");
      toast("工单已下达");
    } else if (key === "assign") {
      row.status = "处理中";
      addEvent(row.id, "已分配负责人（演示）");
      toast("已分配负责人");
    } else if (key === "resolve") {
      if (state.module.id === "customer_template") row.status = "已完成";
      addEvent(row.id, "异常已标记处理（演示）");
      toast("已标记处理，演示环境不会真实派单");
    } else if (key === "export" || key === "label") {
      toast(label + "：演示环境未生成真实文件");
    } else {
      addEvent(row.id, label + "（演示）");
      toast(label + "已记录（演示）");
    }

    renderTable();
    openRow(row.id);
  }

  /* ---------- 演示脚本 ---------- */

  function openScript() {
    var steps = state.module.demo_script || [];
    if (!steps.length) {
      toast("这个模块还没有配置演示脚本", "warn");
      return;
    }
    state.scriptIndex = 0;
    $("#modal").hidden = false;
    document.body.style.overflow = "hidden";
    renderScript();
  }

  function renderScript() {
    var steps = state.module.demo_script || [];
    var step = steps[state.scriptIndex];
    if (!step) return;
    $("#script-body").innerHTML =
      '<div class="script-step"><p class="time">' + esc(step.time || "") + "</p>" +
      "<h3>" + esc(step.title || "") + "</h3>" +
      '<p class="script-say">' + esc(step.say || "") + "</p>" +
      '<p class="script-do">动作：' + esc(step.do || "") + "</p></div>";
    $("#script-progress").textContent = (state.scriptIndex + 1) + " / " + steps.length;
    $("#script-prev").disabled = state.scriptIndex === 0;
    $("#script-next").textContent = state.scriptIndex === steps.length - 1 ? "结束" : "下一步";
  }

  function closeScript() {
    $("#modal").hidden = true;
    document.body.style.overflow = "";
  }

  /* ---------- ANC ---------- */

  function renderAnc() {
    var anc = state.anc;
    if (!anc) return;
    $("#anc-name").textContent = anc.name || "";
    $("#anc-tagline").textContent = anc.tagline || "";
    $("#anc-assumption").innerHTML = "<strong>待确认假设</strong>　" + esc(anc.assumption || "");
    $("#anc-metrics").innerHTML = (anc.metrics || []).map(function (m) {
      return '<article class="kpi"><p class="kpi-label">' + esc(m.label) + "</p>" +
        '<p class="kpi-value">' + esc(m.value) + "</p>" +
        '<p class="kpi-delta flat">' + esc(m.hint || "") + "</p></article>";
    }).join("");
    $("#stage-count").textContent = (anc.stages || []).length + " 步 · " + (anc.stages || []).reduce(function (sum, s) { return sum + parseMinutes(s.duration); }, 0) + " 分钟";
    state.ancStatus = (anc.stages || []).map(function () { return "idle"; });
    renderStages();
    renderGates();
    renderRoles();
    $("#principles").innerHTML = (anc.principle || []).map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("");
    renderTimer();
  }

  function renderStages() {
    var stages = state.anc.stages || [];
    $("#stages").innerHTML = stages.map(function (stage, index) {
      var status = state.ancStatus[index] || "idle";
      return '<div class="stage ' + status + '">' +
        '<span class="stage-index">' + (index + 1) + "</span>" +
        "<div><p class=\"stage-name\">" + esc(stage.name) + "</p>" +
        '<p class="stage-meta">' + esc(stage.owner) + " 主责 · " + esc(stage.backup) + " 备份</p>" +
        '<p class="stage-artifact">产物：<code>' + esc(stage.artifact) + "</code> · " + esc(stage.done) + "</p>" +
        (stage.gate ? '<span class="stage-gate">人类门：' + esc(stage.gate) + "</span>" : "") +
        "</div>" +
        '<span class="stage-time">' + esc(stage.duration) + "</span></div>";
    }).join("");
  }

  function runAnc() {
    if (state.ancTimer) {
      clearInterval(state.ancTimer);
      state.ancTimer = null;
    }
    state.ancStatus = (state.anc.stages || []).map(function () { return "idle"; });
    var stages = state.anc.stages || [];
    var index = 0;
    $("#btn-run").textContent = "运行中…";
    var tick = function () {
      if (index > 0) state.ancStatus[index - 1] = "done";
      if (index >= stages.length) {
        clearInterval(state.ancTimer);
        state.ancTimer = null;
        renderStages();
        $("#btn-run").textContent = "再跑一单";
        toast("一单跑完：" + stages.length + " 个产物，3 个人类门");
        return;
      }
      state.ancStatus[index] = "active";
      if (stages[index].gate) toast("人类门：" + stages[index].gate, "warn");
      renderStages();
      index += 1;
    };
    tick();
    state.ancTimer = setInterval(tick, 900);
  }

  function renderGates() {
    $("#gates").innerHTML = (state.anc.human_gates || []).map(function (gate) {
      return '<div class="gate"><strong>' + esc(gate.name) + "</strong>" +
        "<p>" + esc(gate.when) + " · " + esc(gate.decision) + "</p>" +
        "<em>由 " + esc(gate.owner) + " 拍板</em></div>";
    }).join("");
  }

  function renderRoles() {
    $("#roles").innerHTML = (state.anc.roles || []).map(function (role) {
      return '<button class="role-card" data-role="' + esc(role.id) + '">' +
        '<p class="role-name">' + esc(role.name) + "</p>" +
        '<p class="role-title">' + esc(role.title) + "</p>" +
        '<p class="role-mission">' + esc(role.mission) + "</p></button>";
    }).join("");
  }

  /* ---------- 演练控制台 ---------- */

  function renderDrillStages() {
    var stages = (state.anc && state.anc.stages) || [];
    var drill = state.drill;
    $("#drill-stages").innerHTML = stages.map(function (stage, index) {
      var current = index === drill.index;
      var over = current && drill.stageElapsed > parseMinutes(stage.duration) * 60;
      return '<div class="drill-stage' + (current ? " current" : "") + (over ? " over" : "") + '">' +
        "<span>" + (index + 1) + ". " + esc(stage.name) + "</span>" +
        "<span>" + (current ? clock(drill.stageElapsed) + " / " : "") + esc(stage.duration) + "</span></div>";
    }).join("");
  }

  function renderTimer() {
    var stages = (state.anc && state.anc.stages) || [];
    var drill = state.drill;
    var stage = stages[drill.index];
    var total = stages.reduce(function (sum, s) { return sum + parseMinutes(s.duration); }, 0) * 60;
    $("#timer-stage").textContent = stage ? stage.name : "已完成";
    $("#timer-clock").textContent = clock(drill.stageElapsed);
    $("#timer-target").textContent = stage ? "本阶段目标 " + parseMinutes(stage.duration) + " 分钟 · 已用 " + clock(drill.stageElapsed) : "全部阶段已完成";
    $("#timer-elapsed-label").textContent = "总用时 " + clock(drill.elapsed) + " / " + clock(total);
    $("#timer-bar").style.width = total ? Math.min(100, drill.elapsed / total * 100) + "%" : "0%";
    var finished = drill.index >= stages.length;
    $("#btn-timer").textContent = finished ? "重新演练" : drill.running ? "暂停演练" : (drill.elapsed ? "继续演练" : "开始演练");
    renderDrillStages();
  }

  function startTimer() {
    var drill = state.drill;
    if (drill.index >= ((state.anc && state.anc.stages) || []).length) resetTimer();
    if (drill.running) {
      clearInterval(drill.timer);
      drill.running = false;
      renderTimer();
      return;
    }
    drill.running = true;
    drill.warned = false;
    drill.timer = setInterval(function () {
      drill.elapsed += 1;
      drill.stageElapsed += 1;
      var stages = (state.anc && state.anc.stages) || [];
      var stage = stages[drill.index];
      if (stage && !drill.warned && drill.stageElapsed > parseMinutes(stage.duration) * 60) {
        drill.warned = true;
        toast("“" + stage.name + "”已超出目标时间，考虑砍范围", "warn");
      }
      renderTimer();
    }, 1000);
    renderTimer();
  }

  function nextStage() {
    var stages = (state.anc && state.anc.stages) || [];
    var drill = state.drill;
    if (drill.index >= stages.length - 1) {
      clearInterval(drill.timer);
      drill.running = false;
      drill.index = stages.length;
      renderTimer();
      toast("演练结束：总用时 " + clock(drill.elapsed));
      return;
    }
    drill.index += 1;
    drill.stageElapsed = 0;
    drill.warned = false;
    renderTimer();
  }

  function resetTimer() {
    var drill = state.drill;
    clearInterval(drill.timer);
    drill.running = false;
    drill.index = 0;
    drill.elapsed = 0;
    drill.stageElapsed = 0;
    drill.warned = false;
    renderTimer();
  }

  var CHECKS = [
    "15 分钟内完成需求捕获单，拿到 1 个核心对象",
    "30 分钟内收敛为 1 个对象 + 4 个指标 + 1 个动作",
    "20 分钟内造出 8-12 行数据 + 3 条异常",
    "模块替换从复制到刷新 ≤ 15 分钟",
    "8 分钟演示不超过 1 次可恢复卡顿",
    "断网、换端口、JSON 写坏，5 分钟内恢复",
    "演示收口能说出客户的下一步动作",
    "复盘写入客户记忆卡，或明确回退到本地文件"
  ];

  function renderChecklist() {
    $("#checklist").innerHTML = CHECKS.map(function (text, index) {
      return '<label class="check" data-check="' + index + '"><input type="checkbox"><span>' + esc(text) + "</span></label>";
    }).join("");
    updateChecklistCount();
  }

  function updateChecklistCount() {
    var total = CHECKS.length;
    var done = $$("#checklist input:checked").length;
    $("#check-count").textContent = done + " / " + total;
  }

  /* ---------- 视图与事件 ---------- */

  function switchView(name) {
    var views = ["business", "anc", "drill"];
    if (views.indexOf(name) < 0) name = "business";
    $$(".tab").forEach(function (tab) {
      tab.classList.toggle("active", tab.dataset.view === name);
    });
    views.forEach(function (view) {
      $("#view-" + view).hidden = view !== name;
    });
    if (history.replaceState) history.replaceState(null, "", "#" + name);
    window.scrollTo(0, 0);
  }

  function bindEvents() {
    $("#module-select").addEventListener("change", function (event) {
      loadModule(event.target.value).catch(function (err) { toast(err.message, "error"); });
    });

    $("#btn-refresh").addEventListener("click", function () {
      if (!state.module) return;
      loadModule(state.module.id).then(function () {
        toast("已重新读取 " + state.module.id + "，改完 JSON 刷新即可");
      }).catch(function (err) { toast(err.message, "error"); });
    });

    $("#search").addEventListener("input", function (event) {
      state.query = event.target.value;
      renderTable();
    });

    $("#filters").addEventListener("click", function (event) {
      var chip = event.target.closest("[data-filter-key]");
      if (!chip) return;
      state.filters[chip.dataset.filterKey] = chip.dataset.filterValue;
      renderFilters();
      renderTable();
    });

    $("#table-body").addEventListener("click", function (event) {
      var tr = event.target.closest("tr[data-id]");
      if (tr) openRow(tr.dataset.id);
    });

    $("#table-body").addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      var tr = event.target.closest("tr[data-id]");
      if (tr) {
        event.preventDefault();
        openRow(tr.dataset.id);
      }
    });

    $("#drawer-close").addEventListener("click", hideDrawer);
    $("#overlay").addEventListener("click", hideDrawer);
    $("#drawer-actions").addEventListener("click", function (event) {
      var btn = event.target.closest("[data-action]");
      if (btn) runAction(btn.dataset.action);
    });

    $("#btn-script").addEventListener("click", openScript);
    $("#modal-close").addEventListener("click", closeScript);
    $("#script-prev").addEventListener("click", function () {
      if (state.scriptIndex > 0) {
        state.scriptIndex -= 1;
        renderScript();
      }
    });
    $("#script-next").addEventListener("click", function () {
      var steps = state.module.demo_script || [];
      if (state.scriptIndex >= steps.length - 1) closeScript();
      else {
        state.scriptIndex += 1;
        renderScript();
      }
    });
    $("#modal").addEventListener("click", function (event) {
      if (event.target === $("#modal")) closeScript();
    });

    $("#btn-run").addEventListener("click", runAnc);
    $("#roles").addEventListener("click", function (event) {
      var card = event.target.closest("[data-role]");
      if (card) openRole(card.dataset.role);
    });

    $("#btn-timer").addEventListener("click", startTimer);
    $("#btn-next").addEventListener("click", nextStage);
    $("#btn-reset").addEventListener("click", resetTimer);

    $("#checklist").addEventListener("change", function (event) {
      var label = event.target.closest(".check");
      if (label) label.classList.toggle("checked", event.target.checked);
      updateChecklistCount();
    });

    $("#btn-copy").addEventListener("click", function () {
      var text = $("#copy-command").textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast("命令已复制"); }, function () { toast("复制失败，请手动选择", "warn"); });
      } else {
        toast("请手动选择命令复制", "warn");
      }
    });

    $$(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () { switchView(tab.dataset.view); });
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!$("#modal").hidden) closeScript();
      else if (!$("#drawer").hidden) hideDrawer();
    });
  }

  function showFatal(error) {
    var el = $("#fatal");
    el.hidden = false;
    el.textContent = "无法加载演示数据：" + error.message + "。检查 modules/*.json 是否为合法 JSON，或在项目目录重新执行 python3 serve.py。";
  }

  function boot() {
    $("#today").textContent = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "short" }).format(new Date());
    bindEvents();
    renderChecklist();

    var hash = (location.hash || "").replace("#", "");
    if (["anc", "drill"].indexOf(hash) >= 0) switchView(hash);

    getJSON("/api/modules").then(function (data) {
      state.modules = data.modules || [];
      if (!state.modules.length) throw new Error("modules/ 下没有可用场景");
      if (data.warnings && data.warnings.length) toast(data.warnings[0], "warn");
      renderModuleSelect();
      var preferred = state.modules.filter(function (m) { return m.id === "pig_farm"; })[0] || state.modules[0];
      return loadModule(preferred.id);
    }).then(function () {
      return getJSON("/api/anc");
    }).then(function (anc) {
      state.anc = anc;
      renderAnc();
    }).catch(function (error) {
      showFatal(error);
    });
  }

  boot();
})();
