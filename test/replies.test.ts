import { describe, expect, it } from 'vitest';
import { classifyReply } from '../src/replies';

const context={email:'reader@example.com',mailboxEmail:'owner@example.com',first_sent_at:100,gmail_rfc_message_id:'<root@example.test>'};
function message(headers:Record<string,string>={},extra:Record<string,unknown>={}){
  return {id:'incoming',internalDate:'200000',labelIds:['INBOX'],payload:{headers:Object.entries({From:'Alex <reader@example.com>',Subject:'Re: Original subject',...headers}).map(([name,value])=>({name,value}))},...extra};
}
describe('human and automatic reply classification',()=>{
  it('recognizes a normal human reply, including archived replies',()=>{
    expect(classifyReply(message(),context)?.kind).toBe('human');
    expect(classifyReply(message({}, {labelIds:[]}),context)?.kind).toBe('human');
  });
  it.each(['auto-replied','auto-generated','auto-replied; owner-email="reader@example.com"','AUTO-REPLIED'])('recognizes Auto-Submitted %s',value=>{
    expect(classifyReply(message({'auto-submitted':value}),context)?.kind).toBe('automatic');
  });
  it('does not mistake no or suppression requests for an automatic reply',()=>{
    expect(classifyReply(message({'Auto-Submitted':'no (manually sent)','X-Auto-Response-Suppress':'All'}),context)?.kind).toBe('human');
  });
  it.each(['X-Autoreply','X-Autorespond'])('recognizes explicit %s headers',name=>{
    expect(classifyReply(message({[name]:'yes'}),context)?.kind).toBe('automatic');
    expect(classifyReply(message({[name]:'no'}),context)?.kind).toBe('human');
  });
  it.each(['Out of office','Re: Automatic reply: Original subject','Auto-Reply: Away','Abwesenheitsnotiz'])('flags uncertain subject-only automation: %s',subject=>{
    expect(classifyReply(message({Subject:subject}),context)?.kind).toBe('uncertain');
  });
  it('holds unstructured delivery reports for review instead of declaring a permanent bounce',()=>{
    expect(classifyReply(message({'Content-Type':'multipart/report; report-type=delivery-status'}),context)?.kind).toBe('delivery_review');
  });
  it('ignores sent messages, drafts, own messages, old messages and unrelated senders',()=>{
    expect(classifyReply(message({}, {labelIds:['SENT','INBOX']}),context)).toBeNull();
    expect(classifyReply(message({}, {labelIds:['DRAFT']}),context)).toBeNull();
    expect(classifyReply(message({From:'owner@example.com'}),context)).toBeNull();
    expect(classifyReply(message({}, {internalDate:'1000'}),context)).toBeNull();
    expect(classifyReply(message({From:'other@example.com'}),context)).toBeNull();
  });
  it('accepts an alternate sender only when its reply references the original email',()=>{
    expect(classifyReply(message({From:'assistant@example.com','In-Reply-To':'<root@example.test>'}),context)?.kind).toBe('human');
  });
  it('flags mailing-list traffic instead of inflating human replies',()=>{
    expect(classifyReply(message({'List-Id':'example.list'}),context)?.kind).toBe('uncertain');
  });
  it('decodes encoded auto-response subjects before classification',()=>{
    expect(classifyReply(message({Subject:'=?UTF-8?B?T3V0IG9mIG9mZmljZQ==?='}),context)?.kind).toBe('uncertain');
    expect(classifyReply(message({Subject:'=?UTF-8?Q?Automatic_reply?='}),context)?.kind).toBe('uncertain');
  });
  it('does not count read receipts as human replies',()=>{
    expect(classifyReply(message({'Content-Type':'multipart/report; report-type=disposition-notification'}),context)?.kind).toBe('automatic');
  });
  it('distinguishes structured permanent failures from temporary delays',()=>{
    function report(action:string,status:string){return message({'Content-Type':'multipart/report; report-type=delivery-status'},{payload:{mimeType:'message/delivery-status',headers:[{name:'From',value:'mailer-daemon@example.com'}],body:{data:Buffer.from('Final-Recipient: rfc822; '+context.email+'\r\nAction: '+action+'\r\nStatus: '+status+'\r\n').toString('base64url')}}})}
    expect(classifyReply(report('failed','5.1.1'),context)?.kind).toBe('bounce');
    expect(classifyReply(report('delayed','4.2.0'),context)?.kind).toBe('delivery_delay');
  });
});
