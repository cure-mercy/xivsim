// Real-time solver for Superchain II. It reads the pull through window.__p5, a hook run.py adds to a copy of
// mechanics/superchain-2.js, and clicks the plan's spot for each beat of IIA, then IIB. Variants break one rule
// each: the cleaved half, outside the donut, stays put (IIA); in Parthenos, in a Ray of Light line, the wall strip
// (a warning: resumed, the pull ends off plan), the wrong tile.
Probe.run('panel-superchain2', 'p5-clock', async ({ P, log, sleep, clockT, head, until, click }) => {
  const D = window.__p5;
  const me = () => D.st().me;
  const pressContinue = async () => {
    const b = [...P.querySelectorAll('.feedback:not([hidden]) .btn')].find(x => /Continue|Resume/.test(x.textContent));
    if(b){ b.click(); await sleep(60); }
    return !!b;
  };
  async function playA(mode){
    const st = D.st(), m = me();
    document.getElementById('p5-start').click();
    const tag = `IIA first ${st.firstSide} final ${st.finalSide}/${st.finalShape} safe ${st.safeHalf.join('')}`;
    await until(5.4);
    if(mode === 'wronghalf'){ const p = D.firstPairSpot(m); click([600 - p[0], p[1]]); }
    else if(mode !== 'stay') click(D.firstPairSpot(m));
    await until(13.5);
    if(mode === 'outdonut'){ const p = D.donutSpot(m); click([300 + (p[0] > 300 ? 120 : -120), p[1]]); }
    else if(mode !== 'stay') click(D.donutSpot(m));
    await until(15.95); if(mode !== 'stay') click(D.lastGatherA(m));
    await until(18.5); if(mode !== 'stay') click(D.finalSpotA(m));
    await until(30);
    return tag + ' -> ' + head().slice(0, 34) + ' @' + clockT().toFixed(1);
  }
  async function playB(mode){
    const st = D.st(), m = me();
    document.getElementById('p5-start').click();
    const tag = `IIB donut ${st.donutSide} spike ${st.spikeSide}/${st.spikeShape} adds ${st.diveCols.join('/')} final ${st.finalSide} tile ${st.safeTile}`;
    await until(2.0);
    click(D.innerSpot(m));
    await until(13.5); if(mode !== 'parthenos') click(D.flankGather(m));
    await until(16.45); click(D.flankSpot(m));
    await until(20.45);
    // the line nearest you, which you reach in time
    if(mode === 'line'){ const x = D.pos(m)[0], c = st.diveCols.slice().sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]; click([c, D.pos(m)[1]]); }
    else if(mode === 'strip'){ const l = D.diveLanes().find(x => x.strip); click([l.x + l.w / 2, D.pos(m)[1]]); }
    else click(D.laneSpot(D.pos(m)));
    if(mode === 'strip'){
      await until(22.7);
      const warned = head();
      if(!/far from the last cluster/.test(warned)) return tag + ' -> no strip warning: ' + warned + ' FAIL';
      await pressContinue();
      await sleep(60);
    }
    await until(22.75); click(D.finalSpotB(m));
    await until(29.35);
    if(mode === 'tile'){ const s = st.safeTile, r = +s[0], wrong = (r <= 2 ? (r === 1 ? 2 : 1) : (r === 3 ? 4 : 3)) + s[1]; click([s[1] === 'L' ? 180 : 420, 60 + (+wrong[0] - 1) * 120 + 60]); }
    else click(D.tileSpot(D.pos(m)));
    await until(40);
    return tag + ' -> ' + head().slice(0, 34) + ' @' + clockT().toFixed(1);
  }
  // the strip at the wall is on the spiked flank's side (west for adds at 144/336), or out of reach from it
  const stripNear = st => (st.diveCols[0] === 144) === (st.spikeSide === 'W');
  async function pull(modeA, modeB){
    for(let k = 0; k < 12; k++){
      P.querySelector('[data-history="reroll"]').click(); await sleep(30);
      const a = await playA(modeA);
      if(!/IIA cleared/.test(head())) return a;
      await pressContinue();
      if(modeB === 'strip' && !stripNear(D.st())) continue;
      return a + ' | ' + await playB(modeB);
    }
    return modeB + ': no pull with the strip on the flank side FAIL';
  }
  for(let i = 0; i < 5; i++) log.push('right: ' + await pull('right', 'right'));
  for(const m of ['wronghalf', 'outdonut', 'stay']) log.push(m + ': ' + await pull(m, 'right'));
  for(const m of ['parthenos', 'line', 'strip', 'tile']) log.push(m + ': ' + await pull('right', m));
  // the set picker: IIB alone starts on IIB, IIA alone ends after IIA with a new pull
  const pickSet = async id => { P.querySelector(`[data-set="${id}"]`).click(); await sleep(60); };
  await pickSet('B');
  log.push('IIB only: ' + (D.st().set === 'B' ? '' : 'starts on IIA FAIL ') + await playB('right'));
  await pickSet('A');
  const a = await playA('right'), next = [...P.querySelectorAll('.feedback:not([hidden]) .btn')].map(x => x.textContent).join(' / ');
  log.push('IIA only: ' + a + ' [' + next + ']' + (/Continue/.test(next) ? ' FAIL' : ''));
  await pickSet('both');
});
