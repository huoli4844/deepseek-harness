/** 原始三维本体和指标动画资源；画布背景随宿主主题，不访问业务后台。 */
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

/**
 * 生成本体画布与指标动画脚本，本体名称与单位按当前语言注入。
 * @param t - 文案翻译函数。
 * @returns 可在隔离 iframe 中执行的脚本。
 */
export function referenceScriptFor(t: SessionPanelText): string {
  const onto = {
    v: 'v1.1.17',
    src: '制造企业运营系统本体模型包_v1.1.17_2026-11-27.owl',
    root: t('reference.onto.root'),
    groups: [
      {
        id: 'MP', name: t('reference.onto.group.mp'), count: 3,
        procs: [['M1', t('reference.onto.proc.m1')], ['M2', t('reference.onto.proc.m2')], ['M3', t('reference.onto.proc.m3')]],
      },
      {
        id: 'SZHF', name: t('reference.onto.group.support'), count: 9,
        procs: [
          ['S1', t('reference.onto.proc.s1')], ['S2', t('reference.onto.proc.s2')], ['S3', t('reference.onto.proc.s3')],
          ['S4', t('reference.onto.proc.s4')], ['S5', t('reference.onto.proc.s5')], ['S6', t('reference.onto.proc.s6')],
          ['S7', t('reference.onto.proc.s7')], ['S8', t('reference.onto.proc.s8')], ['S9', t('reference.onto.proc.s9')],
        ],
      },
      {
        id: 'COP', name: t('reference.onto.group.customer'), count: 4,
        procs: [['C1', t('reference.onto.proc.c1')], ['C2', t('reference.onto.proc.c2')], ['C3', t('reference.onto.proc.c3')], ['C4', t('reference.onto.proc.c4')]],
      },
    ],
  }
  const annualUnit = t('reference.markup.kpi.annualRevenueUnit')
  const overdueUnit = t('reference.markup.kpi.overdueUnit')
  const livePrefix = t('reference.markup.live')
  return `const ONTO = ${JSON.stringify(onto)};
const GC = { MP:'#2f6bff', SZHF:'#7c5cff', COP:'#0ea5a4' };
const PROC = {};
ONTO.groups.forEach(g => g.procs.forEach(p => { PROC[p[0]] = { n:p[1], g:g.id }; }));

const NEB = (function () {
  let cv = null, ctx = null, W = 0, H = 0, DPR = 1, R = 92, raf = 0, last = 0, spin = 0.6;
  let nodes = [], edges = [], hits = [], hot = new Set();
  const drag = { on:false, x:0, y:0, ry:0, rx:0, moved:0 };
  function mul32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; var t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
  function hexA(h,a){ const n=parseInt(h.slice(1),16);
    return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+a.toFixed(3)+')'; }
  function rr(x,y,w,h,r){ ctx.beginPath();
    ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h); ctx.lineTo(x+r,y+h);
    ctx.quadraticCurveTo(x,y+h,x,y+h-r); ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y);
    ctx.closePath(); }

  /* 结构 = 本体本身：根过程 → 3 类过程 → 16 个流程 */
  function build(){
    const rnd = mul32(20261127);
    nodes = [{ x:0, y:0, z:0, core:true, col:'#2f6bff' }];
    edges = []; nodes[0].kids = [];
    ONTO.groups.forEach((g, gi) => {
      const a = -Math.PI/2 + gi*(Math.PI*2/3);
      const giIdx = nodes.length;
      nodes.push({ x:Math.cos(a)*0.66, y:Math.sin(a)*0.66, z:0, lab:g.name, code:g.id,
        group:true, col:GC[g.id], kids:[] });
      edges.push([0, giIdx, 0]);
      nodes[0].kids.push(giIdx);
      g.procs.forEach((p, j) => {
        const off = (j - (g.procs.length-1)/2) * 0.15;
        const rad = 1.00 + (j % 2) * 0.05;
        const ang = a + off;
        const idx = nodes.length;
        nodes.push({ x:Math.cos(ang)*rad, y:Math.sin(ang)*rad*0.97,
          z:Math.sin(j*1.7 + gi*2.1)*0.26,
          lab:p[1], code:p[0], col:GC[g.id], r:2.8 });
        edges.push([giIdx, idx, 1]);
        nodes[giIdx].kids.push(idx);
        if (j % 4 === 0) edges.push([0, idx, 2]);
      });
    });
    // 细颗粒：让网络有体积
    for (let i=0;i<44;i++){
      const u = rnd()*2-1, th = rnd()*6.283, s2 = Math.sqrt(1-u*u), rr2 = 0.55+rnd()*0.52;
      const par = 4 + Math.floor(rnd()*(nodes.length-4));
      nodes.push({ x:Math.cos(th)*s2*rr2, y:u*rr2, z:Math.sin(th)*s2*rr2,
        par:par, col:nodes[par].col, r:0.5+rnd()*0.8 });
      edges.push([par, nodes.length-1, 3]);
    }
  }

  function fit(){
    if (!cv) return;
    const box = cv.getBoundingClientRect();
    W = Math.max(1, box.width); H = Math.max(1, box.height);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W*DPR); cv.height = Math.round(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    R = Math.min(W*0.32, H*0.46);
  }

  function proj(n, ry, rx){
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const x1 = n.x*cy - n.z*sy, z1 = n.x*sy + n.z*cy;
    const cx2 = Math.cos(rx), sx2 = Math.sin(rx);
    const y1 = n.y*cx2 - z1*sx2, z2 = n.y*sx2 + z1*cx2;
    const k = 4/(4+z2);
    return { X:W/2 + x1*R*k, Y:H/2 + y1*R*k, k:k, z:z2 };
  }

  function draw(ry, rx, ts){
    ctx.clearRect(0,0,W,H);
    const g = ctx.createRadialGradient(W/2, H*0.46, 4, W/2, H*0.46, Math.max(W,H)*0.8);
    const surface=getComputedStyle(document.documentElement).getPropertyValue('--panel2').trim()||'#f8faff'; g.addColorStop(0,surface);g.addColorStop(1,surface);
    ctx.fillStyle = g; ctx.fillRect(0,0,W,H);

    const P = nodes.map(n => proj(n, ry, rx));

    edges.forEach(e => {
      const a = P[e[0]], b = P[e[1]];
      const dep = (a.z + b.z)/2;
      let al = (0.40 - dep*0.15) * (e[2] === 0 ? 1.5 : e[2] === 1 ? 1.15 : 0.3);
      al = Math.max(0.03, Math.min(0.55, al));
      ctx.strokeStyle = 'rgba(86,124,196,' + al.toFixed(3) + ')';
      ctx.lineWidth = e[2] === 0 ? 1.15 : e[2] === 1 ? 0.9 : 0.4;
      ctx.beginPath(); ctx.moveTo(a.X, a.Y); ctx.lineTo(b.X, b.Y); ctx.stroke();
    });

    for (let i=0;i<edges.length;i+=2){
      const e = edges[i], a = P[e[0]], b = P[e[1]];
      const pr = ((ts*0.00030) + i*0.161) % 1;
      const al = 0.10 + 0.30*Math.sin(pr*3.1416);
      ctx.fillStyle = 'rgba(47,107,255,' + al.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(a.X+(b.X-a.X)*pr, a.Y+(b.Y-a.Y)*pr, 1.15, 0, 6.2832); ctx.fill();
    }

    const order = nodes.map((n,i)=>i).sort((i,j)=>P[j].z - P[i].z);
    order.forEach(i => {
      const n = nodes[i], p = P[i];
      if (n.core) return;
      const d = (p.z + 1.4)/2.8;
      const isHot = n.code && hot.has(n.code);
      const base = n.group ? 3.4 : isHot ? 4.0 : n.r;
      const sz = Math.max(0.5, base*p.k*(0.66 + (1-d)*0.72));
      const al = Math.min(0.98, 0.34 + (1-d)*0.82);
      if (n.group || isHot || n.r > 1.2){
        ctx.save();
        ctx.shadowColor = hexA(n.col, isHot || n.group ? .55 : .3);
        ctx.shadowBlur = n.group ? 10 : isHot ? 12 : 6;
        ctx.fillStyle = hexA(n.col, isHot || n.group ? Math.min(1, al+.15) : al*0.75);
        ctx.beginPath(); ctx.arc(p.X, p.Y, sz, 0, 6.2832); ctx.fill();
        ctx.restore();
        if (isHot){
          const pl = 1 + 0.18*Math.sin(ts*0.003 + i);
          ctx.strokeStyle = hexA(n.col, 0.40);
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(p.X, p.Y, (sz + 3.4)*pl, 0, 6.2832); ctx.stroke();
          ctx.strokeStyle = hexA(n.col, 0.16);
          ctx.beginPath(); ctx.arc(p.X, p.Y, (sz + 7.2)*pl, 0, 6.2832); ctx.stroke();
        }
      } else {
        ctx.fillStyle = hexA(n.col, al*0.6);
        ctx.beginPath(); ctx.arc(p.X, p.Y, sz, 0, 6.2832); ctx.fill();
      }
    });

    // 根过程
    const h = P[0];
    for (let r=0;r<2;r++){
      const ph = ((ts*0.0004) + r/2) % 1;
      ctx.strokeStyle = 'rgba(47,107,255,'+(0.20*(1-ph)).toFixed(3)+')';
      ctx.lineWidth = 1; ctx.beginPath();
      ctx.arc(h.X, h.Y, 13 + ph*30, 0, 6.2832); ctx.stroke();
    }
    const hg = ctx.createRadialGradient(h.X, h.Y, 1, h.X, h.Y, 26);
    hg.addColorStop(0,'rgba(120,170,255,.55)'); hg.addColorStop(.5,'rgba(47,107,255,.16)'); hg.addColorStop(1,'rgba(47,107,255,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(h.X, h.Y, 26, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#2f6bff'; ctx.beginPath(); ctx.arc(h.X, h.Y, 5.6, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(h.X, h.Y, 2.2, 0, 6.2832); ctx.fill();

    // 轨道环：小尺寸下也能看出体积
    for (let o=0;o<2;o++){
      const rot = Math.sin(ts*0.00017 + o*1.6)*0.7 + (o ? -0.42 : 0.62);
      const rx2 = R*(1.02 + o*0.14);
      ctx.strokeStyle = 'rgba(110,150,225,' + (o ? 0.13 : 0.20) + ')';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(h.X, h.Y, rx2, rx2*0.30, rot, 0, 6.2832);
      ctx.stroke();
    }
  }

  function frame(ts){
    if (!cv || !cv.isConnected){ raf = 0; return; }
    const dt = Math.min(48, ts - last || 16); last = ts;
    spin += dt*0.00014;
    draw(spin + drag.ry, -0.20 + drag.rx, ts);
    raf = requestAnimationFrame(frame);
  }

  function start(){
    cv = document.getElementById('onto3d');
    if (!cv) return;
    ctx = cv.getContext('2d');
    if (!nodes.length) build();
    fit();
    if (!cv.__bound){
      cv.__bound = 1;
      cv.addEventListener('pointerdown', e => {
        drag.on = true; drag.moved = 0; drag.x = e.clientX; drag.y = e.clientY;
        cv.style.cursor = 'grabbing';
        try { cv.setPointerCapture(e.pointerId); } catch(_) {}
      });
      cv.addEventListener('pointermove', e => {
        if (!drag.on) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.ry += dx*0.007;
        drag.rx = Math.max(-0.55, Math.min(0.55, drag.rx + dy*0.005));
        drag.x = e.clientX; drag.y = e.clientY;
      });
      cv.addEventListener('pointerup', () => { drag.on = false; cv.style.cursor = 'grab'; });
      cv.addEventListener('pointercancel', () => { drag.on = false; cv.style.cursor = 'grab'; });
      if (window.ResizeObserver) new ResizeObserver(() => { if (cv.isConnected) fit(); }).observe(cv);
    }
    if (!raf){ last = 0; raf = requestAnimationFrame(frame); }
  }

  function highlight(arr){ hot = new Set(arr || []); }

  return { start:start, wasDragged:() => drag.moved > 5, highlight:highlight };
})();

const KPI_LIVE = [
  { v:'kv1', b:'kb1', base:9.82,  jit:0.014, dec:2, unit:${JSON.stringify(annualUnit)}, pct:x=>x/12*100,  comma:false },
  { v:'kv2', b:'kb2', base:17.7,  jit:0.11,  dec:1, unit:'%',  pct:x=>x/25*100,  comma:false },
  { v:'kv3', b:'kb3', base:93.0,  jit:0.14,  dec:1, unit:'%',  pct:x=>x*0.93,    comma:false },
  { v:'kv4', b:'kb4', base:1410,  jit:9,     dec:0, unit:${JSON.stringify(overdueUnit)}, pct:x=>x/2400*100, comma:true }
];
function kpiTick(){
  KPI_LIVE.forEach(k => {
    const el = document.getElementById(k.v); if (!el) return;
    const val = k.base + (Math.random()*2 - 1) * k.jit;
    const txt = k.comma ? Math.round(val).toLocaleString('en-US') : val.toFixed(k.dec);
    el.innerHTML = txt + '<em>' + k.unit + '</em>';
    const bar = document.getElementById(k.b);
    if (bar) bar.style.width = Math.max(6, Math.min(99, k.pct(val))).toFixed(1) + '%';
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 520);
  });
  const t = document.getElementById('kpiTime');
  if (t){
    const d = new Date(), p2 = n => String(n).padStart(2,'0');
    t.textContent = ${JSON.stringify(livePrefix)} + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds());
  }
}
kpiTick(); setInterval(kpiTick, 2400);


NEB.start();
document.addEventListener('click',function(e){const b=e.target.closest('[data-ask]');if(b)document.getElementById('prototype-action').textContent=b.dataset.ask;});
`
}

/** 默认中文三维本体和指标动画脚本。 */
export const referenceScript = referenceScriptFor(defaultSessionPanelText)
