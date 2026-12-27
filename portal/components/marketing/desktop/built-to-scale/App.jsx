import React, {useEffect, useRef, useState} from 'react';
import createGlobe from 'cobe';
import {motion, AnimatePresence} from 'motion/react';
import events from './events.json';

// Example places, not live traffic: nothing here may read as usage data.
const countryNames = new Intl.DisplayNames(['en'], {type:'region'});
const initialEvents = events.slice(-5).map((e,i)=>({...e,id:'initial-'+i}));

function ResumeIcon() {
  return <svg width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 3v4h4M15.5 15v-4h-4M3 7a6 6 0 0 1 11-3M15 11A6 6 0 0 1 4 14"/></svg>;
}

const flag = country => String.fromCodePoint(...[...country].map(letter => 127397 + letter.charCodeAt(0)));

function GlobeFeed() {
  const canvas=useRef(null), state=useRef({phi:-.5,theta:.21,offset:0,targetOffset:0,velocity:0,dragStart:null,selected:null,events:initialEvents});
  const [feed,setFeed]=useState(initialEvents), [selected,setSelected]=useState(null);
  useEffect(()=>{state.current.events=feed},[feed]);
  useEffect(()=>{state.current.selected=selected},[selected]);
  useEffect(()=>{
    if(selected) return;
    let timer, alive=true;
    const next=()=>{timer=setTimeout(()=>{if(!alive)return;setFeed(old=>{const choices=events.filter(e=>!old.some(o=>o.city===e.city));const e=choices[Math.floor(Math.random()*choices.length)];return [{...e,id:Math.random()},...old.slice(0,4)]});next()},1000+Math.random()*4000)};
    next();return ()=>{alive=false;clearTimeout(timer)};
  },[selected]);
  useEffect(()=>{
    let globe,frame,last=0,width=0; const markers=new Map();let disposed=false;
    width=canvas.current.clientWidth;
    globe=createGlobe(canvas.current,{devicePixelRatio:1,width,height:width,phi:-.5,theta:.21,dark:0,diffuse:1.35,scale:1,mapSamples:16000,mapBrightness:5,baseColor:[1,1,1],markerColor:[238/255,88/255,12/255],markerElevation:.01,glowColor:[252/255,242/255,227/255],opacity:.9,markers:[]});
    const draw=t=>{
      if(disposed)return;const dt=last?Math.min((t-last)/(1000/60),4):1;last=t;const ease=a=>1-Math.pow(1-a,dt);const s=state.current;
      if(s.selected){const targetPhi=1.5*Math.PI-s.selected.longitude*Math.PI/180;const difference=Math.atan2(Math.sin(targetPhi-s.phi),Math.cos(targetPhi-s.phi));s.phi+=difference*ease(.08);s.theta+=(s.selected.latitude*Math.PI/180-s.theta)*ease(.08);s.offset=s.targetOffset=0;s.velocity=0;}
      else {s.phi+=.002*dt;s.theta+=(.21-s.theta)*ease(.08);
        const seconds=Math.min(dt/60,.05), steps=4;for(let j=0;j<steps;j++){const d=seconds/steps;s.velocity+=(280*(s.targetOffset-s.offset)-60*s.velocity)*d;s.offset+=s.velocity*d;}}
      const wanted=new Set(s.events.map(e=>e.latitude+','+e.longitude));for(const e of s.events){const k=e.latitude+','+e.longitude;if(!markers.has(k))markers.set(k,{location:[e.latitude,e.longitude],size:0});}for(const [k,m]of markers){const size=wanted.has(k)?.03:0;m.size+=(size-m.size)*ease(.1);if(!size&&m.size<.002)markers.delete(k);}
      const newWidth=canvas.current.clientWidth;globe.update({phi:s.phi+s.offset,theta:s.theta,markers:[...markers.values()],...(newWidth!==width?{width:newWidth,height:newWidth}:{})});width=newWidth;frame=requestAnimationFrame(draw);
    };frame=requestAnimationFrame(draw);
    return()=>{disposed=true;cancelAnimationFrame(frame);globe?.destroy()};
  },[]);
  const select=e=>{
    if(selected?.id!==e.id){const s=state.current;s.phi+=s.offset;s.offset=s.targetOffset=0;s.velocity=0;}
    setSelected(old=>old?.id===e.id?null:e);
  };
  const end=()=>{state.current.dragStart=null;if(canvas.current)canvas.current.style.cursor='grab'};
  return <div className="visual"><div className="globe-scene"><div className="globe-square"><canvas ref={canvas} aria-label="Interactive rotating globe. Drag horizontally to rotate."
    onPointerDown={e=>{const s=state.current;s.dragStart=e.clientX-s.targetOffset*200;e.currentTarget.style.cursor='grabbing'}}
    onPointerMove={e=>{const s=state.current;if(s.dragStart!==null)s.targetOffset=(e.clientX-s.dragStart)/(e.pointerType==='touch'?100:200)}}
    onPointerUp={end} onPointerLeave={end}/></div>
    <div className="feed"><AnimatePresence>{selected&&<motion.button key="resume" className="resume" initial={{scale:.8,opacity:0}} animate={{scale:1,opacity:1}} exit={{scale:.8,opacity:0}} onClick={()=>setSelected(null)}><ResumeIcon/>Resume auto-rotation</motion.button>}</AnimatePresence>
      <AnimatePresence mode="popLayout">{feed.map((e,i)=><motion.div key={e.id} layout className="card-position" style={{zIndex:feed.length-i}} initial={{opacity:i===0?.5:1,scale:i===0?.5:1,y:-40}} animate={{opacity:1,scale:1,y:0}} transition={{layout:{type:'spring',bounce:0,duration:.3},scale:{duration:.2}}} exit={{opacity:0,transition:{duration:.2}}}>
        <motion.button layout className={'event-card'+(selected?.id===e.id?' selected':'')} aria-pressed={selected?.id===e.id} onClick={()=>select(e)}><div className="card-title"><span aria-hidden="true">{flag(e.country)}</span><span>{countryNames.of(e.country)}</span></div><div className="detail">{e.city}</div></motion.button>
      </motion.div>)}</AnimatePresence>
    </div>
  </div></div>;
}

function Counter({value}){
  const [amount,setAmount]=useState(0); const ref=useRef(null);
  useEffect(()=>{let timer;const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)return;observer.disconnect();let n=0;const step=Math.floor(value/80)||1;timer=setInterval(()=>{n=Math.min(n+step,value);setAmount(n);if(n===value)clearInterval(timer)},10)});observer.observe(ref.current);return()=>{observer.disconnect();clearInterval(timer)}},[value]);
  return <p className="number" ref={ref}>{amount}</p>;
}

export default function App(){
  return <main><section className="scale-section" aria-labelledby="scale-title"><div className="section-grid"><div className="section-content"><div className="copy"><div><h2 id="scale-title">Use it from anywhere</h2><p className="description">Built in Tunisia, open to the world. Zaino AI runs over the internet, so your key and base URL work from your desk at home or on the other side of the planet.</p></div><div className="stats"><div><span>Tools with a setup guide</span><Counter value={14}/></div><div><span>API key for all of them</span><Counter value={1}/></div><div><span>Free chat messages a day</span><Counter value={30}/></div></div></div><GlobeFeed/></div></div></section></main>;
}
