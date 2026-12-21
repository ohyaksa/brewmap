/* Minimal uncompressed ZIP writer/reader for local backups; no network dependencies. */
(function(root){
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),TABLE=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
 function crc(b){let c=0xffffffff;for(const x of b)c=TABLE[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
 function write(n,cb){const a=new Uint8Array(n);cb(new DataView(a.buffer));return a;}
 const u16=(v,p,n)=>v.setUint16(p,n,true),u32=(v,p,n)=>v.setUint32(p,n,true);
 function join(parts){const a=new Uint8Array(parts.reduce((s,p)=>s+p.length,0));let offset=0;for(const p of parts){a.set(p,offset);offset+=p.length;}return a;}
 function pack(files){
  let off=0;const entries=Object.entries(files);if(entries.length>4000)throw Error('백업 파일 수 초과');const local=[],central=[];
  for(const [name,text] of entries){const n=enc.encode(name),b=enc.encode(text),c=crc(b);if(n.length>65535||b.length>100*1024*1024)throw Error('백업 크기 초과');
   const h=write(30,v=>{u32(v,0,0x04034b50);u16(v,4,20);u16(v,6,0x800);u32(v,14,c);u32(v,18,b.length);u32(v,22,b.length);u16(v,26,n.length);});
   const ch=write(46,v=>{u32(v,0,0x02014b50);u16(v,4,20);u16(v,6,20);u16(v,8,0x800);u32(v,16,c);u32(v,20,b.length);u32(v,24,b.length);u16(v,28,n.length);u32(v,42,off);});
   local.push(h,n,b);central.push(ch,n);off+=h.length+n.length+b.length;
  }
  const cd=join(central),end=write(22,v=>{u32(v,0,0x06054b50);u16(v,8,entries.length);u16(v,10,entries.length);u32(v,12,cd.length);u32(v,16,off);});
  if(off+cd.length+22>100*1024*1024)throw Error('백업 100MB 초과');return join([...local,cd,end]);
 }
 function unpack(buf){
  const a=new Uint8Array(buf),v=new DataView(a.buffer,a.byteOffset,a.byteLength),g16=p=>v.getUint16(p,true),g32=p=>v.getUint32(p,true),files=Object.create(null);let p=0;
  if(a.length>100*1024*1024||a.length<22)throw Error('ZIP 크기 오류');
  const end=a.length-22;if(g32(end)!==0x06054b50||g16(end+20)!==0)throw Error('BrewMap 백업 ZIP 아님');
  const count=g16(end+10),cd=g32(end+16);if(cd+g32(end+12)!==end||count>4000)throw Error('ZIP 중앙목록 오류');
  for(let i=0;i<count;i++){
   if(p+30>cd||g32(p)!==0x04034b50||g16(p+8)!==0||g16(p+6)!==0x800)throw Error('지원되지 않는 ZIP 항목');
   const c=g32(p+14),size=g32(p+18),n=g16(p+26),x=g16(p+28);if(size!==g32(p+22)||p+30+n+x+size>cd)throw Error('ZIP 경계 오류');
   const name=dec.decode(a.subarray(p+30,p+30+n));if(!/^[\w./-]+$/.test(name)||name.includes('..')||name.startsWith('/')||Object.hasOwn(files,name))throw Error('ZIP 파일명 오류');
   const b=a.subarray(p+30+n+x,p+30+n+x+size);if(crc(b)!==c)throw Error('ZIP CRC 불일치: '+name);files[name]=dec.decode(b);p+=30+n+x+size;
  }if(p!==cd||!Object.hasOwn(files,'sessions.json'))throw Error('ZIP 목록 불일치');return files;
 }
 root.TMZip={pack,unpack,crc};if(typeof module==='object'&&module.exports)module.exports=root.TMZip;
})(globalThis);
