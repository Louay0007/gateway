import React, {useState,useRef,useEffect} from 'react';
const questions=[['How should Mission Control be triggered?',['Gesture (swipe up with 3 fingers)','Keyboard shortcut (e.g., F3 or Cmd+F3)','Both keyboard and button']],['How should windows be arranged?',['Even grid layout','Cascading tiles','Smart layout based on window size']],['Animation style preference?',['Smooth spring animations','Snappy, instant transitions','Respect reduced motion settings']]];
const tasks=['Add multiplayer mode to useAppStore.ts','Create a new MissionControlView.tsx component','Update AppManager.tsx to apply expose modes.'];
const code=`import { WebSocketClient } from '../websocket';

export interface UserPresence {
  userId: string;
  userName: string;
  avatarUrl: string;
  status: 'online' | 'away' | 'busy';
  lastSeen: Date;
  currentFile?: string;
  cursorPosition?: { line: number; column: number };
}

export class PresenceManager {
  private ws: WebSocketClient;
  private presence: Map<string, UserPresence> = new Map();
  private listeners: Set<(users: UserPresence[]) => void> = new Set();

  constructor(ws: WebSocketClient) {
    this.ws = ws;
    this.setupListeners();
  }

  private setupListeners() {
    this.ws.on('presence:join', (data) => {
      this.presence.set(data.userId, data);
      this.notifyListeners();
    });
    this.ws.on('presence:leave', (data) => {
      this.presence.delete(data.userId);
      this.notifyListeners();
    });
  }
}`;
export default function App(){
 const [q,setQ]=useState(0),[answers,setAnswers]=useState({}),[stage,setStage]=useState(0),[message,setMessage]=useState(''),[sent,setSent]=useState(''),[mode,setMode]=useState('Plan'),[model,setModel]=useState('Smart'),[menu,setMenu]=useState(null),[tab,setTab]=useState('feature-prd.md'),[tabs,setTabs]=useState(['feature-prd.md','presence.ts']),[checked,setChecked]=useState({}),[box,setBox]=useState({x:32,y:40,w:920,h:600});
 const surface=useRef(null),drag=useRef(null),timer=useRef([]);
 useEffect(()=>{const close=e=>{if(!e.target.closest('.dropdown-wrap'))setMenu(null)};document.addEventListener('pointerdown',close);return()=>{document.removeEventListener('pointerdown',close);timer.current.forEach(clearTimeout)}},[]);
 function finish(){setQ(3);setStage(1);timer.current.push(setTimeout(()=>setStage(2),700),setTimeout(()=>setStage(3),2100),setTimeout(()=>setStage(4),3400));}
 function advance(){q<2?setQ(q+1):finish()}
 function pointerStart(e,kind){if(e.button!==0||e.target.closest('button'))return;e.preventDefault();drag.current={kind,x:e.clientX,y:e.clientY,box:{...box}};e.currentTarget.setPointerCapture(e.pointerId)}
 function pointerMove(e){if(!drag.current)return;const d=drag.current,dx=e.clientX-d.x,dy=e.clientY-d.y;const max=surface.current.clientWidth;if(d.kind==='move')setBox({...d.box,x:Math.max(32,Math.min(Math.max(32,max-d.box.w-32),d.box.x+dx)),y:Math.max(32,Math.min(680-d.box.h-32,d.box.y+dy))});else{const left=d.kind.includes('w'),top=d.kind.includes('n');const w=Math.max(420,Math.min(1250,d.box.w+(left?-dx:dx)*1.2)),h=Math.max(260,Math.min(616,d.box.h+(top?-dy:dy)*1.2));setBox({x:Math.max(32,Math.min(Math.max(32,max-w-32),left?d.box.x+d.box.w-w:d.box.x)),y:Math.max(32,Math.min(680-h-32,top?d.box.y+d.box.h-h:d.box.y)),w,h})}}
 const stop=()=>{drag.current=null};
 function dropdown(type,value,items,onSelect){return <div className="dropdown-wrap"><button className={type==='mode'?'mode-button':'model-button'} onClick={()=>setMenu(menu===type?null:type)}>{type==='mode'&&'☷ '}{value} <span className="chevron">⌄</span></button>{menu===type&&<div className={'dropdown '+(type==='model'?'models':'')}>{type==='model'&&<><button onClick={()=>{onSelect('Auto');setMenu(null)}}>Auto</button><small>Suggested</small></>}{items.map(item=><button key={item} onClick={()=>{onSelect(item);setMenu(null)}}>{item}<span>{item===value?'✓':''}</span></button>)}</div>}</div>}
 return <main><section className="agent-section"><a className="copy" href="https://zaino-ai.com/pricing"><div><h3>Agents turn ideas into code</h3><p>Accelerate development by handing off tasks to Zaino AI, while you focus on making decisions.</p><span className="learn">Learn about agentic development →</span></div></a><div className="demo-surface" ref={surface}>
 <div className="ide-window" style={{left:box.x,top:box.y,width:box.w,height:box.h}}>
 <div className="titlebar" onPointerDown={e=>pointerStart(e,'move')} onPointerMove={pointerMove} onPointerUp={stop} onDoubleClick={()=>setBox({x:32,y:40,w:920,h:600})}><div className="dots"><i/><i/><i/></div><span>Zaino AI</span><a href="https://zaino-ai.com/download" className="get-cursor">Get Zaino AI</a></div>
 <div className="workspace"><aside className="chat"><div className="chat-title">Plan Mission Control</div><div className="conversation"><div className="prompt">let's build a mission control interface, similar to the expose-style window manager on macOS</div><div className="activity"><div>Thought <span>4s</span></div><div>Read <span>AppManager.tsx</span></div><div>Searched <span>expose patterns</span></div></div><button className="file-card" onClick={()=>{setTab('feature-prd.md');if(!tabs.includes('feature-prd.md'))setTabs([...tabs,'feature-prd.md'])}}><svg width="13" height="14" viewBox="0 0 14 14" fill="none"><path d="M4 1.5H7L11 5.5V11.5Q11 12.5 10 12.5H4Q3 12.5 3 11.5V2.5Q3 1.5 4 1.5ZM7 1.5V5.5H11" stroke="currentColor" strokeWidth=".8"/></svg> <b>feature-prd.md</b><em>+68</em></button><p className="drafted">Drafted implementation steps in <code>feature-prd.md</code>. A few quick questions before I start building:</p>
 {stage>0&&<div className="result"><div className="activity"><div>Thought <span>4s</span></div>{stage>=2&&<div>Planning <span>next moves based on your preferences</span></div>}{stage>=3&&<div>Read <span>feature-prd.md</span></div>}</div>{stage>=4?<><button className="file-card" onClick={()=>setTab('feature-prd.md')}><svg width="13" height="14" viewBox="0 0 14 14" fill="none"><path d="M4 1.5H7L11 5.5V11.5Q11 12.5 10 12.5H4Q3 12.5 3 11.5V2.5Q3 1.5 4 1.5ZM7 1.5V5.5H11" stroke="currentColor" strokeWidth=".8"/></svg> <b>feature-prd.md</b><em>+21<span className="red">-8</span></em></button><p>Plan updated. Ready to build!</p></>:<div className="working">{stage===1?'Planning next moves...':'Reading feature-prd.md'}</div>}</div>}{sent&&<><div className="prompt follow">{sent}</div><p>To try Zaino AI Agent, <a href="https://zaino-ai.com/download" style={{textDecoration:"underline"}}>download Zaino AI</a>.</p></>}
 </div>
 {q<3&&<div className="questions"><div className="question-header"><span>Questions</span><div><button aria-label="Previous question" disabled={q===0} onClick={()=>setQ(q-1)}>‹</button><button aria-label="Next question" onClick={advance}>›</button></div></div><div className="question-title">{questions[q][0]}</div><div className="choices">{questions[q][1].map((a,i)=><button key={a} className={answers[q]===i?'chosen':''} onClick={()=>setAnswers({...answers,[q]:i})}><span>{i+1}</span>{a}</button>)}</div><div className="question-actions"><button onClick={advance}>Skip</button><button className="primary" onClick={advance}>{q===2?'Build':'Continue'}</button></div></div>}
 <form className="composer" onSubmit={e=>{e.preventDefault();if(message.trim()){setSent(message);setMessage('')}}}><textarea aria-label="Add follow-up" placeholder={q<3?'Add follow-up...':'Plan, search, build anything...'} value={message} onChange={e=>setMessage(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.currentTarget.form.requestSubmit()}if(e.key==='Escape')setMenu(null)}} rows="1"/><div className="composer-controls"><div>{dropdown('mode',mode,['Agent','Plan','Debug','Ask'],setMode)}{dropdown('model',model,['Fast','Smart','Frontier','Fable'],setModel)}</div><button type="submit" aria-label="Send message" className={'send '+(message.trim()?'enabled':'')} disabled={!message.trim()}>↑</button></div></form>
 </aside><div className="editor"><div className="tabs">{tabs.map(t=><div key={t} className={'tab '+(tab===t?'active':'')}><button onClick={()=>setTab(t)}>{t}</button><button aria-label={'Close '+t} className="close-tab" onClick={()=>{setTabs(tabs.filter(x=>x!==t));if(tab===t)setTab(tabs.find(x=>x!==t)||'')}}>×</button></div>)}</div>{tab==='feature-prd.md'?<><div className="breadcrumbs"><span>Plans › <b>feature-prd.md</b></span><div>{dropdown('editor-model',model,['Fast','Smart','Frontier','Fable'],setModel)}<button className="primary">Build</button></div></div><article className="document"><h2>Mission Control Interface</h2><p>A grid view of all open windows as scaled previews, allowing quick selection to bring any window to front.</p><h4>Trigger</h4><p>Menu item in MenuBar.tsx (View &gt; Mission Control), hotkey F3, or double-tap desktop.</p><h4>View Behavior</h4><p>Overlay existing windows into a grid of live previews with spring-based layout animations and shared element transitions.</p><div className="tasks-title">3 Tasks</div><div className="tasks">{tasks.map((t,i)=><button key={t} onClick={()=>setChecked({...checked,[i]:!checked[i]})}><i className={checked[i]?'checked':''}>{checked[i]?'✓':''}</i>{t}</button>)}<button className="new-task" onClick={()=>{}}><i/>Add a task, ⌘K to generate...</button></div></article></>:tab==='presence.ts'?<pre className="code-view">{code.split('\n').map((l,i)=><div key={i}><span>{i+1}</span><code>{l}</code></div>)}</pre>:<div className="empty-editor"/>}</div></div>
 {['n','s','e','w','nw','ne','sw','se'].map(d=><div key={d} className={'resize '+d} onPointerDown={e=>pointerStart(e,d)} onPointerMove={pointerMove} onPointerUp={stop}/>)}
 </div></div></section></main>
}
