import { describe, it, expect } from 'vitest';
import { parseFollowups, nextFollowup, followupDueAt } from '../src/sequence';

describe('follow-up sequences', () => {
  it('accepts long sequences without a step-count limit', () => {
    const followups=Array.from({length:1000},(_,i)=>({body_html:`Message ${i+1}`,delay_days:2}));
    expect(parseFollowups({followups})).toHaveLength(1000);
  });
  it('resumes at the next unsent step, then finishes', () => {
    const campaign={followups_json:JSON.stringify([{body_html:'First',delay_days:1},{body_html:'Second',delay_days:2},{body_html:'Third',delay_days:3}])};
    expect(nextFollowup(campaign,{next_followup_index:1})?.body_html).toBe('Second');
    expect(followupDueAt(nextFollowup(campaign,{next_followup_index:2}),100)).toBe(259300);
    expect(followupDueAt(nextFollowup(campaign,{next_followup_index:3}),100)).toBeNull();
  });
  it('supports minute and hour delays measured from the previous send', () => {
    expect(followupDueAt({body_html:'minute',delay_days:1/1440},100)).toBe(160);
    expect(followupDueAt({body_html:'hour',delay_days:1/24},100)).toBe(3700);
  });
  it('rejects empty messages and invalid delays', () => {
    expect(()=>parseFollowups({followups:[{body_html:'',delay_days:1}]})).toThrow('Write a message');
    expect(()=>parseFollowups({followups:[{body_html:'Hello',delay_days:0}]})).toThrow('delay');
    expect(()=>parseFollowups({followups:[{body_html:'Hello',delay_days:Infinity}]})).toThrow('delay');
  });
  it('supports legacy campaign inputs and removal of all follow-ups', () => {
    expect(parseFollowups({followup_body_html:'Legacy',followup_delay_days:3})).toEqual([{body_html:'Legacy',delay_days:3}]);
    expect(parseFollowups({followups:[],followup_body_html:'Old content'})).toEqual([]);
  });
});
