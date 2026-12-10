/* IMO бэлтгэл – web app логик (офлайн, localStorage) */
(function () {
  'use strict';
  var META = window.IMO_META;            // {order, titles, fixes, version}
  var LESSONS = META.order;              // l00..l21
  var ORDER = ['prog', 'fixes'].concat(LESSONS);
  var TITLES = Object.assign({ prog: 'Миний явц ба давтлага', fixes: 'Засварын жагсаалт (R01–R34)' }, META.titles);
  var KEY = 'imo-kurs-v2';
  var DAY = 86400000;

  /* ---------- storage ---------- */
  var S = { ex: {}, done: {}, notes: {}, settings: { openSol: false } };
  try { var raw = localStorage.getItem(KEY); if (raw) S = Object.assign(S, JSON.parse(raw)); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} refreshProgress(); }

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); });
    if (html != null) e.innerHTML = html;
    return e;
  }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function fmtDate(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function h2Text(h) { return h.textContent.replace(/^\s*\d+\.\s*/, '').trim(); }

  /* ---------- nav ---------- */
  var sel = $('#lessonSelect');
  ORDER.forEach(function (s) {
    var o = document.createElement('option'); o.value = s;
    var n = /^l\d\d$/.test(s) ? parseInt(s.slice(1), 10) : 0;
    o.textContent = (n ? n + '. ' : '') + TITLES[s]; sel.appendChild(o);
  });
  sel.addEventListener('change', function () { location.hash = sel.value; });

  var fixByLesson = {};
  META.fixes.forEach(function (f) { (fixByLesson[f.l] = fixByLesson[f.l] || []).push(f); });
  $$('.navgroup a').forEach(function (a) {
    var f = fixByLesson[a.dataset.slug];
    if (f) a.lastElementChild.insertAdjacentHTML('beforeend', '<span class="fx" title="Засвар орсон">●' + f.length + '</span>');
  });

  /* ---------- static decorations ---------- */
  $$('.lesson-body table').forEach(function (t) {
    if (t.parentNode.classList.contains('table-wrap')) return;
    var w = el('div', { class: 'table-wrap' }); t.parentNode.insertBefore(w, t); w.appendChild(t);
  });
  $$('.lesson-body strong').forEach(function (b) { b.innerHTML = b.innerHTML.replace(/(★+)/g, '<span class="star">$1</span>'); });

  /* ---------- exercises: move hints under each problem, add status ---------- */
  function sectionNodes(h2) {
    var out = [], n = h2.nextElementSibling;
    while (n && n.tagName !== 'H2') { out.push(n); n = n.nextElementSibling; }
    return out;
  }
  function findH2(body, name) {
    return $$('h2', body).filter(function (h) { return h2Text(h) === name; })[0];
  }
  var EXLIST = [];   // {key, lesson, label, stars, node}

  function buildExercises(art) {
    var slug = art.dataset.slug, body = $('.lesson-body', art);
    [['Дасгал', 'Заавар'], ['Нэмэлт дасгал', 'Нэмэлт дасгалын заавар']].forEach(function (pair) {
      var hEx = findH2(body, pair[0]), hHint = findH2(body, pair[1]);
      if (!hEx) return;
      var hints = {};
      if (hHint) {
        var lis = []; sectionNodes(hHint).forEach(function (n) { if (/^(OL|UL)$/.test(n.tagName)) lis = lis.concat($$(':scope > li', n)); });
        lis.forEach(function (li, i) {
          var st = li.firstElementChild && li.firstElementChild.tagName === 'STRONG' ? li.firstElementChild.textContent.trim() : '';
          var m = st.match(/^(Н?\d+)\.?$/);
          var label = m ? m[1] : String(i + 1);
          if (m) li.firstElementChild.remove();
          hints[label] = li.innerHTML;
        });
        var note = el('p', { class: 'moved-note' }, 'Заавар бүрийг дасгалын доорх «Заавар харах» товчоор нээнэ.');
        sectionNodes(hHint).forEach(function (n) { n.remove(); });
        hHint.insertAdjacentElement('afterend', note);
        hHint.hidden = true; note.hidden = true;
      }
      var nodes = sectionNodes(hEx), cur = null;
      nodes.forEach(function (n) {
        var strong = n.tagName === 'P' && n.firstElementChild && n.firstElementChild.tagName === 'STRONG' ? n.firstElementChild.textContent : '';
        var m = strong.match(/^(★+)\s*(Н?\d+)/);
        if (m) {
          var key = slug + '-' + m[2];
          cur = el('div', { class: 'ex', id: 'ex-' + key, 'data-key': key });
          n.parentNode.insertBefore(cur, n); cur.appendChild(n);
          EXLIST.push({ key: key, lesson: slug, label: m[2], stars: m[1].length, node: cur, text: n.firstElementChild.textContent.replace(/^[★\s]*Н?\d+\.?\s*/,'').replace(/\.$/,'').trim() });
          if (hints[m[2]] != null) {
            var d = el('details', { class: 'reveal hint' });
            d.appendChild(el('summary', null, 'Заавар харах'));
            d.appendChild(el('div', { class: 'inner' }, hints[m[2]]));
            cur._hint = d;
          }
          return;
        }
        if (cur && n.tagName === 'ASIDE') { cur.appendChild(n); return; }
        cur = null;
      });
      EXLIST.filter(function (x) { return x.lesson === slug; }).forEach(function (x) {
        if (x.node._ctl) return;
        var c = x.node;
        if (c._hint) c.appendChild(c._hint);
        var ctl = el('div', { class: 'ex-ctl' },
          '<span class="lbl">Үр дүн:</span>' +
          '<button data-s="self" title="Заавар харалгүй бодсон">✓ Өөрөө бодсон</button>' +
          '<button data-s="hint" title="Заавар/бодолт харж бодсон">Заавартай</button>' +
          '<button data-s="fail" title="Одоохондоо чадсангүй">✗ Чадсангүй</button>' +
          '<button data-s="note" title="Тэмдэглэл">✎</button><span class="stamp"></span>');
        c.appendChild(ctl); c._ctl = ctl;
        var ta = el('textarea', { placeholder: 'Өөрийн тэмдэглэл: санаа, алдсан алхам, «өөрийн дүрэм»…', hidden: '' });
        ta.value = S.notes[x.key] || '';
        ta.addEventListener('input', function () { S.notes[x.key] = ta.value; save(); });
        c.appendChild(ta);
        ctl.addEventListener('click', function (ev) {
          var b = ev.target.closest('button'); if (!b) return;
          if (b.dataset.s === 'note') { ta.hidden = !ta.hidden; if (!ta.hidden) ta.focus(); return; }
          mark(x.key, b.dataset.s);
        });
        paintEx(x.key);
      });
    });
  }

  /* spaced review: hint/fail -> due +1 day; review successes 1,3,7 days; 3 successful reviews in a row = mastered */
  var STEPS = [1, 3, 7];
  function mark(key, s) {
    var r = S.ex[key] || { hist: [] }, now = Date.now();
    r.hist.push([now, s]); r.last = s; r.t = now;
    if (s === 'self') {
      if (r.inbook) {
        r.streak = (r.streak || 0) + 1;
        if (r.streak >= STEPS.length) { r.inbook = false; r.mastered = true; r.due = null; }
        else r.due = today() + STEPS[r.streak] * DAY;
      } else { r.mastered = true; }
    } else {
      r.inbook = true; r.mastered = false; r.streak = 0; r.due = today() + STEPS[0] * DAY;
    }
    S.ex[key] = r; save(); paintEx(key);
  }
  function paintEx(key) {
    var node = document.getElementById('ex-' + key); if (!node) return;
    var r = S.ex[key];
    node.classList.remove('st-self', 'st-hint', 'st-fail');
    $$('.ex-ctl button', node).forEach(function (b) { b.classList.toggle('on', !!r && b.dataset.s === r.last); });
    var stamp = $('.stamp', node);
    if (!r) { stamp.textContent = ''; return; }
    node.classList.add('st-' + r.last);
    stamp.textContent = r.mastered ? 'эзэмшсэн' : (r.due ? 'давтах: ' + fmtDate(r.due) : '');
  }

  /* ---------- examples: hide method & solution behind reveal ---------- */
  function buildExamples(art) {
    var body = $('.lesson-body', art);
    ['Жишээ бодлогууд', 'Нэмэлт жишээ бодлогууд'].forEach(function (name) {
      var h = findH2(body, name); if (!h) return;
      var nodes = sectionNodes(h), group = null, mode = null;
      function start(kind, before) {
        group = el('details', { class: 'reveal ' + kind });
        group.appendChild(el('summary', null, kind === 'sol' ? 'Бодолтыг харах' : 'Бодох арга / санааг харах'));
        var inner = el('div', { class: 'inner' });
        if (kind === 'sol') inner.appendChild(el('p', { class: 'hint-note' }, 'Эхлээд өөрөө 10–20 минут оролдоод дараа нь нээ.'));
        group.appendChild(inner);
        before.parentNode.insertBefore(group, before); mode = kind;
      }
      nodes.forEach(function (n) {
        var st = n.tagName === 'P' && n.firstElementChild && n.firstElementChild.tagName === 'STRONG' ? n.firstElementChild.textContent.trim() : '';
        if (/^H[34]$/.test(n.tagName)) { group = null; mode = null; return; }
        if (/^Сургамж/.test(st)) { group = null; mode = null; return; }
        if (/^(Бодох арга|Санаа)/.test(st)) { if (mode !== 'method') start('method', n); }
        else if (/^(Бодолт|Баталгаа)/.test(st)) { if (mode !== 'sol') start('sol', n); }
        if (group) group.lastElementChild.appendChild(n);
      });
      if (S.settings.openSol) $$('details.reveal.sol, details.reveal.method', body).forEach(function (d) { d.open = true; });
    });
  }

  /* ---------- per-lesson header: time estimate, fix chips, done box ---------- */
  function lessonMeta(art) {
    var slug = art.dataset.slug, head = $('.lesson-head', art);
    if (slug === 'l00') return;
    var clone = $('.lesson-body', art).cloneNode(true);
    $$('.math', clone).forEach(function (m) { m.remove(); });
    var words = clone.textContent.split(/\s+/).filter(Boolean).length;
    var maths = $$('.math', art).length;
    var examples = $$('details.reveal.sol', art).length;
    var readMin = Math.round(words / 70 + maths * 0.12 + examples * 3);
    var ex = EXLIST.filter(function (x) { return x.lesson === slug; });
    var exMin = ex.reduce(function (a, x) { return a + [0, 10, 25, 60][x.stars]; }, 0);
    var meta = el('p', { class: 'meta' },
      '<span>Унших, жишээ: ~' + readMin + ' мин</span><span>Дасгал ' + ex.length + ': ~' + Math.round(exMin / 60 * 10) / 10 + ' цаг</span><span class="exprog"></span>');
    head.appendChild(meta);
    var f = fixByLesson[slug];
    if (f) {
      var chips = el('div', { class: 'chips' });
      f.forEach(function (x) { chips.appendChild(el('a', { class: 'chip' + (x.s ? ' serious' : ''), href: '#' + slug + '/' + x.r, title: x.t }, x.r)); });
      head.appendChild(chips);
    }
    var box = el('div', { class: 'donebox' }, '<span class="dtxt"></span><button type="button"></button>');
    $('.lesson-body', art).appendChild(box);
    $('button', box).addEventListener('click', function () { S.done[slug] = !S.done[slug]; save(); paintDone(slug); });
    paintDone(slug);
  }
  function paintDone(slug) {
    var art = document.getElementById('art-' + slug); if (!art) return;
    var box = $('.donebox', art); if (!box) return;
    $('.dtxt', box).textContent = S.done[slug] ? '✓ Энэ хичээлийг дуусгасан.' : 'Онол, жишээг уншаад дасгалуудаа тэмдэглэсэн бол:';
    $('button', box).textContent = S.done[slug] ? 'Тэмдэглэгээг болиулах' : 'Хичээлийг дууссан гэж тэмдэглэх';
    var ex = EXLIST.filter(function (x) { return x.lesson === slug; });
    var solved = ex.filter(function (x) { var r = S.ex[x.key]; return r && (r.last === 'self' || r.mastered); }).length;
    var p = $('.exprog', art); if (p) p.textContent = 'Бодсон: ' + solved + '/' + ex.length;
  }

  /* ---------- progress / review page ---------- */
  function dueList() {
    var t = today() + DAY - 1;
    return EXLIST.filter(function (x) { var r = S.ex[x.key]; return r && r.inbook && r.due && r.due <= t; });
  }
  function bookList() { return EXLIST.filter(function (x) { var r = S.ex[x.key]; return r && r.inbook; }); }
  function exLink(x) {
    var n = parseInt(x.lesson.slice(1), 10);
    return '<a href="#' + x.lesson + '/ex-' + x.key + '">' + n + '-р хичээл · ' + x.label + '</a> <span class="empty">' + x.text.replace(/</g, '&lt;') + '</span>';
  }
  function renderProgress() {
    var art = document.getElementById('art-prog'), b = $('.lesson-body', art);
    var all = EXLIST.length, rec = EXLIST.map(function (x) { return S.ex[x.key]; });
    var self = rec.filter(function (r) { return r && r.mastered; }).length;
    var tried = rec.filter(Boolean).length;
    var book = bookList(), due = dueList();
    var doneL = LESSONS.filter(function (s) { return s !== 'l00' && S.done[s]; }).length;
    var rows = LESSONS.filter(function (s) { return s !== 'l00'; }).map(function (s) {
      var ex = EXLIST.filter(function (x) { return x.lesson === s; });
      var c = { self: 0, hint: 0, fail: 0 };
      ex.forEach(function (x) { var r = S.ex[x.key]; if (r) c[r.last]++; });
      return '<tr><td><a href="#' + s + '">' + parseInt(s.slice(1), 10) + '. ' + TITLES[s] + '</a></td><td>' + (S.done[s] ? '✓' : '') + '</td><td>' + ex.length + '</td><td>' + c.self + '</td><td>' + c.hint + '</td><td>' + c.fail + '</td></tr>';
    }).join('');
    b.innerHTML =
      '<div class="stats">' +
      '<div class="stat"><b>' + doneL + '/21</b><span>дууссан хичээл</span></div>' +
      '<div class="stat"><b>' + tried + '/' + all + '</b><span>оролдсон дасгал</span></div>' +
      '<div class="stat"><b>' + self + '</b><span>эзэмшсэн дасгал</span></div>' +
      '<div class="stat"><b>' + due.length + '</b><span>өнөөдөр давтах</span></div></div>' +
      '<h2>Өнөөдөр давтах</h2>' +
      (due.length ? '<ol>' + due.map(function (x) { return '<li>' + exLink(x) + '</li>'; }).join('') + '</ol>' : '<p class="empty">Өнөөдөр давтах дасгал алга.</p>') +
      '<h2>Давтлагын дэвтэр (' + book.length + ')</h2>' +
      '<p>«Заавартай» эсвэл «Чадсангүй» гэж тэмдэглэсэн дасгал энд орж, <strong>1 хоногийн</strong> дараа давтагдана. Дахин өөрөө бодвол <strong>3</strong>, дараа нь <strong>7</strong> хоногийн дараа; дараалан 3 удаа өөрөө бодвол «эзэмшсэн» болж дэвтрээс гарна. Дахин алдвал 1 хоногоос эхэлнэ. Алдсан шалтгаан, «өөрийн дүрэм»-ээ ✎ товчоор тэмдэглэ.</p>' +
      (book.length ? '<ul>' + book.map(function (x) { var r = S.ex[x.key]; return '<li>' + exLink(x) + ' — давтах: ' + fmtDate(r.due) + (S.notes[x.key] ? ' ✎' : '') + '</li>'; }).join('') + '</ul>' : '<p class="empty">Дэвтэр хоосон.</p>') +
      '<h2>Хичээлээр</h2><table><thead><tr><th>Хичээл</th><th>Дууссан</th><th>Дасгал</th><th>Өөрөө</th><th>Заавартай</th><th>Чадсангүй</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h2>Тохиргоо ба нөөц хуулбар</h2>' +
      '<label class="toggle"><input type="checkbox" id="optOpen"' + (S.settings.openSol ? ' checked' : '') + '> Жишээний бодох арга, бодолтыг үргэлж нээлттэй харуулах (унших горим)</label>' +
      '<label class="toggle"><input type="checkbox" id="optDark"' + (document.documentElement.dataset.theme === 'dark' ? ' checked' : '') + '> Харанхуй горим</label>' +
      '<div class="rowbtns"><button class="btn" id="bExport">Явцыг файлаар хадгалах</button><label class="btn ghost" for="bImport">Файлаас сэргээх</label><input type="file" id="bImport" accept="application/json" hidden><button class="btn ghost" id="bReset">Бүх явцыг арилгах</button></div>' +
      '<p class="empty">Явц энэ төхөөрөмжийн хөтөч дотор хадгалагдана. Төхөөрөмж солихдоо «файлаар хадгалах» → нөгөө төхөөрөмжид «файлаас сэргээх».</p>';
    var tw = $('table', b); var w = el('div', { class: 'table-wrap' }); tw.parentNode.insertBefore(w, tw); w.appendChild(tw);
    $('#optOpen', b).onchange = function (e) { S.settings.openSol = e.target.checked; save(); $$('details.reveal.sol, details.reveal.method').forEach(function (d) { d.open = e.target.checked; }); };
    $('#optDark', b).onchange = function (e) { S.settings.theme = e.target.checked ? 'dark' : 'light'; applyTheme(); save(); };
    $('#bExport', b).onclick = function () {
      var blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      var a = el('a', { href: URL.createObjectURL(blob), download: 'imo-yavts-' + fmtDate(Date.now()) + '.json' }); document.body.appendChild(a); a.click(); a.remove();
    };
    $('#bImport', b).onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.text().then(function (t) { try { var o = JSON.parse(t); if (!o.ex) throw 0; S = Object.assign(S, o); save(); location.reload(); } catch (er) { alert('Файл буруу байна.'); } });
    };
    $('#bReset', b).onclick = function () { if (confirm('Бүх тэмдэглэгээ, дэвтэр, тэмдэглэлийг устгах уу?')) { S = { ex: {}, done: {}, notes: {}, settings: S.settings }; save(); location.reload(); } };
  }

  /* ---------- fixes page ---------- */
  function renderFixes() {
    var b = $('.lesson-body', document.getElementById('art-fixes'));
    var groups = {};
    META.fixes.forEach(function (f) { (groups[f.l] = groups[f.l] || []).push(f); });
    var html = '<p>2026-11-27-ны математик агуулгын хяналтаар илэрсэн <strong>34 засвар</strong>-ыг хичээлүүдэд оруулав. Засварласан газар бүрт шар хүрээтэй <span class="chip">Rxx</span> тайлбар байна; бодлогын нөхцөл, заавар, онолын өгүүлбэрийг шууд зассан. <span class="sev">Ноцтой</span> тэмдэгтэйг нэн түрүүнд дахин уншаарай.</p>' +
      '<label class="toggle"><input type="checkbox" id="onlySerious"> Зөвхөн ноцтой засварыг харуулах</label>';
    LESSONS.forEach(function (s) {
      if (!groups[s]) return;
      var n = parseInt(s.slice(1), 10);
      html += '<h3>' + (n ? n + '. ' : '') + TITLES[s] + '</h3><ul class="fixlist">' + groups[s].map(function (f) {
        return '<li data-s="' + (f.s ? 1 : 0) + '"><a href="#' + s + '/' + f.r + '"><strong>' + f.r + '</strong> ' + f.t + '</a> <span class="empty">· ' + f.k + '</span>' + (f.s ? '<span class="sev">Ноцтой</span>' : '') + '</li>';
      }).join('') + '</ul>';
    });
    html += '<h2>Шалгалтын хамрах хүрээ</h2><p>Хяналт нь 114 хуудсын текстийг бүхэлд нь уншиж, сэжигтэй томьёо, нөхцөл, нотолгоог шалгасан. Ахисан бүх дасгалын шийд, бүх эх сурвалжийг нэг бүрчлэн дахин баталсан бүрэн магадалгаа биш. R20 (Радемахерийн теорем)-ийн бүрэн баталгааг оруулаагүй.</p>' +
      '<h2>Эх сурвалж</h2><ul><li>IMO 2015/5, 1978/6, 2024/5 — <a href="https://www.imo-official.org/problems.aspx" rel="noopener">imo-official.org</a> албан ёсны эх.</li></ul>';
    b.innerHTML = html;
    $('#onlySerious', b).onchange = function (e) { $$('.fixlist li', b).forEach(function (li) { li.hidden = e.target.checked && li.dataset.s === '0'; }); };
  }

  /* ---------- progress bar & due badge ---------- */
  function refreshProgress() {
    var doneL = LESSONS.filter(function (s) { return s !== 'l00' && S.done[s]; }).length;
    var mastered = EXLIST.filter(function (x) { var r = S.ex[x.key]; return r && r.mastered; }).length;
    var pct = Math.round((doneL / 21 * 0.4 + (EXLIST.length ? mastered / EXLIST.length : 0) * 0.6) * 100);
    $$('.pbar > i').forEach(function (i) { i.style.width = pct + '%'; });
    $$('.ptext').forEach(function (p) { p.textContent = 'Явц ' + pct + '% · хичээл ' + doneL + '/21 · эзэмшсэн дасгал ' + mastered + '/' + EXLIST.length; });
    var due = dueList().length;
    $$('.duebtn').forEach(function (a) { a.textContent = due ? 'Давтах: ' + due : 'Миний явц'; a.classList.toggle('due', due > 0); });
    $$('.navgroup a').forEach(function (a) {
      var d = a.querySelector('.done');
      if (S.done[a.dataset.slug] && !d) a.lastElementChild.insertAdjacentHTML('beforeend', '<span class="done">✓</span>');
      if (!S.done[a.dataset.slug] && d) d.remove();
    });
  }

  function applyTheme() {
    if (S.settings.theme) document.documentElement.dataset.theme = S.settings.theme;
  }

  /* ---------- routing ---------- */
  function renderMath(root) {
    if (!window.katex || root.dataset.rendered) return;
    $$('.math', root).forEach(function (e) {
      var tex = e.textContent;
      try { katex.render(tex, e, { displayMode: e.classList.contains('display'), throwOnError: false }); } catch (er) { e.textContent = tex; }
    });
    root.dataset.rendered = '1';
  }
  function pager(art, slug) {
    var i = ORDER.indexOf(slug), p = $('.pager', art);
    if (!p || p.childElementCount) return;
    if (i > 0) p.appendChild(el('a', { href: '#' + ORDER[i - 1], class: 'prev' }, '← ' + TITLES[ORDER[i - 1]]));
    if (i < ORDER.length - 1) p.appendChild(el('a', { href: '#' + ORDER[i + 1], class: 'next' }, TITLES[ORDER[i + 1]] + ' →'));
  }
  function show() {
    var h = (location.hash || '').replace('#', ''), parts = h.split('/');
    var slug = parts[0], target = parts[1];
    if (ORDER.indexOf(slug) < 0) slug = 'l00';
    if (slug === 'prog') renderProgress();
    $$('main article').forEach(function (a) { a.hidden = a.dataset.slug !== slug; });
    var art = document.getElementById('art-' + slug);
    renderMath(art); pager(art, slug);
    $$('.navgroup a, .topbtns a').forEach(function (a) { a.classList.toggle('active', a.dataset.slug === slug); });
    sel.value = slug;
    var t = target ? document.getElementById(/^R\d\d$/.test(target) ? 'fix-' + target : target) : null;
    if (t) {
      var p = t.parentElement;
      while (p) { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; }
      setTimeout(function () { t.scrollIntoView({ block: 'start', behavior: 'auto' }); t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); }, 60);
    } else window.scrollTo(0, 0);
  }

  /* ---------- init ---------- */
  applyTheme();
  $$('main article').forEach(function (art) {
    if (!/^l\d\d$/.test(art.dataset.slug)) return;
    buildExercises(art); buildExamples(art); lessonMeta(art);
  });
  renderFixes();
  refreshProgress();
  window.addEventListener('hashchange', show);
  show();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
