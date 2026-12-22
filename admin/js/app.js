/* global layui */
layui.use(['form', 'table', 'layer'], function () {
  var form = layui.form;
  var table = layui.table;
  var layer = layui.layer;

  var titles = {
    dashboard: '概览',
    settings: '系统设置',
    locations: '地区管理',
    logs: '拉取日志',
    apidocs: 'API调用方法',
  };

  function api(url, options) {
    options = options || {};
    var headers = Object.assign({}, options.headers || {});
    var body;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    return fetch(url, {
      headers: headers,
      method: options.method || 'GET',
      body: body,
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.message || ('请求失败 ' + res.status));
        }
        return data;
      });
    });
  }

  var isDesktop = !!(window.weatherDesktop && window.weatherDesktop.isDesktop);

  function applyAccessMode() {
    document.body.classList.toggle('is-desktop', isDesktop);
    document.body.classList.toggle('is-web', !isDesktop);
    document.querySelectorAll('.menu-item').forEach(function (el) {
      var view = el.getAttribute('data-view');
      if (isDesktop) {
        el.classList.toggle('hidden', view === 'locations');
      } else {
        el.classList.toggle('hidden', view !== 'locations');
      }
    });
  }

  function switchView(name) {
    if (isDesktop && name === 'locations') name = 'dashboard';
    if (!isDesktop && name !== 'locations') name = 'locations';
    document.querySelectorAll('.menu-item').forEach(function (el) {
      el.classList.toggle('active', el.getAttribute('data-view') === name);
    });
    document.querySelectorAll('.view').forEach(function (el) {
      el.classList.toggle('hidden', el.id !== 'view-' + name);
    });
    document.getElementById('view-title').textContent = titles[name] || name;
    syncUsageDocButton(name === 'locations');
    if (name !== 'settings' && qweatherHelpIndex !== null) {
      layer.close(qweatherHelpIndex);
    }
    if (name === 'dashboard') loadStatus();
    if (name === 'settings') loadSettings();
    if (name === 'locations') reloadLocations();
    if (name === 'logs') reloadLogs();
    if (name === 'apidocs') loadApiDocs();
  }

  var usageDocIndex = null;

  function openUsageDoc() {
    if (usageDocIndex !== null) return;
    usageDocIndex = layer.open({
      type: 1,
      title: '使用文档',
      area: ['960px', '86%'],
      shadeClose: true,
      content: layui.$('#usage-doc'),
      end: function () {
        usageDocIndex = null;
        document.getElementById('usage-doc').style.display = 'none';
      },
    });
  }

  function syncUsageDocButton(isLocations) {
    var btn = document.getElementById('btn-add-location-help');
    btn.classList.toggle('hidden', !isLocations);
    if (!isLocations && usageDocIndex !== null) {
      layer.close(usageDocIndex);
    }
  }

  document.querySelectorAll('.menu-item').forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchView(btn.getAttribute('data-view'));
    });
  });

  applyAccessMode();

  document.getElementById('btn-add-location-help').addEventListener('click', function () {
    openUsageDoc();
  });

  var qweatherHelpIndex = null;

  function openQWeatherHelp() {
    if (qweatherHelpIndex !== null) return;
    qweatherHelpIndex = layer.open({
      type: 1,
      title: '配置方法',
      area: ['960px', '86%'],
      shadeClose: true,
      content: layui.$('#qweather-help'),
      end: function () {
        qweatherHelpIndex = null;
        document.getElementById('qweather-help').style.display = 'none';
      },
    });
  }

  document.getElementById('btn-qweather-help').addEventListener('click', function () {
    openQWeatherHelp();
  });

  function renderPills(listeners) {
    var box = document.getElementById('listener-pills');
    box.innerHTML = (listeners || [])
      .map(function (l) {
        return '<span class="pill">' + l.role + ': ' + l.url + '</span>';
      })
      .join('');
  }

  function formatUptime(sec) {
    sec = Number(sec) || 0;
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    if (h > 0) return h + '小时' + m + '分' + s + '秒';
    if (m > 0) return m + '分' + s + '秒';
    return s + '秒';
  }

  function renderServiceBadge(service, online) {
    var badge = document.getElementById('service-run-badge');
    var meta = document.getElementById('service-run-meta');
    if (!badge || !meta) return;
    if (online && service && service.running) {
      badge.className = 'run-badge is-up';
      badge.textContent = '运行中';
      meta.textContent =
        '已运行 ' +
        formatUptime(service.uptimeSec) +
        (service.pid ? ' · PID ' + service.pid : '');
    } else {
      badge.className = 'run-badge is-down';
      badge.textContent = '未运行';
      meta.textContent = '无法连接本地服务';
    }
  }

  function cronStatusLine(label, kind, info) {
    return (
      '<p class="cron-line">' +
      label +
      ' cron：<code>' +
      (info && info.cron ? info.cron : '-') +
      '</code> ' +
      (info && info.running ? '<span class="ok-text">执行中</span> ' : '') +
      '<button type="button" class="layui-btn layui-btn-xs layui-btn-normal btn-fetch-kind" data-kind="' +
      kind +
      '">刷新</button>' +
      '</p>'
    );
  }

  function loadStatus() {
    return api('/api/health')
      .then(function (res) {
        renderPills(res.listeners);
        renderServiceBadge(res.service, true);
        var s = res.scheduler || {};
        var html =
          cronStatusLine('实时天气', 'now', s.now) +
          cronStatusLine('每日预报', 'daily', s.daily) +
          cronStatusLine('空气质量', 'air', s.air) +
          cronStatusLine('天气预警', 'warning', s.warning);
        document.getElementById('dashboard-status').innerHTML = html;
      })
      .catch(function (err) {
        renderServiceBadge(null, false);
        throw err;
      });
  }

  document.getElementById('dashboard-status').addEventListener('click', function (e) {
    var btn = e.target.closest('.btn-fetch-kind');
    if (!btn) return;
    var kind = btn.getAttribute('data-kind');
    if (!kind) return;
    var loading = layer.load(2);
    api('/api/fetch/run', { method: 'POST', body: { kind: kind } })
      .then(function (res) {
        var r = (res.data && res.data[kind]) || { ok: 0, fail: 0 };
        layer.msg('已刷新：成功 ' + r.ok + ' / 失败 ' + r.fail);
        return loadStatus();
      })
      .catch(function (err) {
        layer.msg(err.message, { icon: 2 });
      })
      .finally(function () {
        layer.close(loading);
      });
  });

  function checkBindWarn(data) {
    var risky =
      data.admin_host === '0.0.0.0' ||
      data.api_host === '0.0.0.0' ||
      data.admin_host === '::' ||
      data.api_host === '::';
    document.getElementById('bind-warn').classList.toggle('show', !!risky);
  }

  var cronTimers = {};

  function setCronHint(hintId, valid, message) {
    var el = document.getElementById(hintId);
    if (!el) return;
    el.className = 'cron-hint ' + (valid ? 'is-ok' : 'is-err');
    el.textContent = message || '';
  }

  function validateCronInput(input, immediate) {
    var hintId = input.getAttribute('data-cron-hint');
    var expr = (input.value || '').trim();
    var key = hintId || input.name;

    if (cronTimers[key]) {
      clearTimeout(cronTimers[key]);
      cronTimers[key] = null;
    }

    var run = function () {
      if (!expr) {
        setCronHint(hintId, false, '请填写 cron 表达式');
        return Promise.resolve(false);
      }
      return api('/api/cron/validate?expr=' + encodeURIComponent(expr))
        .then(function (res) {
          setCronHint(hintId, !!res.valid, res.message);
          return !!res.valid;
        })
        .catch(function (err) {
          setCronHint(hintId, false, err.message || '校验失败');
          return false;
        });
    };

    if (immediate) {
      return run();
    }
    cronTimers[key] = setTimeout(function () {
      run();
    }, 280);
    return Promise.resolve(null);
  }

  function bindCronInputs() {
    document.querySelectorAll('.cron-input').forEach(function (input) {
      input.addEventListener('blur', function () {
        validateCronInput(input, true);
      });
      input.addEventListener('input', function () {
        validateCronInput(input, false);
      });
    });
  }

  function refreshAllCronHints() {
    return Promise.all(
      Array.prototype.map.call(document.querySelectorAll('.cron-input'), function (input) {
        return validateCronInput(input, true);
      })
    );
  }

  function loadSettings() {
    return api('/api/settings').then(function (res) {
      var data = res.data;
      renderPills(res.listeners);
      form.val('settings-form', {
        qweather_host: data.qweather_host,
        qweather_key: data.qweather_key,
        admin_host: data.admin_host,
        admin_port: data.admin_port,
        api_host: data.api_host,
        api_port: data.api_port,
        cron_now: data.cron_now,
        cron_daily: data.cron_daily,
        cron_air: data.cron_air,
        cron_warning: data.cron_warning,
        daily_days: data.daily_days,
        autostart: !!data.autostart,
      });
      checkBindWarn(data);
      form.render();
      refreshAllCronHints();
    });
  }

  form.on('submit(save-settings)', function (obj) {
    var field = obj.field;
    var body = {
      qweather_host: field.qweather_host,
      qweather_key: field.qweather_key,
      admin_host: field.admin_host,
      admin_port: Number(field.admin_port),
      api_host: field.api_host,
      api_port: Number(field.api_port),
      cron_now: field.cron_now,
      cron_daily: field.cron_daily,
      cron_air: field.cron_air,
      cron_warning: field.cron_warning,
      daily_days: Number(field.daily_days),
      autostart: field.autostart ? 1 : 0,
    };
    checkBindWarn(body);
    var loading = layer.load(2);
    refreshAllCronHints()
      .then(function (results) {
        if (results.some(function (ok) { return ok === false; })) {
          throw new Error('请先修正无效的 cron 表达式');
        }
        return api('/api/settings', { method: 'PUT', body: body });
      })
      .then(function (res) {
        layer.msg(res.listenRestarted ? '已保存，监听已重启' : '已保存');
        renderPills(res.listeners);
        if (res.listenRestarted) {
          var host = res.data.admin_host;
          if (host === '0.0.0.0' || host === '::') host = '127.0.0.1';
          var next = 'http://' + host + ':' + res.data.admin_port + '/';
          setTimeout(function () {
            location.href = next;
          }, 800);
        }
      })
      .catch(function (err) {
        layer.msg(err.message, { icon: 2 });
      })
      .finally(function () {
        layer.close(loading);
      });
    return false;
  });

  bindCronInputs();

  function formatFetchTime(value) {
    if (!value) return '<span class="fetch-time err-text">未获取</span>';
    return '<span class="fetch-time">' + value + '</span>';
  }

  function locationTableWidth() {
    var panel = document.getElementById('loc-table').parentElement;
    if (!panel) return undefined;
    var style = window.getComputedStyle(panel);
    var pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    return Math.max(960, Math.floor(panel.clientWidth - pad));
  }

  function reloadLocations() {
    api('/api/locations').then(function (res) {
      table.render({
        elem: '#loc-table',
        data: res.data,
        page: true,
        width: locationTableWidth(),
        cols: [
          [
            { field: 'id', title: 'ID', width: 70 },
            { field: 'name', title: '名称', minWidth: 110 },
            { field: 'location_id', title: 'weatherCode', minWidth: 120 },
            { field: 'adm1', title: '省', minWidth: 100 },
            { field: 'adm2', title: '市', minWidth: 100 },
            {
              field: 'fetched_now',
              title: '实时天气',
              minWidth: 190,
              templet: function (d) {
                return formatFetchTime(d.fetched_now);
              },
            },
            {
              field: 'fetched_daily',
              title: '每日预报',
              minWidth: 190,
              templet: function (d) {
                return formatFetchTime(d.fetched_daily);
              },
            },
            {
              field: 'fetched_air',
              title: '空气质量',
              minWidth: 190,
              templet: function (d) {
                return formatFetchTime(d.fetched_air);
              },
            },
            {
              field: 'fetched_warning',
              title: '天气预警',
              minWidth: 190,
              templet: function (d) {
                return formatFetchTime(d.fetched_warning);
              },
            },
            { fixed: 'right', title: '操作', toolbar: '#loc-bar', width: 330, minWidth: 330 },
          ],
        ],
      });
    });
  }

  function runLocationFetch(locationId, kind, label) {
    var loading = layer.load(2);
    api('/api/fetch/run', { method: 'POST', body: { kind: kind, locationId: locationId } })
      .then(function (res) {
        var r = (res.data && res.data[kind]) || { ok: 0, fail: 0 };
        layer.msg(label + '：成功 ' + r.ok + ' / 失败 ' + r.fail);
        reloadLocations();
      })
      .catch(function (err) {
        layer.msg(err.message, { icon: 2 });
      })
      .finally(function () {
        layer.close(loading);
      });
  }

  table.on('tool(loc-table)', function (obj) {
    var data = obj.data;
    if (obj.event === 'del') {
      layer.confirm('确认删除「' + data.name + '」？', function (index) {
        api('/api/locations/' + data.id, { method: 'DELETE' })
          .then(function () {
            layer.msg('已删除');
            reloadLocations();
          })
          .catch(function (err) {
            layer.msg(err.message, { icon: 2 });
          });
        layer.close(index);
      });
    }
    if (obj.event === 'fetch-all') {
      var loading = layer.load(2);
      api('/api/fetch/run', { method: 'POST', body: { kind: 'all', locationId: data.id } })
        .then(function (res) {
          var d = res.data || {};
          var now = d.now || { ok: 0, fail: 0 };
          var daily = d.daily || { ok: 0, fail: 0 };
          var air = d.air || { ok: 0, fail: 0 };
          var warning = d.warning || { ok: 0, fail: 0 };
          layer.msg(
            '全部刷新：实时 ' +
              now.ok +
              '/' +
              now.fail +
              '，预报 ' +
              daily.ok +
              '/' +
              daily.fail +
              '，空气 ' +
              air.ok +
              '/' +
              air.fail +
              '，预警 ' +
              warning.ok +
              '/' +
              warning.fail
          );
          reloadLocations();
        })
        .catch(function (err) {
          layer.msg(err.message, { icon: 2 });
        })
        .finally(function () {
          layer.close(loading);
        });
    }
    if (obj.event === 'fetch-now') {
      runLocationFetch(data.id, 'now', '实时天气');
    }
    if (obj.event === 'fetch-daily') {
      runLocationFetch(data.id, 'daily', '每日预报');
    }
    if (obj.event === 'fetch-air') {
      runLocationFetch(data.id, 'air', '空气质量');
    }
    if (obj.event === 'fetch-warning') {
      runLocationFetch(data.id, 'warning', '天气预警');
    }
  });

  var geoResults = [];

  function geoLabel(item) {
    var region = [item.adm1, item.adm2].filter(Boolean).join('-');
    return region ? item.name + '（' + region + '）' : item.name;
  }

  function hideGeoDropdown() {
    var box = document.getElementById('geo-dropdown');
    box.classList.add('hidden');
    box.innerHTML = '';
  }

  function showGeoDropdown(list) {
    var box = document.getElementById('geo-dropdown');
    geoResults = list || [];
    if (!geoResults.length) {
      box.innerHTML = '<li class="geo-empty">未找到匹配城市</li>';
      box.classList.remove('hidden');
      return;
    }
    box.innerHTML = geoResults
      .map(function (item, index) {
        return (
          '<li data-index="' +
          index +
          '" title="点击添加">' +
          geoLabel(item) +
          '</li>'
        );
      })
      .join('');
    box.classList.remove('hidden');
  }

  function addGeoLocation(item) {
    if (!item) return;
    var loading = layer.load(2);
    api('/api/locations', {
      method: 'POST',
      body: {
        name: item.name,
        location_id: item.id,
        lat: Number(item.lat),
        lon: Number(item.lon),
        adm1: item.adm1,
        adm2: item.adm2,
        country: item.country,
      },
    })
      .then(function (res) {
        var loc = res.data || {};
        document.getElementById('geo-keyword').value = '';
        hideGeoDropdown();
        reloadLocations();
        // 首次添加后立即拉取该城市四类天气
        return api('/api/fetch/run', {
          method: 'POST',
          body: { kind: 'all', locationId: loc.id },
        }).then(function (fetchRes) {
          var d = fetchRes.data || {};
          var now = d.now || { ok: 0, fail: 0 };
          var daily = d.daily || { ok: 0, fail: 0 };
          var air = d.air || { ok: 0, fail: 0 };
          var warning = d.warning || { ok: 0, fail: 0 };
          layer.msg(
            '已添加 ' +
              geoLabel(item) +
              '，实时 ' +
              now.ok +
              '/' +
              now.fail +
              '，预报 ' +
              daily.ok +
              '/' +
              daily.fail +
              '，空气 ' +
              air.ok +
              '/' +
              air.fail +
              '，预警 ' +
              warning.ok +
              '/' +
              warning.fail
          );
          reloadLocations();
        });
      })
      .catch(function (err) {
        layer.msg(err.message, { icon: 2 });
      })
      .finally(function () {
        layer.close(loading);
      });
  }

  function runGeoSearch() {
    var q = document.getElementById('geo-keyword').value.trim();
    if (!q) {
      layer.msg('请输入城市名');
      return;
    }
    var loading = layer.load(2);
    api('/api/geo/lookup?q=' + encodeURIComponent(q))
      .then(function (res) {
        showGeoDropdown(res.data || []);
      })
      .catch(function (err) {
        hideGeoDropdown();
        layer.msg(err.message, { icon: 2 });
      })
      .finally(function () {
        layer.close(loading);
      });
  }

  document.getElementById('btn-geo-search').addEventListener('click', runGeoSearch);
  document.getElementById('geo-keyword').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      runGeoSearch();
    }
    if (e.key === 'Escape') {
      hideGeoDropdown();
    }
  });
  document.getElementById('geo-dropdown').addEventListener('click', function (e) {
    var li = e.target.closest('li[data-index]');
    if (!li) return;
    var index = Number(li.getAttribute('data-index'));
    addGeoLocation(geoResults[index]);
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.geo-search-wrap') && !e.target.closest('#btn-geo-search')) {
      hideGeoDropdown();
    }
  });

  function reloadLogs() {
    api('/api/logs?limit=5000').then(function (res) {
      table.render({
        elem: '#log-table',
        data: res.data,
        page: true,
        cols: [
          [
            { field: 'id', title: 'ID', width: 70 },
            { field: 'created_at', title: '时间', width: 170 },
            {
              field: 'kind',
              title: '类型',
              width: 90,
              templet: function (d) {
                var map = { now: '实时', daily: '预报', air: '空气', warning: '预警' };
                return map[d.kind] || d.kind;
              },
            },
            { field: 'location_name', title: '地区', width: 120 },
            {
              field: 'success',
              title: '结果',
              width: 80,
              templet: function (d) {
                return d.success
                  ? '<span class="ok-text">成功</span>'
                  : '<span class="err-text">失败</span>';
              },
            },
            { field: 'duration_ms', title: '耗时ms', width: 90 },
            { field: 'message', title: '信息' },
          ],
        ],
      });
    });
  }

  document.getElementById('btn-reload-logs').addEventListener('click', reloadLogs);
  document.getElementById('btn-refresh-status').addEventListener('click', loadStatus);
  document.getElementById('btn-restart-service').addEventListener('click', function () {
    layer.confirm('将重启 HTTP 监听与定时任务，管理页可能短暂断开，是否继续？', function (index) {
      layer.close(index);
      var loading = layer.load(2);
      api('/api/service/restart', { method: 'POST', body: {} })
        .then(function (res) {
          layer.msg(res.message || '正在重启…');
          setTimeout(function () {
            loadStatus()
              .then(function () {
                layer.msg('服务已恢复');
              })
              .catch(function () {
                layer.msg('重启后暂未连上，请稍后点「刷新状态」', { icon: 0 });
              })
              .finally(function () {
                layer.close(loading);
              });
          }, 900);
        })
        .catch(function (err) {
          layer.close(loading);
          layer.msg(err.message, { icon: 2 });
        });
    });
  });
  document.getElementById('btn-refresh-all').addEventListener('click', function () {
    var loading = layer.load(2);
    api('/api/fetch/run', { method: 'POST', body: { kind: 'all' } })
      .then(function (res) {
        layer.msg('完成：' + JSON.stringify(res.data));
      })
      .catch(function (err) {
        layer.msg(err.message, { icon: 2 });
      })
      .finally(function () {
        layer.close(loading);
      });
  });

  // 监听表单 host 变化提示
  ['admin_host', 'api_host'].forEach(function (name) {
    var input = document.querySelector('[name="' + name + '"]');
    if (input) {
      input.addEventListener('input', function () {
        var data = form.val('settings-form');
        checkBindWarn(data);
      });
    }
  });

  var clearBtn = document.getElementById('btn-clear-data');
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      layer.confirm('确认清空数据库中的地区、天气数据和拉取日志？此操作不可恢复。', {
        title: '二次确认',
        btn: ['确认清空', '取消'],
      }, function (index) {
        layer.close(index);
        var loading = layer.load(2);
        api('/api/data/clear', { method: 'POST', body: {} })
          .then(function (res) {
            layer.msg(res.message || '已清空');
            if (isDesktop) loadStatus().catch(function () {});
          })
          .catch(function (err) {
            layer.msg(err.message, { icon: 2 });
          })
          .finally(function () {
            layer.close(loading);
          });
      });
    });
  }

  function loadApiDocs() {
    return api('/api/settings').then(function (res) {
      var host = (res.data && res.data.api_host) || '127.0.0.1';
      var port = (res.data && res.data.api_port) || 17881;
      var base = 'http://' + host + ':' + port;
      var baseEl = document.getElementById('api-docs-base');
      if (baseEl) baseEl.textContent = base;
      document.querySelectorAll('.api-example').forEach(function (el) {
        var path = el.getAttribute('data-path') || '';
        el.textContent = base + path.replace(/&amp;/g, '&');
      });
    });
  }

  var locationResizeTimer = null;
  window.addEventListener('resize', function () {
    var view = document.getElementById('view-locations');
    if (!view || view.classList.contains('hidden')) return;
    clearTimeout(locationResizeTimer);
    locationResizeTimer = setTimeout(reloadLocations, 150);
  });

  if (isDesktop) {
    switchView('dashboard');
  } else {
    switchView('locations');
  }
});
