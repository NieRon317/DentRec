// File: reports.js — report bulanan serta jadwal visit dan tagihan
import {api} from './api.js';
import {$,esc,notify} from './state.js';

let reportsRequest=null,pendingRequest=null,reportsLoadedAt=0,pendingLoadedAt=0,canOpenMedical=false;

const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
function beginReportPrint(mode,title){const oldTitle=document.title;document.title=title;document.body.dataset.reportPrint=mode;const cleanup=()=>{delete document.body.dataset.reportPrint;document.title=oldTitle;window.removeEventListener('afterprint',cleanup);};window.addEventListener('afterprint',cleanup);window.setTimeout(()=>{window.print();window.setTimeout(cleanup,60000);},120);}
function renderMonthlyPrint(data){const [year,month]=data.key.split('-').map(Number),treatments=Object.entries(data.treatments||{}).sort(([a],[b])=>a.localeCompare(b,'id'));$('#monthlyReportPrint').innerHTML=`<header class="border-b-2 border-slate-800 pb-3"><h1 class="text-2xl font-bold">Laporan Statistik Bulanan</h1><p class="mt-1 text-lg">${monthNames[month-1]} ${year}</p><p class="text-sm text-slate-600">DentRec · Praktek Dokter Gigi drg. Evelin</p></header><section class="mt-5"><h2 class="font-bold text-lg">Ringkasan</h2><div class="grid grid-cols-2 gap-3 mt-3"><article class="border rounded-lg p-4"><p class="text-sm text-slate-600">Pasien unik berkunjung</p><b class="text-2xl">${Number(data.unique_patients||0).toLocaleString('id-ID')}</b></article><article class="border rounded-lg p-4"><p class="text-sm text-slate-600">Pasien baru terdaftar</p><b class="text-2xl">${Number(data.new_patients||0).toLocaleString('id-ID')}</b></article><article class="border rounded-lg p-4"><p class="text-sm text-slate-600">Jumlah kunjungan</p><b class="text-2xl">${Number(data.visits||0).toLocaleString('id-ID')}</b></article><article class="border rounded-lg p-4"><p class="text-sm text-slate-600">Penghasilan (total kwitansi)</p><b class="text-2xl">${esc(money(data.revenue))}</b></article><article class="border rounded-lg p-4"><p class="text-sm text-slate-600">Pengeluaran</p><b class="text-2xl">${esc(money(data.expenses||0))}</b><p class="text-xs text-slate-500 mt-1">Belum dicatat di sistem.</p></article></div></section><section class="mt-6"><h2 class="font-bold text-lg mb-2">Jumlah tindakan</h2>${treatments.length?`<table class="w-full border-collapse"><thead><tr class="border-b-2 border-slate-700 text-left"><th class="py-2">Tindakan</th><th class="py-2 text-right">Jumlah</th></tr></thead><tbody>${treatments.map(([name,count])=>`<tr class="border-b"><td class="py-2">${esc(name)}</td><td class="py-2 text-right">${Number(count||0).toLocaleString('id-ID')}</td></tr>`).join('')}</tbody><tfoot><tr class="font-bold"><td class="py-2">Total tindakan</td><td class="py-2 text-right">${treatments.reduce((sum,[,count])=>sum+Number(count||0),0).toLocaleString('id-ID')}</td></tr></tfoot></table>`:'<p class="border rounded-lg p-4 text-slate-600">Belum ada tindakan dalam katalog.</p>'}</section><footer class="border-t mt-8 pt-2 text-xs text-slate-500">Dicetak melalui DentRec</footer>`;}

