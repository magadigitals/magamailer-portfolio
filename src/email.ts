export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
}

export function mergeFields(template: string, recipient: Record<string, any>, html = false) {
  const fields = { ...JSON.parse(recipient.custom_json || '{}'), ...recipient };
  const normalize = (key: string) => key.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const lookup = new Map(Object.entries(fields).map(([key, value]) => [normalize(key), value]));
  return template.replace(/{{\s*([^{}]+?)\s*}}/g, (_, key) => {
    const value = lookup.get(normalize(key));
    if (value === undefined || value === null || String(value).trim() === '') {
      throw new Error(`Missing recipient value for {{${key.trim()}}}`);
    }
    return html ? escapeHtml(String(value)) : String(value);
  });
}

function linkedText(text: string) {
  // Named links from the composer use Markdown, leaving existing HTML untouched.
  const pattern=/\[([^\]\r\n]+)\]\((https?:\/\/[^\s<>)]*)\)/gi;
  let html='',cursor=0;
  for(const match of text.matchAll(pattern)){
    try{
      const url=new URL(match[2]);
      if(!['https:','http:'].includes(url.protocol)||!url.hostname||url.username||url.password)continue;
      html+=autoLinkedText(text.slice(cursor,match.index))+'<a href="'+escapeHtml(url.href)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(match[1])+'</a>';
      cursor=match.index!+match[0].length;
    }catch{/* Invalid named links remain ordinary text. */}
  }
  return html+autoLinkedText(text.slice(cursor));
}

function autoLinkedText(text: string) {
  const pattern=/(?:https?:\/\/|www\.)[^\s<>"'\u2018\u2019\u201c\u201d]+/gi;
  let html='',cursor=0;
  for(const match of text.matchAll(pattern)){
    const start=match.index!;
    if(start>0&&/[\w@]/.test(text[start-1]))continue;
    let visible=match[0];
    // Sentence punctuation and unmatched closing brackets are not part of a URL.
    for(;;){
      const previous=visible;
      visible=visible.replace(/[.,!?;:]+$/,'');
      for(const [open,close] of [['(',')'],['[',']'],['{','}']]){
        while(visible.endsWith(close)&&visible.split(close).length>visible.split(open).length)visible=visible.slice(0,-1);
      }
      if(previous===visible)break;
    }
    try{
      const url=new URL(/^www\./i.test(visible)?'https://'+visible:visible);
      if(!['https:','http:'].includes(url.protocol)||!url.hostname||url.username||url.password)continue;
      html+=escapeHtml(text.slice(cursor,start))+'<a href="'+escapeHtml(url.href)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(visible)+'</a>';
      cursor=start+visible.length;
    }catch{/* Keep malformed URLs as ordinary escaped text. */}
  }
  return html+escapeHtml(text.slice(cursor));
}

export function emailBody(template: string, recipient: Record<string, any>) {
  // Preserve existing HTML campaigns; text composed in the textarea needs explicit breaks.
  const isHtml = /<\/?(?:p|div|br|span|a|strong|b|em|i|ul|ol|li|table|h[1-6])\b[^>]*>/i.test(template);
  if(template.includes('[[image:')){
    if(template.replace(/\[\[image:([^\r\n]*?)\]\]/g,'').includes('[[image:'))throw Error('Inline image marker is incomplete. Use Insert image to add it again.');
    let body='',cursor=0;const text=(value:string)=>isHtml?mergeFields(value,recipient,true):linkedText(mergeFields(value,recipient)).replace(/\r\n?/g,'\n').replace(/\n/g,'<br>');
    for(const match of template.matchAll(/\[\[image:([^\r\n]*?)\]\]/g)){
      body+=text(template.slice(cursor,match.index));const raw=mergeFields(match[1].trim(),recipient);let url:URL;
      try{url=new URL(raw)}catch{throw Error('Inline image needs a direct HTTPS image URL.')}
      if(url.protocol!=='https:'||url.username||url.password)throw Error('Inline image needs a direct HTTPS image URL without login credentials.');
      body+='<img src="'+escapeHtml(url.href)+'" alt="Search results screenshot" width="600" style="display:block;width:100%;max-width:600px;height:auto;margin:16px 0;border:0">';cursor=match.index!+match[0].length;
    }
    body+=text(template.slice(cursor));return isHtml?body:'<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5">'+body+'</div>';
  }
  const merged = mergeFields(template, recipient, isHtml);
  return isHtml ? merged : '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">' + linkedText(merged).replace(/\r\n?/g, '\n').replace(/\n/g, '<br>') + '</div>';
}
