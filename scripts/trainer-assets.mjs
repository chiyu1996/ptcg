import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const priority = ['red','leaf','blue','cynthia','brock','misty','ash','dawn','ethan','lyra','steven','lance','leon','acetrainer','acetrainerf','youngster','lass','hiker','scientist','nurse','ranger','rangerf'];

export function trainerCandidates(html) {
  const ids=[...new Set([...html.matchAll(/href="([a-z0-9]+)\.png"/g)].map(m=>m[1]))]
    .filter(id=>!/couple|twins|interviewers|duo|triad|family|team|sisandbro|belleandpa|yukitohideko|striaton|backers|preschoolers|bellepa|unknown/.test(id));
  return ids.sort((a,b)=>{
    const ai=priority.indexOf(a),bi=priority.indexOf(b);
    if(ai>=0||bi>=0)return (ai<0?999:ai)-(bi<0?999:bi);
    return digest(a).localeCompare(digest(b));
  });
}

/** Decode bounded, noninterlaced PNGs to verify alpha bounds and deduplicate visible art. */
export function inspectTrainerPng(bytes) {
  if(bytes.length<45||bytes.length>200_000||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Not a bounded PNG');
  let width,height,depth,type,interlace,palette,transparency;const data=[];
  for(let cursor=8;cursor+12<=bytes.length;){
    const size=bytes.readUInt32BE(cursor),tag=bytes.toString('ascii',cursor+4,cursor+8);
    if(cursor+12+size>bytes.length)throw Error('Truncated PNG');
    const body=bytes.subarray(cursor+8,cursor+8+size);
    if(tag==='IHDR'){
      if(size!==13)throw Error('Invalid PNG header');
      width=body.readUInt32BE(0);height=body.readUInt32BE(4);depth=body[8];type=body[9];interlace=body[12];
    }else if(tag==='PLTE')palette=body;
    else if(tag==='tRNS')transparency=body;
    else if(tag==='IDAT')data.push(body);
    cursor+=12+size;
    if(tag==='IEND')break;
  }
  const channels={0:1,2:3,3:1,4:2,6:4}[type];
  if(!width||!height||width>256||height>256||interlace!==0||!channels||!(depth===8||type===3&&[1,2,4].includes(depth))||type===3&&!palette)throw Error('Unsupported trainer PNG');
  const stride=Math.ceil(width*channels*depth/8),bpp=Math.max(1,Math.ceil(channels*depth/8)),expected=(stride+1)*height;
  const inflated=inflateSync(Buffer.concat(data),{maxOutputLength:expected});
  if(inflated.length!==expected)throw Error('Invalid PNG scanlines');
  const pixels=Buffer.alloc(width*height*4),scan=Buffer.alloc(stride*height);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c};
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++){
    const filter=inflated[y*(stride+1)];if(filter>4)throw Error('Invalid PNG filter');
    for(let x=0;x<stride;x++){
      const a=x>=bpp?scan[y*stride+x-bpp]:0,b=y?scan[(y-1)*stride+x]:0,c=y&&x>=bpp?scan[(y-1)*stride+x-bpp]:0;
      scan[y*stride+x]=(inflated[y*(stride+1)+1+x]+[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter])&255;
    }
    for(let x=0;x<width;x++){
      const pos=y*stride+x*channels,dst=(y*width+x)*4;let r,g,b,alpha=255;
      if(type===3){
        const packed=scan[y*stride+Math.floor(x*depth/8)],index=(packed>>(8-depth-(x*depth)%8))&((1<<depth)-1);
        if(index*3+2>=palette.length)throw Error('Invalid PNG palette');
        [r,g,b]=palette.subarray(index*3,index*3+3);alpha=transparency?.[index]??255;
      }else if(type===0||type===4){r=g=b=scan[pos];alpha=type===4?scan[pos+1]:transparency&&r===transparency.readUInt16BE(0)?0:255}
      else{[r,g,b]=scan.subarray(pos,pos+3);alpha=type===6?scan[pos+3]:transparency&&r===transparency.readUInt16BE(0)&&g===transparency.readUInt16BE(2)&&b===transparency.readUInt16BE(4)?0:255}
      if(alpha){pixels.set([r,g,b,alpha],dst);left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)}
    }
  }
  if(right<left||bottom<top)throw Error('Empty trainer image');
  const cropWidth=right-left+1,cropHeight=bottom-top+1;
  const cropped=Buffer.concat(Array.from({length:cropHeight},(_,y)=>pixels.subarray(((top+y)*width+left)*4,((top+y)*width+right+1)*4)));
  return {width,height,bounds:[left,top,cropWidth,cropHeight],sha256:digest(bytes),visualHash:digest(Buffer.concat([Buffer.from(`${cropWidth}:${cropHeight}:`),cropped]))};
}
