import {deliveryFindings,isDeliveryReport} from './delivery';
export type ReplyKind = 'human' | 'automatic' | 'uncertain' | 'bounce' | 'delivery_delay' | 'delivery_review';
export type ReplyContext = { email: string; first_sent_at: number; gmail_rfc_message_id?: string; mailboxEmail: string };
export type ClassifiedReply = { id: string; kind: ReplyKind; reason: string; sender: string; subject: string; receivedAt: number };

function header(message: any, name: string): string {
  return (message.payload?.headers || []).filter((h: any) => h.name.toLowerCase() === name.toLowerCase()).map((h: any) => h.value).join(' ').trim();
}
function address(value: string) { return (value.match(/<([^>]+)>/)?.[1] || value).trim().toLowerCase(); }
function decodeSubject(value: string) {
  return value.replace(/(\?=)\s+(?==\?)/g,'$1').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi,(encoded,charset,encoding,text) => {
    try {
      const raw: string=encoding.toLowerCase()==='b'?atob(text):text.replaceAll('_',' ').replace(/=([0-9a-f]{2})/gi,(_:string,hex:string)=>String.fromCharCode(parseInt(hex,16)));
      return new TextDecoder(charset).decode(Uint8Array.from(raw,character=>character.charCodeAt(0)));
    } catch { return encoded; }
  });
}

export function classifyReply(message: any, context: ReplyContext): ClassifiedReply | null {
  if (!message.id || message.labelIds?.some((label: string) => ['SENT','DRAFT'].includes(label))) return null;
  const sender = address(header(message, 'From'));
  if (!sender || sender === context.mailboxEmail.toLowerCase()) return null;
  const internalDate=Number(message.internalDate), headerDate=Date.parse(header(message,'Date'));
  const receivedAt = Math.floor((Number.isFinite(internalDate)&&internalDate>0?internalDate:Number.isFinite(headerDate)?headerDate:Date.now()) / 1000);
  if (receivedAt < context.first_sent_at) return null;
  const references: string[] = (header(message,'References')+' '+header(message,'In-Reply-To')).match(/<[^>]+>/g) || [];
  const linked = Boolean(context.gmail_rfc_message_id && references.includes(context.gmail_rfc_message_id));
  const delivery=deliveryFindings(message).find(f=>f.email===context.email.toLowerCase());
  if (sender !== context.email.toLowerCase() && !linked && !delivery) return null;
  const subject = decodeSubject(header(message,'Subject'));
  const result = (kind: ReplyKind, reason: string): ClassifiedReply => ({id:message.id,kind,reason,sender,subject,receivedAt});
  if (isDeliveryReport(message)) {
    if(delivery?.action==='failed'&&/^5\.\d+\.\d+$/.test(delivery.status))return result('bounce','Permanent delivery failure '+delivery.status+(delivery.diagnostic?': '+delivery.diagnostic:''));
    if(delivery?.action==='delayed'&&/^4\./.test(delivery.status))return result('delivery_delay','Delivery delayed '+delivery.status+'; not a permanent bounce');
    if(delivery&&['delivered','relayed','expanded'].includes(delivery.action))return result('automatic','Delivery status: '+delivery.action);
    return result('delivery_review','Delivery report without confirmed permanent failure; sending held for review');
  }
  if (/multipart\/report\b.*report-type\s*=\s*"?disposition-notification|message\/disposition-notification/i.test(header(message,'Content-Type')))
    return result('automatic','Automatic read receipt, not a human reply');
  const auto = header(message,'Auto-Submitted').match(/^\s*([a-z][a-z0-9-]*)/i)?.[1].toLowerCase();
  if (auto && auto !== 'no') return result('automatic','The sender explicitly marked this message as automatically generated');
  for (const name of ['X-Autoreply','X-Autorespond']) {
    const value = header(message,name);
    if (value && !/^(no|false|0)$/i.test(value)) return result('automatic','An automatic-response header was provided by the sender');
  }
  // X-Auto-Response-Suppress asks recipients not to auto-reply; it does not mark this message as automated.
  if (/^(?:(?:re|fw|fwd):\s*)*(?:auto(?:matic)?[- ]?(?:reply|response)|out of (?:the )?office|vacation (?:reply|response)|abwesenheitsnotiz|réponse automatique|respuesta automática|risposta automatica)\b/i.test(subject))
    return result('uncertain','Subject suggests an automatic response, but no confirming header was provided');
  if (header(message,'List-Id') || /^(bulk|list|junk)$/i.test(header(message,'Precedence')))
    return result('uncertain','Mailing-list or bulk message; review before counting as a human reply');
  return result('human',linked?'Incoming reply references the original message':'Incoming message from the recipient in the original Gmail thread');
}

