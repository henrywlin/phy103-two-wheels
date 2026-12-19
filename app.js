'use strict';
const $ = id => document.getElementById(id);
const tex = source => katex.renderToString(source);
const math = (source, color='') => `<span class="math-item ${color}">${tex(String.raw`\displaystyle ${source}`)}</span>`;
const settings = [
  ['Left disk','left',[['m','Mass','m','kg',1,6,.1,2],['r','Radius','r','m',.4,1.2,.05,.6]]],
  ['Right disk','right',[['M','Mass','M','kg',1,6,.1,3],['R','Radius','R','m',.4,1.2,.05,.9]]],
  ['Initial spin & friction','',[['w','Right disk',String.raw`\omega_0`,'rad/s',1,10,.1,6],['F','Friction force','F','N',.2,2,.05,.8]]]
];
const p = {};
const originButtons=Array.from($('originControls').querySelectorAll('button'));
let activeOrigin='A';
let model, stage=0, playing=true, time=0, approach=null, phase=-.8, geometry, graph;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const fix = v => v.toFixed(2);
const speed = () => +$('speed').value;
const track = input => input.style.setProperty('--pct',100*(input.value-input.min)/(input.max-input.min)+'%');
function makeControls(){
  for(const [title,color,entries] of settings){
    const group=document.createElement('section');
    group.className='group '+color;
    group.innerHTML=`<h3 class="paramTitle">${title}</h3>`;
    for(const [key,name,symbol,unit,min,max,step,initial] of entries){
      const box=document.createElement('div');
      box.innerHTML=`<div class="fields"><label for="${key}">${name} ${tex(symbol)}</label><output id="val${key}" for="${key}"></output></div>
       <input type="range" min="${min}" max="${max}" step="${step}" id="${key}" value="${initial}" aria-label="${title} ${name} in ${unit}">`;
      group.append(box);
      const input=box.querySelector('input');
      input.oninput=()=>{readControls(); refresh()};
    }
    $('parameters').append(group);
  }
  readControls();
}
function readControls(reset=false){
  const ratio=model ? time/model.stop : 0;
  for(const [,,entries] of settings) for(const [key,,,unit,,,,initial] of entries){
    const input=$(key);
    if(reset) input.value=initial;
    p[key]=+input.value;
    $('val'+key).textContent=p[key].toFixed(['r','R','F'].includes(key)?2:1)+' '+unit;
    track(input);
  }
  model=solve(p);
  time=ratio*model.stop;
}
function lesson(){
  const titles=['Before contact','Friction at contact','How fast do the disks spin?'];
  const copy=[
    () => `<p>The left disk is at rest. The right disk spins clockwise at ${tex(String.raw`\omega_0 = ${fix(p.w)}\,\mathrm{rad/s}`)}.</p>`,
    () => `<p>The right rim slides upward past the left rim. By Newton’s third law, friction acts <b>up</b> on the left disk and <b>down</b> on the right with equal magnitude. Both forces act where the rims touch.</p>
    <p>Both torques point counterclockwise. Taking each disk’s eventual spin direction as positive, Newton’s second law gives</p>
    <div class="math">${math(String.raw`I_L\alpha_L = Fr`, 'left')}${math(String.raw`I_R\alpha_R = -FR`, 'right')}</div>
    <p>The left disk speeds up counterclockwise. The right disk slows down as it spins clockwise.</p>`,
    () => `<p>For uniform disks, ${tex(String.raw`I_L = \tfrac12 mr^2`)} and ${tex(String.raw`I_R = \tfrac12 MR^2`)}. With constant kinetic friction ${tex('F')}, the angular velocities change linearly with time from contact.</p>
    <div class="math">${math(String.raw`\omega_L(t) = \frac{2F}{mr}t`, 'left')}${math(String.raw`\omega_R(t) = \omega_0 - \frac{2F}{MR}t`, 'right')}</div>
    <p>Slipping stops when the rim speeds match, ${tex(String.raw`r\omega_L = R\omega_R`)}. This occurs at</p>
    <div class="math">${math(String.raw`t_* = \frac{m M R\omega_0}{2F(m+M)} = ${fix(model.stop)}\,\mathrm{s}`)}</div>`,
  ];
  $('lesson').hidden=stage>=3;
  $('rollingLesson').hidden=stage!==3;
  $('momentumLesson').hidden=stage!==4;
  if(stage===3){
    $('rollingDiagram').innerHTML=forceReview();
    $('rollingNumbers').innerHTML=renderRollingNumbers();
  }else if(stage===4){
    update('pivotForceMagnitude',fix(p.F)+' N');
    const g=9.81;
    $('pivotReactions').innerHTML=
      math(String.raw`P_{L,y}=mg-F= ${fix(p.m*g-p.F)}\,\mathrm{N}`,'left')+
      math(String.raw`P_{R,y}=Mg+F= ${fix(p.M*g+p.F)}\,\mathrm{N}`,'right');
  }else{
    $('lesson').innerHTML='<h2>'+titles[stage]+'</h2>'+copy[stage]();
  }
  $('back').hidden=stage===0;
  $('next').hidden=stage<3;
}
function renderRollingNumbers(){
  const massFraction=String.raw`\frac{${p.M}}{${p.m}+${p.M}}`;
  const radiusFraction=String.raw`\frac{${fix(p.R)}}{${fix(p.r)}}`;
  const initialSpin=String.raw`(${fix(p.w)}\,\mathrm{rad/s})`;
  return math(String.raw`\omega_R = ${massFraction}${initialSpin} \approx ${fix(model.right)}\,\mathrm{rad/s}`, 'right')+
    math(String.raw`\omega_L = ${massFraction}${radiusFraction}${initialSpin} \approx ${fix(model.left)}\,\mathrm{rad/s}`, 'left');
}
const rollingTabs=Array.from(document.querySelectorAll('.rolling-tabs [role="tab"]'));
function selectRollingTab(active){
  for(const tab of rollingTabs){
    const selected=tab===active;
    tab.setAttribute('aria-selected',selected);
    tab.tabIndex=selected?0:-1;
    $(tab.getAttribute('aria-controls')).hidden=!selected;
  }
}
for(const tab of rollingTabs){
  tab.onclick=()=>selectRollingTab(tab);
  tab.onkeydown=event=>{
    let target;
    if(event.key==='Home') target=rollingTabs[0];
    if(event.key==='End') target=rollingTabs.at(-1);
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      const step=event.key==='ArrowLeft'?-1:1;
      const index=rollingTabs.indexOf(tab);
      target=rollingTabs[(index+step+rollingTabs.length)%rollingTabs.length];
    }
    if(!target) return;
    event.preventDefault();
    selectRollingTab(target);
    target.focus();
  };
}
const isRolling=()=>stage>=2 && time>=model.stop;
const playbackIcons={
  Play:'<path fill="currentColor" d="M6 4v16l13-8z"/>',
  Pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
  Rewind:'<path fill="currentColor" d="M12 5v14L2 12zM22 5v14l-10-7z"/>'
};
function controls(){
  const action=isRolling()?'Rewind':playing?'Pause':'Play';
  $('toggle').innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${playbackIcons[action]}</svg>`;
  $('toggle').setAttribute('aria-label',action);
  $('toggle').title=action;
  $('toggle').disabled=$('promptAction').disabled=approach!==null;
  $('stagePrompt').hidden=stage===4;
  $('promptStatus').hidden=stage!==1;
  update('promptStatus',stage===1?'Paused at contact':'');
  const actions=['Bring together','Continue simulation','Rolling without slipping','Why angular momentum is not conserved'];
  if(stage<actions.length) update('promptAction',actions[stage]);
  $('toggle').hidden=stage===1;
  document.querySelector('.speed').hidden=stage===1;
  document.querySelectorAll('nav button').forEach((el,n)=>{
    if(n===stage) el.setAttribute('aria-current','step'); else el.removeAttribute('aria-current');
    el.classList.toggle('past',n<stage);
  });
}
function refresh(){
  $('chart').hidden=stage<2;
  $('timeline').hidden=stage<2;
  $('velocityChart').hidden=stage===4;
  $('rimSpeeds').hidden=stage===4;
  $('momentumChart').hidden=stage!==4;
  $('momentumIntro').hidden=stage!==4;
  $('originHint').hidden=stage!==4;
  $('momentumReadings').hidden=stage!==4;
  $('originControls').hidden=stage!==4;
  controls();lesson();layout();render();
}
function go(n){
  approach=null;
  stage=n;
  time=n===3?model.stop:0;
  playing=n!==1&&n!==4;
  refresh();
}
$('promptAction').onclick=()=>{
  if(stage>0){
    go(stage+1);
    if(stage===4) $('toggle').focus({preventScroll:true});
    return;
  }
  if(reducedMotion.matches){
    go(1);
    return;
  }
  approach=0;
  playing=true;
  controls();
};
$('next').onclick=()=>{
  if(stage===4){
    go(4);
    $('scene').scrollIntoView({block:'nearest'});
  }else go(2);
};
$('back').onclick=()=>go(stage-1);
document.querySelectorAll('nav button').forEach(el=>el.onclick=()=>go(+el.dataset.step));
$('reset').onclick=()=>{phase=-.8;go(0)};
$('defaults').onclick=()=>{readControls(true);refresh()};
$('toggle').onclick=()=>{
  if(isRolling()) return seek(0);
  playing=!playing;controls();
};
function seek(q){
  const n=q>=1||stage===4?stage:2;
  time=q*model.stop;
  playing=false;
  if(stage!==n){stage=n;lesson()}
  updateMotionLabel();
  controls();render();
}
$('time').oninput=e=>seek(+e.target.value/1000);
function wheel(side,radius){
  const size=Math.max(3.8,Math.min(7,radius*.075));
  let ticks='';
  for(let i=0;i<60;i++){
    const d=i%5===0;
    ticks+=`<path transform="rotate(${i*6})" d="M0 ${-radius*.95}v${radius*(d?.061:.032)}" opacity="${d?.86:.52}" stroke-width="${d?1.6:1}"/>`;
  }
  return `<g id="disk${side}" class="${side==='L'?'left':'right'}">
  <circle r="${radius}" class="disk-face"/>
  <circle r="${radius*.982}" stroke="var(--paper)" stroke-opacity=".65" fill="none"/>
  <g id="rot${side}" class="disk-markings">
   ${ticks}
   <path d="M0 0H${radius*.78}" stroke-width="1.7" stroke-dasharray="5 4" opacity="${stage===1?0:.82}"/>
   <circle cx="${radius*.78}" r="${size+1.5}" stroke="currentColor" stroke-width="2" fill="var(--paper)"/>
  </g>
  <circle r="${size+2}" fill="var(--paper)" stroke="currentColor" stroke-width="1.5"/>
  <circle r="${size*.72}" fill="currentColor"/>
  <g id="dir${side}" fill="currentColor">${arrow(radius,side)}</g></g>`;
}
function arrow(r,side){
  const s=side==='L'?-1:1, a=r+Math.min(19,r*.21);
  return `<g transform="scale(${s} 1)"><path d="M${-a*.24} ${-a*.97077} A${a} ${a} 0 0 1 ${a*.84} ${-a*.54259}" stroke="currentColor" fill="none" stroke-linecap="round" stroke-width="2.7"/>
  <path transform="translate(${a*.84} ${-a*.54259}) rotate(57)" d="M7 0L-7 -6L-5 0L-7 6Z"/></g>`;
}
function layout(){
  const w=$('wheels').clientWidth,h=$('wheels').clientHeight;
  const gap=Math.min(78,w*.11);
  const largestRadius=Math.max(p.r,p.R);
  const diagram=stage===1;
  const scale=Math.min((w*.91-gap)/(2*(p.r+p.R)),(h-81)/(2*largestRadius));
  const l=p.r*scale,r=p.R*scale,y=(h-22)/2;
  geometry={w,h,l,r,y,contact:w/2+l-r,gap};
  let forces='';
  if(diagram) forces=forceDiagram(geometry);
  if(stage===4) forces=`<g id="pivotOverlay">${forceDiagram(geometry,true)}</g>`;
  $('drawing').innerHTML=wheel('L',l)+wheel('R',r)+forces;
  if(stage===4){
    for(const [i,x] of [geometry.contact,geometry.contact-l,geometry.contact+r].entries()){
      originButtons[i].style.left=x+'px';
      originButtons[i].style.top=y+'px';
    }
    selectOrigin(activeOrigin);
  }
  updateMotionLabel();
  if(stage>=2) drawPlot();
}
function selectOrigin(point){
  activeOrigin=point;
  $('pivotOverlay').dataset.origin=point;
  $('momentumReadings').dataset.origin=point;
  for(const button of originButtons) button.setAttribute('aria-pressed',button.dataset.origin===point);
}
for(const button of originButtons) button.onclick=()=>selectOrigin(button.dataset.origin);
function vectorLabel(x,y,letter,prefix='',subscript=''){
  return `<g transform="translate(${x} ${y})" class="diagram-label">
    <text><tspan x="-2" text-anchor="end" font-style="normal">${prefix}</tspan><tspan x="0">${letter}</tspan><tspan x="12" y="4" font-size="12">${subscript}</tspan></text>
    <path d="M0 -16 H11 M8 -19 L11 -16 L8 -13" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}
