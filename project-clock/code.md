<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Mô phỏng phân trang Clock</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="hero"><div><p class="eyebrow">Phòng thí nghiệm bộ nhớ ảo</p><h1>Mô phỏng thuật toán Clock</h1><p>Thay thế trang lần thứ hai (Second Chance) — quan sát Bit tham chiếu (Reference Bit) và vị trí Kim đồng hồ (Clock Hand).</p></div></header>
  <main>
    <section class="grid">
      <article class="card">
        <h2>Cấu hình mô phỏng</h2>
        <label>Chuỗi tham chiếu trang (Page Reference String)
          <span class="input-with-action"><input id="reference" value="1, 2, 3, 2, 4, 1, 5"><button id="randomReference" type="button">Ngẫu nhiên</button></span>
        </label>
        <label>Số lượng khung trang (Frame)<input id="frameCount" type="number" min="1" max="20" value="3"></label>
        <label>Tốc độ mô phỏng<select id="speed"><option value="1000">Chậm</option><option value="600" selected>Bình thường</option><option value="220">Nhanh</option></select></label>
        <div id="message" class="message" role="alert"></div>
        <div class="controls"><button id="start" class="primary" type="button">Chạy</button><button id="play" type="button" disabled>Tiếp tục</button><button id="step" type="button" disabled>Bước tiếp</button><button id="pause" type="button" disabled>Tạm dừng</button><button id="reset" type="button">Làm lại</button></div>
      </article>
      <article class="card explanation">
        <h2>Giải thích bước hiện tại</h2>
        <div id="stepBadge" class="badge">Chờ khởi tạo</div>
        <p id="explanation">Nhập dữ liệu và nhấn Chạy để bắt đầu mô phỏng.</p>
      </article>
    </section>
    <section class="grid visual-grid">
      <article class="card"><h2>Bộ nhớ vật lý — vòng tròn Clock</h2><div id="clockRing" class="clock-ring"></div><div class="legend"><span><i class="dot zero"></i>Bit tham chiếu (Reference Bit) = 0</span><span><i class="dot one"></i>Bit tham chiếu (Reference Bit) = 1</span></div></article>
      <article class="card"><h2>Trạng thái truy cập</h2><div class="access"><span>Trang truy cập</span><strong id="currentPage">—</strong></div><div class="stats"><div><span>Truy cập thành công (Hit)</span><strong id="hits">0</strong></div><div><span>Lỗi trang (Fault)</span><strong id="faults">0</strong></div><div><span>Thay thế trang</span><strong id="replacements">0</strong></div></div></article>
    </section>
    <section class="card"><h2>Lịch sử từng truy cập</h2><div class="table-wrap"><table><thead><tr><th>Bước</th><th>Trang</th><th>Kết quả</th><th>Khung thay thế (Frame)</th><th>Kim đồng hồ (Clock Hand)</th></tr></thead><tbody id="history"></tbody></table></div></section>
    <section class="card"><h2>Kết quả tổng hợp</h2><div class="stats final"><div><span>Tổng truy cập</span><strong id="total">0</strong></div><div><span>Truy cập thành công (Hit)</span><strong id="hitRate">0%</strong></div><div><span>Lỗi trang (Fault)</span><strong id="faultRate">0%</strong></div><div><span>Tổng lỗi trang</span><strong id="faultCount">0</strong></div></div></section>
  </main>
  <script src="script.js?v=2"></script>
</body>
</html>
'use strict';
const $=id=>document.getElementById(id);
let steps=[],stepIndex=0,timer=null,frameCount=0;

