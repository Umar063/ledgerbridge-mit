import {readInvoiceCSV,readPaymentCSV,reconcile,formatMoney,reportCSV,toCSV,demoInvoices,demoPayments,MAX_CHARS} from './engine.js';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let invoices=readInvoiceCSV(demoInvoices),payments=readPaymentCSV(demoPayments),overrides=Object.create(null),usingDemo={invoice:true,payment:true},result;
function dl(name,content){const blob=new Blob([content],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function money(n,c){return formatMoney(n,c);}
const status=s=>'<span class="pill '+esc(s)+'">'+esc(s.replaceAll('_',' '))+'</span>';
function render(){
 result=reconcile(invoices,payments,overrides);
 const {counts,currencyTotals}=result;
 $('matched').textContent=counts.match+' / '+result.invoices.length;
 $('open').textContent=counts.partial+counts.open;
 $('reviewCount').textContent=counts.unassigned+counts.review+counts.invalid;
 $('exceptionsTag').textContent=counts.unassigned+' unassigned · '+counts.invalid+' invalid';
 const prev=$('currency').value,keys=Object.keys(currencyTotals).sort();
 $('currency').innerHTML=keys.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
 if(keys.includes(prev))$('currency').value=prev;else if(keys.includes('USD'))$('currency').value='USD';
 updateSummary();renderReview();renderTable();
 $('downloadBtn').disabled=usingDemo.invoice!==usingDemo.payment;
 $('sourceBadge').textContent=usingDemo.invoice&&usingDemo.payment?'DEMO DATA • All records fictional. Replace both files for your own reconciliation.':usingDemo.invoice||usingDemo.payment?'MIXED DATA • One source is still synthetic. Replace both before using this report.':'LOCAL FILES • Data remains in memory in this browser. Nothing is sent to a server.';
}
function updateSummary(){
 const c=$('currency').value;
 const t=result.currencyTotals[c];if(!t){$('summary').textContent='No valid rows. Check your files.';for(const id of ['eqInvoice','eqInvoiceRight','eqPayment','eqPaymentRight'])$(id).textContent='—';return;}
 let max=Math.max(1,Math.abs(t.invoiced),Math.abs(t.paymentTotal),Math.abs(t.balance),Math.abs(t.unassigned));
 $('summary').innerHTML=[['Invoiced',t.invoiced,false],['Allocated to invoices',t.allocated,false],['Outstanding net balance',t.balance,true],['Unassigned payments',t.unassigned,true]].map(([label,v,w])=>'<div class="money-row"><span>'+esc(label)+'</span><strong>'+esc(money(v,c))+'</strong></div><div class="bar '+(w?'warn':'')+'"><i style="width:'+Math.min(100,Math.abs(v)/max*100)+'%"></i></div>').join('');
 $('eqInvoice').textContent=money(t.invoiced,c);$('eqInvoiceRight').textContent=money(t.allocated+t.balance,c);
 $('eqPayment').textContent=money(t.paymentTotal,c);$('eqPaymentRight').textContent=money(t.allocated+t.unassigned,c);
}
function renderReview(){
 const list=result.unassigned;
 const manual=result.allocations.filter(a=>a.method==='MANUAL_REVIEW');
 $('reviewList').innerHTML= list.length||manual.length ? list.map(p=>{
    const options=result.invoices.filter(i=>i.currency===p.currency).map(i=>'<option value="'+esc(i.id)+'">'+esc(i.id+(p.hints.includes(i.id)?' • amount candidate':''))+'</option>').join('');
    return '<div class="review-row"><div><strong>'+esc(p.id)+'</strong><small>'+esc(p.reason)+'</small></div><div><strong>'+esc(money(p.amount,p.currency))+'</strong><small>'+esc(p.date)+'</small></div><form class="allocate" data-pid="'+esc(p.id)+'"><select required aria-label="Invoice for '+esc(p.id)+'"><option value="">Review invoice…</option>'+options+'</select><button type="submit" '+(!options?'disabled':'')+'>Confirm match</button></form></div>';
 }).join('')+manual.map(a=>'<div class="review-row"><div><strong>'+esc(a.paymentId)+' → '+esc(a.invoiceId)+'</strong><small>Manual allocation recorded</small></div><strong>'+esc(money(a.amount,a.currency))+'</strong><form class="undoForm" data-pid="'+esc(a.paymentId)+'"><button class="undo">Undo match</button></form></div>').join(''):'<div class="instruction">All valid payments assigned. Check the ledger for partial or overpaid invoices.</div>';
 $('invalidList').innerHTML=result.issues.length?'<h3>Blocked source rows</h3>'+result.issues.map(x=>'<div class="review-row"><strong>'+esc(x.kind+' '+x.id)+'</strong><small>'+esc(x.reason)+'</small><span class="pill orange">BLOCKED</span></div>').join(''):'';
 document.querySelectorAll('.allocate').forEach(f=>f.addEventListener('submit',e=>{e.preventDefault();const invoiceId=f.querySelector('select').value;if(!invoiceId)return;overrides[f.dataset.pid]=invoiceId;render();}));
 document.querySelectorAll('.undoForm').forEach(f=>f.addEventListener('submit',e=>{e.preventDefault();delete overrides[f.dataset.pid];render();}));
}
function renderTable(){
 let q=$('search').value.trim().toLowerCase(),f=$('filter').value;
 const items=result.invoices.filter(i=>(f==='ALL'||i.status===f)&&(!q||i.id.toLowerCase().includes(q)||i.name.toLowerCase().includes(q)));
 $('ledgerRows').innerHTML=items.length?items.map(i=>'<tr><td><strong>'+esc(i.id)+'</strong><small>'+esc(i.name||'—')+' · '+esc(i.date)+'</small></td><td>'+status(i.status)+'</td><td>'+esc(money(i.amount,i.currency))+'</td><td>'+esc(money(i.paid,i.currency))+'</td><td class="'+(i.balance<0?'negative':'')+'">'+esc(money(i.balance,i.currency))+'</td><td><button data-invoice="'+esc(i.id)+'" aria-label="Review '+esc(i.id)+'">Inspect →</button></td></tr>').join(''):'<tr><td colspan="6">No invoices match the filter.</td></tr>';
 document.querySelectorAll('[data-invoice]').forEach(b=>b.addEventListener('click',()=>showInvoice(b.dataset.invoice)));
}
function showInvoice(id){
 const i=result.invoices.find(x=>x.id===id);if(!i)return;
 $('detailsTitle').textContent=i.id+' · '+i.status;
 $('detailsBody').innerHTML='<p>'+esc(i.name)+' · '+esc(i.date)+'</p><p>Invoice <strong>'+esc(money(i.amount,i.currency))+'</strong> · allocated <strong>'+esc(money(i.paid,i.currency))+'</strong> · balance <strong>'+esc(money(i.balance,i.currency))+'</strong></p><div class="detail-list">'+(i.allocations.length?i.allocations.map(a=>'<div class="detail-record"><b>'+esc(a.paymentId)+' · '+esc(money(a.amount,a.currency))+'</b><br><small>'+esc(a.date)+' · '+esc(a.method.replaceAll('_',' '))+'</small>'+(a.flags.length?'<p class="help">'+esc(a.flags.join('; '))+'</p>':'')+'</div>').join(''):'<div class="instruction">No allocated payments.</div>')+'</div>';
 $('details').showModal();
}
async function onImport(e,type){
 const file=e.target.files[0];if(!file)return;
 $('error').hidden=true;
 try{
  if(file.size>MAX_CHARS)throw Error('File exceeds 2 MB.');
  const text=await file.text();const r=type==='invoice'?readInvoiceCSV(text):readPaymentCSV(text);
  if(type==='invoice')invoices=r;else payments=r;
  usingDemo[type]=false;overrides=Object.create(null);
  $(type==='invoice'?'invLabel':'payLabel').textContent=file.name+' • '+r.length+' rows';render();
 }catch(err){$('error').textContent=err.message;$('error').hidden=false;}finally{e.target.value='';}
}
$('invoiceFile').addEventListener('change',e=>onImport(e,'invoice'));$('paymentFile').addEventListener('change',e=>onImport(e,'payment'));
$('currency').addEventListener('change',updateSummary);$('search').addEventListener('input',renderTable);$('filter').addEventListener('change',renderTable);
$('closeDetails').addEventListener('click',()=>$('details').close());
$('demoBtn').addEventListener('click',()=>{invoices=readInvoiceCSV(demoInvoices);payments=readPaymentCSV(demoPayments);overrides=Object.create(null);usingDemo={invoice:true,payment:true};$('invLabel').textContent='8 synthetic invoices';$('payLabel').textContent='11 synthetic payments';$('error').hidden=true;$('search').value='';$('filter').value='ALL';render();});
$('downloadBtn').addEventListener('click',()=>dl('ledgerbridge_audit.csv',reportCSV(result)));
$('templateBtn').addEventListener('click',()=>{dl('invoices_template.csv',toCSV([['invoice_id','date','currency','amount','customer'],['INV-001','2026-12-01','USD','100.00','Fictional buyer']]));setTimeout(()=>dl('payments_template.csv',toCSV([['payment_id','reference','date','currency','amount','description'],['PAY-001','INV-001','2026-12-02','USD','100.00','Fictional payment']])),400);});
render();
