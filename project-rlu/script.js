'use strict';
const $=id=>document.getElementById(id);
let steps=[],stepIndex=0,timer=null,frameCount=0;
function parseInput(){
  const count=Number($('frameCount').value);if(!Number.isInteger(count)||count<1)return {error:'Số lượng Frame phải là số nguyên dương.'};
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
function start(){const input=parseInput();if(input.error)return say(input.error);pause();frameCount=input.count;steps=buildLRUSteps(input.refs,input.count);stepIndex=0;render();$('step').disabled=false;say('Đã khởi tạo mô phỏng LRU.','ok');}
function render(){
  if(!stepIndex){$('stepBadge').textContent='Chờ khởi tạo';$('stepBadge').className='badge';$('explanation').textContent='Nhập dữ liệu và nhấn Chạy để bắt đầu mô phỏng.';renderMemory(null);renderHistory();renderStats(null);return;}
  const s=steps[stepIndex-1];$('stepBadge').textContent=s.result;$('stepBadge').className='badge '+(s.result==='Hit'?'hit':'fault');
  $('explanation').textContent=s.result==='Hit'?`Trang ${s.page} đã tồn tại trong RAM. Ghi nhận Page Hit và đưa trang lên vị trí mới nhất trong LRU.`:s.victim===null?`Trang ${s.page} chưa tồn tại và RAM còn Frame trống. Nạp trang vào Frame trống và cập nhật Page Table.`:`Trang ${s.page} phát sinh Page Fault. Trang ${s.victim} nằm cuối danh sách LRU nên là trang ít được sử dụng gần đây nhất và bị thay thế.`;
  renderMemory(s);renderHistory();renderStats(s);$('step').disabled=stepIndex>=steps.length;
}
function renderMemory(s){
  const count=frameCount||Number($('frameCount').value)||1;$('frames').innerHTML=Array.from({length:count},(_,i)=>`<div class="frame ${s&&s.activeFrame===i?'active':''}"><span>Frame ${i}</span><strong>${s?s.frames[i]===null?'—':s.frames[i]:'—'}</strong><small>${s&&s.frames[i]!==null?'Present: 1':'Trống'}</small></div>`).join('');
  if(!s){$('lruOrder').innerHTML='';$('pageTable').innerHTML='';return;}
  $('lruOrder').innerHTML=s.order.map((p,i)=>`<i class="${i===s.order.length-1?'oldest':''}" title="${i===0?'Mới nhất':'Cũ hơn'}">P${p}</i>`).join('');
  $('pageTable').innerHTML=s.frames.map((p,i)=>`<div class="page-row"><b>P${p===null?'—':p}</b><span>${p===null?'Present: 0':'Frame '+i+' · Present: 1'}</span></div>`).join('');
}
function renderHistory(){
  $('history').innerHTML=steps.slice(0,stepIndex).map(s=>`<tr><td>${s.step}</td><td><b>${s.page}</b></td><td>${s.result}</td><td>${s.victim===null?'—':s.victim}</td><td>${s.order.map(p=>'P'+p).join(' → ')}</td></tr>`).join('');
}
function renderStats(s){
  const state=s||{hits:0,faults:0},total=stepIndex;$('total').textContent=total;$('hits').textContent=state.hits;$('faults').textContent=state.faults;$('hitRate').textContent=total?(100*state.hits/total).toFixed(1)+'%':'0%';$('faultRate').textContent=total?(100*state.faults/total).toFixed(1)+'%':'0%';
}
function step(){if(stepIndex<steps.length){stepIndex++;render();}if(stepIndex>=steps.length)pause();}
function play(){if(!steps.length||stepIndex>=steps.length)return;clearInterval(timer);timer=setInterval(step,Number($('speed').value));$('pause').disabled=false;$('start').disabled=true;$('step').disabled=true;}
function pause(){clearInterval(timer);timer=null;$('pause').disabled=true;$('start').disabled=false;if(steps.length&&stepIndex<steps.length)$('step').disabled=false;else if(steps.length)$('step').disabled=true;}
function reset(){pause();steps=[];stepIndex=0;frameCount=0;$('start').disabled=false;$('step').disabled=true;$('pause').disabled=true;$('history').innerHTML='';say('');render();}
$('start').onclick=start;$('step').onclick=step;$('pause').onclick=pause;$('reset').onclick=reset;$('speed').onchange=()=>{if(timer)play();};render();