function parseInput(){
  const count=Number($('frameCount').value);
  if(!Number.isInteger(count)||count<1||count>20)return {error:'Số lượng khung trang (Frame) phải là số nguyên từ 1 đến 20.'};
  const text=$('reference').value.trim();
  if(!text)return {error:'Chuỗi tham chiếu không được để trống.'};
  const parts=text.split(',').map(x=>x.trim());
  if(parts.some(x=>!/^\d+$/.test(x)))return {error:'Chuỗi tham chiếu chỉ được chứa số nguyên không âm.'};
  return {count,refs:parts.map(Number)};
}
function buildClockSteps(refs,count){
  const frames=Array(count).fill(null),bits=Array(count).fill(0);let hand=0,hits=0,faults=0,replacements=0;
  const steps=[];
  refs.forEach((page,index)=>{
    const found=frames.indexOf(page);let result,victim=null,victimFrame=null,scans=[];
    if(found>=0){bits[found]=1;result='Hit';}
    else{
      result='Fault';faults++;
      const empty=frames.indexOf(null);
      if(empty>=0){frames[empty]=page;bits[empty]=1;victim=null;hand=(empty+1)%count;}
      else{
        while(bits[hand]===1){scans.push({index:hand,old:1,action:'Đặt Reference Bit về 0'});bits[hand]=0;hand=(hand+1)%count;}
        victimFrame=hand;victim=frames[hand];frames[hand]=page;bits[hand]=1;replacements++;hand=(hand+1)%count;
      }
    }
    if(found>=0)hits++;
    steps.push({step:index+1,page,result,frames:[...frames],bits:[...bits],hand,victim,victimFrame,scans:[...scans],hits,faults,replacements});
  });
  return steps;
}
function say(text,kind=''){const el=$('message');el.textContent=text;el.className='message '+kind;}
function start(){
  const input=parseInput();if(input.error)return say(input.error);
  pause();frameCount=input.count;steps=buildClockSteps(input.refs,input.count);stepIndex=0;render();$('step').disabled=false;$('play').disabled=false;say('Đã khởi tạo mô phỏng Clock.','ok');
}
function ringPosition(index,count){
  const angle=-90+index*(360/count),rad=angle*Math.PI/180,r=42;
  return {left:50+r*Math.cos(rad),top:50+r*Math.sin(rad),angle};
}
function renderRing(state){
  const ring=$('clockRing'),count=frameCount||Number($('frameCount').value)||1;
  ring.innerHTML='';
  for(let i=0;i<count;i++){
    const pos=ringPosition(i,count),el=document.createElement('div');
    el.className='clock-frame'+(state&&state.hand===i?' active':'');
    el.style.left=pos.left+'%';el.style.top=pos.top+'%';
    el.innerHTML=`<div><span>Khung ${i}</span><strong>${state?state.frames[i]===null?'—':state.frames[i]: '—'}</strong><b class="bit ${state&&state.bits[i]?'one':''}">${state?state.bits[i]:0}</b></div>`;
    ring.appendChild(el);
  }
  if(state){
    const pos=ringPosition(state.hand,count),angle=pos.angle*Math.PI/180;
    const hand=document.createElement('div');hand.className='clock-hand';hand.style.transform=`rotate(${pos.angle+180}deg)`;ring.appendChild(hand);
  }
}
function render(){
  if(!stepIndex){$('currentPage').textContent='—';$('stepBadge').textContent='Chờ khởi tạo';$('stepBadge').className='badge';$('explanation').textContent='Nhập dữ liệu và nhấn Chạy để bắt đầu mô phỏng.';renderRing(null);renderStats(null);renderHistory();return;}
  const s=steps[stepIndex-1];$('currentPage').textContent=s.page;$('stepBadge').textContent=s.result==='Hit'?'Truy cập thành công (Hit)':'Lỗi trang (Fault)';$('stepBadge').className='badge '+(s.result==='Hit'?'hit':'fault');
  if(s.result==='Hit')$('explanation').textContent=`Trang ${s.page} đã tồn tại trong bộ nhớ. Ghi nhận truy cập thành công (Hit) và đặt Bit tham chiếu (Reference Bit) của trang đó về 1.`;
  else if(s.victim===null)$('explanation').textContent=`Trang ${s.page} chưa tồn tại và RAM còn khung trống. Nạp trang vào khung trống, đặt Bit tham chiếu (Reference Bit) = 1.`;
  else {
    const scans=s.scans.map(scan=>`Khung ${scan.index}: bit 1 được đặt về 0, sau đó kim chuyển sang khung tiếp theo.`).join(' ');
    $('explanation').textContent=`Trang ${s.page} phát sinh lỗi trang (Fault). ${scans} Trang ${s.victim} tại khung ${s.victimFrame} có bit 0 nên được thay thế.`;
  }
  renderRing(s);renderStats(s);renderHistory();
  $('step').disabled=stepIndex>=steps.length;
}
function renderStats(s){
  const state=s||{hits:0,faults:0,replacements:0};
  $('hits').textContent=state.hits;$('faults').textContent=state.faults;$('replacements').textContent=state.replacements;
  const total=stepIndex,$hits=state.hits,$faults=state.faults;
  $('total').textContent=total;$('hitRate').textContent=total?(100*$hits/total).toFixed(1)+'%':'0%';$('faultRate').textContent=total?(100*$faults/total).toFixed(1)+'%':'0%';$('faultCount').textContent=$faults;
}
function renderHistory(){
  $('history').innerHTML=steps.slice(0,stepIndex).map(s=>`<tr><td>${s.step}</td><td><b>${s.page}</b></td><td>${s.result==='Hit'?'Truy cập thành công (Hit)':'Lỗi trang (Fault)'}</td><td>${s.victim===null?'—':s.victim}</td><td>Khung ${s.hand}</td></tr>`).join('');
}
function step(){if(stepIndex<steps.length){stepIndex++;render();}if(stepIndex>=steps.length)pause();}
function play(){if(!steps.length||stepIndex>=steps.length)return;clearInterval(timer);timer=setInterval(step,Number($('speed').value));$('pause').disabled=false;$('play').disabled=true;$('start').disabled=true;$('step').disabled=true;}
function pause(){clearInterval(timer);timer=null;$('pause').disabled=true;$('play').disabled=!steps.length||stepIndex>=steps.length;$('start').disabled=false;if(steps.length&&stepIndex<steps.length)$('step').disabled=false;else if(steps.length)$('step').disabled=true;}
function generateRandomReference(){
  const count=Math.max(1,Number($('frameCount').value)||3),length=10+Math.floor(Math.random()*6),pageLimit=Math.max(5,count*3);
  const refs=Array.from({length},()=>Math.floor(Math.random()*pageLimit));
  $('reference').value=refs.join(', ');
  reset();
  say(`Đã tạo chuỗi ngẫu nhiên gồm ${length} trang.`,'ok');
}
function reset(){pause();steps=[];stepIndex=0;frameCount=0;$('start').disabled=false;$('play').disabled=true;$('step').disabled=true;$('pause').disabled=true;$('history').innerHTML='';say('');render();}
$('start').onclick=start;$('play').onclick=play;$('step').onclick=step;$('pause').onclick=pause;$('reset').onclick=reset;$('randomReference').onclick=generateRandomReference;$('speed').onchange=()=>{if(timer)play();};render();
:root{--ink:#24313a;--muted:#667985;--bg:#edf7f4;--card:#fff;--line:#cfdfd9;--primary:#087f71;--dark:#123f3a;--amber:#e49b35}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,sans-serif;color:var(--ink);background:var(--bg)}.hero{padding:32px max(20px,calc((100% - 1180px)/2));color:#fff;background:linear-gradient(115deg,var(--dark),var(--primary))}.hero h1{margin:2px 0 4px;font-size:clamp(26px,4vw,38px)}.hero p{margin:0}.eyebrow{text-transform:uppercase;letter-spacing:.16em;font-weight:800;font-size:12px;color:#a7ddd4}
main{max-width:1180px;margin:24px auto;padding:0 18px 44px;display:grid;gap:18px}.grid{display:grid;grid-template-columns:1.15fr .85fr;gap:18px}.visual-grid{grid-template-columns:1fr .75fr}.card{min-width:0;padding:20px;background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:0 10px 28px #16483e12}h2{margin:0 0 16px;font-size:17px}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{padding:9px 8px;border-bottom:1px solid var(--line);text-align:left}th{font-size:11px;text-transform:uppercase;color:var(--muted)}
label{display:grid;gap:6px;margin-bottom:12px}input,select,button{font:inherit;border:1px solid #adc6be;border-radius:9px;padding:9px 10px;background:#fff;color:var(--ink)}input:focus,select:focus,button:focus-visible{outline:3px solid #087f7130;border-color:var(--primary)}button{cursor:pointer;font-weight:750;transition:.16s}button:hover:not(:disabled){transform:translateY(-1px);background:#e8f7f3}button.primary{background:var(--primary);border-color:var(--primary);color:#fff}button:disabled{opacity:.45;cursor:not-allowed}.controls{display:flex;flex-wrap:wrap;gap:8px}.message{min-height:22px;color:#b42318}.message.ok{color:#18794e}
.input-with-action{display:flex;gap:8px}.input-with-action input{min-width:0;flex:1}.input-with-action button{white-space:nowrap}
.explanation p{min-height:88px}.badge{display:inline-block;padding:5px 10px;border-radius:999px;background:#dff3ef;color:var(--primary);font-size:12px;font-weight:800}.badge.hit{background:#dcfce7;color:#166534}.badge.fault{background:#fff1d6;color:#9a6700}
.clock-ring{position:relative;width:min(360px,75vw);aspect-ratio:1;margin:8px auto;border:2px dashed #9cc8bc;border-radius:50%}.clock-frame{position:absolute;width:82px;height:82px;transform:translate(-50%,-50%);display:grid;place-items:center;border:3px solid var(--line);border-radius:50%;background:#f7fcfa;text-align:center}.clock-frame.active{border-color:var(--amber);box-shadow:0 0 0 5px #e49b3528}.clock-frame span{display:block;color:var(--muted);font-size:10px}.clock-frame strong{font-size:22px}.clock-frame .bit{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;margin-top:2px;background:#d8e3df}.clock-frame .bit.one{background:#087f71;color:#fff}.clock-hand{position:absolute;left:50%;top:50%;width:44%;height:4px;background:var(--amber);transform-origin:left center}.clock-hand::after{content:'';position:absolute;right:-5px;top:-5px;border:7px solid transparent;border-left:10px solid var(--amber)}
.legend{display:flex;justify-content:center;flex-wrap:wrap;gap:16px;color:var(--muted);font-size:12px}.dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px}.dot.zero{background:#d8e3df}.dot.one{background:var(--primary)}.access{padding:16px;border:1px solid var(--line);border-radius:12px;background:#f6fbf9}.access span{display:block;color:var(--muted)}.access strong{font-size:34px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}.stats div{padding:12px;border-radius:10px;background:#edf8f5}.stats span{display:block;color:var(--muted);font-size:12px}.stats strong{font-size:19px}.final{grid-template-columns:repeat(4,1fr);margin-top:0}
@media(max-width:800px){.grid,.visual-grid{grid-template-columns:1fr}.final{grid-template-columns:1fr 1fr}}
@media(max-width:460px){main{padding-inline:10px}.card{padding:15px}.stats,.final{grid-template-columns:1fr}.clock-ring{width:280px}.clock-frame{width:68px;height:68px}.input-with-action{flex-direction:column}.input-with-action button{width:100%}}