function forceDiagram({w,h,l,r,y,contact}, showPivots=false){
  const length=Math.min(74,h*.26);
  const captionY=Math.max(l,r)+24;
  const shaftWidth=3;
  const headHalfWidth=6;
  function diskForce(left,radius){
    const axle=left?-radius:radius;
    const tip=left?-length:length;
    const arrowX=(left?-1:1)*shaftWidth/2;
    const captionX=(left?w/4:3*w/4)-contact;
    const pivotLabelX=Math.max(22-contact,Math.min(w-25-contact,axle+(left?-34:23)));
    const pivot=showPivots?`<g class="pivot-force">
      <path class="force-shaft" stroke-width="${shaftWidth}" d="M${axle} 0 V${-tip+(left?-9:9)}"/>
      <path d="M${axle} ${-tip} l${-headHalfWidth} ${left?-12:12} h${2*headHalfWidth} Z" fill="currentColor"/>
      ${vectorLabel(pivotLabelX,-tip+6,'P','Δ',left?'L':'R')}
    </g>`:'';
    return `<g class="force-disk ${left?'left':'right'}">
      <path class="lever" d="M${axle+(left?8:-8)} 0 H0"/>
      <text x="${axle/2}" y="-8" text-anchor="middle" class="diagram-label">${left?'r':'R'}</text>
      <g class="contact-force">
        <path class="force-shaft" stroke-width="${shaftWidth}" d="M${arrowX} 0 V${tip+(left?9:-9)}"/>
        <path d="M${arrowX} ${tip} l${-headHalfWidth} ${left?12:-12} h${2*headHalfWidth} Z" fill="currentColor"/>
        ${vectorLabel(arrowX+(left?-24:25),tip+6,'F',left?'':'−')}
      </g>
      ${showPivots?pivot:`<text x="${captionX}" y="${captionY}" class="force-caption">${left?'Left disk · upward':'Right disk · downward'}</text>`}
    </g>`;
  }
  return `<g transform="translate(${contact} ${y})">
    ${diskForce(true,l)}${diskForce(false,r)}
    <circle r="3.5" class="contact-point"/>
  </g>`;
}
function forceReview(){
  const w=374,h=195,y=82;
  const scale=55/Math.max(p.r,p.R);
  const l=p.r*scale,r=p.R*scale,contact=w/2+l-r;
  const leftAxle=contact-l,rightAxle=contact+r;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="At the shared contact point during slipping, friction points upward on the left disk and downward on the right disk.">
    <g class="left"><circle class="disk-face" cx="${leftAxle}" cy="${y}" r="${l}"/><circle class="sketch-axle" cx="${leftAxle}" cy="${y}" r="5"/></g>
    <g class="right"><circle class="disk-face" cx="${rightAxle}" cy="${y}" r="${r}"/><circle class="sketch-axle" cx="${rightAxle}" cy="${y}" r="5"/></g>
    ${forceDiagram({w,h,y,l,r,contact})}
  </svg>`;
}
function updateMotionLabel(){
  if(stage===4){
    const points='A marks the contact point, B the left pivot, and C the right pivot.';
    const forces=time<model.stop?' During slipping, the pivot forces that balance friction point down at B and up at C.':' The disks roll without slipping.';
    $('wheels').setAttribute('aria-label',points+forces);
    return;
  }
  $('wheels').setAttribute('aria-label',[
    'Left disk stationary, right disk spinning clockwise.',
    'At contact, friction points up on the left disk and down on the right.',
    'Left disk accelerates counterclockwise as the right slows clockwise.',
    'Disks rotate in opposite directions with equal rim speeds.'
  ][stage===2&&time>=model.stop?3:stage]);
}
function position(){
  const {w,l,r,y,contact,gap}=geometry;
  const x=approach||0;
  const offset=stage===0?gap*(1-x*x*(3-2*x))/2:0;
  const xl=contact-l-offset,xr=contact+r+offset;
  $('diskL').setAttribute('transform',`translate(${xl} ${y})`);
  $('diskR').setAttribute('transform',`translate(${xr} ${y})`);
  const space=w<480?Math.min(w*.48,146):175;
  const below=y+Math.max(l,r)+27;
  const center=Math.max(space,Math.min(w-space,(xl+xr)/2));
  const distance=Math.max(space,xr-xl);
  for(const [id,a] of [['readL',Math.max(space/2,center-distance/2)],['readR',Math.min(w-space/2,center+distance/2)]]){
    $(id).style.left=a+'px';$(id).style.top=below+'px';
  }
}
function signedValue(value){
  return fix(value).replace(/^-0\.00$/,'0.00').replace('-','−');
}
function drawPlot(){
  const plot=$('plot'),w=plot.clientWidth,h=plot.clientHeight;
  const momentum=stage===4;
  const x0=momentum?57:32, dx=(w-x0-21)/1.6, bottom=h-32;
  const start=momentum?model.state(0).angularMomentum:0;
  const end=momentum?model.state(model.stop).angularMomentum:Math.ceil(Math.max(p.w,model.left));
  const x=q=>x0+dx*q, y=v=>bottom-(bottom-26)*(v-start)/(end-start);
  graph={x,y,x0,dx};
  plot.setAttribute('aria-label',momentum
    ?`Angular momentum about A, B and C rises from ${signedValue(start)} to ${signedValue(end)} kg·m²/s in ${fix(model.stop)} seconds and then stays constant.`
    :'Angular velocities versus time from contact');
  let svg=`<g font-size="13" fill="#4e5858">
  <rect x="${x(1)}" y="22" width="${dx*.6}" height="${bottom-22}" fill="#e9eeed"/>`;
  const ticks=momentum?[start,end]:[0,end/2,end];
  if(momentum && end>0 && y(0)>46 && y(0)<bottom-20) ticks.push(0);
  for(const v of ticks){
    svg+=`<path d="M${x0} ${y(v)}H${x(1.6)}" stroke="#d4d8d4"/><text x="${x0-9}" y="${y(v)+4}" text-anchor="end">${momentum?signedValue(v):v}</text>`;
  }
  svg+=`<path d="M${x(1)} 20V${bottom}" stroke-dasharray="4 4" stroke="#718399"/>
   <text x="${x(1)}" y="15" text-anchor="middle">No slip · ${fix(model.stop)} s</text>
   <text x="${x(0)}" y="${h-10}" text-anchor="middle">0</text>
   <text x="${x(.5)}" y="${h-10}" text-anchor="middle">${fix(model.stop/2)}</text>
   <text x="${x(1)}" y="${h-10}" text-anchor="middle">${fix(model.stop)}</text>
   <text x="${x(1.6)}" y="${h-10}" text-anchor="end">Time (s)</text></g>`;
  if(momentum){
    plot.innerHTML=svg+`<path d="M${x0} ${y(start)}L${x(1)} ${y(end)}H${x(1.6)}" fill="none" stroke="#31574b" stroke-linejoin="round" stroke-width="3"/>
      <g id="cursor"><path d="M0 22V${bottom}" stroke="#31574b" opacity=".55"/>
      <circle id="momentumPoint" r="6" stroke="white" stroke-width="2" fill="#31574b"/></g>`;
    return;
  }
  for(const [v,end,c] of [[0,model.left,'#547b88'],[p.w,model.right,'#a16b5e']]){
    svg+=`<path d="M${x(0)} ${y(v)}L${x(1)} ${y(end)}H${x(1.6)}" stroke="${c}" fill="none" stroke-linejoin="round" stroke-width="3" ${c==='#a16b5e'&&p.r===p.R?'stroke-dasharray="7 6"':''}/>`;
  }
  plot.innerHTML=svg+`<g id="cursor"><path d="M0 22V${bottom}" stroke="#1c3350" opacity=".55"/>
    <circle id="pointL" r="6" stroke="white" stroke-width="2" fill="#547b88"/>
    <circle id="pointR" r="${p.r===p.R?3.5:6}" stroke="white" stroke-width="1.5" fill="#a16b5e"/></g>`;
}
function graphSeek(e){
  const q=(e.clientX-$('plot').getBoundingClientRect().left-graph.x0)/graph.dx;
  seek(Math.abs(q-1)<.015?1:Math.max(0,Math.min(q,1.6)));
}
$('plot').onpointerdown=e=>{$('plot').setPointerCapture(e.pointerId);graphSeek(e)};
$('plot').onpointermove=e=>{if($('plot').hasPointerCapture(e.pointerId))graphSeek(e)};
function update(id,v){
  if($(id).textContent!==v) $(id).textContent=v;
}
function render(){
  const s=model.state(time);
  const overlay=$('pivotOverlay');
  const showPivots=overlay!==null&&time<model.stop;
  if(overlay) overlay.style.display=showPivots?'':'none';
  $('readL').hidden=$('readR').hidden=stage===1||showPivots;
  position();
  $('rotL').setAttribute('transform','rotate('+(220-s.thetaL*180/Math.PI)+')');
  $('rotR').setAttribute('transform','rotate('+((phase+s.thetaR)*180/Math.PI)+')');
  $('dirL').style.display=s.L===0||showPivots?'none':'';
  $('dirR').style.display=stage===1||showPivots?'none':'';
  update('omegaL',fix(s.L));update('omegaR',fix(s.R));
  if(stage<2)return;
  const q=Math.min(1.6,time/model.stop);
  $('time').value=Math.round(q*1000);track($('time'));
  const label=fix(time)+' s';
  $('time').setAttribute('aria-valuetext',label);
  update('clock',label);
  $('cursor').setAttribute('transform','translate('+graph.x(q)+' 0)');
  if(stage===4){
    const slipping=time<model.stop;
    update('originHint',slipping?'Select A, B or C to highlight the forces that produce torque.':'Rolling without slipping · Zero net torque');
    $('momentumReadings').classList.toggle('slipping',slipping);
    $('momentumPoint').setAttribute('cy',graph.y(s.angularMomentum));
    update('slope',fix(s.externalTorque));
    const angularMomentum=signedValue(s.angularMomentum);
    const torque=(slipping?'= ':'')+fix(s.externalTorque);
    for(const {dataset:{origin:point}} of originButtons){
      update('momentum'+point,angularMomentum);
      update('torque'+point,torque);
    }
    return;
  }
  $('pointL').setAttribute('cy',graph.y(s.L));$('pointR').setAttribute('cy',graph.y(s.R));
  const vl=fix(p.r*s.L),vr=fix(p.R*s.R);
  update('condition',time>=model.stop?'Rolling without slipping':'Slipping');
  update('vL',vl);update('vR',vr);update('compare',time>=model.stop?'=':vl===vr?'≈':'<');
}
let previous;
function frame(now){
  const dt=previous===undefined?0:Math.min((now-previous)/1000,.1);
  previous=now;
  if(playing){
    if(stage===0){
      phase=(phase+p.w*dt*speed())%(Math.PI*2);
      if(approach!==null){
        approach+=dt/.65;
        if(approach>=1){
          go(1);
          if(document.activeElement===document.body) $('promptAction').focus({preventScroll:true});
        }
      }
    }else if(stage>=2){
      const wasRolling=isRolling();
      time+=dt*speed();
      if(!wasRolling && isRolling()){
        updateMotionLabel();
        controls();
      }
    }
    render();
  }
  requestAnimationFrame(frame);
}
document.querySelectorAll('[data-tex]').forEach(el=>katex.render(el.dataset.tex,el));
makeControls();
if(reducedMotion.matches)playing=false;
refresh();
new ResizeObserver(()=>{layout();render()}).observe($('wheels'));
requestAnimationFrame(frame);
