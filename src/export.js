(() => {
  'use strict';
  const Q=globalThis.KPQueue, enc=new TextEncoder();
  const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let n=0;n<8;n++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
  const crc32=b=>{let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
  function concat(parts){const out=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));let p=0;for(const b of parts){out.set(b,p);p+=b.length;}return out;}
  function zip(files){
    const locals=[],central=[];let offset=0;
    for(const [path,content] of Object.entries(files)){
      const name=enc.encode(path),data=enc.encode(content),crc=crc32(data);
      const l=new Uint8Array(30+name.length),v=new DataView(l.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);
      v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);l.set(name,30);
      locals.push(l,data);
      const c=new Uint8Array(46+name.length),w=new DataView(c.buffer);
      w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);
      w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,name.length,true);w.setUint32(42,offset,true);c.set(name,46);central.push(c);offset+=l.length+data.length;
    }
    const dir=concat(central),end=new Uint8Array(22),v=new DataView(end.buffer);
    v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,dir.length,true);v.setUint32(16,offset,true);return concat([...locals,dir,end]);
  }
  const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
  const markerKeys=['NI','Bad lead','Transferred','CB'];
  const headers=['Owner name ','State','Business name','Address','Phone Number',...markerKeys,'Notes','Source row','Status','Outcome','Attempts','Last called (UTC)','Callback (UTC)','Reason','Original data'];
  function resultRows(state){return [headers,...state.queue.map(l=>{
    const marks=new Set([l.outcome,...l.history.map(h=>h.outcome)].map(o=>Q.marks[o]).filter(Boolean));
    for(const k of markerKeys)if(String(l.original?.[k]??'').trim().toLowerCase()==='x')marks.add(k);
    return [l.ownerName,l.state,l.businessName,l.address,l.phone,...markerKeys.map(k=>marks.has(k)?'x':''),l.notes,l.sourceRow,Q.labels[l.status]||l.status,Q.outcomeMap[l.outcome]||'',l.attempts,l.lastCalledAt,l.callbackAt,l.reason,JSON.stringify(l.original)];
  })];}
  const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg='http://schemas.openxmlformats.org/package/2006/relationships';
  function sheet(rows,widths,noteColumn=-1){
    const end=col(rows[0].length-1)+rows.length;
    return decl+'<worksheet xmlns="'+ns+'"><dimension ref="A1:'+end+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((val,j)=>{
      const cell=col(j)+(i+1),style=i===0?1:j===noteColumn?2:0;
      return typeof val==='number'&&Number.isFinite(val)?'<c r="'+cell+'" s="'+style+'"><v>'+val+'</v></c>':'<c r="'+cell+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(String(val??'').slice(0,32767))+'</t></is></c>';
    }).join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+end+'"/></worksheet>';
  }
  function makeWorkbook(s){
    const history=[['Lead ID','Phone','Owner','Business','Started at (UTC)','Recorded at (UTC)','Outcome','Agent note','Callback (UTC)'],...s.queue.flatMap(l=>l.history.map(h=>[l.id,l.phone,l.ownerName,l.businessName,h.startedAt,h.endedAt,Q.outcomeMap[h.outcome]||h.outcome,h.notes,h.callbackAt]))];
    const stats=[['Metric','Count'],...Object.entries(Q.counts(s))];
    return zip({
      '[Content_Types].xml':decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+[1,2,3].map(i=>'<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>',
      '_rels/.rels':decl+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml':decl+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+['KP Results','Call history','Summary'].map((name,i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>',
      'xl/_rels/workbook.xml.rels':decl+'<Relationships xmlns="'+pkg+'">'+[1,2,3].map(i=>'<Relationship Id="rId'+i+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+i+'.xml"/>').join('')+'<Relationship Id="rId4" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>',
      'xl/styles.xml':decl+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF244157"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF2B3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
      'xl/worksheets/sheet1.xml':sheet(resultRows(s),[23,13,30,42,20,8,13,15,8,55,13,23,25,11,26,26,35,55],headers.indexOf('Notes')),
      'xl/worksheets/sheet2.xml':sheet(history,[18,20,25,30,27,27,25,55,27],7),
      'xl/worksheets/sheet3.xml':sheet(stats,[22,15])
    });
  }
  function download(data,name,mime){const url=URL.createObjectURL(new Blob([data],{type:mime}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  const base=s=>(s.filename||'kp-leads.json').replace(/\.json$/i,'')+'-results';
  function json(s){download(JSON.stringify(Q.snapshot(s),null,2)+'\n',base(s)+'.json','application/json');}
  function xlsx(s){download(makeWorkbook(s),base(s)+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}
  globalThis.KPExport={makeWorkbook,resultRows,json,xlsx};
})();
