import { describe, it, expect } from 'vitest';
import { emailBody, mergeFields } from '../src/email';

describe('email composition', () => {
  it('renders named links while preserving paragraphs and pasted URLs',()=>{
    const html=emailBody('Hello,\n\nFind me on [LinkedIn](https://www.linkedin.com/in/example/).\nhttps://example.com',{});
    expect(html).toContain('Hello,<br><br>Find me on <a href="https://www.linkedin.com/in/example/"');
    expect(html).toContain('>LinkedIn</a>.');expect(html).toContain('>https://example.com</a>');
    expect(html).not.toContain('[LinkedIn]');
  });
  it('escapes named link labels and destinations and supports encoded URL parentheses',()=>{
    const html=emailBody('[A & B](https://example.com/a%28b%29?one=1&two=2)',{});
    expect(html).toContain('>A &amp; B</a>');expect(html).toContain('a%28b%29?one=1&amp;two=2');
    expect(emailBody('[Test](https://user:secret@example.com)',{})).not.toContain('<a ');
    expect(emailBody('[Test](javascript:alert)',{})).not.toContain('<a ');
  });
  it('merges variables in named links and leaves existing HTML emails unchanged',()=>{
    expect(emailBody('[{{Name}}]({{URL}})',{custom_json:JSON.stringify({Name:'My profile',URL:'https://example.com'})})).toContain('>My profile</a>');
    const html='<p><a href="https://example.com">Profile</a></p>';expect(emailBody(html,{})).toBe(html);
  });
  it('preserves repeated spaces and indentation in the HTML sent to Gmail',()=>{
    const html=emailBody('Hello,\r\n\r\n  Indented    text',{});
    expect(html).toContain('white-space:pre-wrap');
    expect(html).toContain('Hello,<br><br>  Indented    text');
  });
  const recipient = { email: 'test@example.com', custom_json: JSON.stringify({'Agency Name':'Example & Co'}) };
  it('preserves paragraph and signature line breaks', () => {
    expect(emailBody('Hello,\n\nA message.\n\nRegards,\nMaga', recipient)).toContain('Hello,<br><br>A message.<br><br>Regards,<br>Maga');
  });
  it('merges spreadsheet column names containing spaces in subjects and bodies', () => {
    expect(mergeFields('SEO for {{ Agency Name }}', recipient)).toBe('SEO for Example & Co');
    expect(emailBody('Hello {{agency_name}}', recipient)).toContain('Hello Example &amp; Co');
  });
  it('retains rich HTML and escapes spreadsheet data', () => {
    expect(emailBody('<p><b>{{Agency Name}}</b></p>', recipient)).toBe('<p><b>Example &amp; Co</b></p>');
  });
  it('blocks missing personalization instead of sending broken templates', () => {
    expect(() => emailBody('Hi {{first_name}}', recipient)).toThrow('Missing recipient value');
  });
  it('automatically links a pasted signature URL without changing paragraph spacing',()=>{
    const html=emailBody('Hey,\n\nA message.\n\nRegards,\nExample Sender\nhttps://example.org',recipient);
    expect(html).toContain('Hey,<br><br>A message.<br><br>Regards,<br>Example Sender<br><a href="https://example.org/"');
    expect(html).toContain('>https://example.org</a>');
  });
  it('links http and www addresses and keeps nearby punctuation outside links',()=>{
    const html=emailBody('Visit https://example.com. Or (http://example.org/path). Also www.example.net!',recipient);
    expect(html).toContain('>https://example.com</a>.');expect(html).toContain('>http://example.org/path</a>).');expect(html).toContain('href="https://www.example.net/"');expect(html).toContain('>www.example.net</a>!');
  });
  it('retains balanced URL parentheses and safely escapes query parameters',()=>{
    const html=emailBody('https://example.com/a(b)?one=1&two=2',recipient);expect(html).toContain('href="https://example.com/a(b)?one=1&amp;two=2"');expect(html).toContain('>https://example.com/a(b)?one=1&amp;two=2</a>');
  });
  it('links web URLs supplied through personalisation variables',()=>expect(emailBody('Website: {{Website}}',{custom_json:JSON.stringify({Website:'https://example.com/about'})})).toContain('href="https://example.com/about"'));
  it('preserves existing HTML links without nesting or rewriting them',()=>{
    const html='<p>Regards,<br><a href="https://example.com">Our website</a></p>';expect(emailBody(html,recipient)).toBe(html);
  });
  it('does not link dangerous protocols, credentials or addresses embedded in email usernames',()=>{
    const html=emailBody('javascript:alert(1) data:text/plain,test https://name:password@example.com person@www.example.com',recipient);expect(html).not.toContain('<a ');
  });
  it('escapes injected markup rather than turning it into HTML',()=>{
    const html=emailBody('https://example.com/" onclick="alert(1) <script>alert(1)</script>',recipient);expect(html).not.toContain('<script>');expect(html).not.toContain('href="https://example.com/" onclick=');expect(html).toContain('&lt;script&gt;');
  });
});
