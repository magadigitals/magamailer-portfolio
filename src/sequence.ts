export type Followup = { body_html: string; delay_days: number };

export function parseFollowups(input: any): Followup[] {
  const steps = input.followups ?? (input.followup_body_html ? [{body_html: input.followup_body_html, delay_days: input.followup_delay_days ?? 3}] : []);
  if (!Array.isArray(steps)) throw new Error('Follow-ups must be a sequence of messages.');
  return steps.map((step, index) => {
    const delay = Number(step?.delay_days);
    if (typeof step?.body_html !== 'string' || !step.body_html.trim()) throw new Error(`Write a message for follow-up ${index + 1}, or remove it.`);
    if (!Number.isFinite(delay) || delay <= 0 || delay > 3650) throw new Error(`Choose a delay greater than zero and no more than 3650 days for follow-up ${index + 1}.`);
    return {body_html: step.body_html, delay_days: delay};
  });
}

export function nextFollowup(campaign: any, recipient: any) {
  const sequence: Followup[] = JSON.parse(campaign.followups_json || '[]');
  return sequence[Number(recipient.next_followup_index || 0)];
}

export function followupDueAt(step: Followup | undefined, sentAt: number): number | null {
  return step ? sentAt + Math.round(step.delay_days * 86400) : null;
}