const monthLabel=key=>new Intl.DateTimeFormat('id-ID',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(`${key}-01T00:00:00Z`));
const money=value=>'Rp '+Number(value||0).toLocaleString('id-ID');
function dateLabel(value){if(!value)return'—';const raw=String(value),date=/^\d{4}-\d\d-\d\d$/.test(raw)?new Date(raw+'T00:00:00'):new Date(raw);return isNaN(date)?raw:new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(date);}
function medicalLink(patient){return canOpenMedical?`<button class="rounded bg-teal-700 text-white px-3 py-1.5" data-open-patient="${esc(patient.id||patient.patient_id)}">Rekam Medis</button>`:'';}
function chartSvg(months,series,{stacked=false,currency=false,label=''}={}){
 const width=760,height=260,left=52,right=10,top=14,bottom=40,plotW=width-left-right,plotH=height-top-bottom;
 const monthlyTotals=months.map((_,i)=>series.reduce((sum,s)=>sum+Number(s.values[i]||0),0));
 const max=Math.max(1,...monthlyTotals,...(!stacked?series.flatMap(s=>s.values.map(Number)):[]));
 const step=Math.ceil(max/4)||1,scaleMax=step*4;
 const ticks=Array.from({length:5},(_,i)=>step*i);
 const groupW=plotW/Math.max(months.length,1),barW=Math.min(stacked?42:Math.max(16,groupW/(series.length*1.7)),groupW*.7);
 const grid=ticks.map(value=>{const y=top+plotH-(value/scaleMax)*plotH;return`<g><line x1="${left}" y1="${y}" x2="${width-right}" y2="${y}" stroke="#e2e8f0"/><text x="${left-7}" y="${y+3}" text-anchor="end" fill="#64748b" font-size="10">${currency?new Intl.NumberFormat('id-ID',{notation:'compact',maximumFractionDigits:1}).format(value):Math.round(value)}</text></g>`;}).join('');
 const bars=months.map((month,i)=>{const center=left+groupW*(i+.5);let segmentBottom=top+plotH;const monthBars=series.map((s,j)=>{const value=Math.max(0,Number(s.values[i]||0)),h=value/scaleMax*plotH;if(!value)return'';const x=stacked?center-barW/2:center-(series.length*barW*.82)/2+j*barW*.82;const y=stacked?segmentBottom-h:top+plotH-h;if(stacked)segmentBottom=y;return`<rect x="${x}" y="${y}" width="${barW*.76}" height="${Math.max(h,1)}" rx="3" fill="${s.color}"><title>${esc(monthLabel(month.key))} • ${esc(s.name)}: ${currency?esc(money(value)):value}</title></rect>`;}).join('');return`${monthBars}<text x="${center}" y="${height-13}" text-anchor="middle" fill="#64748b" font-size="11"><title>${esc(monthLabel(month.key))}</title>${esc(monthLabel(month.key))}</text>`;}).join('');
 return`<svg class="block w-full h-auto" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">${grid}${bars}</svg>`;
}
function renderVisitsPie(months){const total=months.reduce((sum,m)=>sum+Number(m.visits||0),0),cx=110,cy=110,r=96;let angle=-Math.PI/2;const slices=months.map((m,i)=>{const value=Number(m.visits||0),fraction=total?value/total:0,color=`hsl(${Math.round(i*360/months.length)} 66% 46%)`;if(!value)return{key:m.key,value,color,path:''};if(fraction>=.999999)return{key:m.key,value,color,path:`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`};const start={x:cx+r*Math.cos(angle),y:cy+r*Math.sin(angle)};angle+=fraction*Math.PI*2;const end={x:cx+r*Math.cos(angle),y:cy+r*Math.sin(angle)},large=fraction>.5?1:0,path=`<path d="M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y} Z" fill="${color}" stroke="white" stroke-width="1"><title>${esc(monthLabel(m.key))}: ${value} kunjungan</title></path>`;return{key:m.key,value,color,path};});$('#reportVisitsPie').innerHTML=`<div class="flex flex-col md:flex-row items-center gap-6"><svg class="w-56 h-56 shrink-0" viewBox="0 0 220 220" role="img" aria-label="Persentase kunjungan untuk setiap bulan selama 13 bulan">${total?slices.map(s=>s.path).join(''):`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#e2e8f0"/>`}<circle cx="${cx}" cy="${cy}" r="55" fill="white"/><text x="${cx}" y="${cy-3}" text-anchor="middle" font-size="13" fill="#64748b">Total</text><text x="${cx}" y="${cy+19}" text-anchor="middle" font-size="20" font-weight="700" fill="#1e293b">${total}</text></svg><div class="grid sm:grid-cols-2 gap-x-8 gap-y-2 text-sm w-full">${slices.map(s=>`<div class="flex items-center justify-between gap-3"><span class="inline-flex items-center gap-2"><i class="w-3 h-3 rounded-sm shrink-0" style="background:${s.color}"></i>${esc(monthLabel(s.key))}</span><b class="whitespace-nowrap">${total?((s.value/total)*100).toLocaleString('id-ID',{maximumFractionDigits:1}):'0'}% <span class="font-normal text-slate-500">(${s.value})</span></b></div>`).join('')}</div></div>`;}
function renderMonthly(data){const months=data.months||[];if(!months.length){$('#reportMessage').textContent='Belum ada data pada rentang laporan.';return;}const first=monthLabel(months[0].key),last=monthLabel(months[months.length-1].key),previousMonths=months.slice(0,12),average=selector=>previousMonths.length?previousMonths.reduce((sum,m)=>sum+Number(selector(m)||0),0)/previousMonths.length:0;$('#reportPeriod').textContent=`Periode: ${first} – ${last}`;$('#reportRevenueChart').innerHTML=chartSvg(months,[{name:'Penghasilan',color:'#0f766e',values:months.map(m=>m.revenue)}],{currency:true,label:'Grafik penghasilan per bulan'});$('#reportRevenueAverage').textContent=`Rata-rata 12 bulan sebelumnya: ${money(Math.round(average(m=>m.revenue)))}`;$('#reportExpensesChart').innerHTML=chartSvg(months,[{name:'Pengeluaran',color:'#e11d48',values:months.map(m=>m.expenses)}],{currency:true,label:'Grafik pengeluaran per bulan'});$('#reportExpensesAverage').textContent=`Rata-rata 12 bulan sebelumnya: ${money(Math.round(average(m=>m.expenses)))}`;$('#reportVisitsChart').innerHTML=chartSvg(months,[{name:'Kunjungan',color:'#4f46e5',values:months.map(m=>m.visits)}],{label:'Grafik jumlah kunjungan per bulan'});$('#reportVisitsAverage').textContent=`Rata-rata 12 bulan sebelumnya: ${average(m=>m.visits).toLocaleString('id-ID',{maximumFractionDigits:1})} kunjungan/bulan`;renderVisitsPie(months);const names=data.treatmentNames||[];const treatmentSeries=names.map((name,i)=>({name,color:`hsl(${(i*137.508)%360} 66% 46%)`,values:months.map(m=>Number((m.treatments||{})[name]||0))}));$('#reportTreatmentsCharts').innerHTML=treatmentSeries.length?treatmentSeries.map(series=>{const avg=average(m=>(m.treatments||{})[series.name]);return`<article class="border rounded-lg p-3 min-w-0"><h4 class="font-semibold">${esc(series.name)}</h4>${chartSvg(months,[series],{label:`Jumlah ${series.name} per bulan`})}<p class="mt-2 border-t pt-2 text-xs text-slate-600">Rata-rata 12 bulan sebelumnya: <b>${avg.toLocaleString('id-ID',{maximumFractionDigits:1})}</b> tindakan/bulan</p></article>`;}).join(''):'<p class="text-slate-500">Belum ada tindakan dalam katalog.</p>';$('#reportMessage').textContent='';}
function renderAnomalies(data={}){const unpaid=data?.unpaid_receipts||[],scheduled=data?.scheduled_patients||[];$('#unpaidCount').textContent=`(${unpaid.length})`;$('#scheduleCount').textContent=`(${scheduled.length})`;$('#unpaidRows').innerHTML=unpaid.length?unpaid.map(r=>`<tr class="border-b last:border-0"><td class="py-3 pr-3"><b>${esc(r.patient_name)}</b><div class="text-xs text-slate-500">${esc(dateLabel(r.tanggal))} · ${esc(r.status_bayar)}</div></td><td class="py-3 pr-3 whitespace-nowrap">${esc(money(r.total_biaya))}</td><td class="py-3"><button class="rounded bg-teal-700 text-white px-3 py-1.5" data-report-action="receipt-paid" data-id="${esc(r.id)}">Selesai · Lunas</button></td></tr>`).join(''):'<tr><td colspan="3" class="py-5 text-center text-slate-500">Tidak ada kwitansi yang tertunda.</td></tr>';$('#scheduleRows').innerHTML=scheduled.length?scheduled.map(p=>`<tr class="border-b last:border-0"><td class="py-3 pr-3"><b>${esc(p.nama)}</b><div class="text-xs text-slate-500">${esc(p.patient_id||'')}</div></td><td class="py-3 pr-3"><span class="whitespace-nowrap">${esc(dateLabel(p.tanggal))}</span>${p.catatan?`<div class="text-xs text-slate-500">${esc(p.catatan)}</div>`:''}</td><td class="py-3"><div class="flex flex-wrap gap-2">${medicalLink(p)}<button class="rounded bg-slate-600 text-white px-3 py-1.5" data-report-action="schedule-close" data-id="${esc(p.patient_id)}">Selesai</button></div></td></tr>`).join(''):'<tr><td colspan="3" class="py-5 text-center text-slate-500">Tidak ada jadwal kontrol aktif.</td></tr>';}
export function loadReports(force=false){if(reportsRequest)return reportsRequest;if(!force&&reportsLoadedAt&&Date.now()-reportsLoadedAt<120000){$('#reportMessage').textContent='';return Promise.resolve();}const message=$('#reportMessage');message.textContent='Memuat data report…';reportsRequest=(async()=>{try{const monthly=await api('reports.monthly');renderMonthly(monthly);reportsLoadedAt=Date.now();}catch(error){message.textContent='Report gagal dimuat: '+error.message;}finally{reportsRequest=null;}})();return reportsRequest;}
export function loadPending(force=false){if(pendingRequest)return pendingRequest;if(!force&&pendingLoadedAt&&Date.now()-pendingLoadedAt<120000){$('#pendingMessage').textContent='';return Promise.resolve();}const message=$('#pendingMessage');message.textContent='Memuat jadwal visit dan tagihan…';pendingRequest=(async()=>{try{const anomalies=await api('reports.anomalies');renderAnomalies(anomalies);message.textContent='';pendingLoadedAt=Date.now();}catch(error){renderAnomalies();message.textContent='Data belum dapat dimuat: '+error.message;}finally{pendingRequest=null;}})();return pendingRequest;}
function initReportTabs(){
  const tabs=Array.from(document.querySelectorAll('#view-report [role="tab"]'));
  const selectTab=tab=>{
    tabs.forEach(item=>{
      const active=item===tab;
      item.setAttribute('aria-selected',String(active));
      item.tabIndex=active?0:-1;
      item.classList.toggle('bg-teal-700',active);
      item.classList.toggle('text-white',active);
      item.classList.toggle('bg-white',!active);
      item.classList.toggle('text-slate-700',!active);
      document.getElementById(item.getAttribute('aria-controls')).classList.toggle('hidden',!active);
    });
  };
  tabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>selectTab(tab));
    tab.addEventListener('keydown',event=>{
      const next=event.key==='ArrowRight'?index+1:event.key==='ArrowLeft'?index-1:event.key==='Home'?0:event.key==='End'?tabs.length-1:null;
      if(next===null)return;
      event.preventDefault();
      const target=tabs[(next+tabs.length)%tabs.length];
      selectTab(target);
      target.focus();
    });
  });
}
export function initReports(user){
  canOpenMedical=(user.menu_permissions||[]).includes('medical');
  initReportTabs();
  window.addEventListener('dentrec:api-mutation',event=>{const action=event.detail?.action;if(/^(patients|records|receipts|treatments|expenses)\.(create|update|delete)$/.test(action)||action==='reports.receipt.paid'||action==='reports.schedule.close'){reportsLoadedAt=0;pendingLoadedAt=0;}});
  renderAnomalies();
  const now=new Date(),monthInput=$('#reportMonthSelect'),yearInput=$('#reportYearInput');
  monthInput.value=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',month:'2-digit'}).format(now);
  yearInput.value=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric'}).format(now);
  $('#printAllCharts').onclick=async buttonEvent=>{const button=buttonEvent.currentTarget;button.disabled=true;try{await loadReports();if($('#reportMessage').textContent)throw Error($('#reportMessage').textContent);beginReportPrint('charts','Report Chart DentRec');}catch(error){notify(error.message);}finally{button.disabled=false;}};
  initSummaryControls(monthInput,yearInput);
  $('#refreshReport').onclick=()=>loadReports(true);
  $('#refreshPending').onclick=()=>loadPending(true);
  document.querySelectorAll('.nav-btn[data-view="report"]').forEach(button=>button.addEventListener('click',()=>loadReports()));
  document.querySelectorAll('.nav-btn[data-view="pending"]').forEach(button=>button.addEventListener('click',()=>loadPending()));
  $('#view-pending').addEventListener('click',async event=>{
    const openButton=event.target.closest('[data-open-patient]');
    if(openButton){
      openButton.disabled=true;
      try{const {openPatient}=await import('./patients.js?v=records-perf-1');await openPatient(openButton.dataset.openPatient);}
      catch(error){notify(error.message);openButton.disabled=false;}
      return;
    }
    const button=event.target.closest('[data-report-action]');
    if(!button)return;
    const isReceipt=button.dataset.reportAction==='receipt-paid';
    const message=isReceipt?'Tandai kwitansi ini sebagai Lunas?':'Tutup jadwal kontrol pasien ini?';
    if(!confirm(message))return;
    button.disabled=true;
    try{
      if(isReceipt)await api('reports.receipt.paid',{id:button.dataset.id});
      else await api('reports.schedule.close',{patient_id:button.dataset.id});
      await loadPending(true);
      notify(isReceipt?'Status kwitansi diperbarui menjadi Lunas.':'Jadwal kontrol ditutup.');
    }catch(error){button.disabled=false;notify(error.message);}
  });
}

