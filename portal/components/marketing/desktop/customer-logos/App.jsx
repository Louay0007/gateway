import { useEffect, useState } from 'react';

// Assets are explicit paths so the standalone section can also run from a CDN.
const logos = [
 {id:'wisprflow',src:'/images/desktop/843354c9/wisprflow.svg'},
 {id:'superhuman',src:'/images/desktop/843354c9/superhuman.svg'},
 {id:'framer',src:'/images/desktop/843354c9/framer.svg'},
 {id:'clay',src:'/images/desktop/843354c9/clay.svg'},
 {id:'polymarket',src:'/images/desktop/843354c9/polymarket.svg'},
 {id:'perplexity',src:'/images/desktop/843354c9/perplexity.svg'},
 {id:'viktor',src:'/images/desktop/843354c9/viktor.svg'},
 {id:'buffer',src:'/images/desktop/843354c9/buffer.svg'},
 {id:'beehiiv',src:'/images/desktop/843354c9/beehiiv.svg'},
 {id:'superpower',src:'/images/desktop/843354c9/superpower.svg'},
 {id:'chatbase',src:'/images/desktop/843354c9/chatbase.svg'},
 {id:'coderabbit',src:'/images/desktop/843354c9/coderabbit.svg'},
 {id:'tella',src:'/images/desktop/843354c9/tella.svg'},
 {id:'vercel',src:'/images/desktop/843354c9/vercel.svg'},
 {id:'granola',src:'/images/desktop/843354c9/granola.svg'},
 {id:'lindy',src:'/images/desktop/843354c9/lindy.svg'},
];
export default function App(){
 const [columns,setColumns]=useState(()=>innerWidth<768?2:4),[cycle,setCycle]=useState(0),[paused,setPaused]=useState(false);
 useEffect(()=>{const resize=()=>setColumns(innerWidth<768?2:4); window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize)},[]);
 useEffect(()=>{if(paused)return;let timer=setInterval(()=>setCycle(c=>c+1),3500);return()=>clearInterval(timer)},[paused]);
 const count=columns*2, batches=16/count;
 return <main><section className="customer-section" aria-label="Customers"><div className="section-frame"><div className="logo-grid" onPointerEnter={()=>setPaused(true)} onPointerLeave={()=>setPaused(false)}>
 {Array.from({length:count},(_,slot)=><div className="logo-tile" key={slot}>{Array.from({length:batches},(_,batch)=>{let logo=logos[slot+batch*count],active=cycle%batches===batch,previous=cycle>0&&(cycle-1)%batches===batch&&!active;return <div key={logo.id} aria-hidden={!active} className={`logo-link ${active?'active':''} ${previous?'previous':''}`}>
 <div className="logo-box"><div key={`${cycle}-${active}`} className={`logo-motion ${active?'enter':previous?'exit':'hidden'}`} style={active?{animationDelay:`${200+75*slot}ms`}:undefined}><img src={logo.src} alt={logo.id} draggable="false"/></div></div>
 </div>})}</div>)}
 </div></div></section></main>
}
