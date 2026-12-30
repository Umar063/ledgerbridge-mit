// LedgerBridge — original MIT-licensed deterministic browser-only reconciliation.
export const SUPPORTED_CURRENCIES = new Set(['USD','EUR','GBP','CAD','AUD','UZS','JPY','CHF','SEK','NOK','DKK','INR','SGD','AED','KZT','BRL','MXN','NZD','CNY','HKD']);
const ZERO_DEC=new Set(['JPY']);
export const MAX_ROWS=2000,MAX_CHARS=2_000_000;
export function parseCSV(input){
  if(typeof input!=='string'||input.length>MAX_CHARS)throw Error('CSV exceeds the 2 MB text limit.');
  let s=input.replace(/^\uFEFF/,''), rows=[],row=[],field='',quoted=false,afterQuote=false;
  function cell(){row.push(field);field='';afterQuote=false;}
  function end(){cell();if(row.some(x=>x!==''))rows.push(row);row=[];if(rows.length>MAX_ROWS+1)throw Error('Maximum 2,000 data rows.');}
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(quoted){if(c==='"'){if(s[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}else field+=c;continue;}
    if(afterQuote&&c!==','&&c!=='\n'&&c!=='\r')throw Error('Unexpected text after quoted field.');
    if(c==='"'){if(field!=='')throw Error('Invalid quote in field.');quoted=true;}
    else if(c===',')cell();
    else if(c==='\n')end();
    else if(c==='\r'){if(s[i+1]==='\n')i++;end();}
    else field+=c;
  }
  if(quoted)throw Error('Unclosed quoted field.');
  if(row.length||field!==''||afterQuote)end();
  if(!rows.length)throw Error('No CSV header.');
  const headers=rows.shift().map(h=>h.trim().toLowerCase());
  if(new Set(headers).size!==headers.length||headers.some(h=>!h))throw Error('Duplicate or blank CSV header.');
  return rows.map((r,i)=>{if(r.length!==headers.length)throw Error('Row '+(i+2)+' has incorrect column count.');return Object.fromEntries(headers.map((h,j)=>[h,r[j]]));});
}
export function parseMoney(s,currency){
  const raw=String(s??'').trim(), places=ZERO_DEC.has(currency)?0:2, pattern=places? /^-?\d+(?:\.\d{1,2})?$/:/^-?\d+$/;
  if(!pattern.test(raw))throw Error('Invalid monetary amount: '+raw);
  const sign=raw.startsWith('-')?-1:1;const [whole,frac='']=raw.replace(/^-/,'').split('.');
  let n=Number(whole)*10**places+(places?Number(frac.padEnd(2,'0')):0);
  if(!Number.isSafeInteger(n)||n>10**12)throw Error('Amount outside supported range.');
  return sign*n;
}
export function isoDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;}
export const normalizeRef=s=>String(s??'').trim().toUpperCase().replace(/[\s_-]+/g,'');
const normCurrency=s=>String(s??'').trim().toUpperCase();
const money=s=>typeof s==='number'?s:0;
const key=s=>String(s??'').trim();
function checkRows(rows,kind){
  const idKey=kind==='invoice'?'invoice_id':'payment_id', seen=new Map(),errors=[];
  const out=rows.map((r,i)=>{
    const id=key(r[idKey]),currency=normCurrency(r.currency),date=key(r.date),ref=normalizeRef(kind==='invoice'?r.invoice_id:r.reference), local=[];
    if(!id)local.push('Missing '+idKey);
    if(!SUPPORTED_CURRENCIES.has(currency))local.push('Unsupported currency');
    if(!isoDate(date))local.push('Invalid ISO date');
    let amount=0;try{amount=parseMoney(r.amount,currency);if(kind==='invoice'&&amount<=0)local.push('Invoice must be positive');if(kind==='payment'&&amount===0)local.push('Zero payment is not reconcilable');}catch(e){local.push(e.message);}
    const v={id,currency,date,ref,amount,row:i+2,name:key(r.customer||r.description),error:local};
    if(id){const k=id.toUpperCase();if(seen.has(k)){v.error.push('Duplicate ID');seen.get(k).error.push('Duplicate ID');}else seen.set(k,v);}
    return v;
  });
  for(const x of out)if(x.error.length)errors.push({kind,id:x.id||'row '+x.row,row:x.row,reason:[...new Set(x.error)].join('; ')});
  return {valid:out.filter(x=>!x.error.length),errors};
}
export function reconcile(invoices,payments,overrides={}){
  const iv=checkRows(invoices,'invoice'),pay=checkRows(payments,'payment'),issues=[...iv.errors,...pay.errors];
  const refMap=new Map(),invoiceMap=new Map();
  const resultInvoices=iv.valid.map(x=>({...x,paid:0,balance:x.amount,allocations:[]}));
  for(const r of resultInvoices){invoiceMap.set(r.id,r);const k=r.ref;if(!refMap.has(k))refMap.set(k,[]);refMap.get(k).push(r);}
  const allocations=[],unassigned=[];
  for(const p of pay.valid){
    const candidates=refMap.get(p.ref)||[];
    let chosen,method='EXACT_REFERENCE',reason='';
    if(Object.prototype.hasOwnProperty.call(overrides,p.id)){
      chosen=invoiceMap.get(overrides[p.id]);method='MANUAL_REVIEW';
      if(!chosen)reason='Selected invoice not found.';
    }else if(p.ref&&candidates.length===1){chosen=candidates[0];}
    else if(p.ref&&candidates.length>1){reason='Ambiguous normalized reference; review required.';}
    else{reason=p.ref?'Reference not found.':'No invoice reference.';}
    if(chosen&&chosen.currency!==p.currency){reason='Currency mismatch; no FX assumption.';chosen=undefined;}
    if(!chosen){
      let hints=resultInvoices.filter(i=>i.currency===p.currency&&i.amount===Math.abs(p.amount)).map(i=>i.id);
      if(candidates.length>1)hints=[...new Set([...candidates.filter(i=>i.currency===p.currency).map(i=>i.id),...hints])];
      const entry={...p,reason:reason||'Unassigned',hints};
      unassigned.push(entry);continue;
    }
    const flags=[];
    if(p.date<chosen.date)flags.push('Payment predates invoice');
    if(p.amount<0)flags.push('Refund / negative payment');
    const a={paymentId:p.id,invoiceId:chosen.id,amount:p.amount,currency:p.currency,date:p.date,method,flags};
    chosen.paid+=p.amount;chosen.balance=chosen.amount-chosen.paid;chosen.allocations.push(a);allocations.push(a);
  }
  for(const i of resultInvoices){
    i.status=i.paid===i.amount?'MATCHED':i.paid===0?'OPEN':i.paid<0?'REFUND_REVIEW':i.paid<i.amount?'PARTIAL':'OVERPAID';
  }
  const currencyTotals={};
  function totals(code){return currencyTotals[code]??={invoiced:0,allocated:0,unassigned:0,paymentTotal:0,balance:0,overpayment:0};}
  for(const i of resultInvoices){const t=totals(i.currency);t.invoiced+=i.amount;t.allocated+=i.paid;t.balance+=i.balance;if(i.balance<0)t.overpayment+=-i.balance;}
  for(const p of pay.valid)totals(p.currency).paymentTotal+=p.amount;
  for(const p of unassigned)totals(p.currency).unassigned+=p.amount;
  for(const t of Object.values(currencyTotals))if(t.paymentTotal!==t.allocated+t.unassigned||t.invoiced!==t.allocated+t.balance)throw Error('Conservation invariant failed.');
  return {invoices:resultInvoices,allocations,unassigned,issues,currencyTotals,counts:{match:resultInvoices.filter(i=>i.status==='MATCHED').length,partial:resultInvoices.filter(i=>i.status==='PARTIAL').length,open:resultInvoices.filter(i=>i.status==='OPEN').length,review:resultInvoices.filter(i=>['OVERPAID','REFUND_REVIEW'].includes(i.status)).length,invalid:issues.length,unassigned:unassigned.length}};
}
export function validateHeaders(rows,required){if(!rows.length)throw Error('No data rows.');for(const h of required)if(!Object.prototype.hasOwnProperty.call(rows[0],h))throw Error('Missing column '+h);}
export function readInvoiceCSV(s){const r=parseCSV(s);validateHeaders(r,['invoice_id','date','currency','amount']);return r;}
export function readPaymentCSV(s){const r=parseCSV(s);validateHeaders(r,['payment_id','reference','date','currency','amount']);return r;}
export function formatMoney(v,c){return new Intl.NumberFormat('en',{style:'currency',currency:c,minimumFractionDigits:ZERO_DEC.has(c)?0:2,maximumFractionDigits:ZERO_DEC.has(c)?0:2}).format(v/(ZERO_DEC.has(c)?1:100));}
export function csvSafe(v){let s=String(v??'');if(/^[\s]*[=+\-@]|^[\t\r\n]/.test(s)&&!(/^-?\d+(?:\.\d+)?$/.test(s)))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
export function toCSV(rows){return rows.map(row=>row.map(csvSafe).join(',')).join('\r\n')+'\r\n';}
export function reportCSV(r){return toCSV([
 ['type','id','currency','invoice_minor','allocated_minor','balance_minor','status','reason','linked_invoice','date','method'],
 ...r.invoices.map(i=>['invoice',i.id,i.currency,i.amount,i.paid,i.balance,i.status,'','',i.date,'']),
 ...r.allocations.map(a=>['allocation',a.paymentId,a.currency,'',a.amount,'','ALLOCATED',a.flags.join('; '),a.invoiceId,a.date,a.method]),
 ...r.unassigned.map(p=>['unassigned',p.id,p.currency,'',p.amount,'','REVIEW',p.reason,'',p.date,'']),
 ...r.issues.map(i=>['invalid',i.id,'','','','','BLOCK',i.reason,'','','']),
 ...Object.entries(r.currencyTotals).map(([c,t])=>['currency_total',c,c,t.invoiced,t.allocated,t.balance,'TIED','Unassigned minor: '+t.unassigned,'','',''])
]);}
export const demoInvoices=`invoice_id,date,currency,amount,customer
INV-1001,2026-12-01,USD,1250.00,Studio North
INV-1002,2026-12-03,USD,450.00,Juniper Co
INV-1003,2026-12-04,USD,900.00,Nova Retail
INV-1004,2026-12-08,USD,275.00,Atlas Works
INV-1005,2026-12-12,USD,680.00,Oak Labs
INV-1006,2026-12-14,EUR,320.00,Blue Atelier
INV-1007,2026-12-19,USD,155.00,Violet Studio
INV-1008,2026-12-20,USD,200.00,Pixel Works`;
export const demoPayments=`payment_id,reference,date,currency,amount,description
P-5101,INV1001,2026-12-04,USD,1250.00,Bank receipt
P-5102,INV-1002,2026-12-05,USD,250.00,First instalment
P-5103,INV-1002,2026-12-10,USD,200.00,Second instalment
P-5104,INV-1003,2026-12-10,USD,500.00,Partial settlement
P-5105,INV-1004,2026-12-12,USD,300.00,Overpayment
P-5106,,2026-12-15,USD,680.00,Reference missing
P-5107,INV-1006,2026-12-15,USD,320.00,Currency mismatch
P-5108,INV-1007,2026-12-23,USD,155.00,Paid
P-5109,INV-1007,2026-12-24,USD,-25.00,Refund
P-5110,UNKNOWN,2026-12-27,USD,85.00,Unknown reference
P-5111,INV-1006,2026-12-17,EUR,320.00,Correct settlement`;
