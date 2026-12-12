/* Superchain Theory II: IIA with Trinity of Souls, then IIB with Parthenos and the dives. */
(function(T){

  const { shared, showFeedback, el, dist } = T;

  const STYLES = /* css */ `
    .lc-num.sm{ font-size: 1.02rem; letter-spacing: 0.04em; }
    .wing-panel{ display: flex; flex-direction: column; gap: 4px; }
    .wing-svg{ width: 100%; height: auto; display: block; }
    .wing-caption{ margin: 0; font-size: 0.76rem; color: var(--mist-faint); text-align: center; }
    .wing-caption b{ color: var(--mist-dim); font-weight: 600; }
    /* Real time: the fight clock and the casts running, above the arena */
    .p5-live{ display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--line);
      border-radius: 12px; background: var(--nebula); }
    .p5-live-head{ display: flex; align-items: center; gap: 12px; }
    .p5-clock{ font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem; color: var(--mist);
      font-variant-numeric: tabular-nums; }
    .p5-clock small{ font-size: 0.7rem; color: var(--mist-faint); font-weight: 400; margin-left: 4px; }
    .p5-live-note{ flex: 1; font-size: 0.8rem; color: var(--mist-dim); }
    .p5-casts{ display: flex; flex-direction: column; gap: 6px; min-height: 26px; }
    .p5-cast{ display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px 10px; font-size: 0.8rem; color: var(--mist-dim); }
    .p5-cast b{ color: var(--mist); font-weight: 600; }
    .p5-left{ font-family: var(--font-mono); font-variant-numeric: tabular-nums; color: var(--mist); }
    .p5-cast-bar{ grid-column: 1 / -1; height: 5px; border-radius: 3px; background: var(--line); overflow: hidden; }
    .p5-cast-bar i{ display: block; height: 100%; background: var(--aether); transform-origin: left center; }
    .p5-idle{ font-size: 0.8rem; color: var(--mist-faint); }
    @media (prefers-reduced-motion: no-preference){
      .p5-fx-flash{ animation: p5-flash 1.1s ease-out forwards; }
    }
    @media (prefers-reduced-motion: reduce){ .p5-fx-flash{ opacity: 0.5; } }
    @keyframes p5-flash{ 0%{ opacity: 0; } 15%{ opacity: 0.9; } 100%{ opacity: 0; } }
    /* the set to practise: IIA, IIB or both in a row */
    .player-select.p5-sets{ grid-template-columns: repeat(3, 1fr); }
    .p5-pick-label{ margin: 0 0 8px; font-family: var(--font-mono); font-size: 0.7rem; letter-spacing: 0.14em;
      text-transform: uppercase; color: var(--mist-faint); }
    /* against the clock there is no stepping back: only a new pull */
    .layout.p5-timed .history-ctrls [data-history="undo"],
    .layout.p5-timed .history-ctrls [data-history="redo"],
    .layout.p5-timed .history-ctrls [data-history="rewind"]{ display: none; }
  `;

  const MARKUP = /* html */ `
  <div class="layout" id="panel-superchain2" role="tabpanel" aria-labelledby="tabBtn-superchain2" hidden>

    <section class="arena-wrap">
      <div class="step-row">
        <span class="step-pill" id="p5-stepPill">Step 1 · First cluster</span>
      </div>

      <div class="p5-live" id="p5-live" hidden>
        <div class="p5-live-head">
          <span class="p5-clock" id="p5-clock">0.0<small>s</small></span>
          <span class="p5-live-note" id="p5-liveNote"></span>
          <button type="button" class="btn" id="p5-start">Start ▶</button>
        </div>
        <div class="p5-casts" id="p5-casts"></div>
      </div>

      <div class="wing-panel" id="p5-wingPanel" hidden>
        <svg class="wing-svg" id="p5-wingArt" viewBox="0 0 600 142" role="img"
             aria-label="Athena's three wing pairs, showing which side glows for each cleave"></svg>
        <p class="wing-caption">Wings light <b>bottom to top</b>.</p>
      </div>

      <svg class="arena-svg" id="p5-arena" style="--zone-band: 23.09%" viewBox="48.8 18.8 502.4 648.4" role="img" aria-label="Top-down view of the Twelfth Circle arena during Superchain Theory II">
        <defs>
          <!-- the adds' column AoE is untelegraphed: only a quick fade off the north edge hints at it -->
          <linearGradient id="p5-addFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#e2523f" stop-opacity="0.42"/>
            <stop offset="0.07" stop-color="#e2523f" stop-opacity="0.14"/>
            <stop offset="0.2" stop-color="#e2523f" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <rect x="60" y="60" width="480" height="480" rx="6" fill="url(#floor)" pointer-events="none"/>
        <image href="assets/arena-phase1.svg" x="60" y="60" width="480" height="480" preserveAspectRatio="none" pointer-events="none"/>
        <!-- Athena's target circle: one column width in radius, as in Paradeigma II -->
        <circle cx="300" cy="300" r="120" fill="none" stroke="rgba(247,147,30,0.45)" stroke-width="1.6" stroke-dasharray="4 6" pointer-events="none"/>
        <g opacity="0.4" pointer-events="none">
          <g transform="translate(300,300)" fill="var(--aether)">
            <path d="M0 -18 L5 -5 L18 0 L5 5 L0 18 L-5 5 L-18 0 L-5 -5 Z"/>
          </g>
        </g>

        <g id="p5-tiles"></g>
        <g id="p5-adds"></g>
        <g id="p5-chains"></g>
        <g id="p5-players" pointer-events="none"></g>
        <g id="p5-fx" pointer-events="none"></g>
        <g id="p5-hits"></g>
        <g id="p5-zones"></g>
        <!-- after a failed pull against the clock: where you should have been -->
        <g id="p5-target" pointer-events="none"></g>
        <!-- against the clock: click anywhere to run there -->
        <g id="p5-freeHits"></g>

        <rect x="60" y="60" width="480" height="480" rx="6" fill="none" stroke="rgba(247,147,30,0.55)" stroke-width="2" filter="url(#glow)" pointer-events="none"/>
      </svg>

      <p class="arena-caption" id="p5-caption">Clusters appear in waves, so earlier ones fade once they have fired.</p>

      <div class="feedback" id="p5-feedback" hidden aria-live="polite"></div>
    </section>

    <aside class="hud">
      <div class="card player-card">
        <div class="card-head">
          <h2>Pace</h2>
          <span class="info-tip">
            <button type="button" class="info-btn" aria-label="About the pace" aria-expanded="false" aria-describedby="p5-paceTip">?</button>
            <span class="info-pop" role="tooltip" id="p5-paceTip"><b>Step by step</b> pauses the fight at each step while you answer each call. <b>Real time</b> runs the fight clock from our logs: click anywhere to move, and where you stand when each cleave, cluster, line and the floor goes is what counts.</span>
          </span>
        </div>
        <div class="role-select player-select cols-2" role="group" aria-label="Choose the pace">
          <button type="button" class="role-btn" data-pace="steps"><span>Step by step</span></button>
          <button type="button" class="role-btn" data-pace="live"><span>Real time</span></button>
        </div>
      </div>

      <div class="card">
        <h2>Superchain set</h2>
        <div class="p5-pick-label" id="p5-pickLabel">Practise</div>
        <div class="role-select player-select p5-sets" id="p5-setPick" role="group" aria-labelledby="p5-pickLabel"></div>
        <p class="player-note hint-only" id="p5-pickNote"></p>
      </div>

      <div class="card">
        <h2>Objective</h2>
        <p class="instr-text" id="p5-instrText"></p>
      </div>

      <details class="card">
        <summary>How the call works</summary>
        <ol>
          <li><b>Superchain Theory IIA</b> puts three clusters on the north, middle and south. The middle one always fires a green orb, then a donut, then a green orb, so the middle is <b>out, in, out</b>.</li>
          <li>North and south carry two shapes each: one short green orb, one long green orb, one <b>short purple jack</b>, and one long spiked shape that is orange or purple. Start at the cluster with the short purple jack and <b>pair up</b> there, staying clear of the middle: pairs line up from the <b>arena centre outwards</b>: <b>T1 and M1</b> nearest the centre, then <b>T2 and M2</b>, <b>H1 and R1</b>, and <b>H2 and R2</b> furthest out.</li>
          <li>Move into the middle for the donut, then finish at whichever cluster holds the <b>long spiked shape</b>. If your first cluster's long chain was green you run straight through to the far one; if it was orange or purple you come back. <b>Orange spreads, purple pairs.</b></li>
          <li><b>Trinity of Souls</b> runs alongside it. Three wings glow in order, each marking the half of the room it will cleave. Because IIA always glows bottom to top, Athena spins 180° between cleaves, so the <b>second</b> cleave lands on the half <b>opposite</b> its wing while the first and third land on theirs. Lit bottom to top, the pattern never makes you switch halves twice. Take every position on the safe half.</li>
          <li><b>Superchain Theory IIB</b> spawns in waves. Two clusters inside the middle first, one donut and one green orb: start <b>in the donut</b>.</li>
          <li>Then east and west, one green orb and one spiked shape. Go to the <b>spiked</b> side and resolve it there. <b>Parthenos</b> fires as you leave: an untelegraphed line that always runs <b>north to south</b> straight down Athena's hitbox, a <b>16 y</b> band down the middle of the floor that reaches the east and west clusters, knocking back anyone still in it. The red Paradeigma adds' lines follow afterwards, straight down from where the adds hang: <b>2 y nearer the middle</b> than in Paradeigma II, so one covers the middle and the other runs 2 y in from a wall.</li>
          <li>Last, north and south on long chains. One holds a lone green orb, the other a <b>green orb and an orange spiked ball</b> — go to that one and resolve <b>out and spread</b>. <b>Unnatural Enchainment</b> destroys seven tiles, and the survivor is always one of the four beside that final cluster.</li>
        </ol>
      </details>

      <div class="card">
        <h2>Shapes</h2>
        <div class="legend-list">
${T.SHAPE_LEGEND}
        </div>
      </div>
    </aside>

  </div>
  `;

  function initSuperchain2(){
    const RAD = Math.PI / 180;

    const SHAPE = {
      orb:    { icon:'#icon-orb',   color:'var(--good)',         label:'green orb' },
      donut:  { icon:'#icon-donut', color:'var(--umbral-soft)',  label:'blue donut' },
      orange: { icon:'#icon-add',   color:'var(--shape-orange)', label:'orange spiked ball' },
      purple: { icon:'#icon-jack',  color:'var(--shape-purple)', label:'purple jack' }
    };

    // Where the clusters sit, from the logs (the Superchain Burst and Coil casts' sources): IIA 10 yalms north and
    // south of the middle; IIB's inner pair 5 yalms north and south, its flanks 8 yalms east and west, its last pair
    // 10 yalms north and south. 12 units to the yalm.
    const A_POS = { N:[300,180], M:[300,300], S:[300,420] };
    const B_POS = { iN:[300,240], iS:[300,360], E:[396,300], W:[204,300], oN:[300,180], oS:[300,420] };
    const A_NAME = { N:'north', M:'middle', S:'south' };
    const B_NAME = { iN:'inner north', iS:'inner south', E:'east', W:'west', oN:'north', oS:'south' };

    // Fan directions for each cluster's chains, in screen degrees.
    const A_FAN = { N:[-135,-45], M:[160,180,200], S:[135,45] };
    const B_FAN = { iN:[-90], iS:[90], E:[0], W:[180], oN:[-133,-47], oS:[133,47] };

    const COLX = { L:180, R:420 }, ROWY = { 1:120, 2:240, 3:360, 4:480 };

    // Vertical bands, one per cluster row, split west and east by the cleave line.
    const BAND = { N:[60,242], M:[243,357], S:[358,540] };
    const HALF_NAME = { W:'west', E:'east' };
    // Trinity of Souls glows bottom to top in this set, so Athena spins 180° between cleaves:
    // the second one lands on the half opposite its wing, the first and third on theirs.
    const CLEAVE_FLIP = [false, true, false];

    // The first shapes: pairs line up north to south beside the first cluster, on the safe half.
    const PAIR_OF = { T1:0, M1:0, T2:1, M2:1, H1:2, R1:2, H2:3, R2:3 };
    const PAIR_NAME = ['T1 and M1', 'T2 and M2', 'H1 and R1', 'H2 and R2'];
    // Eight spots around the first cluster, between the shapes' diagonals. The four on the half the first
    // cleave spares are the pair spots, taken north to south. They sit about 3 yalms from it, as the raidplan
    // draws them: any further and the pair nearest the middle is inside the middle's green orb.
    const PAIR_R = 38;

    /* ---------- real time ---------- */
    // Seconds after Athena's Superchain Theory IIA / IIB cast ends: the median of every cached pull that reached each
    // beat (37 pulls for IIA; 10 to 21 for IIB, fewer for the later beats), none more than 0.1 s off it
    // (scratch/sc2live/live.py, Dec 2026).
    const LIVE_A = {
      trinity: [3.16, 13.14],        // Athena casts Trinity of Souls: the wings light, then she cleaves
      cleave: [13.14, 15.77, 18.34], // the three cleaves, each on half the room
      first: 13.22,                  // the short chains: the purple jack's cones, the middle's and the other side's orbs
      donut: 15.71,                  // the middle's donut
      midOrb: 18.20,                 // the middle's long green orb
      final: 21.74,                  // the long chains: the spiked shape's cones and the other side's long orb
      end: 22.4
    };
    const LIVE_B = {
      paradeigma: [3.16, 6.14],      // Athena casts Paradeigma: the two red adds appear north of the platform
      parthenos: [11.32, 16.31],     // Parthenos, the line baited north to south down her hitbox
      inner: 13.21,                  // the inner pair: a donut and a green orb
      ray: [17.61, 22.59],           // the red adds cast Ray of Light down their lines
      flank: 20.20,                  // the flanks: the spiked shape's cones and the other flank's orb
      enchain: [25.00, 31.99],       // Unnatural Enchainment: seven tiles marked, then the floor drops
      final: 29.20,                  // the last pair: a green orb with the orange cones, and a lone green orb
      end: 32.4
    };
    // The waves of IIB show up in the order the plan and the brief give (not timed in the logs): the inner pair from
    // the start, the flanks as Athena starts Paradeigma, the last pair once the inner pair has gone off.
    const B_SPAWN = { iN: 0, iS: 0, E: 3.16, W: 3.16, oN: 13.21, oS: 13.21 };
    // Everyone runs at 7 yalms a second, and the rest of the party moves off about 2 seconds after each thing
    // they need to read (as in Superchain I).
    const SPEED = 84, REACT = 2.0, TICK_MS = 33;
    // The game's data and Superchain I's: inside the donut's gap within 6 yalms, the green orb reaches 7, each cone is
    // 30° across (Actions 33499-33502); Parthenos is 16 wide (Action 33539; the logs hit up to 6.6 off the line).
    const DONUT_SAFE = 72, ORB_R = 84, CONE_HALF = 15, PARTH_HALF = 96;
    // Spots relative to Athena, as in Superchain I: facing her from the cluster, the tanks in front, then melee,
    // healers and ranged behind, the 1s on the right and the 2s on the left (degrees from the line towards her).
    // To pair, each DPS stacks just behind the support beside it.
    const AROUND = { T:22.5, M:67.5, H:112.5, R:157.5 };
    const PAIR_AT = { T:45, M:45, H:135, R:135 };
    // Around the flanks and IIA's last cluster the spots are 4 yalms out, as the raidplan draws them; at IIB's last
    // cluster 8.5, clear of its green orb.
    const NEAR_R = 48, FAR_R = 102;
    const SLOTS = ['T1', 'T2', 'H1', 'H2', 'M1', 'M2', 'R1', 'R2'];
    const roleOf = s => 'TH'.includes(s[0]) ? 'support' : 'dps';
    const PAIR = { M1:'T1', M2:'T2', R1:'H1', R2:'H2' };
    const partnerOf = s => PAIR[s] || Object.keys(PAIR).find(k => PAIR[k] === s);
    const JOB_COLOR = { T:'var(--umbral-soft)', H:'var(--good)', M:'var(--astral-soft)', R:'var(--astral-soft)' };
    const CENTRE = [300, 300];

    let pace = 'steps';
    // The set to practise, remembered: IIA alone, IIB alone, or both in a row as the fight runs them.
    const SETS = [{ id:'A', label:'IIA' }, { id:'B', label:'IIB' }, { id:'both', label:'Both' }];
    let practise = 'both';
    try{ const saved = localStorage.getItem('twelfth-p5-set'); if(SETS.some(x => x.id === saved)) practise = saved; }catch(e){}
    try{ if(localStorage.getItem('twelfth-p5-pace') === 'live') pace = 'live'; }catch(e){}
    const clock = { t: 0, running: false, timer: 0, last: 0 };
    const panel = document.getElementById('panel-superchain2');

    let st = {};
    const fb = document.getElementById('p5-feedback');

    function other(side){ return side === 'N' ? 'S' : 'N'; }
    function otherHalf(h){ return h === 'W' ? 'E' : 'W'; }

    function genA(){
      {
        st.firstSide  = Math.random() < 0.5 ? 'N' : 'S';
        st.returnToFirst = Math.random() < 0.5;
        st.finalSide  = st.returnToFirst ? st.firstSide : other(st.firstSide);
        st.finalShape = Math.random() < 0.5 ? 'orange' : 'purple';
        // Four shapes across north and south: short green orb, long green orb,
        // short purple jack, and the long spiked shape that decides the finish.
        st.shapes = {};
        // `at`: when each shape goes off against the clock
        st.shapes[st.firstSide] = [
          { s:'purple', len:'short', at: LIVE_A.first },
          { s: st.returnToFirst ? st.finalShape : 'orb', len:'long', at: LIVE_A.final }
        ];
        st.shapes[other(st.firstSide)] = [
          { s:'orb', len:'short', at: LIVE_A.first },
          { s: st.returnToFirst ? 'orb' : st.finalShape, len:'long', at: LIVE_A.final }
        ];
        st.shapes.M = [{ s:'orb', len:'short', at: LIVE_A.first }, { s:'donut', len:'medium', at: LIVE_A.donut }, { s:'orb', len:'long', at: LIVE_A.midOrb }];
        // a purple jack cones one role: which one, for the first shapes and for the last
        st.purple = [Math.random() < 0.5 ? 'support' : 'dps', Math.random() < 0.5 ? 'support' : 'dps'];

        // Trinity of Souls: three wings glow in order, each marking the half it cleaves. Lighting bottom to
        // top, the game never makes you switch halves twice, which leaves six safe-half patterns, each
        // equally likely.
        const SAFE = ['WWW', 'EEE', 'WEE', 'EWW', 'WWE', 'EEW'];
        st.safeHalf = [...SAFE[Math.floor(Math.random() * SAFE.length)]];
        st.cleave = st.safeHalf.map(otherHalf);
        st.wings  = st.cleave.map((c, i) => CLEAVE_FLIP[i] ? otherHalf(c) : c);
        st.aCluster = [st.firstSide, 'M', st.finalSide];
        st.wingsLit = true;   // the glow goes out once she starts cleaving
      }
    }

    function genB(){
      {
        st.donutSide = Math.random() < 0.5 ? 'N' : 'S';
        st.spikeSide = Math.random() < 0.5 ? 'E' : 'W';
        st.spikeShape = Math.random() < 0.5 ? 'orange' : 'purple';
        st.finalSide = Math.random() < 0.5 ? 'N' : 'S';
        const rows = st.finalSide === 'N' ? [1,2] : [3,4];
        st.safeTile = rows[Math.floor(Math.random()*2)] + (Math.random() < 0.5 ? 'L' : 'R');
        st.shapes = {};
        st.shapes['i' + st.donutSide] = [{ s:'donut', len:'short', at: LIVE_B.inner }];
        st.shapes['i' + other(st.donutSide)] = [{ s:'orb', len:'short', at: LIVE_B.inner }];
        st.shapes[st.spikeSide] = [{ s:st.spikeShape, len:'medium', at: LIVE_B.flank }];
        st.shapes[st.spikeSide === 'E' ? 'W' : 'E'] = [{ s:'orb', len:'medium', at: LIVE_B.flank }];
        st.shapes['o' + st.finalSide] = [{ s:'orb', len:'long', at: LIVE_B.final }, { s:'orange', len:'long', at: LIVE_B.final }];
        st.shapes['o' + other(st.finalSide)] = [{ s:'orb', len:'long', at: LIVE_B.final }];
        st.purple = [Math.random() < 0.5 ? 'support' : 'dps'];
        // Two red-crystal adds sit north and fire Ray of Light, a 10 y line, straight down from where they hang.
        // Unlike Paradeigma II (game x 85/105 or 95/115, the column centres) they hang 2 y nearer the middle:
        // game x 87 and 103 or 97 and 113, in every logged pull (19 of them, 2026-12-08). One line covers the
        // middle, the other runs 2 y in from a wall and leaves a 2 y strip there.
        st.diveCols = Math.random() < 0.5 ? [144, 336] : [264, 456];
      }
    }

    const DIVE_HALF = 60;

    // Walk the band edges to get the lanes across the floor, flagged safe or lethal.
    function diveLanes(){
      const edges = [60, 540];
      st.diveCols.forEach(c => {
        edges.push(Math.max(60, c - DIVE_HALF), Math.min(540, c + DIVE_HALF));
      });
      const cuts = [...new Set(edges)].sort((a, b) => a - b);
      const lanes = [];
      for(let i = 0; i < cuts.length - 1; i++){
        const a = cuts[i], b = cuts[i+1];
        if(b - a < 6) continue;
        const mid = (a + b) / 2;
        const danger = st.diveCols.some(c => Math.abs(mid - c) < DIVE_HALF);
        // the 2 y strip a line leaves at the wall: outside the line (the game checks a single point per player), but
        // the longest run to the last cluster
        lanes.push({ x:a, w:b - a, danger, strip: !danger && b - a <= 24 });
      }
      return lanes;
    }

    // A pull runs IIA and then IIB, the order the fight uses, unless you practise one of them alone.
    function startRound(){
      st.warned = []; st.step = 1;
      if(practise === 'B'){ genB(); st.set = 'B'; }
      else { genA(); st.set = 'A'; }
      resetLive();
      render();
    }
    // after IIA: on to IIB, or a new pull when IIA is practised alone
    const afterA = () => practise === 'A' ? { label: 'New pull ↻', fn: () => newRound() } : { label: 'Continue → Superchain IIB', fn: toB };
    function toB(){ genB(); st.set = 'B'; st.step = 1; resetLive(); render(); }

    /* ---------- drawing ---------- */
    function layer(id){
      const g = document.getElementById(id);
      g.innerHTML = '';
      return g;
    }
    function hitable(g, onPick, value, label){
      g.setAttribute('class', 'hit');
      g.setAttribute('tabindex', '0');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', label);
      g.addEventListener('click', () => onPick(value));
      g.addEventListener('keydown', e => {
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); onPick(value); }
      });
    }
    function lock(){
      document.querySelectorAll('#panel-superchain2 .hit').forEach(h => h.setAttribute('aria-disabled','true'));
    }

    const LEN = { short:62, medium:82, long:104 };

    function drawCluster(host, key, opts){
      opts = opts || {};
      const posMap = st.set === 'A' ? A_POS : B_POS;
      const fanMap = st.set === 'A' ? A_FAN : B_FAN;
      const [cx, cy] = posMap[key];
      // against the clock (opts.t) each shape drifts in along its chain and is gone once it has gone off
      const live = opts.t !== undefined, shapes = st.shapes[key] || [];
      const left = live ? shapes.filter(sh => opts.t < sh.at) : shapes;
      const g = el('g', { opacity: opts.dim || (live && !left.length) ? 0.3 : 1 });

      shapes.forEach((sh, i) => {
        if(live && opts.t >= sh.at) return;
        const fan = fanMap[key];
        const ang = (i < fan.length ? fan[i] : fan[fan.length - 1]) * RAD;
        // against the clock the shape lands right on the cluster as it goes off, further out for every second to go
        const len = live ? Math.min(170, 5.4 * (sh.at - opts.t)) : LEN[sh.len];
        const sx = cx + Math.cos(ang)*len, sy = cy + Math.sin(ang)*len;
        const s = SHAPE[sh.s];
        g.appendChild(el('line', { x1:cx, y1:cy, x2:sx, y2:sy, stroke:'rgba(160,180,255,0.45)',
          'stroke-width':2, 'stroke-dasharray':'5 4' }));
        g.appendChild(el('circle', { cx:sx, cy:sy, r:14, fill:'rgba(10,9,22,0.85)',
          stroke:s.color, 'stroke-width':1.5 }));
        const u = el('use', { href:s.icon, x:sx-12, y:sy-12 });
        u.style.color = s.color;
        g.appendChild(u);
      });

      if(opts.highlight){
        g.appendChild(el('circle', { cx, cy, r:27, fill:'none', stroke:'var(--aether)',
          'stroke-width':2.5, class:'pulse' }));
      }
      g.appendChild(el('circle', { cx, cy, r:15, fill:'var(--umbral)', opacity:0.35 }));
      g.appendChild(el('circle', { cx, cy, r:15, fill:'none', stroke:'var(--umbral-soft)', 'stroke-width':2 }));
      host.appendChild(g);
    }

    function clusterHits(keys, onPick){
      const host = layer('p5-hits');
      const posMap = st.set === 'A' ? A_POS : B_POS;
      const nameMap = st.set === 'A' ? A_NAME : B_NAME;
      keys.forEach(k => {
        const [cx, cy] = posMap[k];
        const g = el('g', {});
        g.appendChild(el('circle', { cx, cy, r:33, class:'focus-ring', fill:'none',
          stroke:'var(--mist)', 'stroke-width':2.5, opacity:0 }));
        g.appendChild(el('circle', { cx, cy, r:28, fill:'rgba(241,236,249,0.08)',
          stroke:'var(--mist)', 'stroke-width':2 }));
        hitable(g, onPick, k, nameMap[k] + ' cluster');
        host.appendChild(g);
      });
    }

    // One target per cluster row per half of the room: a click answers both the cluster
    // and the side of the cleave line at once.
    function bandHits(onPick){
      const host = layer('p5-hits');
      ['N','M','S'].forEach(k => {
        const [y0, y1] = BAND[k];
        ['W','E'].forEach(h => {
          const x = (h === 'W' ? 60 : 300) + 5, y = y0 + 5;
          const w = 235, hh = (y1 - y0) - 10;
          const g = el('g', {});
          g.appendChild(el('rect', { x, y, width:w, height:hh, rx:9, class:'focus-ring',
            fill:'none', stroke:'var(--mist)', 'stroke-width':2.5, opacity:0 }));
          g.appendChild(el('rect', { x, y, width:w, height:hh, rx:9,
            fill:'rgba(241,236,249,0.045)', stroke:'rgba(241,236,249,0.26)', 'stroke-width':1.5 }));
          const t = el('text', { x: h === 'W' ? x + 34 : x + w - 34, y: y + hh/2 + 4,
            'text-anchor':'middle', 'font-family':'Space Mono, monospace', 'font-size':12,
            'font-weight':700, 'letter-spacing':'0.08em', fill:'var(--mist-dim)' });
          t.textContent = h === 'W' ? 'WEST' : 'EAST';
          g.appendChild(t);
          hitable(g, onPick, k + '-' + h, A_NAME[k] + ' cluster, ' + HALF_NAME[h] + ' half');
          host.appendChild(g);
        });
      });
    }

    // Parthenos: an untelegraphed line north to south straight down Athena's hitbox, 16 yalms wide (Action 33539), so it
    // reaches the east and west clusters, and knocking back anyone caught in it.
    function drawParthenos(host, cls){
      host = host || document.getElementById('p5-chains');
      const w = 2 * PARTH_HALF, x = 300 - w/2;
      const g = el('g', { 'pointer-events':'none', class: cls || '' });
      g.appendChild(el('rect', { x, y:60, width:w, height:480, rx:4,
        fill:'rgba(242,165,60,0.20)', stroke:'var(--shape-orange)', 'stroke-width':2,
        'stroke-dasharray':'14 10', class:'stripe' }));
      const t = el('text', { x:300, y:94, 'text-anchor':'middle',
        'font-family':'Space Mono, monospace', 'font-size':12, 'font-weight':700,
        'letter-spacing':'0.1em', fill:'var(--shape-orange)' });
      t.textContent = 'PARTHENOS';
      g.appendChild(t);
      host.appendChild(g);
    }

    // Before you answer the columns are only hinted at below their adds, as in Paradeigma II; the full
    // lines show once you have picked.
    function drawDiveColumns(full){
      const host = document.getElementById('p5-adds');
      host.querySelectorAll('.p5-dive').forEach(n => n.remove());
      st.diveCols.forEach(c => {
        const x = Math.max(60, c - DIVE_HALF), w = Math.min(540, c + DIVE_HALF) - x;
        host.appendChild(el('rect', full
          ? { x, y:60, width:w, height:480, rx:4, fill:'rgba(226,82,63,0.16)', stroke:'var(--astral)', 'stroke-width':3,
              'stroke-dasharray':'13 11', class:'p5-dive stripe', 'pointer-events':'none' }
          : { x, y:60, width:w, height:480, fill:'url(#p5-addFade)', class:'p5-dive', 'pointer-events':'none' }));
        const add = el('circle', { cx:c, cy:42, r:12, fill:'var(--astral)',
          filter:'url(#glow)', class:'p5-dive', 'pointer-events':'none' });
        // Paradeigma's adds zoom out from Athena's hitbox the first time they show
        if(!full) T.zoomAdd(add, [c, 42], null, 0);
        host.appendChild(add);
      });
    }

    function drawDive(onPick){
      const hits = layer('p5-hits');
      drawDiveColumns(false);
      diveLanes().forEach((ln, i) => {
        const g = el('g', {});
        g.appendChild(el('rect', { x:ln.x+4, y:64, width:ln.w-8, height:472, rx:8, class:'focus-ring',
          fill:'none', stroke:'var(--mist)', 'stroke-width':2.5, opacity:0 }));
        // no outline: the lanes are just the floor, only a keyboard focus ring shows them
        g.appendChild(el('rect', { x:ln.x+4, y:64, width:ln.w-8, height:472, rx:8, fill:'transparent' }));
        hitable(g, onPick, String(i), 'Lane ' + (i+1) + ' of ' + diveLanes().length);
        hits.appendChild(g);
      });
    }

    function drawCleave(half){
      const host = document.getElementById('p5-chains');
      host.appendChild(el('rect', { x: half === 'W' ? 60 : 300, y:60, width:240, height:480, rx:6,
        fill:'rgba(226,82,63,0.24)', stroke:'rgba(226,82,63,0.65)', 'stroke-width':2,
        'stroke-dasharray':'9 6', 'pointer-events':'none' }));
      const t = el('text', { x: half === 'W' ? 180 : 420, y:88, 'text-anchor':'middle',
        'font-family':'Space Mono, monospace', 'font-size':12, 'font-weight':700,
        'letter-spacing':'0.1em', fill:'var(--astral-soft)', 'pointer-events':'none' });
      t.textContent = 'CLEAVED';
      host.appendChild(t);
    }

    function tileHits(onPick, doomed, only){
      const host = layer('p5-tiles');
      const hits = layer('p5-hits');
      [1,2,3,4].forEach(r => ['L','R'].forEach(c => {
        const key = r + c;
        const x = c === 'L' ? 60 : 300, y = 60 + (r-1)*120;
        const dead = doomed.indexOf(key) >= 0;
        host.appendChild(el('rect', { x:x+3, y:y+3, width:234, height:114, rx:5,
          fill: dead ? 'rgba(226,82,63,0.17)' : 'rgba(74,143,224,0.13)',
          stroke: dead ? 'rgba(226,82,63,0.55)' : 'rgba(130,182,242,0.5)',
          'stroke-width':1.5, 'stroke-dasharray': dead ? '8 6' : 'none' }));
        if(dead){
          host.appendChild(el('line', { x1:300, y1:300, x2:COLX[c], y2:ROWY[r],
            stroke:'var(--astral)', 'stroke-width':2, 'stroke-dasharray':'6 6',
            opacity:0.5, class:'stripe' }));
        }
        if(only && key !== only) return;
        const g = el('g', {});
        g.appendChild(el('rect', { x:x+10, y:y+10, width:220, height:100, rx:7, class:'focus-ring',
          fill:'none', stroke:'var(--mist)', 'stroke-width':2.5, opacity:0 }));
        g.appendChild(el('rect', { x:x+10, y:y+10, width:220, height:100, rx:7,
          fill:'rgba(241,236,249,0.05)', stroke:'rgba(241,236,249,0.3)', 'stroke-width':1.5 }));
        hitable(g, onPick, key, 'Tile ' + key);
        hits.appendChild(g);
      }));
    }

    function drawZones(options, onPick){
      const host = layer('p5-zones');
      const n = options.length, gap = 14, span = 480;
      const w = (span - gap*(n-1)) / n;
      options.forEach((o, i) => {
        const x = 60 + i*(w + gap), y = 556, h = 100, cx = x + w/2;
        const g = el('g', {});
        g.appendChild(el('rect', { x, y, width:w, height:h, rx:12, class:'focus-ring',
          fill:'none', stroke:'var(--mist)', 'stroke-width':2, opacity:0 }));
        g.appendChild(el('rect', { x, y, width:w, height:h, rx:12,
          fill:'rgba(241,236,249,0.06)', stroke:'var(--line-strong)', 'stroke-width':1.5 }));
        if(o.icon){
          const u = el('use', { href:o.icon, x: cx-12, y: y+16 });
          u.style.color = o.color || 'var(--mist)';
          g.appendChild(u);
        }
        const t1 = el('text', { x:cx, y: o.icon ? y+62 : y+46, 'text-anchor':'middle',
          'font-family':'Space Mono, monospace', 'font-size':13, 'font-weight':700, fill:'var(--mist)' });
        t1.textContent = o.label;
        g.appendChild(t1);
        const t2 = el('text', { x:cx, y: o.icon ? y+80 : y+66, 'text-anchor':'middle',
          'font-family':'Archivo, sans-serif', 'font-size':11, fill:'var(--mist-dim)' });
        t2.textContent = o.sub || '';
        g.appendChild(t2);
        hitable(g, onPick, o.id, o.label + ' ' + (o.sub || ''));
        host.appendChild(g);
      });
    }

    /* ---------- render ---------- */
    function pill(t){
      document.getElementById('p5-stepPill').textContent =
        (st.set === 'A' ? 'IIA' : 'IIB') + ' · ' + t;
    }
    function instr(h){ document.getElementById('p5-instrText').innerHTML = h; }
    function caption(t){ document.getElementById('p5-caption').textContent = t; }

    const WING_ROW_Y = [110, 78, 46];          // first to glow sits at the bottom
    const WING_ORD = ['1st', '2nd', '3rd'];

    function renderWings(){
      const panel = document.getElementById('p5-wingPanel');
      panel.hidden = st.set !== 'A';
      if(st.set !== 'A') return;
      const host = document.getElementById('p5-wingArt');
      host.innerHTML = '';

      const title = el('text', { x:300, y:18, 'text-anchor':'middle',
        'font-family':'Space Mono, monospace', 'font-size':10, 'letter-spacing':'0.18em',
        fill:'var(--mist-faint)' });
      title.textContent = 'TRINITY OF SOULS';
      host.appendChild(title);

      WING_ROW_Y.forEach((y, i) => {
        ['W','E'].forEach(side => {
          const on = st.wingsLit && side === st.wings[i];
          const d = side === 'W'
            ? `M288,${y} L206,${y-15} Q190,${y} 206,${y+15} Z`
            : `M312,${y} L394,${y-15} Q410,${y} 394,${y+15} Z`;
          const wing = el('path', { d,
            fill: on ? 'var(--aether)' : 'none',
            stroke: on ? 'var(--aether-soft)' : 'var(--line-strong)',
            'stroke-width': on ? 2 : 1.5,
            opacity: on ? 0.95 : 0.35 });
          if(on) wing.setAttribute('filter', 'url(#glow)');
          host.appendChild(wing);
        });
        const ord = el('text', { x:62, y:y + 4, 'font-family':'Space Mono, monospace',
          'font-size':11, 'font-weight':700, fill:'var(--mist-faint)' });
        ord.textContent = WING_ORD[i];
        host.appendChild(ord);
      });


      const boss = el('g', { filter:'url(#glow)' });
      boss.appendChild(el('path', { d:'M0 -20 L6 -6 L20 0 L6 6 L0 20 L-6 6 L-20 0 L-6 -6 Z',
        fill:'var(--aether)', transform:'translate(300,78)' }));
      host.appendChild(boss);

      [['WEST', 150], ['EAST', 450]].forEach(([txt, x]) => {
        const t = el('text', { x, y:136, 'text-anchor':'middle',
          'font-family':'Space Mono, monospace', 'font-size':10, 'letter-spacing':'0.12em',
          fill:'var(--mist-faint)' });
        t.textContent = txt;
        host.appendChild(t);
      });
    }

    function renderPick(){
      document.getElementById('p5-setPick').innerHTML = SETS.map(x =>
        `<button type="button" class="role-btn" data-set="${x.id}" aria-pressed="${x.id === practise}"><span>${x.label}</span></button>`).join('');
      document.getElementById('p5-pickNote').textContent = practise === 'both'
        ? 'Each pull runs IIA, then IIB, as the fight does.'
        : `Each pull runs Superchain Theory II${practise} alone.`;
    }
    function render(){
      renderPick();
      renderWings();
      ['p5-tiles', 'p5-adds', 'p5-chains', 'p5-hits', 'p5-zones', 'p5-players', 'p5-target'].forEach(layer);
      if(!st.live){ layer('p5-fx'); layer('p5-freeHits'); }
      fb.hidden = true;
      renderLive();
      // against the clock the step text keeps the height of the tallest it will show, so the arena holds still
      T.holdPrompt('superchain2', st.live ? liveTexts() : null);
      if(st.live) return renderLiveScene();
      if(st.set === 'A') renderA(); else renderB();
    }

    function renderA(){
      const host = document.getElementById('p5-chains');
      caption('Every position is a cluster and a half of the room: the cluster answers the chain, the half answers the cleave.');
      if(st.step === 1){
        pill('Step 1 · Open the set');
        instr(`Three clusters are chained up and Athena's wings are lighting. Click where you stand for the <span class="hl">first</span> shapes.<span class="hint"> Go to the cluster that opens the set, the one with the <span class="hl">short purple chain</span>, on the half the first cleave spares.</span>`);
        ['N','M','S'].forEach(k => drawCluster(host, k, {}));
        bandHits(answerA1);
      } else if(st.step === 2){
        pill('Step 2 · First shapes');
        instr(`You are at the <span class="hl">${A_NAME[st.firstSide]}</span> cluster on the <span class="hl">${HALF_NAME[st.safeHalf[0]]}</span> half, and its short chains are pulling in. As <span class="hl">${shared.slot}</span>, click where you stand to take the short chains' shapes.<span class="hint"> The short purple jack cones one role, so <b>pair up</b>: the pairs line up from the <b>arena centre outwards</b>, <b>T1 M1</b>, <b>T2 M2</b>, <b>H1 R1</b>, <b>H2 R2</b>.</span>`);
        ['N','M','S'].forEach(k => drawCluster(host, k, { dim: k !== st.firstSide, highlight: k === st.firstSide }));
        drawFirstSpots(answerFirst);
      } else if(st.step === 3){
        pill('Step 3 · Into the donut');
        instr(`You paired up and the first shapes have fired. Click where you stand for the <span class="hl">second</span> shapes.<span class="hint"> Take the <b>donut</b>, on the half the second cleave spares: IIA always lights <b>bottom to top</b>, so Athena spins 180° between cleaves and the second one lands on the half <b>opposite</b> its wing.</span>`);
        ['N','M','S'].forEach(k => drawCluster(host, k, { dim: k === st.firstSide }));
        bandHits(answerA2);
      } else if(st.step === 4){
        pill('Step 4 · Finish the set');
        instr(`Donut resolved, and the middle's long green orb is about to go off. Click where you stand for the <span class="hl">last</span> shapes.<span class="hint"> Go to the cluster that finishes the set, the one with the <span class="hl">long spiked shape</span>, on the half the third cleave spares.</span>`);
        ['N','M','S'].forEach(k => drawCluster(host, k, { dim: k === 'M' }));
        bandHits(answerA3);
      } else {
        pill('Step 5 · Final shape');
        instr(`You are at the <span class="hl">${A_NAME[st.finalSide]}</span> cluster for its long chain. How do you take the long chain's shape?<span class="hint"> <b>Orange spreads</b> to clock positions, <b>purple pairs</b> a DPS with a support, both taken relative to the boss.</span>`);
        ['N','M','S'].forEach(k => drawCluster(host, k, { dim: k !== st.finalSide, highlight: k === st.finalSide }));
        drawZones([
          { id:'spread', label:'SPREAD', sub:'clock positions', icon:'#icon-spread' },
          { id:'pairs',  label:'PAIR UP', sub:'with your partner', icon:'#icon-stack' }
        ], answerA4);
      }
    }

    function renderB(){
      const host = document.getElementById('p5-chains');
      caption('Clusters appear in waves, so earlier ones fade once they have fired.');
      if(st.step === 1){
        pill('Step 1 · Open inside');
        instr(`Two clusters have spawned inside the middle.<span class="hint"> One is chained to a donut and one to a green orb.</span> Where do you <span class="hl">start</span>?`);
        ['iN','iS'].forEach(k => drawCluster(host, k, {}));
        clusterHits(['iN','iS'], answerB1);
      } else if(st.step === 2){
        pill('Step 2 · East or west');
        instr(`East and west have spawned while Athena casts Paradeigma.<span class="hint"> One holds a green orb, the other a <span class="hl">spiked shape</span>.</span> Which way do you go?`);
        ['iN','iS'].forEach(k => drawCluster(host, k, { dim:true }));
        ['E','W'].forEach(k => drawCluster(host, k, {}));
        clusterHits(['E','W'], answerB2);
      } else if(st.step === 3){
        pill('Step 3 · Resolve the spike');
        instr(`Parthenos has gone off behind you and you are at the <span class="hl">${B_NAME[st.spikeSide]}</span> cluster. How do you take this cluster's shape?<span class="hint"> <b>Orange spreads</b> to clock positions, <b>purple pairs</b> a DPS with a support.</span>`);
        ['iN','iS'].forEach(k => drawCluster(host, k, { dim:true }));
        ['E','W'].forEach(k => drawCluster(host, k, { dim: k !== st.spikeSide, highlight: k === st.spikeSide }));
        drawZones([
          { id:'spread', label:'SPREAD', sub:'clock positions', icon:'#icon-spread' },
          { id:'pairs',  label:'PAIR UP', sub:'with your partner', icon:'#icon-stack' }
        ], answerB3);
      } else if(st.step === 4){
        pill('Step 4 · Reposition');
        instr(`The shape is resolved, and north and south are already up on long chains. Click where you move to now.<span class="hint"> The two red <b>Paradeigma</b> adds north of the platform each fire a line straight down from where they hang, so stand in a gap between their lines.</span>`);
        ['E','W'].forEach(k => drawCluster(host, k, { dim:true }));
        // the final clusters are already showing, to draw the eye away from the adds
        ['oN','oS'].forEach(k => drawCluster(host, k, {}));
        drawDive(answerB4);
      } else if(st.step === 5){
        pill('Step 5 · Final cluster');
        instr(`Columns dodged. North and south are up on long chains — one carries a lone green orb, the other a <span class="hl">green orb and an orange spiked ball</span>. Which cluster is yours?<span class="hint"> The set finishes on the cluster carrying <b>both</b> shapes.</span>`);
        ['E','W'].forEach(k => drawCluster(host, k, { dim:true }));
        ['oN','oS'].forEach(k => drawCluster(host, k, {}));
        clusterHits(['oN','oS'], answerB5);
      } else if(st.step === 6){
        pill('Step 6 · Final shapes');
        instr(`You are at the <span class="hl">${B_NAME['o'+st.finalSide]}</span> cluster and its long chains are pulling in, while Unnatural Enchainment starts taking tiles. How do you take the shapes?<span class="hint"> A green orb is a point-blank and the orange ball cones everyone, so it is always <b>out and spread</b> — the tiles come after.</span>`);
        const doomed = [];
        [1,2,3,4].forEach(r => ['L','R'].forEach(c => { if(r+c !== st.safeTile) doomed.push(r+c); }));
        // the surviving tile is already readable and clickable, but the shapes come first
        tileHits(answerB6Tile, doomed, st.safeTile);
        drawCluster(host, 'o' + st.finalSide, { highlight:true });
        drawZones([
          { id:'in-spread',  label:'IN',  sub:'spread', icon:'#icon-spread' },
          { id:'in-pairs',   label:'IN',  sub:'pairs',  icon:'#icon-stack' },
          { id:'out-spread', label:'OUT', sub:'spread', icon:'#icon-spread' },
          { id:'out-pairs',  label:'OUT', sub:'pairs',  icon:'#icon-stack' }
        ], answerB6);
      } else {
        pill('Step 7 · The last tile');
        instr(`You are out from the <span class="hl">${B_NAME['o'+st.finalSide]}</span> cluster and spread. Unnatural Enchainment is taking <span class="hl">seven of the eight tiles</span> — click the one that survives.<span class="hint"> The survivor is always one of the <b>four tiles beside the final cluster</b>.</span>`);
        const doomed = [];
        [1,2,3,4].forEach(r => ['L','R'].forEach(c => { if(r+c !== st.safeTile) doomed.push(r+c); }));
        tileHits(answerB7, doomed);
        drawCluster(host, 'o' + st.finalSide, { highlight:true });
      }
    }

    /* ---------- answers ---------- */
    function step(n){
      return { label: 'Continue → Step ' + n, fn: () => { st.step = n; render(); } };
    }

    function judge(ok, title, why, next){
      if(ok){
        showFeedback(fb, ok === 'warn' ? 'warn' : true, title, why, next.label, next.fn);
      } else {
        showFeedback(fb, false, title, why, 'New pull ↻', () => newRound());
      }
    }

    // Each IIA position is judged on both halves of the answer: the cluster and the side.
    function cleaveWhy(i){
      const w = st.wings[i], c = st.cleave[i];
      return CLEAVE_FLIP[i]
        ? `The <b>${HALF_NAME[w]}</b> wing glowed, but she has spun 180° since the first cleave, so this one lands <b>${HALF_NAME[c]}</b> instead — stand <b>${HALF_NAME[st.safeHalf[i]]}</b>.`
        : `The <b>${HALF_NAME[w]}</b> wing glowed and she is facing as she started, so it cleaves <b>${HALF_NAME[c]}</b> — stand <b>${HALF_NAME[st.safeHalf[i]]}</b>.`;
    }

    function judgeA(id, i, clusterWhy, next){
      lock();
      const parts = String(id).split('-');
      const wantCluster = st.aCluster[i], wantHalf = st.safeHalf[i];
      const okCluster = parts[0] === wantCluster, okHalf = parts[1] === wantHalf;
      const ok = okCluster && okHalf;
      drawCleave(st.cleave[i]);
      const title = ok ? 'Good position'
        : (!okCluster && !okHalf) ? 'Wrong cluster and wrong half'
        : (!okCluster ? 'Wrong cluster' : 'Caught by the cleave');
      judge(ok, title, clusterWhy + ' ' + cleaveWhy(i), next);
    }

    // The eight spots around the first cluster, each tagged with its half and its place north to south there.
    function firstSpots(){
      const spots = [];
      ['N', 'S'].forEach(c => {
        const [cx, cy] = A_POS[c], mine = [];
        for(let k = 0; k < 8; k++){
          const a = (k * 45 - 67.5) * RAD;
          mine.push({ cluster:c, xy:[cx + Math.cos(a) * PAIR_R, cy + Math.sin(a) * PAIR_R], half: Math.cos(a) > 0 ? 'E' : 'W' });
        }
        // pairs count from the arena's centre outwards, so the order flips between the north and south clusters
        ['E', 'W'].forEach(h => mine.filter(sp => sp.half === h).sort((p, q) => Math.abs(p.xy[1] - 300) - Math.abs(q.xy[1] - 300))
          .forEach((sp, i) => { sp.index = i; sp.id = c + '-' + h + '-' + i; sp.label = `${A_NAME[c]} cluster, ${HALF_NAME[h]} side, spot ${i + 1} from the arena centre`; }));
        spots.push(...mine);
      });
      return spots;
    }
    function pairSpot(i){ return firstSpots().find(sp => sp.cluster === st.firstSide && sp.half === st.safeHalf[0] && sp.index === i).xy; }
    function drawFirstSpots(onPick){
      const host = layer('p5-hits');
      firstSpots().filter(sp => sp.cluster === st.firstSide && sp.half === st.safeHalf[0]).forEach(sp => {
        const [x, y] = sp.xy;
        const g = el('g', {});
        g.appendChild(el('circle', { cx:x, cy:y, r:17, class:'focus-ring', fill:'none', stroke:'var(--mist)', 'stroke-width':2.5, opacity:0 }));
        g.appendChild(el('circle', { cx:x, cy:y, r:13, fill:'rgba(241,236,249,0.12)', stroke:'var(--mist)', 'stroke-width':2 }));
        hitable(g, onPick, sp.id, sp.label);
        host.appendChild(g);
      });
    }
    function drawPairs(yours){
      const host = document.getElementById('p5-chains');
      const me = shared.slot;
      ['T1','M1','T2','M2','H1','R1','H2','R2'].forEach(slot => {
        const i = PAIR_OF[slot], [px, py] = pairSpot(i);
        const dps = slot[0] === 'M' || slot[0] === 'R';
        let [x, y] = [px + (dps ? 9 : -9), py];
        if(slot === me && yours) [x, y] = yours;
        const color = slot[0] === 'T' ? 'var(--umbral-soft)' : slot[0] === 'H' ? 'var(--good)' : 'var(--astral-soft)';
        const g = el('g', { 'pointer-events':'none' });
        if(slot === me) g.appendChild(el('circle', { cx:x, cy:y, r:15, fill:'none', stroke:'var(--mist)', 'stroke-width':2.2 }));
        g.appendChild(el('circle', { cx:x, cy:y, r:10.5, fill:'rgba(10,9,22,0.94)', stroke:color, 'stroke-width':1.5 }));
        const t = el('text', { x, y:y + 3.2, 'text-anchor':'middle', 'font-family':'Space Mono, monospace', 'font-size':8, 'font-weight':700, fill:color });
        t.textContent = slot;
        g.appendChild(t);
        host.appendChild(g);
      });
    }

    function answerFirst(id){
      lock();
      layer('p5-hits');
      const want = PAIR_OF[shared.slot];
      const ok = id === st.firstSide + '-' + st.safeHalf[0] + '-' + want;
      const spot = firstSpots().find(sp => sp.id === id);
      drawCleave(st.cleave[0]);
      drawPairs(ok ? null : spot.xy);
      const rule = `The short chain on the ${A_NAME[st.firstSide]} cluster is the <b>purple jack</b>, which cones one role, so everyone <b>pairs up</b>, a DPS with a support. In IIA the first shape is <b>always pairs</b>. The pairs take the four spots around the cluster on the <b>${HALF_NAME[st.safeHalf[0]]}</b> half, the one the first cleave spares, lined up from the <b>arena centre outwards</b>: <b>T1 and M1</b> nearest the centre, then <b>T2 and M2</b>, <b>H1 and R1</b>, and <b>H2 and R2</b> furthest out — so on the ${A_NAME[st.firstSide]} cluster T1 and M1 take the ${st.firstSide === 'N' ? 'southmost' : 'northmost'} spot. As <b>${shared.slot}</b> you stand with the <b>${PAIR_NAME[want]}</b> pair.`;
      let title, why;
      if(ok){ title = 'Paired up'; why = `${rule} The cones fan out between the pairs.`; }
      else { title = 'Wrong pair spot'; why = `That is where the <b>${PAIR_NAME[spot.index]}</b> pair stands, so two pairs would share one cone. ${rule}`; }
      judge(ok, title, why, step(3));
    }

    function answerA1(id){
      st.wingsLit = false;   // the glow goes out once she starts cleaving
      judgeA(id, 0,
        `The <b>short purple jack</b> is on the ${A_NAME[st.firstSide]} cluster, so the set opens there, well clear of the middle's green orb.`,
        step(2));
    }

    function answerA2(id){
      judgeA(id, 1,
        `The middle cluster's medium chain is the <b>blue donut</b>, so everyone runs <b>into the middle</b> and hugs it.`,
        step(4));
    }

    function answerA3(id){
      const why = st.returnToFirst
        ? `Your first cluster's long chain was the <b>${SHAPE[st.finalShape].label}</b>, so you turn around and come <b>back to where you started</b>, in the ${A_NAME[st.finalSide]}.`
        : `Your first cluster's long chain was a <b>green orb</b>, so the spiked shape has to be on the far cluster — <b>run straight through</b> to the ${A_NAME[st.finalSide]}.`;
      judgeA(id, 2, why, step(5));
    }

    function answerA4(id){
      lock();
      const want = st.finalShape === 'orange' ? 'spread' : 'pairs';
      const ok = id === want;
      judge(ok, ok ? 'Superchain IIA cleared' : 'Wrong formation',
        `The long chain there is the <b>${SHAPE[st.finalShape].label}</b>, so ${st.finalShape === 'orange' ? 'it cones every player and you take your <b>clock position</b> around the cluster' : 'it cones one role and you <b>pair up</b>, a DPS with a support'}. Watch the middle's long green orb at the same time and keep the melee out of it. Apodialogos or Peridialogos follows, then On the Soul, then IIB.`,
        afterA());
    }

    function answerB1(k){
      lock();
      const ok = k === 'i' + st.donutSide;
      judge(ok, ok ? 'Good start' : 'Wrong cluster',
        `The <b>blue donut</b> is on the ${B_NAME['i'+st.donutSide]} cluster and the other holds a green orb, so the party opens <b>inside the donut</b>.`,
        step(2));
    }

    function answerB2(k){
      lock();
      const ok = k === st.spikeSide;
      drawParthenos();
      judge(ok, ok ? 'Right side' : 'Wrong side',
        `The <b>${SHAPE[st.spikeShape].label}</b> is chained ${B_NAME[st.spikeSide]}, and the other side is only a green orb, so you leave the donut toward the <b>${B_NAME[st.spikeSide]}</b>. <b>Parthenos</b> fires as you go: an untelegraphed line north to south, straight down Athena's hitbox. It is 16 yalms wide and reaches the flank clusters, so step past the cluster until it has gone off, then come back in; anyone still in its lane gets knocked back.`,
        step(3));
    }

    function answerB3(id){
      lock();
      const want = st.spikeShape === 'orange' ? 'spread' : 'pairs';
      const ok = id === want;
      judge(ok, ok ? 'Correct formation' : 'Wrong formation',
        `A <b>${SHAPE[st.spikeShape].label}</b> means ${st.spikeShape === 'orange' ? '<b>spread</b> to your clock positions' : '<b>pair up</b>, a DPS with a support'}, taken relative to the boss just as in the first Superchain. While you sit there, find the gaps between the red Paradeigma adds in the north, because their lines fire next.`,
        step(4));
    }

    function answerB4(idx){
      lock();
      const lanes = diveLanes();
      const ln = lanes[Number(idx)];
      const ok = ln.danger ? false : ln.strip ? 'warn' : true;
      drawDiveColumns(true);
      const rule = `Two red Paradeigma adds float just north of the platform and each fires a <b>10 y line</b> straight down from where it hangs. ` +
        `Here they hang <b>2 y nearer the middle</b> than in Paradeigma II, so the lines sit off the floor's columns: one covers the middle, ` +
        `the other runs 2 y in from a wall. The safe ground is the <b>6 y gap</b> between the lines and the <b>12 y lane</b> on the far side of the middle one. ` +
        `Find them while you are still resolving the shape rather than after.`;
      judge(ok, ln.danger ? 'Caught by a line' : ln.strip ? 'Safe, but far from the last cluster' : 'Clear of the lines',
        (ln.danger ? `The final clusters can wait: they resolve only after the adds have fired. ` :
         ln.strip ? `The line stops 2 y short of the wall, so that strip is outside it, but it is the farthest you can be from the last cluster: up to about 30 yalms to your spot there, more than 4 of the 6.6 seconds between Ray of Light and the last cluster. From the gap or the wide lane you have 2 to 3 seconds to spare. ` : '') + rule,
        step(5));
    }

    function answerB5(k){
      lock();
      const ok = k === 'o' + st.finalSide;
      judge(ok, ok ? 'Right cluster' : 'Wrong cluster',
        `The ${B_NAME['o'+st.finalSide]} cluster carries <b>both a green orb and an orange spiked ball</b>, so that is the last one.`,
        step(6));
    }

    function tileWords(key){
      const ROW = { '1':'first', '2':'second', '3':'third', '4':'fourth' };
      return `the ${ROW[key[0]]} row, ${key[1] === 'L' ? 'west' : 'east'}`;
    }

    const OUT_SPREAD = `The final cluster carries a <b>green orb</b>, a point-blank, so stay <b>out</b> off the cluster, and an <b>orange spiked ball</b>, which cones everyone, so <b>spread</b> to your clock position. In IIB the last shape is <b>always out and spread</b>.`;
    function answerB6(id){
      lock();
      const ok = id === 'out-spread';
      const inside = id.indexOf('in') === 0, pairs = id.indexOf('pairs') > 0;
      let title, why;
      if(ok){ title = 'Out and spread'; why = `${OUT_SPREAD} Keep an eye on the tiles while you stand there.`; }
      else if(inside && pairs){ title = 'Wrong on both counts'; why = `Inside, the green orb's point-blank hits everyone, and in pairs the orange cones double up. ${OUT_SPREAD}`; }
      else if(inside){ title = 'Caught by the green orb'; why = `Inside the cluster you are in the green orb's point-blank. ${OUT_SPREAD}`; }
      else { title = 'Doubled up in the cones'; why = `The orange ball cones <b>every</b> player, so pairs take two cones each. ${OUT_SPREAD}`; }
      judge(ok, title, why, step(7));
    }

    function answerB6Tile(){
      lock();
      judge(false, 'Shapes first',
        `That tile does survive, but the final shapes land before Unnatural Enchainment resolves. Leaving now means you miss the out-and-spread. ${OUT_SPREAD} Move to the tile straight after.`,
        step(7));
    }

    function answerB7(key){
      lock();
      const ok = key === st.safeTile;
      judge(ok, ok ? 'Superchain IIB cleared' : 'That tile is going away',
        `Only <b>${tileWords(st.safeTile)}</b> survives. Unnatural Enchainment always leaves one of the <b>four tiles beside the final cluster</b>, so you already know which half of the floor to read before the tethers appear. Move there straight out of the spread, while the cast is still running. Athena then casts On the Soul twice and goes untargetable for her enrage.`,
        { label: 'New pull ↻', fn: newRound });
    }

    /* ---------- real time ---------- */
    const LIVE = () => st.set === 'A' ? LIVE_A : LIVE_B;
    function resetLive(){
      stopClock();
      (st.fxTimers || []).forEach(clearTimeout);
      st.fxTimers = [];
      st.me = shared.slot;
      st.live = pace === 'live';
      st.fired = {}; st.over = false; st.paused = false; st.rayStrip = false;
      // against the clock the wings only light as Athena starts Trinity of Souls
      st.wingsLit = st.set === 'A' && !st.live;
      clock.t = 0;
      panel.classList.toggle('p5-timed', st.live);
      const b = document.getElementById('p5-start');
      b.hidden = !st.live; b.textContent = 'Start ▶'; b.style.visibility = ''; b.parentNode.style.minHeight = '';
      ['p5-fx', 'p5-target', 'p5-freeHits', 'p5-players', 'p5-adds'].forEach(layer);
      // the most casts the strip ever shows at once, so it keeps that many rows throughout
      st.castSlots = Math.max(1, ...Array.from({ length: Math.ceil(LIVE().end * 10) }, (_, k) => liveRows(k * 0.1).length));
      st.moves = {};
      // the party starts stacked around Athena
      SLOTS.forEach((s, k) => { const a = k * Math.PI / 4; setAt(s, [300 + Math.cos(a) * 60, 300 + Math.sin(a) * 60]); });
    }

    /* ---------- where everyone belongs ---------- */
    const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];
    const idx = s => SLOTS.indexOf(s);
    const halfSign = h => h === 'E' ? 1 : -1;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    // IIA. Before the wings light, the party waits just outside the first cluster, away from the middle.
    function gatherA(s){
      const c = A_POS[st.firstSide], out = st.firstSide === 'N' ? -1 : 1, k = idx(s);
      return [c[0] + [-30, -10, 10, 30][k % 4], c[1] + out * (k < 4 ? 6 : 26)];
    }
    // The pairs on the half the first cleave spares, from the arena centre outwards; each DPS just beside its
    // support, on the side away from the middle, inside the one cone.
    function firstPairSpot(s){
      const sp = firstSpots().find(p => p.cluster === st.firstSide && p.half === st.safeHalf[0] && p.index === PAIR_OF[s]).xy;
      if(roleOf(s) === 'support') return sp;
      const u = unit(A_POS[st.firstSide], sp), perp = [-u[1], u[0]], a = add(sp, perp, 8), b = add(sp, perp, -8);
      return dist(a, CENTRE) > dist(b, CENTRE) ? a : b;
    }
    // in the donut's gap, on the half the second cleave spares
    function donutSpot(s){
      const k = idx(s), sg = halfSign(st.safeHalf[1]);
      return [300 + sg * (k % 2 ? 48 : 22), 300 + [-36, -12, 12, 36][k >> 1]];
    }
    // at the last cluster on the half the third cleave spares, out of the middle's long orb
    function lastGatherA(s){
      const c = A_POS[st.finalSide], out = st.finalSide === 'N' ? -1 : 1, k = idx(s), sg = halfSign(st.safeHalf[2]);
      return [300 + sg * (k % 2 ? 48 : 22), c[1] + out * [-20, -4, 12, 28][k >> 1]];
    }
    // a spot around cluster c relative to Athena: the clock spots to spread, or the pairs (each DPS just behind)
    function aroundSpot(c, s, form, R){
      const f = unit(c, CENTRE), right = [-f[1], f[0]], side = s[1] === '1' ? right : [-right[0], -right[1]];
      const a = (form === 'orange' ? AROUND[s[0]] : PAIR_AT[s[0]]) * RAD;
      const dir = [f[0] * Math.cos(a) + side[0] * Math.sin(a), f[1] * Math.cos(a) + side[1] * Math.sin(a)];
      return add(c, dir, R + (form === 'purple' && PAIR[s] ? 14 : 0));
    }
    const finalSpotA = s => aroundSpot(A_POS[st.finalSide], s, st.finalShape, NEAR_R);
    // IIB. In the donut, on its side away from the green orb.
    function innerSpot(s){
      const c = B_POS['i' + st.donutSide], away = st.donutSide === 'N' ? -1 : 1, k = idx(s);
      return [300 + [-36, -12, 12, 36][k % 4], c[1] + away * (k < 4 ? 6 : 30)];
    }
    // past the spiked flank's cluster, out of Parthenos
    function flankGather(s){
      const k = idx(s), sg = halfSign(st.spikeSide);
      return [300 + sg * (120 + (k % 2) * 24), 300 + [-36, -12, 12, 36][k >> 1]];
    }
    const flankSpot = s => aroundSpot(B_POS[st.spikeSide], s, st.spikeShape, NEAR_R);
    // the nearest real gap between the red adds' lines (the 6 yalm gap or the 12 yalm lane, never the wall strip, the
    // longest run to the last cluster)
    function laneSpot(p){
      let best = null;
      diveLanes().filter(l => !l.danger && !l.strip).forEach(l => {
        const x = clamp(p[0], l.x + 18, l.x + l.w - 18), d = Math.abs(x - p[0]);
        if(!best || d < best.d) best = { d, x };
      });
      return [best.x, p[1]];
    }
    const finalSpotB = s => aroundSpot(B_POS['o' + st.finalSide], s, 'orange', FAR_R);
    const tileRect = () => { const r = +st.safeTile[0], c = st.safeTile[1]; return { x: c === 'L' ? 60 : 300, y: 60 + (r - 1) * 120 }; };
    function tileSpot(p){ const r = tileRect(); return [clamp(p[0], r.x + 18, r.x + 222), clamp(p[1], r.y + 18, r.y + 102)]; }
    const onTile = p => { const r = tileRect(); return p[0] > r.x && p[0] < r.x + 240 && p[1] > r.y && p[1] < r.y + 120; };
    // Parthenos: the 16 yalm band north to south through Athena
    const inParth = p => Math.abs(p[0] - 300) < PARTH_HALF;

    /* ---------- movement ---------- */
    function posAt(s, t){
      const m = st.moves[s];
      if(t <= m.t0) return m.from;
      if(m.dur <= 0 || t >= m.t0 + m.dur) return m.to;
      const k = (t - m.t0) / m.dur;
      return [m.from[0] + (m.to[0] - m.from[0]) * k, m.from[1] + (m.to[1] - m.from[1]) * k];
    }
    function setAt(s, p){ st.moves[s] = { from:p, to:p, t0:0, dur:0 }; }
    function moveTo(s, to){ const from = posAt(s, clock.t); st.moves[s] = { from, to, t0: clock.t, dur: dist(from, to) / SPEED }; }
    function othersTo(fn){ SLOTS.filter(s => s !== st.me).forEach(s => moveTo(s, fn(s))); }
    const here = t => posAt(st.me, t);
    const party = t => { const p = {}; SLOTS.forEach(s => { p[s] = posAt(s, t); }); return p; };

    /* ---------- the fight clock ---------- */
    function stopClock(){ clock.running = false; if(clock.timer) clearTimeout(clock.timer); clock.timer = 0; }
    function startClock(){
      if(!st.live || clock.running || st.over) return;
      if(st.paused){ st.paused = false; fb.hidden = true; }
      clock.running = true;
      clock.last = performance.now();
      // the button keeps its room and the header its height, so the arena does not move as the clock starts
      const b = document.getElementById('p5-start'), head = b.parentNode;
      if(!T.leadBeside('superchain2') && !head.style.minHeight) head.style.minHeight = head.getBoundingClientRect().height + 'px';
      b.style.visibility = 'hidden';
      liveText();
      freePick(here(clock.t), livePick);
      clock.timer = setTimeout(tick, TICK_MS);
    }
    // A warning stops the clock mid-pull: everyone freezes, and the floor takes no clicks until Resume.
    function pauseClock(){
      if(!clock.running || st.over) return;
      stopClock();
      st.paused = true;
      endFreePick();
      const b = document.getElementById('p5-start');
      b.textContent = 'Resume ▶';
      b.style.visibility = '';
      renderLive();
    }
    // The clock only runs while you can see it: switching mechanic or tab pauses it.
    function tick(){
      if(!clock.running) return;
      clock.timer = setTimeout(tick, TICK_MS);
      const now = performance.now(), dt = Math.min(0.1, (now - clock.last) / 1000);
      clock.last = now;
      if(panel.hidden || document.hidden) return;
      clock.t += dt;
      onTime();
      if(!st.over) drawScene();
      renderLive();
    }
    function onTime(){
      const t = clock.t, L = LIVE();
      const at = (key, time, fn) => { if(t >= time && !st.fired[key] && !st.over && !st.paused){ st.fired[key] = true; fn(); } };
      if(st.set === 'A'){
        at('p-gather', REACT, () => othersTo(gatherA));
        at('wings', L.trinity[0], () => { st.wingsLit = true; renderWings(); });
        at('p-pairs', L.trinity[0] + REACT, () => othersTo(firstPairSpot));
        at('c-cleave0', L.cleave[0], () => checkCleave(0));
        at('c-first', L.first, checkFirstA);
        at('p-donut', L.first + 0.3, () => { othersTo(donutSpot); liveText(); });
        at('c-donut', L.donut, checkDonutA);
        at('c-cleave1', L.cleave[1], () => checkCleave(1));
        at('p-last', L.donut + 0.2, () => { othersTo(lastGatherA); liveText(); });
        at('c-midOrb', L.midOrb, checkMidOrb);
        at('c-cleave2', L.cleave[2], () => checkCleave(2));
        at('p-final', L.cleave[2] + 0.1, () => { othersTo(finalSpotA); liveText(); });
        at('c-final', L.final, checkFinalA);
        at('end', L.end, liveClear);
      } else {
        at('p-inner', REACT, () => othersTo(innerSpot));
        at('adds', L.paradeigma[1], () => drawDiveColumns(false));
        at('c-inner', L.inner, checkInner);
        at('p-flank', L.inner + 0.3, () => { othersTo(flankGather); liveText(); });
        at('c-parth', L.parthenos[1], checkParthenos);
        at('p-spike', L.parthenos[1] + 0.1, () => { othersTo(flankSpot); liveText(); });
        at('c-flank', L.flank, checkFlank);
        at('p-ray', L.flank + 0.2, () => { othersTo(s => laneSpot(posAt(s, clock.t))); liveText(); });
        at('c-ray', L.ray[1], checkRay);
        at('p-final', L.ray[1] + 0.1, () => { othersTo(finalSpotB); liveText(); });
        at('tiles', L.enchain[0], drawTilesLive);
        at('c-final', L.final, checkFinalB);
        at('p-tile', L.final + 0.1, () => { othersTo(s => tileSpot(posAt(s, clock.t))); liveText(); });
        at('c-floor', L.enchain[1], checkFloor);
        at('end', L.end, liveClear);
      }
    }

    /* ---------- judging, on where you are ---------- */
    const sec = t => `<b>${t.toFixed(1)} s</b>`;
    const yalms = d => (d / 12).toFixed(1);
    const angleAt = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]) / RAD;
    const angGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
    const inCone = (c, aim, p) => dist(c, p) > 6 && angGap(angleAt(c, aim), angleAt(c, p)) <= CONE_HALF;
    const SIDE_WORD = s => s[1] === '1' ? 'right' : 'left';
    const AROUND_WORD = { T:'in front, towards Athena', M:'beside it, towards the front', H:'beside it, towards the back', R:'behind it' };
    function spotWord(form){
      return form === 'orange'
        ? `<b>spread</b> relative to Athena: yours is ${AROUND_WORD[st.me[0]]}, on the <b>${SIDE_WORD(st.me)}</b>`
        : `<b>paired</b>: ${PAIR[st.me] ? `you stand just behind <b>${partnerOf(st.me)}</b>` : `<b>${partnerOf(st.me)}</b> stands just behind you`}, on the <b>${SIDE_WORD(st.me)}</b> ${'TM'.includes(st.me[0]) ? 'towards the front' : 'towards the back'}`;
    }
    // The cones from cluster c: the orange ball's at every player, the purple jack's at one role, each to be shared
    // by its partner. As in Superchain I.
    function coneCheck(c, form, role, when, rule, target){
      const pos = party(when), me = pos[st.me];
      const aims = form === 'orange' ? SLOTS : SLOTS.filter(s => roleOf(s) === role);
      aims.forEach(s => fxAdd(wedge(c, pos[s], form === 'orange' ? 'rgba(242,165,60,0.4)' : 'rgba(176,131,234,0.42)'), 1200));
      if(form === 'orange'){
        const clash = SLOTS.find(s => s !== st.me && inCone(c, me, pos[s]));
        if(clash) liveFail('Cones overlap', `The orange spiked ball sent a narrow cone at every player at ${sec(when)}, and yours and <b>${clash}</b>'s overlapped, so you both took two. ${rule}`, target);
        return;
      }
      const word = role === 'support' ? 'supports' : 'DPS', targeted = SLOTS.filter(s => roleOf(s) === role);
      if(targeted.includes(st.me)){
        const sharers = SLOTS.filter(s => s !== st.me && inCone(c, me, pos[s]));
        if(!sharers.length) return liveFail('Cone not shared', `The purple jack aimed its cones at the ${word} at ${sec(when)}, you among them, and nobody stood in yours to split it, so you took its full damage alone. ${rule}`, target);
        if(sharers.length > 1 || sharers.some(s => targeted.includes(s))) return liveFail('Cones overlap', `The purple jack aimed its cones at the ${word} at ${sec(when)}, and yours caught <b>${sharers.join(' and ')}</b>, more than your partner. ${rule}`, target);
        return;
      }
      const cones = targeted.filter(s => inCone(c, pos[s], me));
      if(!cones.length) return liveFail('Cone not shared', `The purple jack aimed its cones at the ${word} at ${sec(when)}, and you were in none of them, so your partner <b>${partnerOf(st.me)}</b> took theirs alone. ${rule}`, target);
      if(cones.length > 1) return liveFail('Two cones', `The purple jack aimed its cones at the ${word} at ${sec(when)}, and you stood in both <b>${cones.join(' and ')}</b>'s. ${rule}`, target);
      if(cones[0] !== partnerOf(st.me)) return liveFail('Cone taken alone', `The purple jack aimed its cones at the ${word} at ${sec(when)}. You stood in <b>${cones[0]}</b>'s rather than your partner <b>${partnerOf(st.me)}</b>'s, so ${partnerOf(st.me)} took theirs alone. ${rule}`, target);
    }

    function firstRuleA(){
      return `The short purple jack is on the ${A_NAME[st.firstSide]} cluster: the pairs take the four spots around it on the <b>${HALF_NAME[st.safeHalf[0]]}</b> half, about 3 yalms out, from the arena centre outwards: T1 and M1, T2 and M2, H1 and R1, H2 and R2. You stand with <b>${PAIR_NAME[PAIR_OF[st.me]]}</b>.`;
    }
    function checkCleave(i){
      if(i === 0){ st.wingsLit = false; renderWings(); }
      const half = st.cleave[i], when = LIVE_A.cleave[i], p = here(when);
      fxAdd(el('rect', { x: half === 'W' ? 60 : 300, y:60, width:240, height:480, fill:'rgba(226,82,63,0.35)', class:'p5-fx-flash' }), 1200);
      if((p[0] < 300 ? 'W' : 'E') === half)
        liveFail('Caught by the cleave', `Trinity of Souls cleaved the <b>${HALF_NAME[half]}</b> half at ${sec(when)} with you in it. ${cleaveWhy(i)}`, [firstPairSpot, donutSpot, lastGatherA][i](st.me));
    }
    function checkFirstA(){
      const when = LIVE_A.first, c = A_POS[st.firstSide], o = A_POS[other(st.firstSide)], p = here(when);
      fxOrb(CENTRE); fxOrb(o);
      if(dist(p, CENTRE) < ORB_R) return liveFail('Caught in the orb', `The middle's short green orb went off at ${sec(when)} with you ${yalms(dist(p, CENTRE))} yalms from it. It reaches 7, so the pair nearest the middle stays close to the cluster. ${firstRuleA()}`, firstPairSpot(st.me), { orb: CENTRE });
      if(dist(p, o) < ORB_R) return liveFail('Caught in the orb', `The ${A_NAME[other(st.firstSide)]} cluster's short green orb went off at ${sec(when)} with you ${yalms(dist(p, o))} yalms from it. ${firstRuleA()}`, firstPairSpot(st.me), { orb: o });
      coneCheck(c, 'purple', st.purple[0], when, firstRuleA(), firstPairSpot(st.me));
    }
    function checkDonutA(){
      const when = LIVE_A.donut, p = here(when);
      fxDonut(CENTRE);
      if(dist(p, CENTRE) > DONUT_SAFE) liveFail('Outside the donut', `The middle's donut went off at ${sec(when)} with you ${yalms(dist(p, CENTRE))} yalms from the middle. It only leaves a gap of about 6 yalms, so run right in, on the <b>${HALF_NAME[st.safeHalf[1]]}</b> half for the second cleave.`, donutSpot(st.me), { donut: CENTRE });
    }
    function checkMidOrb(){
      const when = LIVE_A.midOrb, p = here(when);
      fxOrb(CENTRE);
      if(dist(p, CENTRE) < ORB_R) liveFail('Caught in the orb', `The middle's long green orb went off at ${sec(when)} with you ${yalms(dist(p, CENTRE))} yalms from it. Leave the donut for the last cluster as soon as it has gone off: the orb reaches 7 yalms.`, lastGatherA(st.me), { orb: CENTRE });
    }
    function finalRuleA(){
      return `The long ${SHAPE[st.finalShape].label} is on the ${A_NAME[st.finalSide]} cluster: ${spotWord(st.finalShape)}.`;
    }
    function checkFinalA(){
      const when = LIVE_A.final, o = A_POS[other(st.finalSide)], p = here(when);
      fxOrb(o);
      if(dist(p, o) < ORB_R) return liveFail('Caught in the orb', `The ${A_NAME[other(st.finalSide)]} cluster's long green orb went off at ${sec(when)} with you inside it. The set finishes on the cluster with the <b>long spiked shape</b>. ${finalRuleA()}`, finalSpotA(st.me), { orb: o });
      coneCheck(A_POS[st.finalSide], st.finalShape, st.purple[1], when, finalRuleA(), finalSpotA(st.me));
    }
    function checkInner(){
      const when = LIVE_B.inner, d = B_POS['i' + st.donutSide], o = B_POS['i' + other(st.donutSide)], p = here(when);
      fxDonut(d); fxOrb(o);
      const rule = `The inner ${A_NAME[st.donutSide]} cluster has the donut: stand inside it, on its side away from the green orb.`;
      if(dist(p, d) > DONUT_SAFE) return liveFail('Outside the donut', `The donut went off at ${sec(when)} with you ${yalms(dist(p, d))} yalms from its cluster: it leaves a gap of about 6. ${rule}`, innerSpot(st.me), { donut: d });
      if(dist(p, o) < ORB_R) return liveFail('Caught in the orb', `The green orb went off at ${sec(when)} with you ${yalms(dist(p, o))} yalms from it: it reaches 7. ${rule}`, innerSpot(st.me), { orb: o });
    }
    function checkParthenos(){
      const when = LIVE_B.parthenos[1];
      const g = el('g', {}); drawParthenos(g, 'p5-fx-flash'); fxAdd(g, 1300);
      if(inParth(here(when))) return liveFail('Hit by Parthenos', `Parthenos went off at ${sec(when)} with you in it: a 16 yalm band north to south through Athena, out to the east and west clusters. Leave for the <b>${HALF_NAME[st.spikeSide]}</b> flank, with the spiked shape, and stand past its cluster.`, flankGather(st.me));
    }
    function flankRule(){
      return `The ${SHAPE[st.spikeShape].label} is on the <b>${HALF_NAME[st.spikeSide]}</b> flank: ${spotWord(st.spikeShape)}.`;
    }
    function checkFlank(){
      const when = LIVE_B.flank, o = B_POS[st.spikeSide === 'E' ? 'W' : 'E'], p = here(when);
      fxOrb(o);
      if(dist(p, o) < ORB_R) return liveFail('Caught in the orb', `The other flank's green orb went off at ${sec(when)} with you inside it. Go to the flank with the <b>spiked shape</b>. ${flankRule()}`, flankSpot(st.me), { orb: o });
      coneCheck(B_POS[st.spikeSide], st.spikeShape, st.purple[0], when, flankRule(), flankSpot(st.me));
    }
    const RAY_RULE = `Each red add fires a 10 yalm line straight down from where it hangs, 2 yalms nearer the middle than in Paradeigma II: one covers the middle, the other runs 2 yalms in from a wall. The safe ground is the 6 yalm gap between them or the 12 yalm lane beyond the middle one.`;
    function checkRay(){
      const when = LIVE_B.ray[1], p = here(when);
      st.diveCols.forEach(c => { const x = Math.max(60, c - DIVE_HALF); fxAdd(el('rect', { x, y:60, width: Math.min(540, c + DIVE_HALF) - x, height:480, fill:'rgba(226,82,63,0.45)', class:'p5-fx-flash' }), 1200); });
      layer('p5-adds');
      const ln = diveLanes().find(l => p[0] >= l.x && p[0] <= l.x + l.w);
      if(ln && ln.danger) return liveFail('Caught by a line', `Ray of Light went off at ${sec(when)} with you in a line. ${RAY_RULE}`, laneSpot(p));
      if(ln && ln.strip){
        const run = dist(p, finalSpotB(st.me)), left = LIVE_B.final - when;
        st.rayStrip = true;
        offPlan('Safe, but far from the last cluster', `Ray of Light went off at ${sec(when)} with you in the 2 yalm strip the line leaves at the wall. It missed you, but from there your spot at the last cluster is ${yalms(run)} yalms away: ${(run / SPEED).toFixed(1)} s of running of the ${left.toFixed(1)} s before it goes off, with no room for a late start or a detour. From the gap or the wide lane you have seconds to spare. ${RAY_RULE}`, `Ray of Light taken in the 2 yalm strip at the wall, ${yalms(run)} yalms from your last spot`);
      }
    }
    function finalRuleB(){
      return `The ${B_NAME['o' + st.finalSide]} cluster carries both the green orb and the orange spiked ball: <b>out and spread</b>, beyond 7 yalms, relative to Athena: yours is ${AROUND_WORD[st.me[0]]}, on the <b>${SIDE_WORD(st.me)}</b>.`;
    }
    function checkFinalB(){
      const when = LIVE_B.final, f = B_POS['o' + st.finalSide], o = B_POS['o' + other(st.finalSide)], p = here(when);
      fxOrb(f); fxOrb(o);
      if(dist(p, f) < ORB_R) return liveFail('Caught in the orb', `The last cluster's green orb went off at ${sec(when)} with you ${yalms(dist(p, f))} yalms from it: it reaches 7. ${finalRuleB()}`, finalSpotB(st.me), { orb: f });
      if(dist(p, o) < ORB_R) return liveFail('Caught in the orb', `The lone green orb went off at ${sec(when)} with you inside it. ${finalRuleB()}`, finalSpotB(st.me), { orb: o });
      coneCheck(f, 'orange', null, when, finalRuleB(), finalSpotB(st.me));
    }
    function checkFloor(){
      const when = LIVE_B.enchain[1], p = here(when);
      drawTilesLive();
      if(!onTile(p)) liveFail('Fell with the floor', `Unnatural Enchainment took seven tiles at ${sec(when)}, and you were not on the one left: <b>${tileWords(st.safeTile)}</b>, one of the four beside the last cluster. Read it from the chains while you spread, and step onto it straight after the cones.`, tileSpot(p));
    }
    // `shape`: caught by a green orb or outside a donut's gap, where the way out is plain once you see how far it
    // reaches: the orb's edge in red, the donut's gap in green.
    function liveFail(title, why, target, shape){
      if(st.over) return;
      st.over = true;
      stopClock();
      endFreePick();
      renderLive();
      drawScene();
      const host = layer('p5-target');
      if(target) T.drawTarget(host, target, here(clock.t));
      if(shape && shape.orb) host.appendChild(el('circle', { cx:shape.orb[0], cy:shape.orb[1], r:ORB_R, fill:'rgba(226,82,63,0.14)',
        stroke:'var(--astral)', 'stroke-width':3, 'stroke-dasharray':'7 5', class:'stripe' }));
      if(shape && shape.donut) host.appendChild(el('circle', { cx:shape.donut[0], cy:shape.donut[1], r:DONUT_SAFE, fill:'rgba(111,209,154,0.14)',
        stroke:'var(--good)', 'stroke-width':3, 'stroke-dasharray':'7 5', class:'stripe' }));
      fb.dataset.noUndo = '1';
      showFeedback(fb, false, title, why, 'New pull ↻', () => newRound());
    }
    // A harmless play off the group's plan pauses the pull: resume from here or start again.
    function offPlan(title, why, item){
      st.warned.push(item);
      pauseClock();
      fb.dataset.noUndo = '1';
      showFeedback(fb, 'warn', title, `${why}<br><br>The pull is paused: resume from here, or start a new pull.`,
        'Resume ▶', startClock, [{ label: 'New pull ↻', onClick: () => newRound() }]);
    }
    function liveClear(){
      if(st.over) return;
      st.over = true;
      stopClock();
      endFreePick();
      renderLive();
      fb.dataset.noUndo = '1';
      if(st.set === 'A'){
        showFeedback(fb, true, 'Superchain IIA cleared', `You were where you needed to be at every beat.<ul>`
          + `<li>First shapes at <b>${LIVE_A.first.toFixed(1)} s</b>: paired at the ${A_NAME[st.firstSide]} cluster, ${HALF_NAME[st.safeHalf[0]]} half</li>`
          + `<li>Donut at <b>${LIVE_A.donut.toFixed(1)} s</b>: in, ${HALF_NAME[st.safeHalf[1]]} half</li>`
          + `<li>Last shapes at <b>${LIVE_A.final.toFixed(1)} s</b>: ${st.finalShape === 'orange' ? 'spread' : 'paired'} at the ${A_NAME[st.finalSide]} cluster</li></ul>`,
          afterA().label, afterA().fn);
        return;
      }
      const items = [`Inner pair at <b>${LIVE_B.inner.toFixed(1)} s</b>: in the donut`,
        `Parthenos at <b>${LIVE_B.parthenos[1].toFixed(1)} s</b>: clear of it`,
        `Flank at <b>${LIVE_B.flank.toFixed(1)} s</b>: ${st.spikeShape === 'orange' ? 'spread' : 'paired'} on the ${HALF_NAME[st.spikeSide]}`,
        `Ray of Light at <b>${LIVE_B.ray[1].toFixed(1)} s</b>: ${st.rayStrip ? 'in the strip at the wall' : 'between the lines'}`,
        `Last pair at <b>${LIVE_B.final.toFixed(1)} s</b>: out and spread`,
        `The floor at <b>${LIVE_B.enchain[1].toFixed(1)} s</b>: on ${tileWords(st.safeTile)}`];
      if(st.warned.length) return showFeedback(fb, 'warn', 'Cleared, off plan', `You survived every beat, but not the way the group plays it.<ul>${items.concat(st.warned.map(w => `Off plan: ${w}`)).map(i => `<li>${i}</li>`).join('')}</ul>`, 'New pull ↻', () => newRound());
      showFeedback(fb, true, practise === 'B' ? 'Superchain IIB cleared' : 'Superchain II cleared', `You were where you needed to be at every beat.<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`, 'New pull ↻', () => newRound());
    }

    /* ---------- the casts running ---------- */
    function liveRows(t = clock.t){
      const rows = [], L = LIVE();
      const addRow = (from, to, who, what) => { if(t >= from && t < to) rows.push({ from, to, who, what }); };
      if(st.set === 'A'){
        addRow(L.trinity[0], L.trinity[1], 'Athena', 'Trinity of Souls');
        addRow(L.first - 0.98, L.first, 'Superchain', 'the short chains');
        addRow(L.donut - 0.98, L.donut, 'Superchain', "the middle's donut");
        addRow(L.midOrb - 0.98, L.midOrb, 'Superchain', "the middle's long orb");
        addRow(L.final - 0.98, L.final, 'Superchain', 'the long chains');
      } else {
        addRow(L.paradeigma[0], L.paradeigma[1], 'Athena', 'Paradeigma');
        addRow(L.parthenos[0], L.parthenos[1], 'Athena', 'Parthenos');
        addRow(L.inner - 0.98, L.inner, 'Superchain', 'the inner pair');
        addRow(L.ray[0], L.ray[1], 'Red adds', 'Ray of Light');
        addRow(L.flank - 0.98, L.flank, 'Superchain', 'the flanks');
        addRow(L.enchain[0], L.enchain[1], 'Athena', 'Unnatural Enchainment');
        addRow(L.final - 0.98, L.final, 'Superchain', 'the last pair');
      }
      return rows;
    }
    function renderLive(){
      const box = document.getElementById('p5-live');
      box.hidden = !st.live;
      if(!st.live) return;
      document.getElementById('p5-clock').innerHTML = `${clock.t.toFixed(1)}<small>s</small>`;
      document.getElementById('p5-casts').innerHTML = T.castRows('p5', liveRows(), clock.t,
        clock.t === 0 ? `Superchain Theory II${st.set} has gone off. The chains are drifting in.` : 'Nothing casting.', st.castSlots);
      document.getElementById('p5-liveNote').innerHTML = !clock.running && !st.over && !st.paused && clock.t === 0
        ? '<span class="hint">Click to move as the fight unfolds: where you stand when each part goes off is what counts.</span>' : '';
    }

    /* ---------- what to do now, against the clock ---------- */
    const PRE = {
      A: `Athena has cast Superchain Theory IIA: north, middle and south are chained to their shapes, the shorter the chain the sooner it lands, and Trinity of Souls follows. The fight clock runs in real time from here. Press Start, then click to move as the fight unfolds.`,
      B: `Athena has cast Superchain Theory IIB: the inner pair is chained up first, the flanks and the last pair follow, with Paradeigma, Parthenos and Unnatural Enchainment around them. Press Start, then click to move as the fight unfolds.`
    };
    const phaseOf = t => st.set === 'A'
      ? (t < LIVE_A.first ? 0 : t < LIVE_A.donut ? 1 : t < LIVE_A.cleave[2] ? 2 : 3)
      : (t < LIVE_B.inner ? 0 : t < LIVE_B.parthenos[1] ? 1 : t < LIVE_B.flank ? 2 : t < LIVE_B.ray[1] ? 3 : t < LIVE_B.final ? 4 : 5);
    function phaseText(set, i){
      if(set === 'A') return [
        ['Step 1 · Open the set', `Pair up at the cluster with the <span class="hl">short purple jack</span>, on the half the first cleave spares.<span class="hint"> Read Athena's wings: they light bottom to top, and the second cleave lands opposite its wing. The pairs line up around the cluster from the arena centre outwards (T1 M1, T2 M2, H1 R1, H2 R2), about 3 yalms from it, so the middle's orb misses the nearest pair.</span>`],
        ['Step 2 · Into the donut', `Run into the middle for the <span class="hl">donut</span>, on the half the second cleave spares.<span class="hint"> Its gap is about 6 yalms around the middle.</span>`],
        ['Step 3 · To the last cluster', `Go to the cluster with the <span class="hl">long spiked shape</span>, on the half the third cleave spares, and out of the middle's long green orb.<span class="hint"> If your first cluster's long chain was green, it is the far one; otherwise come back. The orb reaches 7 yalms.</span>`],
        ['Step 4 · Last shape', `Take your spot for the long spiked shape: <b>orange spreads, purple pairs</b>.<span class="hint"> Relative to Athena, facing her from the cluster: tanks in front, then melee, healers and ranged behind, 1s on the right and 2s on the left; to pair, each DPS stands just behind the support beside it.</span>`]
      ][i];
      return [
        ['Step 1 · Inner pair', `Get <span class="hl">inside the donut</span>, on its side away from the green orb.<span class="hint"> The donut leaves a gap of about 6 yalms; the orb reaches 7.</span>`],
        ['Step 2 · Clear Parthenos', `Leave for the flank with the <span class="hl">spiked shape</span> and get <span class="hl">out of Athena's line</span> before Parthenos lands.<span class="hint"> It is a 16 yalm band down the middle, out to the flank clusters, so stand past them.</span>`],
        ['Step 3 · The flank', `Take your spot at the spiked flank: <b>orange spreads, purple pairs</b>, relative to Athena.<span class="hint"> Facing her from the cluster: tanks in front, then melee, healers and ranged behind, 1s on the right and 2s on the left.</span>`],
        ['Step 4 · Ray of Light', `Step into a gap between the red adds' lines.<span class="hint"> Each is 10 yalms wide, straight down from its add: take the 6 yalm gap between them or the 12 yalm lane beyond the middle one. The 2 yalm strip at the wall is safe too, but it is the longest run to the last cluster.</span>`],
        ['Step 5 · Last pair', `Go to the cluster with <span class="hl">both a green orb and an orange spiked ball</span>: <b>out and spread</b>.<span class="hint"> Out beyond 7 yalms, spots relative to Athena as before. Read the chained tiles meanwhile: the one left is beside this cluster.</span>`],
        ['Step 6 · The last tile', `Get onto the <span class="hl">tile that survives</span> before Unnatural Enchainment ends at ${LIVE_B.enchain[1].toFixed(1)} s.<span class="hint"> It is the one tile not chained, beside the last cluster.</span>`]
      ][i];
    }
    function liveText(){ const [p, h] = phaseText(st.set, phaseOf(clock.t)); pill(p); instr(h); }
    const liveTexts = () => [PRE.A, PRE.B, ...[0, 1, 2, 3].map(i => phaseText('A', i)[1]), ...[0, 1, 2, 3, 4, 5].map(i => phaseText('B', i)[1])];

    /* ---------- drawing, against the clock ---------- */
    function fxAdd(node, ms){
      document.getElementById('p5-fx').appendChild(node);
      st.fxTimers.push(setTimeout(() => node.remove(), ms));
    }
    const fxOrb = c => fxAdd(el('circle', { cx:c[0], cy:c[1], r:ORB_R, fill:'rgba(111,209,154,0.4)', class:'p5-fx-flash' }), 1200);
    const fxDonut = c => fxAdd(el('path', { d:`M60 60H540V540H60Z M${c[0] - DONUT_SAFE} ${c[1]}a${DONUT_SAFE} ${DONUT_SAFE} 0 1 0 ${2 * DONUT_SAFE} 0a${DONUT_SAFE} ${DONUT_SAFE} 0 1 0 ${-2 * DONUT_SAFE} 0Z`,
      'fill-rule':'evenodd', fill:'rgba(130,182,242,0.32)', class:'p5-fx-flash', 'clip-path':'url(#arenaClip)' }), 1200);
    function wedge(c, aim, colour){
      const a = angleAt(c, aim) * RAD, h = CONE_HALF * RAD, L = 600;
      const p1 = [c[0] + Math.cos(a - h) * L, c[1] + Math.sin(a - h) * L], p2 = [c[0] + Math.cos(a + h) * L, c[1] + Math.sin(a + h) * L];
      return el('path', { d:`M${c[0]} ${c[1]}L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}Z`, fill:colour, class:'p5-fx-flash', 'clip-path':'url(#arenaClip)' });
    }
    function drawScene(){
      const host = layer('p5-chains'), t = clock.t;
      if(st.set === 'A') ['N', 'M', 'S'].forEach(k => drawCluster(host, k, { t }));
      else Object.keys(B_POS).forEach(k => { if(t >= B_SPAWN[k]) drawCluster(host, k, { t }); });
      drawParty();
    }
    // the floor's eight tiles: plain, then the seven chained as Unnatural Enchainment starts, then gone
    function drawTilesLive(){
      const host = layer('p5-tiles'), t = clock.t, marked = t >= LIVE_B.enchain[0], gone = t >= LIVE_B.enchain[1];
      [1, 2, 3, 4].forEach(r => ['L', 'R'].forEach(c => {
        const key = r + c, x = c === 'L' ? 60 : 300, y = 60 + (r - 1) * 120, dead = marked && key !== st.safeTile;
        host.appendChild(el('rect', { x:x + 3, y:y + 3, width:234, height:114, rx:5,
          fill: gone && dead ? 'rgba(10,9,22,0.85)' : dead ? 'rgba(226,82,63,0.17)' : 'rgba(74,143,224,0.07)',
          stroke: dead ? 'rgba(226,82,63,0.55)' : 'rgba(130,182,242,0.3)', 'stroke-width':1.5, 'stroke-dasharray': dead ? '8 6' : 'none' }));
        if(dead && !gone) host.appendChild(el('line', { x1:300, y1:300, x2:COLX[c], y2:ROWY[r],
          stroke:'var(--astral)', 'stroke-width':2, 'stroke-dasharray':'6 6', opacity:0.5, class:'stripe' }));
      }));
    }
    function drawPlayer(host, s, at){
      const me = s === st.me;
      const g = el('g', { class:'player' + (me ? ' me' : roleOf(s) === roleOf(st.me) ? ' related' : '') });
      host.appendChild(g);
      const cx = +at[0].toFixed(1), cy = +at[1].toFixed(1);
      if(me) g.appendChild(el('circle', { cx, cy, r:17, fill:'none', stroke:'var(--mist)', 'stroke-width':2.5, class:'pulse' }));
      g.appendChild(el('circle', { cx, cy, r:12, fill:'rgba(10,9,22,0.94)', stroke: me ? 'var(--mist)' : JOB_COLOR[s[0]], 'stroke-width': me ? 2 : 1.6 }));
      const t = el('text', { x:cx, y:cy + 3.6, 'text-anchor':'middle', 'font-family':'Space Mono, monospace', 'font-size':10, 'font-weight':700, fill:JOB_COLOR[s[0]] });
      t.textContent = s;
      g.appendChild(t);
      if(me){
        const you = el('text', { x:cx, y:cy + 29, 'text-anchor':'middle', 'font-family':'Space Mono, monospace', 'font-size':9, 'font-weight':700, fill:'var(--mist)' });
        you.textContent = 'YOU';
        g.appendChild(you);
      }
    }
    function drawParty(){
      const host = layer('p5-players');
      SLOTS.slice().sort((a, b) => (a === st.me) - (b === st.me)).forEach(s => drawPlayer(host, s, posAt(s, clock.t)));
    }
    function renderLiveScene(){
      caption(st.set === 'A' ? 'Each shape drifts in along its chain and lands as it reaches its cluster.' : 'Clusters appear in waves; the red adds and the chained tiles show as their casts go.');
      if(st.set === 'B') drawTilesLive();
      drawScene();
      if(!clock.running && clock.t === 0){
        document.getElementById('p5-stepPill').textContent = 'Superchain Theory II' + st.set;
        instr(PRE[st.set]);
      } else liveText();
    }

    // Against the clock a click anywhere sends you running there; you can change course at any time.
    function livePick(p){ if(!st.over && !st.paused) moveTo(st.me, p); }
    function endFreePick(){ layer('p5-freeHits'); }
    // The click layer over the whole floor: a ghost marker follows the pointer, and the arrow keys move it.
    function freePick(from, onPick){
      const host = layer('p5-freeHits');
      const g = el('g', { class:'hit free-pick', tabindex:'0', role:'button', 'data-free':'',
        'data-x': from[0].toFixed(1), 'data-y': from[1].toFixed(1),
        'aria-label':'Pick a spot on the arena to run to. Arrow keys move the marker, Enter confirms.' });
      g.appendChild(el('rect', { x:60, y:60, width:480, height:480, rx:6, class:'free-area' }));
      const ghost = el('g', { class:'free-ghost', 'pointer-events':'none', visibility:'hidden' });
      ghost.appendChild(el('circle', { cx:0, cy:0, r:15, class:'free-ring' }));
      const tag = el('text', { x:0, y:3.6, 'text-anchor':'middle', 'font-family':'Space Mono, monospace',
        'font-size':10, 'font-weight':700, fill:'var(--aether-soft)' });
      tag.textContent = st.me;
      ghost.appendChild(tag);
      const place = p => {
        const x = clamp(p[0], 60, 540), y = clamp(p[1], 60, 540);
        g.setAttribute('data-x', x.toFixed(1));
        g.setAttribute('data-y', y.toFixed(1));
        ghost.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
        ghost.setAttribute('visibility', 'visible');
      };
      const current = () => [+g.getAttribute('data-x'), +g.getAttribute('data-y')];
      const pickIt = p => { if(g.getAttribute('aria-disabled') !== 'true') onPick(p); };
      g.addEventListener('pointermove', e => { if(g.getAttribute('aria-disabled') !== 'true') place(T.freePoint(g, e)); });
      g.addEventListener('pointerleave', () => { if(document.activeElement !== g) ghost.setAttribute('visibility', 'hidden'); });
      g.addEventListener('focus', () => place(current()));
      g.addEventListener('blur', () => ghost.setAttribute('visibility', 'hidden'));
      g.addEventListener('click', e => pickIt(T.freePoint(g, e)));
      g.addEventListener('keydown', e => {
        const d = e.shiftKey ? 24 : 8;
        const move = { ArrowLeft:[-d, 0], ArrowRight:[d, 0], ArrowUp:[0, -d], ArrowDown:[0, d] }[e.key];
        if(move){ e.preventDefault(); const c = current(); place([c[0] + move[0], c[1] + move[1]]); return; }
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); pickIt(current()); }
      });
      host.appendChild(g);
      host.appendChild(ghost);
    }

    document.getElementById('p5-setPick').addEventListener('click', e => {
      const b = e.target.closest('[data-set]');
      if(!b || b.dataset.set === practise) return;
      practise = b.dataset.set;
      try{ localStorage.setItem('twelfth-p5-set', practise); }catch(e){}
      newRound();
    });
    function setPace(p){
      pace = p;
      try{ localStorage.setItem('twelfth-p5-pace', p); }catch(e){}
      panel.querySelectorAll('[data-pace]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pace === p)));
      newRound();
    }
    panel.querySelectorAll('[data-pace]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.pace === pace));
      b.addEventListener('click', () => { if(b.dataset.pace !== pace) setPace(b.dataset.pace); });
    });
    document.getElementById('p5-start').addEventListener('click', startClock);

    const newRound = T.trackRounds('superchain2', startRound);
    shared.roleListeners.push(newRound);
    newRound();
  }

  T.register({ id: 'superchain2', label: 'Superchain II', phase: 'Athena', players: 'slot', markup: MARKUP, styles: STYLES, init: initSuperchain2 });
})(window.Twelfth);
