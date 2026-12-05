'use strict';
const $=id=>document.getElementById(id);
let steps=[],stepIndex=0,timer=null,frameCount=0;
function parseInput(){
  const count=Number($('frameCount').value);if(!Number.isInteger(count)||count<1||count>20)return {error:'Số lượng khung trang (Frame) phải là số nguyên từ 1 đến 20.'};
  const text=$('reference').value.trim();if(!text)return {error:'Chuỗi truy cập không được để trống.'};
  const parts=text.split(',').map(x=>x.trim());if(parts.some(x=>!/^\d+$/.test(x)))return {error:'Chuỗi truy cập chỉ được chứa số nguyên không âm.'};
  return {count,refs:parts.map(Number)};
}
function buildLRUSteps(refs,count){
  const frames=Array(count).fill(null),order=[],steps=[];let hits=0,faults=0;
  refs.forEach((page,index)=>{
    const frame=frames.indexOf(page);let result,victim=null;
    if(frame>=0){hits++;result='Hit';order.splice(order.indexOf(page),1);order.unshift(page);}
    else{
      faults++;result='Fault';
      const empty=frames.indexOf(null);
      if(empty>=0){frames[empty]=page;order.unshift(page);}
      else{victim=order.at(-1);const victimFrame=frames.indexOf(victim);frames[victimFrame]=page;order.pop();order.unshift(page);}
    }
    steps.push({step:index+1,page,result,victim,frames:[...frames],order:[...order],hits,faults,activeFrame:frames.indexOf(page)});
  });
  return steps;
}
function say(text,kind=''){const el=$('message');el.textContent=text;el.className='message '+kind;}
function start(){const input=parseInput();if(input.error)return say(input.error);pause();frameCount=input.count;steps=buildLRUSteps(input.refs,input.count);stepIndex=0;render();$('step').disabled=false;$('play').disabled=false;say('Đã khởi tạo mô phỏng LRU.','ok');}
function render(){
  if(!stepIndex){$('stepBadge').textContent='Chờ khởi tạo';$('stepBadge').className='badge';$('explanation').textContent='Nhập dữ liệu và nhấn Chạy để bắt đầu mô phỏng.';renderMemory(null);renderHistory();renderStats(null);return;}
  const s=steps[stepIndex-1];$('stepBadge').textContent=s.result==='Hit'?'Truy cập thành công (Hit)':'Lỗi trang (Fault)';$('stepBadge').className='badge '+(s.result==='Hit'?'hit':'fault');
  $('explanation').textContent=s.result==='Hit'?`Trang ${s.page} đã tồn tại trong RAM. Ghi nhận truy cập thành công (Hit) và đưa trang lên vị trí mới nhất trong thứ tự LRU.`:s.victim===null?`Trang ${s.page} chưa tồn tại và RAM còn khung trống. Nạp trang vào khung trống và cập nhật Bảng trang (Page Table).`:`Trang ${s.page} phát sinh lỗi trang (Fault). Trang ${s.victim} nằm cuối danh sách LRU nên là trang ít được sử dụng gần đây nhất và bị thay thế.`;
  renderMemory(s);renderHistory();renderStats(s);$('step').disabled=stepIndex>=steps.length;
}
function renderMemory(s){
  const inputCount=Math.max(1,Number($('frameCount').value)||1),count=frameCount||inputCount;
  const refs=(steps.length?steps.map(step=>step.page):$('reference').value.split(',').map(x=>Number(x.trim())).filter(x=>Number.isInteger(x)&&x>=0));
  const virtualPages=[...new Set(refs)];
  $('virtualPages').innerHTML=virtualPages.map(page=>{const frame=s?s.frames.indexOf(page):-1;return `<span class="virtual-page ${frame>=0?'present':''}" title="${frame>=0?'Có trong RAM':'Chưa nạp vào RAM'}"><b>P${page}</b><small>${frame>=0?`Khung ${frame}`:'Chưa nạp'}</small></span>`;}).join('');
  $('frames').innerHTML=Array.from({length:count},(_,i)=>`<div class="frame ${s&&s.activeFrame===i?'active':''}"><span>Khung trang ${i}</span><strong>${s?s.frames[i]===null?'—':s.frames[i]:'—'}</strong><small>${s&&s.frames[i]!==null?'Có mặt (Present): 1':'Trống'}</small></div>`).join('');
  if(!s){$('lruOrder').innerHTML='';$('pageTable').innerHTML='';return;}
  $('lruOrder').innerHTML=s.order.map((p,i)=>`<i class="${i===s.order.length-1?'oldest':''}" title="${i===0?'Mới nhất':'Cũ hơn'}">P${p}</i>`).join('');
  $('pageTable').innerHTML=s.frames.map((p,i)=>`<div class="page-row"><b>P${p===null?'—':p}</b><span>${p===null?'Không có mặt (Present): 0':`Khung trang ${i} · Có mặt (Present): 1`}</span></div>`).join('');
}
function renderHistory(){
  $('history').innerHTML=steps.slice(0,stepIndex).map(s=>`<tr><td>${s.step}</td><td><b>${s.page}</b></td><td>${s.result==='Hit'?'Truy cập thành công (Hit)':'Lỗi trang (Fault)'}</td><td>${s.victim===null?'—':s.victim}</td><td>${s.order.map(p=>'P'+p).join(' → ')}</td></tr>`).join('');
}
function renderStats(s){
  const state=s||{hits:0,faults:0},total=stepIndex;$('total').textContent=total;$('hits').textContent=state.hits;$('faults').textContent=state.faults;$('hitRate').textContent=total?(100*state.hits/total).toFixed(1)+'%':'0%';$('faultRate').textContent=total?(100*state.faults/total).toFixed(1)+'%':'0%';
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