function summaryNumber(value){return Number(value||0).toLocaleString('id-ID');}
function summaryDate(value){return esc(dateLabel(value));}
function summaryHeader(title,through){return `<header class="summary-head"><div><h1>DentRec</h1><p>${esc(title)}</p></div><small>Data sampai ${summaryDate(through)} WIB</small></header>`;}
function summaryTotals(data){return `<div class="summary-totals"><div><span>Kunjungan</span><b>${summaryNumber(data.visits)}</b></div><div><span>Pasien unik</span><b>${summaryNumber(data.unique_patients)}</b></div><div><span>Penghasilan (total kwitansi)</span><b>${esc(money(data.revenue))}</b></div><div><span>Pengeluaran</span><b>${esc(money(data.expenses))}</b></div></div>`;}
function renderMonthlySummary(data){
  const [year,month]=data.key.split('-').map(Number),actions=data.treatments||[];
  const actionRows=actions.map(t=>`<tr><td>${esc(t.name)}</td><td class="num">${summaryNumber(t.count)}</td><td class="num">${esc(money(t.value))}${t.unmatched?' *':''}</td></tr>`).join('');
  $('#monthlyReportPrint').innerHTML=`<div class="summary-page">${summaryHeader(`Laporan Bulanan · ${monthNames[month-1]} ${year}`,data.data_through)}${summaryTotals(data)}<div class="summary-columns summary-month"><section><h2>Tindakan bulan ini</h2><table><thead><tr><th>Tindakan</th><th class="num">Jumlah</th><th class="num">Nilai kwitansi</th></tr></thead><tbody>${actionRows||'<tr><td colspan="3">Tidak ada tindakan.</td></tr>'}</tbody></table></section></div>${data.missing_receipt_items||data.unmatched_values||actions.some(x=>x.unmatched)?'<p class="summary-note">* Sebagian nilai tindakan tidak tersedia atau tidak cocok dengan rincian kwitansi lama. Penghasilan tetap memakai total kwitansi.</p>':''}<p class="summary-note">Penghasilan mencakup semua kwitansi, tanpa melihat status pembayaran. Nilai tindakan berasal dari rincian kwitansi; pengeluaran ditampilkan sebagai total.</p></div>`;
}
function renderYearlySummary(data){
  const months=(data.months||[]).map((m,i)=>{const future=data.year_in_progress&&i>=data.last_elapsed_month;return `<tr><td>${monthNames[i]}${data.year_in_progress&&i===data.last_elapsed_month-1?' (berjalan)':''}</td>${future?'<td colspan="4">Belum berjalan</td>':`<td class="num">${summaryNumber(m.visits)}</td><td class="num">${summaryNumber(m.unique_patients)}</td><td class="num">${esc(money(m.revenue))}</td><td class="num">${esc(money(m.expenses))}</td>`}</tr>`;}).join('');
  const top=(data.top_treatments||[]).map((t,i)=>`<tr><td>${i+1}</td><td>${esc(t.name)}</td><td class="num">${summaryNumber(t.count)}</td></tr>`).join('');
  $('#yearlyReportPrint').innerHTML=`<div class="summary-page">${summaryHeader(`Laporan Tahunan · ${data.year}`,data.data_through)}<div class="summary-columns summary-year"><section><h2>Ringkasan per bulan</h2><table><thead><tr><th>Bulan</th><th class="num">Kunjungan</th><th class="num">Pasien unik</th><th class="num">Penghasilan</th><th class="num">Pengeluaran</th></tr></thead><tbody>${months}<tr class="summary-total"><th>Total tahun</th><th class="num">${summaryNumber(data.totals.visits)}</th><th class="num">${summaryNumber(data.totals.unique_patients)}</th><th class="num">${esc(money(data.totals.revenue))}</th><th class="num">${esc(money(data.totals.expenses))}</th></tr></tbody></table></section><section><h2>Top 10 tindakan</h2><table><thead><tr><th>No.</th><th>Tindakan</th><th class="num">Jumlah</th></tr></thead><tbody>${top||'<tr><td colspan="3">Tidak ada tindakan.</td></tr>'}</tbody></table><p class="summary-note">Pasien unik tahunan dihitung dari seluruh tahun, bukan penjumlahan pasien unik per bulan.</p></section></div><p class="summary-note">Penghasilan mencakup semua kwitansi menurut tanggal kunjungan, tanpa melihat status pembayaran. Pengeluaran menurut tanggal biaya.</p></div>`;
}
function beginSummaryPrint(mode,title){
  const page=document.querySelector(mode==='monthly'?'#monthlyReportPrint .summary-page':'#yearlyReportPrint .summary-page');
  if(!page)throw Error('Lihat pratinjau laporan terlebih dahulu.');
  page.style.zoom='1';
  document.body.dataset.reportPrint=mode;
  requestAnimationFrame(()=>{const maxHeight=960,ratio=Math.min(1,maxHeight/page.scrollHeight);page.style.zoom=String(ratio);window.addEventListener('afterprint',()=>{page.style.zoom='1';},{once:true});beginReportPrint(mode,title);});
}
function summaryApiError(error){return /Aksi tidak dikenal: reports\.(monthly|yearly)\.summary/.test(error.message)?'Backend Apps Script masih versi lama. Pasang Code.gs dari paket terbaru, lalu Deploy > Manage deployments > Edit > New version > Deploy pada Web App yang dipakai situs.':error.message;}
function initSummaryControls(monthInput,yearInput){
  const monthlyPrint=$('#printMonthlyReport'),yearlyPrint=$('#printYearlyReport');let monthlyData=null,yearlyData=null;
  const resetMonthly=()=>{monthlyData=null;monthlyPrint.disabled=true;$('#monthlyReportPrint').classList.add('hidden');};
  const resetYearly=()=>{yearlyData=null;yearlyPrint.disabled=true;$('#yearlyReportPrint').classList.add('hidden');};
  monthInput.addEventListener('change',resetMonthly);yearInput.addEventListener('change',resetMonthly);
  const yearlyInput=$('#reportYearlyInput');yearlyInput.value=yearInput.value;yearlyInput.addEventListener('change',resetYearly);
  $('#previewMonthlyReport').onclick=async()=>{const month=Number(monthInput.value),year=Number(yearInput.value),button=$('#previewMonthlyReport');if(!Number.isInteger(year)||year<2000||year>2100||!Number.isInteger(month)||month<1||month>12){notify('Pilih bulan dan tahun yang valid.');return;}resetMonthly();button.disabled=true;try{monthlyData=await api('reports.monthly.summary',{month,year});renderMonthlySummary(monthlyData);$('#monthlyReportPrint').classList.remove('hidden');monthlyPrint.disabled=false;$('#monthlyReportPrint').scrollIntoView({behavior:'smooth'});}catch(error){notify('Pratinjau bulanan gagal: '+summaryApiError(error));}finally{button.disabled=false;}};
  $('#previewYearlyReport').onclick=async()=>{const year=Number(yearlyInput.value),button=$('#previewYearlyReport');if(!Number.isInteger(year)||year<2000||year>2100){notify('Pilih tahun yang valid.');return;}resetYearly();button.disabled=true;try{yearlyData=await api('reports.yearly.summary',{year});renderYearlySummary(yearlyData);$('#yearlyReportPrint').classList.remove('hidden');yearlyPrint.disabled=false;$('#yearlyReportPrint').scrollIntoView({behavior:'smooth'});}catch(error){notify('Pratinjau tahunan gagal: '+summaryApiError(error));}finally{button.disabled=false;}};
  monthlyPrint.onclick=()=>{if(monthlyData)beginSummaryPrint('monthly',`Laporan Bulanan ${monthlyData.key} DentRec`);};
  yearlyPrint.onclick=()=>{if(yearlyData)beginSummaryPrint('yearly',`Laporan Tahunan ${yearlyData.year} DentRec`);};
  window.addEventListener('dentrec:api-mutation',()=>{resetMonthly();resetYearly();});
}
