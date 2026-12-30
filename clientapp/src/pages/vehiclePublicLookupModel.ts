export const PUBLIC_VIN_PATH='/api/v1/public/vin-lookup';
export const VIN_HEADER='X-Vina-Public-Vin', REQUEST_HEADER='X-Vina-Public-Request';
export type VinRecord={vinSuffix:string,model:string|null,modelYear:number|null,warrantyEnd:string|null,openRecallRows:number|null};
export type VinResult={state:'unavailable'}|{state:'record',record:VinRecord};
export const normalizeVin=(value:string)=>/^[A-Za-z0-9]{17}$/.test(value.trim())?value.trim().toUpperCase():'';
export const validVin=(value:string)=>/^[A-HJ-NPR-Z0-9]{17}$/.test(value);
export const publicVinOwned=(raw:string)=>{const owns=(p:string)=>/^\/lookup(?:\/|$)/i.test(p);if(owns(raw))return true;try{return owns(decodeURIComponent(raw))}catch{return false}};
export const publicVinExact=(path:string,search:string,hash:string)=>path==='/lookup'&&!search&&!hash;
const exactKeys=(v:unknown,keys:string[]):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const nullable=(v:unknown,check:(x:unknown)=>boolean)=>v===null||check(v);
const date=(s:unknown)=>typeof s==='string'&&/^(?:19\d\d|20\d\d|2100)-\d\d-\d\d$/.test(s)&&!Number.isNaN(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function decodePublicVin(data:unknown,vin:string,id:string,status:number):VinResult{
 if(!validVin(vin)||!/^[a-f0-9]{32}$/.test(id)||!exactKeys(data,['requestId','state','record'])||data.requestId!==id)throw Error('invalid response');
 if(status===404&&data.state==='unavailable'&&data.record===null)return {state:'unavailable'};
 const r=data.record;
 if(status!==200||data.state!=='record'||!exactKeys(r,['vinSuffix','model','modelYear','warrantyEnd','openRecallRows'])||r.vinSuffix!==vin.slice(-6)||
 !nullable(r.model,x=>typeof x==='string'&&x.trim().length>0&&x.length<=80&&!/[\u0000-\u001f\u007f-\u009f]/.test(x))||
 !nullable(r.modelYear,x=>typeof x==='number'&&Number.isInteger(x)&&x>=1900&&x<=2100)||
 !nullable(r.warrantyEnd,date)||!nullable(r.openRecallRows,x=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0))throw Error('invalid record');
 return {state:'record',record:{vinSuffix:r.vinSuffix,model:r.model,modelYear:r.modelYear,warrantyEnd:r.warrantyEnd,openRecallRows:r.openRecallRows} as VinRecord};
}
export async function fetchPublicVin(vin:string,id:string,signal:AbortSignal):Promise<VinResult>{
 if(!validVin(vin)||!/^[a-f0-9]{32}$/.test(id))throw Error('invalid request');
 const init:RequestInit&{_vcRefreshRetried:true}={method:'GET',headers:{[VIN_HEADER]:vin,[REQUEST_HEADER]:id,Accept:'application/json'},credentials:'omit',cache:'no-store',redirect:'error',signal,_vcRefreshRetried:true};
 const res=await fetch(PUBLIC_VIN_PATH,init);
 if(![200,404].includes(res.status)||!/\bno-store\b/i.test(res.headers.get('cache-control')||''))throw Error('lookup unavailable');
 return decodePublicVin(await res.json(),vin,id,res.status);
}
export const newLookupId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
export class LatestVinLookup{
 private generation=0;private current:AbortController|null=null;
 invalidate(){this.generation++;this.current?.abort();this.current=null}
 begin(){this.invalidate();const version=this.generation,controller=new AbortController();this.current=controller;return {signal:controller.signal,valid:()=>version===this.generation&&!controller.signal.aborted}}
}
