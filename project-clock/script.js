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
