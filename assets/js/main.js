/* ============================================================
   JKTS Reproduction — interactions & charts
   ============================================================ */
(function () {
  'use strict';

  /* ---------- Theme ---------- */
  var root = document.documentElement;
  var stored = null;
  try { stored = localStorage.getItem('jkts-theme'); } catch (e) {}
  var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  setTheme(stored || (prefersDark ? 'dark' : 'light'));

  function setTheme(t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem('jkts-theme', t); } catch (e) {}
  }
  var toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      setTheme(next);
      // recolor charts on theme change
      if (window.__jktsRenderCharts) window.__jktsRenderCharts();
    });
  }

  /* ---------- Nav: scrolled state, burger, active link ---------- */
  var nav = document.getElementById('nav');
  var burger = document.getElementById('navBurger');
  var links = document.querySelector('.nav-links');

  window.addEventListener('scroll', function () {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 8);
  }, { passive: true });

  if (burger && links) {
    burger.addEventListener('click', function () { links.classList.toggle('open'); });
    links.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { links.classList.remove('open'); });
    });
  }

  // Active section highlighting
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id], #about'));
  var navAnchors = links ? Array.prototype.slice.call(links.querySelectorAll('a')) : [];
  var spy = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) {
        var id = en.target.id;
        navAnchors.forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('href') === '#' + id);
        });
      }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach(function (s) { spy.observe(s); });

  /* ---------- Scroll reveal ---------- */
  var revealObs = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('visible'); revealObs.unobserve(en.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(function (el) { revealObs.observe(el); });

  /* ---------- Animated stat counters ---------- */
  var statObs = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      animateCount(en.target);
      statObs.unobserve(en.target);
    });
  }, { threshold: 0.5 });
  document.querySelectorAll('.stat-num[data-count]').forEach(function (el) { statObs.observe(el); });

  function animateCount(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var suffix = el.getAttribute('data-suffix') || '';
    var decimals = (String(target).split('.')[1] || '').length;
    var dur = 1100, start = performance.now();
    function step(now) {
      var p = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var val = (target * eased).toFixed(decimals);
      el.innerHTML = val + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ============================================================
     CHARTS
     ============================================================ */
  if (typeof Chart === 'undefined') return;

  Chart.defaults.font.family = "'Inter', system-ui, sans-serif";
  Chart.defaults.font.size = 12;

  var charts = {};

  function css(varName) {
    return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  }
  function palette() {
    return {
      text: css('--text'),
      soft: css('--text-soft'),
      muted: css('--muted'),
      grid: css('--border'),
      surface: css('--surface'),
      brand: css('--brand'),
      brand2: css('--brand-2'),
      brand3: css('--brand-3'),
      good: css('--good'),
      bad: css('--bad'),
      up: css('--up'),
      down: css('--down'),
      warn: css('--warn')
    };
  }
  function alpha(hex, a) {
    // hex may be #rrggbb
    var c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(function (x){return x+x;}).join('');
    var r = parseInt(c.substr(0,2),16), g = parseInt(c.substr(2,2),16), b = parseInt(c.substr(4,2),16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  // ---- Data (authoritative) ----
  var reproLabels = ['methane','methanol','ethane','propane','ethanol','acetaldehyde','propionaldehyde','1-propanol'];
  var reproVals   = [1.01, 1.01, 1.53, 0.71, 0.052, 0.032, 0.050, 0.091];
  var reproClean  = [true, true, true, true, false, false, false, false];

  var threeLabels = ['methane','ethane','propane','methanol','ethanol','1-propanol','acetaldehyde','propionaldehyde'];
  var oursVals  = [3.49e-15, 6.90e-14, 4.32e-13, 1.23e-13, 5.15e-13, 6.07e-13, 1.92e-12, 2.65e-12];
  var paperVals = [2.28e-15, 2.99e-14, 4.05e-13, 8.07e-14, 6.51e-12, 4.43e-12, 3.93e-11, 3.56e-11];
  var expVals   = [6.68e-15, 2.49e-13, 1.11e-12, 8.78e-13, 3.33e-12, 5.86e-12, 1.49e-11, 1.99e-11];

  var divLabels = ['methane','ethane','propane','methanol','formaldehyde','ethanol','acetaldehyde','propionaldehyde','1-propanol'];
  var divVals   = [0.34, 0.12, 0.36, 0.09, 0.31, 1.96, 2.64, 1.79, 0.76];

  var basisLabels = ['TZ','QZ','5Z','CBS (crude)'];
  var basisVals   = [2.083, 2.175, 2.304, 2.44];

  function renderCharts() {
    Object.keys(charts).forEach(function (k) { if (charts[k]) charts[k].destroy(); });
    var p = palette();

    /* ---- Result 1: reproduction ratio ---- */
    (function () {
      var el = document.getElementById('chartRepro'); if (!el) return;
      charts.repro = new Chart(el, {
        type: 'bar',
        data: {
          labels: reproLabels,
          datasets: [{
            label: 'ours / paper',
            data: reproVals,
            backgroundColor: reproVals.map(function (_, i) { return reproClean[i] ? alpha(p.good, .82) : alpha(p.bad, .82); }),
            borderColor: reproVals.map(function (_, i) { return reproClean[i] ? p.good : p.bad; }),
            borderWidth: 1.5, borderRadius: 6, maxBarThickness: 64
          }]
        },
        options: baseOpts(p, {
          logY: true,
          yTitle: 'ratio  (ours / paper)',
          tip: function (ctx) { return ' ' + ctx.parsed.y.toFixed(3) + '× of paper'; }
        })
      });
    })();

    /* ---- Result 2: three-way log bars ---- */
    (function () {
      var el = document.getElementById('chartThreeWay'); if (!el) return;
      charts.three = new Chart(el, {
        type: 'bar',
        data: {
          labels: threeLabels,
          datasets: [
            mkSet('Ours', oursVals, p.brand),
            mkSet('Paper', paperVals, p.brand3),
            mkSet('Experiment', expVals, p.warn)
          ]
        },
        options: baseOpts(p, {
          logY: true,
          legend: true,
          yTitle: 'k(298 K)  /  cm³ molecule⁻¹ s⁻¹',
          tip: function (ctx) { return ' ' + ctx.dataset.label + ': ' + ctx.parsed.y.toExponential(2); }
        })
      });
      function mkSet(label, data, color) {
        return { label: label, data: data, backgroundColor: alpha(color, .8), borderColor: color, borderWidth: 1.2, borderRadius: 5, maxBarThickness: 34 };
      }
    })();

    /* ---- Result 3: diverging paper/exp ratio ---- */
    (function () {
      var el = document.getElementById('chartDiverge'); if (!el) return;
      // log ratio so 1.0 sits at center; color by over/under
      charts.div = new Chart(el, {
        type: 'bar',
        data: {
          labels: divLabels,
          datasets: [{
            label: 'paper / experiment',
            data: divVals.map(function (v) { return Math.log10(v); }),
            rawVals: divVals,
            backgroundColor: divVals.map(function (v) { return v >= 1 ? alpha(p.up, .82) : alpha(p.down, .82); }),
            borderColor: divVals.map(function (v) { return v >= 1 ? p.up : p.down; }),
            borderWidth: 1.4, borderRadius: 5, maxBarThickness: 30
          }]
        },
        options: baseOpts(p, {
          indexAxis: 'y',
          yTitle: '',
          xTitle: 'log₁₀( paper / experiment )   —   left = under, right = over',
          centerZero: true,
          tip: function (ctx) {
            var raw = ctx.dataset.rawVals[ctx.dataIndex];
            return ' ' + raw.toFixed(2) + '× experiment (' + (raw >= 1 ? 'over' : 'under') + ')';
          }
        })
      });
    })();

    /* ---- Result 4: basis-set barrier trend ---- */
    (function () {
      var el = document.getElementById('chartBasis'); if (!el) return;
      charts.basis = new Chart(el, {
        type: 'line',
        data: {
          labels: basisLabels,
          datasets: [{
            label: 'barrier  /  kcal mol⁻¹',
            data: basisVals,
            fill: true,
            backgroundColor: alpha(p.brand2, .14),
            borderColor: p.brand,
            pointBackgroundColor: basisLabels.map(function (l) { return l.indexOf('CBS') === 0 ? p.warn : p.brand; }),
            pointBorderColor: p.surface,
            pointBorderWidth: 2,
            pointRadius: 6, pointHoverRadius: 8,
            borderWidth: 2.5, tension: .3
          }]
        },
        options: baseOpts(p, {
          legend: false,
          yTitle: 'barrier  /  kcal mol⁻¹',
          tip: function (ctx) { return ' ' + ctx.parsed.y.toFixed(3) + ' kcal/mol'; },
          ySoftMin: 1.9
        })
      });
    })();
  }

  // ---- shared option builder ----
  function baseOpts(p, o) {
    o = o || {};
    var opts = {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: o.indexAxis || 'x',
      animation: { duration: 1100, easing: 'easeOutQuart' },
      plugins: {
        legend: {
          display: !!o.legend,
          labels: { color: p.soft, usePointStyle: true, pointStyle: 'rectRounded', padding: 16, font: { size: 12.5, weight: '500' } }
        },
        tooltip: {
          backgroundColor: p.surface,
          titleColor: p.text,
          bodyColor: p.soft,
          borderColor: p.grid,
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          displayColors: true,
          callbacks: { label: o.tip || undefined }
        }
      },
      scales: {}
    };

    var valAxis = o.indexAxis === 'y' ? 'x' : 'y';
    var catAxis = o.indexAxis === 'y' ? 'y' : 'x';

    // value axis
    opts.scales[valAxis] = {
      type: o.logY ? 'logarithmic' : 'linear',
      grid: { color: alphaGrid(p.grid), drawBorder: false },
      ticks: {
        color: p.muted,
        callback: function (v) {
          if (o.logY) {
            var l = Math.log10(v);
            if (Math.abs(l - Math.round(l)) < 1e-6) return '1e' + Math.round(l);
            return '';
          }
          return v;
        }
      },
      title: { display: !!(valAxis === 'y' ? o.yTitle : o.xTitle), text: (valAxis === 'y' ? o.yTitle : o.xTitle), color: p.soft, font: { size: 12, weight: '600' } }
    };
    if (o.centerZero) {
      // log10 span; data ranges ~ -1.05..0.42, keep 1.0 (=log 0) centered-ish
      opts.scales[valAxis].min = -1.2;
      opts.scales[valAxis].max = 0.6;
      opts.scales[valAxis].grid.color = function (c) { return c.tick && c.tick.value === 0 ? p.muted : alphaGrid(p.grid); };
      opts.scales[valAxis].grid.lineWidth = function (c) { return c.tick && c.tick.value === 0 ? 2 : 1; };
    }
    if (o.ySoftMin !== undefined) opts.scales[valAxis].suggestedMin = o.ySoftMin;

    // category axis
    opts.scales[catAxis] = {
      grid: { display: false, drawBorder: false },
      ticks: { color: p.soft, font: { size: 11.5, weight: '500' }, maxRotation: 40, minRotation: 0 }
    };

    return opts;
  }

  function alphaGrid(hex) {
    try { return alpha(hex, 0.55); } catch (e) { return hex; }
  }

  // expose for theme switch
  window.__jktsRenderCharts = renderCharts;
  renderCharts();

})();
