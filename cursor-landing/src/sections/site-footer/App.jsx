import {useState} from 'react';
import zainoLogo from './zaino-logo.svg';
const base='https://zaino-ai.com';
const columns=[
['Product',[
['Overview',base+'/'],
['Pricing',base+'/pricing'],
['Models',base+'/models'],
['Playground',base+'/playground'],
['Docs',base+'/docs'],
['CLI & extension',base+'/download'],
['Desktop app','https://agent.zaino-ai.com'],
['Changelog',base+'/changelog'],
['FAQ',base+'/faq'],
['Open chat',base+'/chat']]],
['Resources',[
['Documentation',base+'/docs'],
['Connect your tool',base+'/connect'],
['Support','mailto:team@zaino-ai.com'],
['Status',base+'/status'],
['WhatsApp','https://wa.me/21656794578','whatsapp']]],
['Company',[
['About',base+'/about'],
['Contact',base+'/contact'],
['Call +216 56 794 578','tel:+21656794578'],
['Sign in',base+'/sign-in'],
['Sign up',base+'/sign-up']]],
['Legal',[
['Legal Notice',base+'/legal'],
['Privacy Policy',base+'/privacy'],
['Terms of Service',base+'/terms'],
['Refund & Cancellation',base+'/refund-policy']]]];
function WhatsAppIcon(){return <svg role="img" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" className="whatsapp-icon"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>}
function Newsletter(){
 const [email,setEmail]=useState(''),[status,setStatus]=useState('idle'),[message,setMessage]=useState('');
 function submit(e){e.preventDefault();const value=email.trim();if(!value){setStatus('error');setMessage('Enter an email address.');return}setStatus('joined');setMessage('You are on the list.');setEmail('')}
 return <form className="newsletter" onSubmit={submit} noValidate><label className="sr-only" htmlFor="footer-newsletter-email">Email address</label><div className="newsletter-row"><input id="footer-newsletter-email" type="email" name="email" autoComplete="email" inputMode="email" placeholder="you@company.com" value={email} onChange={e=>{setEmail(e.target.value);if(status!=='joined'){setStatus('idle');setMessage('')}}} aria-invalid={status==='error'} aria-describedby="footer-newsletter-status"/><button type="submit">Join</button></div><p id="footer-newsletter-status" role="status" aria-live="polite" className="newsletter-status">{status==='joined'||status==='error'?message:''}</p></form>
}
export default function App(){
 return <footer id="site-footer"><div className="container columns"><div className="brand"><a href={base} aria-label="Zaino AI homepage"><img src={zainoLogo} alt="Zaino AI"/></a><p className="tagline">One key, a monthly prompt allowance per plan, and a meter you can audit. Built for developers in Tunisia and the Maghreb, with paid plans arranged over WhatsApp.</p><Newsletter/></div><nav className="link-columns" aria-label="Footer">{columns.map(([title,links])=><div key={title}><h3>{title}</h3><ul>{links.map(([label,href,icon])=>{const external=href.startsWith('http')&&!href.startsWith(base);return <li key={label}><a className="footer-link" href={href} {...(external?{target:'_blank',rel:'noopener noreferrer'}:{})}>{icon==='whatsapp'&&<WhatsAppIcon/>}{label}{external&&<span className="external" aria-hidden="true">&nbsp;↗</span>}</a></li>})}</ul></div>)}</nav></div><div className="container bottom-bar"><span>© 2026 Zaino AI</span><span className="status"><span className="dot" aria-hidden="true"/>All systems normal</span><span>Tunis · Remote</span></div><div className="wordmark-wrap" aria-hidden="true"><p className="wordmark">Zaino AI</p></div></footer>
}
