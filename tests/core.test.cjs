const assert=require('node:assert/strict'),fs=require('node:fs');
require('../src/core.js');require('../src/export.js');const Q=KPQueue,X=KPExport;
const strict=Q.emptyState();strict.queue=Q.parseImport(['012-345','4165550100 ext. 56','',null,'abc','(416) 555-0100','+44 20 7946 0100']).queue;
assert.deepEqual(strict.queue.map(l=>l.status),['skipped','skipped','skipped','skipped','skipped','pending','pending']);
assert.equal(strict.queue[5].phone,'+14165550100');assert.equal(strict.queue[6].phone,'+442079460100');
assert.throws(()=>Q.requeue(strict,'lead-1'),/no valid phone/);
strict.queue[0].status='pending'; // A saved lead imported before validation was restored.
assert.throws(()=>Q.begin(strict,'lead-1',1,'session'),/Invalid phone/);assert.equal(strict.active,null);
const s=Q.emptyState();const p=Q.parseImport([{phone:'4165550100',ownerName:'Mark',sourceRow:2},{phone:'(416) 555-0100'},{phone:'abc'},{phone:'5145550101',ownerName:'Aziz'}]);s.queue=p.queue;
assert.equal(p.warnings.length,2);assert.equal(Q.nextLead(s).ownerName,'Mark');assert.equal(Q.counts(s).pending,2);
s.autoDial=true;const a=Q.begin(s,'lead-1',1,'session');assert.throws(()=>Q.begin(s,null,2,'other'));Q.launched(s,a.token,1,'session');
Q.finish(s,a.token,1,'session','callback','Agent note: call Saturday & <test>', '2026-12-05T14:00:00.000Z');
assert.equal(s.queue[0].notes,'Agent note: call Saturday & <test>');assert.equal(s.queue[0].attempts,1);assert.equal(Q.nextLead(s).ownerName,'Aziz');
const b=Q.begin(s,null,1,'session');Q.launched(s,b.token,1,'session');Q.recover(s,1,'new');assert.equal(s.autoDial,false);assert.equal(s.active.phase,'interrupted');Q.finish(s,b.token,1,'new','do_not_call','Requested removal',null);assert.throws(()=>Q.requeue(s,'lead-4'));
const restored=Q.parseImport(Q.snapshot(s));assert.equal(restored.queue[0].notes,s.queue[0].notes);assert.equal(restored.queue[0].history.length,1);
const [headers,first]=X.resultRows(s);assert.equal(first.length,headers.length);assert.equal(first[headers.indexOf('CB')],'x');assert.equal(first[headers.indexOf('Notes')],s.queue[0].notes);assert(!headers.some(h=>/^NA[1-4]$/.test(h)));
Q.requeue(s,'lead-1');const retry=Q.begin(s,'lead-1',1,'session');Q.launched(s,retry.token,1,'session');Q.finish(s,retry.token,1,'session','no_answer','No reply',null);
const result=X.resultRows(s)[1];assert.equal(result[headers.indexOf('Outcome')],'No answer');assert.equal(result[headers.indexOf('Attempts')],2);
const backup=Q.snapshot(s);assert.equal(backup.leads[0].attempts,2);assert.equal(backup.leads[0].outcome,'no_answer');
for(const code of ['na1','na2','na3','na4']){
  const old=structuredClone(backup);old.schemaVersion=1;old.leads[0].outcome=code;old.leads[0].history[1].outcome=code;
  const local=Q.upgradeState({schemaVersion:1,queue:structuredClone(old.leads)});
  for(const l of [local.queue[0],Q.parseImport(old).queue[0]]){assert.equal(l.outcome,'no_answer');assert.equal(l.history[1].outcome,'no_answer');assert.equal(l.attempts,2);}
}
const original='2026-11-01T06:30:45.123Z';
const kept=Q.parseImport(Q.snapshot(s)).queue[0];kept.callbackAt=original;
const copy={...Q.emptyState(),queue:[kept]},oldHistory=structuredClone(kept.history);
Q.requeue(copy,kept.id);assert.equal(kept.callbackAt,original);
assert.equal(Q.callbackInstant(Q.callbackInput(original),original),original);
assert.equal(Q.callbackInstant('',original),null);assert.throws(()=>Q.callbackInstant('incomplete',original),/local time zone/);
const local='2027-01-18T14:35',instant=Q.callbackInstant(local,null);
assert.equal(Q.callbackInput(instant),local);kept.status='interrupted';
Q.resolveImported(copy,kept.id,'callback',kept.notes,instant);
assert.equal(kept.callbackAt,instant);assert.deepEqual(kept.history,oldHistory);
assert.deepEqual(Q.parseImport(Q.snapshot(copy)).queue,copy.queue);
fs.writeFileSync(process.argv[2]||require('node:path').join(require('node:os').tmpdir(),'kp-export-test.xlsx'),X.makeWorkbook(s));console.log('Queue model, callbacks, notes, re-import and XLSX generation passed.');
