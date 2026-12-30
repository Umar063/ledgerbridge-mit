from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import functools, os
ROOT=Path(__file__).resolve().parent.parent
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')))
Thread(target=server.serve_forever,daemon=True).start(); base=f'http://127.0.0.1:{server.server_port}'
checks=[]
def verify(label,value):
    assert value,label
    checks.append(label); print('PASS',label)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('Chromium_BINARY_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':960},accept_downloads=True)
    errors=[]; remote=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:remote.append(r.url) if not r.url.startswith(base) else None)
    page.goto(base); page.wait_for_selector('#ledgerRows tr')
    verify('demo ledger 8 invoices',page.locator('#ledgerRows tr').count()==8)
    verify('demo matched count',page.locator('#matched').inner_text()=='3 / 8')
    verify('invoice conservation',page.locator('#eqInvoice').inner_text()==page.locator('#eqInvoiceRight').inner_text())
    verify('payment conservation',page.locator('#eqPayment').inner_text()==page.locator('#eqPaymentRight').inner_text())
    page.locator('#currency').select_option('EUR');verify('EUR separate', '320' in page.locator('#eqInvoice').inner_text())
    page.locator('#currency').select_option('USD');page.locator('#search').fill('INV-1001');verify('search',page.locator('#ledgerRows tr').count()==1)
    page.locator('button[data-invoice="INV-1001"]').click();verify('evidence detail',page.locator('#details').is_visible() and 'P-5101' in page.locator('#detailsBody').inner_text());page.locator('#closeDetails').click()
    page.locator('#search').fill('');page.locator('#filter').select_option('OVERPAID');verify('filter',page.locator('#ledgerRows tr').count()==1 and 'INV-1004' in page.locator('#ledgerRows').inner_text());page.locator('#filter').select_option('ALL')
    form=page.locator('form[data-pid="P-5106"]');form.locator('select').select_option('INV-1005');form.locator('button').click();verify('manual confirmation',page.locator('.undoForm[data-pid="P-5106"]').count()==1);page.locator('.undoForm[data-pid="P-5106"] button').click();verify('manual undo',page.locator('form.allocate[data-pid="P-5106"]').count()==1)
    with page.expect_download() as d: page.locator('#downloadBtn').click()
    verify('audit download',d.value.suggested_filename=='ledgerbridge_audit.csv' and 'invoice' in Path(d.value.path()).read_text())
    page.screenshot(path=str(ROOT/'evidence'/'desktop.png'),full_page=True)
    page.locator('#invoiceFile').set_input_files({'name':'bad.csv','mimeType':'text/csv','buffer':b'bad,wrong\n1,2'});verify('bad upload rejected',page.locator('#error').is_visible())
    page.locator('#invoiceFile').set_input_files({'name':'invoices.csv','mimeType':'text/csv','buffer':b'invoice_id,date,currency,amount,customer\nA-1,2026-12-01,USD,30.00,Example'});verify('mixed source export blocked',page.locator('#downloadBtn').is_disabled())
    page.locator('#paymentFile').set_input_files({'name':'payments.csv','mimeType':'text/csv','buffer':b'payment_id,reference,date,currency,amount\nB-1,A-1,2026-12-02,USD,30.00'});verify('real imports matched',page.locator('#matched').inner_text()=='1 / 1' and page.locator('#downloadBtn').is_enabled())
    page.locator('#demoBtn').click();verify('demo reset',page.locator('#matched').inner_text()=='3 / 8')
    page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(ROOT/'evidence'/'mobile.png'),full_page=True);verify('mobile page no horizontal overflow',page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    verify('no browser exceptions',not errors);verify('no external requests',not remote)
    browser.close()
server.shutdown();print(f'{len(checks)}/{len(checks)} browser checks passed.')
