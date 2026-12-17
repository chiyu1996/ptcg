// Pixel lettering shared by the title sign, favicon and desktop icons.
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root=new URL('../desktop/',import.meta.url);
const publicDir=new URL('../public/',import.meta.url);
const ink='#163830',pine='#305849',cream='#fff4cc',gold='#ffd470';
// Each letter is made of bars on a 10 × 10 grid.
const letters={
  P:[[0,0,3,10],[3,0,5,2],[7,2,3,3],[3,5,5,2]],
  T:[[0,0,10,2],[3,2,4,8]],
  C:[[2,0,8,2],[0,2,3,6],[2,8,8,2]],
  G:[[2,0,8,2],[0,2,3,6],[2,8,8,2],[7,4,3,4],[5,4,2,2]],
};
const glyph=(letter,x,y,color)=>letters[letter].map(([dx,dy,w,h])=>[x+dx,y+dy,w,h,color]);
const sign=(text,x,y,color)=>[...text].flatMap((letter,i)=>glyph(letter,x+12*i,y,color));
const icon=[
  [4,0,24,32,ink],[2,2,28,28,ink],[0,4,32,24,ink],
  [4,2,24,28,pine],[2,4,28,24,pine],[4,1,24,1,'#799672'],
  ...sign('PT',5,5,ink),...sign('CG',5,19,ink),
  ...sign('PT',5,4,cream),...sign('CG',5,18,gold),
];
const word=sign('PT',1,1,cream).concat(sign('CG',25,1,gold));
const title=[...word.map(([x,y,w,h])=>[x-1,y-1,w+2,h+3,ink]),...word];
function svg(rects,width,height){
  const paths=rects.map(([x,y,w,h,fill])=>`<path fill="${fill}" d="M${x} ${y}h${w}v${h}h-${w}z"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" aria-label="PTCG">\n${paths.join('\n')}\n</svg>\n`;
}
await writeFile(new URL('favicon.svg',publicDir),svg(icon,32,32));
await writeFile(new URL('images/ptcg.svg',publicDir),svg(title,48,13));
const size=256,scale=size/32,pixels=Buffer.alloc((size*4+1)*size);
for(const [x,y,w,h,color] of icon){
  const rgba=Buffer.from(color.slice(1)+'ff','hex');
  for(let row=y*scale;row<(y+h)*scale;row++){
    const start=row*(size*4+1)+1+x*scale*4;
    pixels.fill(rgba,start,start+w*scale*4);
  }
}
function crc32(buffer){let n=0xffffffff;for(const byte of buffer){n^=byte;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;}
function chunk(type,data){const name=Buffer.from(type),head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE(crc32(Buffer.concat([name,data])));return Buffer.concat([head,name,data,tail]);}
const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
const ico=Buffer.alloc(22);ico.writeUInt16LE(1,2);ico.writeUInt16LE(1,4);ico.writeUInt16LE(1,10);ico.writeUInt16LE(32,12);ico.writeUInt32LE(png.length,14);ico.writeUInt32LE(22,18);
await mkdir(root,{recursive:true});await writeFile(new URL('icon.png',root),png);await writeFile(new URL('icon.ico',root),Buffer.concat([ico,png]));
console.log(`Desktop icon ready: ${fileURLToPath(root)}`);
