(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const NODE_R = 27;
  const OCT_R = 32;

  let viewX = 0, viewY = 0, zoom = 1;
  let dragging = false, dragSX = 0, dragSY = 0, dragVX = 0, dragVY = 0;
  let pinnedNode = null;
  let skillPoints = 30;

  const world = document.getElementById('world');
  const bgCanvas = document.getElementById('bg-canvas');
  const bgCtx = bgCanvas.getContext('2d');
  const svg = document.getElementById('tree-svg');
  const tooltip = document.getElementById('tooltip');
  const ptEl = document.getElementById('points-value');
  const ulEl = document.getElementById('unlocked-count');
  const totEl = document.getElementById('total-count');

  loadState();
  buildStatsPanel();

  // ── View ─────────────────────────────────────
  function initView() {
    const w = window.innerWidth, h = window.innerHeight;
    zoom = Math.min(w / 1600, h / 1200, 1);
    viewX = CENTER.x * zoom - w / 2;
    viewY = CENTER.y * zoom - h / 2;
  }
  initView();

  function applyTransform() {
    svg.style.transform = `translate(${-viewX}px,${-viewY}px) scale(${zoom})`;
    svg.style.transformOrigin = '0 0';
    drawBg();
  }

  // ── Background ───────────────────────────────
  function drawBg() {
    const w = bgCanvas.width, h = bgCanvas.height;
    bgCtx.fillStyle = '#0D1317';
    bgCtx.fillRect(0, 0, w, h);
    const cx = CENTER.x * zoom - viewX;
    const cy = CENTER.y * zoom - viewY;

    Object.values(SECTORS).forEach((sec, i) => {
      const a = (i * 60 - 90) * Math.PI / 180;
      const spread = 31 * Math.PI / 180;
      const r = 1300 * zoom;
      bgCtx.save();
      bgCtx.beginPath();
      bgCtx.moveTo(cx, cy);
      bgCtx.arc(cx, cy, r, a - spread, a + spread);
      bgCtx.closePath();
      const g = bgCtx.createRadialGradient(cx, cy, 60 * zoom, cx, cy, r);
      g.addColorStop(0, sec.dark + '50');
      g.addColorStop(1, '#0D131700');
      bgCtx.fillStyle = g;
      bgCtx.fill();
      bgCtx.restore();
    });
  }

  function onResize() {
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
    applyTransform();
  }
  window.addEventListener('resize', onResize);
  onResize();

  // ── Build SVG ────────────────────────────────
  function buildTree() {
    const defs = document.createElementNS(SVG_NS, 'defs');

    // Glow filter
    const glow = mkFilter('glow', '-50%', '-50%', '200%', '200%');
    appendBlur(glow, 4);
    defs.appendChild(glow);

    const nglow = mkFilter('nglow', '-80%', '-80%', '260%', '260%');
    appendBlur(nglow, 6);
    defs.appendChild(nglow);

    // Clip paths for node icons
    const circClip = document.createElementNS(SVG_NS, 'clipPath');
    circClip.id = 'icon-clip-c';
    const cc = document.createElementNS(SVG_NS, 'circle');
    cc.setAttribute('r', NODE_R - 3);
    circClip.appendChild(cc);
    defs.appendChild(circClip);

    const octClip = document.createElementNS(SVG_NS, 'clipPath');
    octClip.id = 'icon-clip-oct';
    const octPts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * 45 - 22.5) * Math.PI / 180;
      octPts.push(`${Math.cos(a) * (OCT_R - 3)},${Math.sin(a) * (OCT_R - 3)}`);
    }
    const op = document.createElementNS(SVG_NS, 'polygon');
    op.setAttribute('points', octPts.join(' '));
    octClip.appendChild(op);
    defs.appendChild(octClip);

    // Gold gradient
    const gold = document.createElementNS(SVG_NS, 'linearGradient');
    gold.id = 'gold-grad';
    gold.setAttribute('x1', '0%'); gold.setAttribute('y1', '0%');
    gold.setAttribute('x2', '100%'); gold.setAttribute('y2', '100%');
    [['0%','#8C421D'],['25%','#FBE67B'],['50%','#FCFBE7'],['75%','#F7D14E'],['100%','#D4A041']]
      .forEach(([o, c]) => { const s = document.createElementNS(SVG_NS, 'stop'); s.setAttribute('offset', o); s.setAttribute('stop-color', c); gold.appendChild(s); });
    defs.appendChild(gold);
    svg.appendChild(defs);

    // Edges
    const eg = document.createElementNS(SVG_NS, 'g');
    eg.id = 'edges';
    EDGES.forEach(([a, b]) => {
      const pa = a === 'center' ? CENTER : NODES[a];
      const pb = b === 'center' ? CENTER : NODES[b];
      if (!pa || !pb) return;
      const line = document.createElementNS(SVG_NS, 'line');
      line.classList.add('edge');
      line.dataset.a = a; line.dataset.b = b;
      line.setAttribute('x1', pa.x); line.setAttribute('y1', pa.y);
      line.setAttribute('x2', pb.x); line.setAttribute('y2', pb.y);
      eg.appendChild(line);
    });
    svg.appendChild(eg);

    // Nodes
    const ng = document.createElementNS(SVG_NS, 'g');
    ng.id = 'nodes';
    Object.entries(NODES).forEach(([id, nd]) => {
      const g = document.createElementNS(SVG_NS, 'g');
      g.classList.add('node');
      g.dataset.id = id;
      g.setAttribute('transform', `translate(${nd.x},${nd.y})`);

      const inner = document.createElementNS(SVG_NS, 'g');
      inner.classList.add('node-inner');

      if (nd.shape === 'oct') {
        const r = OCT_R;
        const pts = [];
        for (let i = 0; i < 8; i++) {
          const a = (i * 45 - 22.5) * Math.PI / 180;
          pts.push(`${Math.cos(a) * r},${Math.sin(a) * r}`);
        }
        const poly = document.createElementNS(SVG_NS, 'polygon');
        poly.classList.add('node-bg');
        poly.setAttribute('points', pts.join(' '));
        inner.appendChild(poly);

        const iconG = document.createElementNS(SVG_NS, 'g');
        iconG.setAttribute('clip-path', 'url(#icon-clip-oct)');
        const img = document.createElementNS(SVG_NS, 'image');
        img.setAttribute('href', `icons/${id}.png`);
        img.setAttribute('x', -OCT_R + 3);
        img.setAttribute('y', -OCT_R + 3);
        img.setAttribute('width', (OCT_R - 3) * 2);
        img.setAttribute('height', (OCT_R - 3) * 2);
        img.classList.add('node-icon');
        iconG.appendChild(img);
        inner.appendChild(iconG);

        const ring = poly.cloneNode();
        ring.classList.remove('node-bg');
        ring.classList.add('node-ring');
        inner.appendChild(ring);
      } else {
        const bg = document.createElementNS(SVG_NS, 'circle');
        bg.classList.add('node-bg');
        bg.setAttribute('r', NODE_R);
        inner.appendChild(bg);

        const iconG = document.createElementNS(SVG_NS, 'g');
        iconG.setAttribute('clip-path', 'url(#icon-clip-c)');
        const img = document.createElementNS(SVG_NS, 'image');
        img.setAttribute('href', `icons/${id}.png`);
        img.setAttribute('x', -NODE_R + 3);
        img.setAttribute('y', -NODE_R + 3);
        img.setAttribute('width', (NODE_R - 3) * 2);
        img.setAttribute('height', (NODE_R - 3) * 2);
        img.classList.add('node-icon');
        iconG.appendChild(img);
        inner.appendChild(iconG);

        const ring = document.createElementNS(SVG_NS, 'circle');
        ring.classList.add('node-ring');
        ring.setAttribute('r', NODE_R);
        inner.appendChild(ring);
      }

      g.appendChild(inner);

      const label = document.createElementNS(SVG_NS, 'text');
      label.classList.add('node-label');
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('y', nd.shape === 'oct' ? OCT_R + 16 : NODE_R + 16);
      label.setAttribute('fill', '#8899AA');
      label.setAttribute('font-size', '9');
      label.setAttribute('font-weight', '500');
      label.textContent = nd.name;
      g.appendChild(label);

      ng.appendChild(g);

      g.addEventListener('click', e => { e.stopPropagation(); onClickNode(id); });
      g.addEventListener('mouseenter', () => { showTip(id); });
      g.addEventListener('mouseleave', () => {
        if (pinnedNode && pinnedNode !== id) showTip(pinnedNode);
        else if (!pinnedNode) hideTip();
      });
    });
    svg.appendChild(ng);

    // Center hub
    const hub = document.createElementNS(SVG_NS, 'g');
    hub.setAttribute('transform', `translate(${CENTER.x},${CENTER.y})`);
    const hbg = document.createElementNS(SVG_NS, 'circle');
    hbg.setAttribute('r', 65); hbg.setAttribute('fill', '#0D1317');
    hub.appendChild(hbg);
    const hr = document.createElementNS(SVG_NS, 'circle');
    hr.setAttribute('r', 68); hr.setAttribute('fill', 'none');
    hr.setAttribute('stroke', 'url(#gold-grad)'); hr.setAttribute('stroke-width', '7');
    hub.appendChild(hr);
    const logo = document.createElementNS(SVG_NS, 'path');
    logo.setAttribute('d', 'M87.4639 131.881H117.461C122.452 131.881 126.138 131.882 129.068 132.086C131.988 132.289 134.074 132.69 135.874 133.451C140.673 135.479 144.524 139.316 146.63 144.161L146.828 144.633C147.577 146.477 147.971 148.613 148.171 151.597C148.371 154.589 148.372 158.353 148.372 163.445C148.372 168.537 148.371 172.302 148.171 175.295C147.971 178.278 147.577 180.414 146.828 182.259C144.835 187.168 141.073 191.093 136.336 193.237L135.874 193.439C134.074 194.2 131.988 194.601 129.068 194.805C126.138 195.009 122.452 195.01 117.461 195.01H71.8926C62.6182 195.01 55.7412 195.009 50.6221 194.541C45.4735 194.07 42.3554 193.141 40.4111 191.487C36.8119 188.425 34.8276 183.808 35.0654 179.019C35.1943 176.424 36.6493 173.445 39.8037 169.266C42.9409 165.109 47.6066 159.95 53.8975 152.998L63.1924 142.726C66.9693 138.551 68.7338 136.614 70.8154 135.229C72.5676 134.064 74.4845 133.184 76.498 132.619L76.9023 132.511C79.3081 131.89 81.8951 131.881 87.4639 131.881ZM33.3701 1.125C38.9906 1.125 43.1414 1.1255 46.4307 1.38281C49.7075 1.63915 52.0357 2.14525 54.0254 3.10547C58.1217 5.08263 61.4498 8.40713 63.4766 12.5449L63.6689 12.9482C64.6134 14.9863 65.1098 17.3705 65.3613 20.7188C65.6137 24.0784 65.6143 28.3168 65.6143 34.0508V104.432C65.6143 109.287 65.6089 111.553 65.1523 113.697C64.7425 115.623 64.0646 117.478 63.1406 119.208C62.112 121.132 60.6652 122.847 57.5518 126.519L44.1504 142.324C37.1782 150.547 31.9969 156.657 27.8037 160.817C23.5719 165.017 20.553 167.01 17.9307 167.357C13.0626 168.002 8.18962 166.153 4.91211 162.404C3.14172 160.379 2.13651 156.842 1.62891 150.843C1.12571 144.895 1.125 136.814 1.125 125.941V34.0508C1.125 28.3168 1.12556 24.0784 1.37793 20.7188C1.62948 17.3704 2.12666 14.9863 3.07129 12.9482C5.07593 8.62324 8.48591 5.14644 12.7148 3.10547C14.7043 2.14538 17.0321 1.63914 20.3086 1.38281C23.5979 1.1255 27.7494 1.125 33.3701 1.125ZM114.258 1.125H115.326C121.325 1.125 125.756 1.12586 129.26 1.41797C132.749 1.70893 135.219 2.28274 137.316 3.37305C141.122 5.35137 144.219 8.51067 146.162 12.4014C147.235 14.5492 147.798 17.0785 148.084 20.6445C148.371 24.2232 148.372 28.7475 148.372 34.8682V84.9922C148.372 91.1127 148.371 95.6372 148.084 99.2158C147.798 102.782 147.235 105.31 146.162 107.458C144.28 111.227 141.314 114.31 137.671 116.298L137.316 116.486C135.219 117.577 132.749 118.15 129.26 118.441C125.756 118.733 121.325 118.734 115.326 118.734H114.258C108.259 118.734 103.828 118.733 100.324 118.441C96.8345 118.15 94.3646 117.577 92.2676 116.486C88.5814 114.57 85.559 111.546 83.6074 107.821L83.4219 107.458L83.2266 107.051C82.2799 104.99 81.7677 102.559 81.5 99.2158C81.2134 95.6372 81.2119 91.1127 81.2119 84.9922V34.8682C81.2119 28.7475 81.2134 24.2232 81.5 20.6445C81.7856 17.0785 82.3493 14.5492 83.4219 12.4014C85.3647 8.51069 88.4625 5.35136 92.2676 3.37305C94.3646 2.28277 96.8347 1.70892 100.324 1.41797C102.952 1.19888 106.102 1.14383 110.043 1.12988L114.258 1.125Z');
    logo.setAttribute('stroke', '#FF8C20');
    logo.setAttribute('stroke-width', '2.25');
    logo.setAttribute('fill', 'none');
    logo.setAttribute('transform', 'scale(0.5) translate(-75, -98)');
    hub.appendChild(logo);
    svg.appendChild(hub);
  }

  function mkFilter(id, x, y, w, h) {
    const f = document.createElementNS(SVG_NS, 'filter');
    f.id = id;
    f.setAttribute('x', x); f.setAttribute('y', y);
    f.setAttribute('width', w); f.setAttribute('height', h);
    return f;
  }
  function appendBlur(f, std) {
    const b = document.createElementNS(SVG_NS, 'feGaussianBlur');
    b.setAttribute('in', 'SourceGraphic'); b.setAttribute('stdDeviation', std); b.setAttribute('result', 'b');
    f.appendChild(b);
    const m = document.createElementNS(SVG_NS, 'feMerge');
    const m1 = document.createElementNS(SVG_NS, 'feMergeNode'); m1.setAttribute('in', 'b'); m.appendChild(m1);
    const m2 = document.createElementNS(SVG_NS, 'feMergeNode'); m2.setAttribute('in', 'SourceGraphic'); m.appendChild(m2);
    f.appendChild(m);
  }

  buildTree();

  // ── Stats panel ─────────────────────────────
  function buildStatsPanel() {
    const container = document.getElementById('stats-bars');
    Object.values(STATS).forEach(s => {
      const row = document.createElement('div');
      row.classList.add('stat-row');
      row.innerHTML = `
        <span class="stat-name" style="color:${s.color}">${s.name}</span>
        <div class="stat-bar-bg"><div class="stat-bar-fill" id="bar-${s.key}" style="background:${s.color};width:0%"></div></div>
        <span class="stat-val" id="val-${s.key}" style="color:${s.color}">0</span>`;
      container.appendChild(row);
    });
  }

  const prevStats = {};
  Object.keys(STATS).forEach(k => { prevStats[k] = 0; });

  function computeStats() {
    const totals = {};
    Object.keys(STATS).forEach(k => { totals[k] = 0; });
    Object.entries(NODES).forEach(([id, nd]) => {
      if (state[id].level > 0 && nd.st) {
        Object.entries(nd.st).forEach(([k, v]) => { totals[k] += v; });
      }
    });
    const maxPossible = 40;
    Object.entries(totals).forEach(([k, v]) => {
      const bar = document.getElementById('bar-' + k);
      const val = document.getElementById('val-' + k);
      const oldVal = prevStats[k] || 0;
      if (bar) bar.style.width = Math.min(100, (v / maxPossible) * 100) + '%';
      if (val && oldVal !== v) {
        animateValue(val, oldVal, v, 400);
        val.classList.remove('stat-pop');
        void val.offsetWidth;
        val.classList.add('stat-pop');
        if (v > oldVal) {
          bar.classList.remove('stat-bar-glow');
          void bar.offsetWidth;
          bar.classList.add('stat-bar-glow');
        }
        const diff = v - oldVal;
        const floater = document.createElement('span');
        floater.className = 'stat-float';
        floater.textContent = (diff > 0 ? '+' : '') + diff;
        floater.style.color = STATS[k].color;
        val.parentElement.appendChild(floater);
        const rect = val.getBoundingClientRect();
        const parentRect = val.parentElement.getBoundingClientRect();
        floater.style.left = (rect.left - parentRect.left + rect.width / 2) + 'px';
        floater.addEventListener('animationend', () => floater.remove());
      }
      prevStats[k] = v;
    });
    return totals;
  }

  function animateValue(el, from, to, duration) {
    const start = performance.now();
    const step = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      el.textContent = Math.round(from + (to - from) * ease);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ── Refresh visuals ──────────────────────────
  function refresh() {
    let unlocked = 0;
    Object.entries(NODES).forEach(([id, nd]) => {
      const el = svg.querySelector(`.node[data-id="${id}"]`);
      if (!el) return;
      const on = state[id].level > 0;
      const avail = !on && canUnlock(id);
      el.classList.toggle('on', on);
      el.classList.toggle('avail', avail);
      const ring = el.querySelector('.node-ring');
      const sec = SECTORS[nd.s];
      if (on) {
        ring.style.stroke = sec.color;
        ring.style.filter = 'url(#nglow)';
        unlocked++;
      } else {
        ring.style.stroke = avail ? '#8899AA' : '';
        ring.style.filter = '';
      }
    });

    svg.querySelectorAll('.edge').forEach(line => {
      const a = line.dataset.a, b = line.dataset.b;
      const aOn = a === 'center' || state[a]?.level > 0;
      const bOn = b === 'center' || state[b]?.level > 0;
      const both = aOn && bOn;
      line.classList.toggle('active', both);
      const sectorId = (a !== 'center' ? NODES[a]?.s : NODES[b]?.s) || 'right';
      if (both) {
        line.style.stroke = SECTORS[sectorId].color;
      } else if (aOn || bOn) {
        line.style.stroke = '#4A4A4A';
      } else {
        line.style.stroke = '';
      }
    });

    ptEl.textContent = skillPoints;
    ulEl.textContent = unlocked;
    totEl.textContent = Object.keys(NODES).length;
    computeStats();
    if (typeof refreshSkillsList === 'function') refreshSkillsList();
    saveState();
  }

  function canUnlock(id) {
    if (state[id].level > 0 || skillPoints <= 0) return false;
    return EDGES.some(([a, b]) => {
      const other = a === id ? b : b === id ? a : null;
      if (!other) return false;
      return other === 'center' || state[other]?.level > 0;
    });
  }

  function getReachableFromCenter(excludeId) {
    const visited = new Set();
    const queue = ['center'];
    visited.add('center');
    while (queue.length) {
      const cur = queue.shift();
      EDGES.forEach(([a, b]) => {
        const peer = a === cur ? b : b === cur ? a : null;
        if (!peer || visited.has(peer) || peer === excludeId) return;
        if (peer === 'center' || (state[peer] && state[peer].level > 0)) {
          visited.add(peer);
          queue.push(peer);
        }
      });
    }
    return visited;
  }

  function cascadeRemove(id) {
    state[id].level = 0;
    skillPoints++;
    const reachable = getReachableFromCenter(null);
    Object.keys(NODES).forEach(nid => {
      if (state[nid].level > 0 && !reachable.has(nid)) {
        state[nid].level = 0;
        skillPoints++;
      }
    });
  }

  // ── Interaction ──────────────────────────────
  function onClickNode(id) {
    if (state[id].level === 0 && canUnlock(id)) {
      state[id].level = 1;
      skillPoints--;
      burstEffect(id);
      refresh();
      pinnedNode = id;
      showTip(id);
    } else if (state[id].level > 0) {
      cascadeRemove(id);
      refresh();
      pinnedNode = null;
      hideTip();
    } else if (pinnedNode === id) {
      pinnedNode = null;
      hideTip();
    } else {
      pinnedNode = id;
      showTip(id);
    }
  }

  function burstEffect(id) {
    const nd = NODES[id];
    const sec = SECTORS[nd.s];
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `translate(${nd.x},${nd.y})`);
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('r', 25); c.setAttribute('fill', 'none');
    c.setAttribute('stroke', sec.color); c.setAttribute('stroke-width', '2');
    c.style.animation = 'burst 0.6s ease-out forwards';
    g.appendChild(c);
    svg.appendChild(g);
    setTimeout(() => g.remove(), 700);
  }

  // ── Tooltip ──────────────────────────────────
  function showTip(id) {
    const nd = NODES[id];
    const sec = SECTORS[nd.s];
    const on = state[id].level > 0;
    const avail = canUnlock(id);

    let action = '';
    if (!on && avail) {
      action = `<button class="tt-btn unlock" onclick="window._unlock('${id}')">Unlock (1 pt)</button>`;
    } else if (!on) {
      action = `<button class="tt-btn locked" disabled>Locked</button>`;
    } else {
      action = `<span style="color:#40C840;font-size:11px;font-weight:500">✓ Unlocked</span>`;
      action += `<span style="display:block;color:#556;font-size:10px;margin-top:4px">click again to remove</span>`;
    }

    tooltip.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
        <div style="width:10px;height:10px;border-radius:${nd.shape === 'oct' ? '2px' : '50%'};background:${sec.color}"></div>
        <div>
          <div style="font-size:14px;font-weight:600">${nd.name}</div>
          <div style="font-size:10px;color:${sec.color};text-transform:uppercase;letter-spacing:1px">${sec.name}${nd.shape === 'oct' ? ' · Keystone' : ''}</div>
        </div>
      </div>
      <div style="font-size:12px;color:#99A;line-height:1.5;margin-bottom:10px">${nd.desc}</div>
      <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">${
        Object.entries(nd.st || {}).map(([k, v]) => {
          const s = STATS[k];
          return `<span style="display:inline-flex;align-items:center;gap:3px;background:${s.color}22;border:1px solid ${s.color}44;border-radius:4px;padding:2px 7px;font-size:11px;color:${s.color}">
            ${s.name} <b>+${v}</b></span>`;
        }).join('')
      }</div>
      ${nd.passive ? `<div style="font-size:11px;color:#D0A030;background:#D0A03010;border:1px solid #D0A03030;border-radius:6px;padding:6px 10px;margin-bottom:10px;line-height:1.4">${nd.passive}</div>` : ''}
      ${action}`;
    tooltip.classList.add('visible');

    const el = svg.querySelector(`.node[data-id="${id}"]`);
    const r = el.getBoundingClientRect();
    let left = r.right + 10, top = r.top - 10;
    if (left + 220 > innerWidth) left = r.left - 230;
    if (top < 60) top = 60;
    if (top + 120 > innerHeight) top = innerHeight - 130;
    tooltip.style.left = left + 'px';
    tooltip.style.top = top + 'px';
  }

  function hideTip() { tooltip.classList.remove('visible'); }

  window._unlock = id => { if (canUnlock(id)) { state[id].level = 1; skillPoints--; burstEffect(id); refresh(); pinnedNode = id; showTip(id); } };
  window._remove = id => { if (state[id]?.level > 0) { cascadeRemove(id); refresh(); pinnedNode = id; showTip(id); } };

  // ── Pan / Zoom ───────────────────────────────
  world.addEventListener('pointerdown', e => {
    if (e.target.closest('.node')) return;
    dragging = true; dragSX = e.clientX; dragSY = e.clientY;
    dragVX = viewX; dragVY = viewY;
    world.setPointerCapture(e.pointerId);
    pinnedNode = null; hideTip();
  });
  world.addEventListener('pointermove', e => {
    if (!dragging) return;
    viewX = dragVX - (e.clientX - dragSX);
    viewY = dragVY - (e.clientY - dragSY);
    applyTransform();
  });
  world.addEventListener('pointerup', () => { dragging = false; });

  world.addEventListener('wheel', e => {
    e.preventDefault();
    const old = zoom;
    zoom = Math.max(0.2, Math.min(3, zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
    const wx = (viewX + e.clientX) / old;
    const wy = (viewY + e.clientY) / old;
    viewX = wx * zoom - e.clientX;
    viewY = wy * zoom - e.clientY;
    applyTransform();
  }, { passive: false });

  function zoomTo(z) {
    const old = zoom;
    zoom = Math.max(0.2, Math.min(3, z));
    const cx = innerWidth / 2, cy = innerHeight / 2;
    const wx = (viewX + cx) / old, wy = (viewY + cy) / old;
    viewX = wx * zoom - cx; viewY = wy * zoom - cy;
    applyTransform();
  }

  document.getElementById('zoom-in').onclick = () => zoomTo(zoom * 1.25);
  document.getElementById('zoom-out').onclick = () => zoomTo(zoom / 1.25);
  document.getElementById('zoom-fit').onclick = () => { initView(); applyTransform(); };

  world.addEventListener('click', e => {
    if (!e.target.closest('.node') && !e.target.closest('#tooltip')) { pinnedNode = null; hideTip(); }
  });

  // ── Keyboard ─────────────────────────────────
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { pinnedNode = null; hideTip(); }
    if (e.key === '+' || e.key === '=') zoomTo(zoom * 1.2);
    if (e.key === '-') zoomTo(zoom / 1.2);
    if (e.key === '0') { initView(); applyTransform(); }
  });

  // ── Reset ────────────────────────────────────
  document.getElementById('btn-reset').onclick = () => document.getElementById('reset-modal').classList.add('visible');
  document.getElementById('reset-cancel').onclick = () => document.getElementById('reset-modal').classList.remove('visible');
  document.getElementById('reset-confirm').onclick = () => {
    Object.keys(state).forEach(k => { state[k].level = 0; });
    skillPoints = 30; pinnedNode = null; hideTip(); refresh();
    document.getElementById('reset-modal').classList.remove('visible');
  };

  // ── Persistence ──────────────────────────────
  function saveState() {
    const d = { sp: skillPoints, s: {} };
    Object.entries(state).forEach(([k, v]) => { if (v.level > 0) d.s[k] = v.level; });
    try { localStorage.setItem('skilltree', JSON.stringify(d)); } catch (e) {}
  }
  function loadState() {
    if (importFromHash()) return;
    try {
      const d = JSON.parse(localStorage.getItem('skilltree'));
      if (!d) return;
      if (typeof d.sp === 'number') skillPoints = d.sp;
      Object.entries(d.s || {}).forEach(([k, v]) => { if (state[k]) state[k].level = v; });
    } catch (e) {}
  }

  // ── Share / Import ─────────────────────────────
  const nodeKeys = Object.keys(NODES).sort((a, b) => {
    const na = parseInt(a.slice(1)), nb = parseInt(b.slice(1));
    return na - nb;
  });

  function encodeBuild() {
    const bits = [];
    nodeKeys.forEach(k => bits.push(state[k].level > 0 ? 1 : 0));
    const bytes = [];
    for (let i = 0; i < bits.length; i += 6) {
      let val = 0;
      for (let j = 0; j < 6 && i + j < bits.length; j++) {
        if (bits[i + j]) val |= (1 << j);
      }
      bytes.push(val);
    }
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    return bytes.map(b => chars[b]).join('');
  }

  function decodeBuild(code) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const bits = [];
    for (const ch of code) {
      const val = chars.indexOf(ch);
      if (val < 0) return null;
      for (let j = 0; j < 6; j++) bits.push((val >> j) & 1);
    }
    const result = {};
    let count = 0;
    nodeKeys.forEach((k, i) => {
      if (i < bits.length && bits[i]) { result[k] = 1; count++; }
    });
    return { nodes: result, spent: count };
  }

  function importFromHash() {
    const hash = location.hash.slice(1);
    if (!hash || hash.length < 2) return false;
    const decoded = decodeBuild(hash);
    if (!decoded || decoded.spent === 0) return false;
    Object.keys(state).forEach(k => { state[k].level = 0; });
    Object.entries(decoded.nodes).forEach(([k, v]) => {
      if (state[k]) state[k].level = v;
    });
    skillPoints = 30 - decoded.spent;
    history.replaceState(null, '', location.pathname);
    showToast(`Imported build: ${decoded.spent} skills`);
    return true;
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('visible');
    clearTimeout(t._tid);
    t._tid = setTimeout(() => t.classList.remove('visible'), 2500);
  }

  document.getElementById('btn-share').onclick = () => {
    const code = encodeBuild();
    const unlocked = nodeKeys.filter(k => state[k].level > 0);
    if (unlocked.length === 0) { showToast('Unlock some skills first!'); return; }
    const url = location.origin + location.pathname + '#' + code;

    const sectorCounts = {};
    unlocked.forEach(k => {
      const sec = SECTORS[NODES[k].s].name;
      sectorCounts[sec] = (sectorCounts[sec] || 0) + 1;
    });
    const topSectors = Object.entries(sectorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);

    const text = [
      `I built my Crypto Skill Tree: ${unlocked.length}/78 skills unlocked`,
      topSectors.length ? `Focused on: ${topSectors.join(', ')}` : '',
      '',
      'Build yours:',
      url,
    ].filter(Boolean).join('\n');

    const twitterUrl = 'https://x.com/intent/tweet?text=' + encodeURIComponent(text);
    window.open(twitterUrl, '_blank', 'width=600,height=400');
    showToast('Opening X/Twitter...');
  };
  // Skills panel
  const skillsPanel = document.getElementById('skills-panel');
  const spList = document.getElementById('sp-list');
  const spSearch = document.getElementById('sp-search');

  document.getElementById('btn-menu').onclick = () => skillsPanel.classList.toggle('open');
  document.getElementById('sp-close').onclick = () => skillsPanel.classList.remove('open');

  function buildSkillsList() {
    const bySector = {};
    Object.entries(NODES).forEach(([id, nd]) => {
      (bySector[nd.s] = bySector[nd.s] || []).push({ id, ...nd });
    });

    const sectorOrder = ['right', 'upperRight', 'lowerRight', 'lowerLeft', 'left', 'upperLeft'];
    sectorOrder.forEach(sKey => {
      const sec = SECTORS[sKey];
      const skills = bySector[sKey] || [];

      const header = document.createElement('div');
      header.classList.add('sp-sector');
      header.style.color = sec.color;
      header.textContent = sec.name;
      spList.appendChild(header);

      skills.forEach(sk => {
        const row = document.createElement('div');
        row.classList.add('sp-skill');
        row.dataset.id = sk.id;
        row.style.color = sec.color;

        const statBadges = Object.entries(sk.st || {}).map(([k, v]) => {
          const s = STATS[k];
          return '<span class="sp-skill-badge" style="background:' + s.color + '22;color:' + s.color + '">' + s.name.split(' ')[0] + ' +' + v + '</span>';
        }).join('');

        row.innerHTML =
          '<div class="sp-skill-icon' + (sk.shape === 'oct' ? ' oct' : '') + '">' +
            '<img src="icons/' + sk.id + '.png" alt="">' +
          '</div>' +
          '<div class="sp-skill-info">' +
            '<div class="sp-skill-name">' + sk.name + (sk.shape === 'oct' ? ' \u2605' : '') + '</div>' +
            '<div class="sp-skill-desc">' + sk.desc + '</div>' +
            (sk.passive ? '<div class="sp-skill-passive">' + sk.passive + '</div>' : '') +
            '<div class="sp-skill-stats">' + statBadges + '</div>' +
          '</div>';

        row.addEventListener('click', () => {
          const nd = NODES[sk.id];
          viewX = nd.x * zoom - innerWidth / 2;
          viewY = nd.y * zoom - innerHeight / 2;
          applyTransform();
          skillsPanel.classList.remove('open');
          pinnedNode = sk.id;
          showTip(sk.id);
        });

        spList.appendChild(row);
      });
    });
  }

  buildSkillsList();

  function refreshSkillsList() {
    spList.querySelectorAll('.sp-skill').forEach(row => {
      const id = row.dataset.id;
      row.classList.toggle('unlocked', state[id] && state[id].level > 0);
    });
  }

  spSearch.addEventListener('input', () => {
    const q = spSearch.value.toLowerCase().trim();
    spList.querySelectorAll('.sp-skill').forEach(row => {
      const id = row.dataset.id;
      const nd = NODES[id];
      const match = !q || nd.name.toLowerCase().includes(q) || nd.desc.toLowerCase().includes(q);
      row.classList.toggle('hidden', !match);
    });
    spList.querySelectorAll('.sp-sector').forEach(header => {
      if (!q) { header.classList.remove('hidden'); return; }
      let hasVisible = false;
      let el = header.nextElementSibling;
      while (el && !el.classList.contains('sp-sector')) {
        if (!el.classList.contains('hidden')) hasVisible = true;
        el = el.nextElementSibling;
      }
      header.classList.toggle('hidden', !hasVisible);
    });
  });


  // ── Init ─────────────────────────────────────
  refresh();
  refreshSkillsList();
  applyTransform();
})();
