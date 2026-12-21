// Only structured per-recipient DSN evidence may create a permanent suppression.
export type DeliveryFinding={email:string;action:string;status:string;diagnostic:string};
export function mimeText(part:any):string {
  try{return new TextDecoder().decode(Uint8Array.from(atob(String(part.body?.data||'').replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)))}catch{return ''}
}
export function deliveryFindings(message:any):DeliveryFinding[]{
  const findings:DeliveryFinding[]=[];
  function visit(part:any,inDelivery=false){
    const delivery=inDelivery||/^message\/(?:global-)?delivery-status$/i.test(part.mimeType||'');
    if(delivery){
      const text=(mimeText(part)+'\n\n'+(part.headers||[]).map((h:any)=>h.name+': '+h.value).join('\n')).replace(/\r\n/g,'\n').replace(/\n[ \t]+/g,' ');
      for(const block of text.split(/\n\s*\n/)){
        const field=(name:string)=>block.match(new RegExp('^'+name+':[ \\t]*(.*)$','im'))?.[1].trim()||'';
        const email=(field('Original-Recipient')||field('Final-Recipient')).replace(/^[^;]+;\s*/,'').replace(/^<|>$/g,'').trim().toLowerCase();
        if(/^[^\s@]+@[^\s@]+$/.test(email))findings.push({email,action:field('Action').toLowerCase(),status:field('Status'),diagnostic:field('Diagnostic-Code').slice(0,300)});
      }
    }
    for(const child of part.parts||[])visit(child,delivery);
  }
  visit(message.payload||{});return findings;
}
export function isDeliveryReport(message:any){return /(?:multipart\/report.*report-type\s*=\s*"?delivery-status|message\/(?:global-)?delivery-status)/i.test((message.payload?.mimeType||'')+' '+(message.payload?.headers||[]).filter((h:any)=>h.name.toLowerCase()==='content-type').map((h:any)=>h.value).join(' '))||deliveryFindings(message).length>0}

