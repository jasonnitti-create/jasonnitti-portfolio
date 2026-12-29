'use strict';
const $ = s => document.querySelector(s);
const all = s => Array.from(document.querySelectorAll(s));
const mast = $('.mast'), hero = $('.cover video'), modal = $('dialog'), viewer = $('dialog video');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const sections = all('main > section:not(.film)');
const frames = all('.frame');
function mark(){
  mast.classList.toggle('compact',scrollY>48);
  const active = sections.filter(s=>s.getBoundingClientRect().top<=innerHeight*.45).pop();
  let id=active?.id;
  if(innerHeight+scrollY>=document.documentElement.scrollHeight-8) id='brief';
  if(['judgment','how','limits','production','estimate'].includes(id)) id='how';
  for(const link of all('.mast nav a')){
    if(link.hash==='#'+id) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
addEventListener('scroll',mark,{passive:true});
addEventListener('resize',mark);mark();
const arrival=new IntersectionObserver(entries=>{
 for(const e of entries) if(e.isIntersecting){e.target.classList.add('reveal');arrival.unobserve(e.target)}
});
frames.forEach(f=>arrival.observe(f));
const clips=all('.plate video');
const state=new Map();
function control(v){
 const b=v.closest('section').querySelector('[data-pause]');
 const paused=v.paused;
 b.classList.toggle('paused',paused);
 const action=paused?'Play':'Pause';
 b.setAttribute('aria-label',action+' '+(v===hero?'reel':v.closest('section').dataset.title+' preview'));
 if(v!==hero)b.textContent=action+' loop';
}
function sync(){
 for(const v of clips){
   const s=state.get(v);
   if(s.inView && !v.closest('section').hidden && !s.stopped && !modal.open && !document.hidden){
     v.muted=true;
     if(v.paused) v.play().catch(()=>control(v));
   }else if(!v.paused)v.pause();
 }
}
const observer=new IntersectionObserver(entries=>{
 for(const entry of entries)state.get(entry.target).inView=entry.intersectionRatio>=.32;
 sync();
},{threshold:[0,.32]});
for(const v of clips){
 const b=v.closest('section').querySelector('[data-pause]');
 const s={inView:false,stopped:motion.matches};state.set(v,s);
 b.onclick=()=>{s.stopped=!v.paused;if(s.stopped)v.pause();else v.play().catch(()=>control(v))};
 for(const event of ['play','pause','error'])v.addEventListener(event,()=>control(v));
 control(v);observer.observe(v);
}
document.addEventListener('visibilitychange',sync);
motion.addEventListener('change',()=>{for(const s of state.values())s.stopped=motion.matches;sync()});
hero.addEventListener('timeupdate',()=>$('.meter').style.transform='scaleX('+(hero.currentTime/hero.duration||0)+')');
// Enhance the linked film index in place. The same sections are used for print.
const work = $('#work');
const catalog = work.querySelector('.catalog');
const preview = catalog.querySelector('.preview');
const list = catalog.querySelector('.project-list');
const projects = new Map();
let activeProject = null;
let highlighted = null;

function highlight(project){
 if(highlighted === project) return;
 highlighted?.button.classList.remove('chosen');
 highlighted = project;
 const {button, panel, id} = project;
 button.classList.add('chosen');
 preview.href = '#' + id;
 preview.setAttribute('aria-label','Expand ' + panel.dataset.title);
 preview.querySelector('img').src = button.querySelector('img').src;
}

function expand(project){
 if(project === activeProject) return;
 if(activeProject){
   const {button,panel} = activeProject;
   button.setAttribute('aria-expanded','false');
   panel.hidden = true;
   panel.querySelector('details').open = false;
   const video = panel.querySelector('video');
   state.get(video).inView = false;
   video.pause();
 }
 activeProject = project;
 catalog.classList.toggle('expanded',!!project);
 if(project){
   highlight(project);
   project.button.setAttribute('aria-expanded','true');
   project.panel.querySelector('details').open = true;
   project.panel.hidden = false;
 }
 mark();
}

function toggle(project){
 const button = project.button;
 const before = button.getBoundingClientRect().top;
 const next = activeProject === project ? null : project;
 expand(next);
 // Keep the chosen row under the pointer when a panel above it closes.
 const after = button.getBoundingClientRect().top;
 if(Math.abs(after-before)>1) window.scrollBy({top:after-before,behavior:'instant'});
 const hash = '#' + (next ? next.id : 'work');
 if(location.hash !== hash) history.pushState(null,'',hash);
 if(next){
   const row = button.getBoundingClientRect();
   const room = innerHeight - row.bottom;
   const needed = Math.min(310,innerHeight*.42);
   // Only move enough to reveal the preview when opening a low row.
   const dy = Math.min(row.top - mast.offsetHeight - 12, Math.max(0, needed - room));
   if(Math.abs(dy)>1) window.scrollBy({top:dy,behavior:motion.matches?'instant':'smooth'});
 }
}

for(const link of list.querySelectorAll('[data-slug]')){
 const id = link.hash.slice(1);
 const panel = document.getElementById(id);
 const button = document.createElement('button');
 button.type = 'button';
 button.className = 'project-toggle';
 button.id = id;
 button.setAttribute('aria-expanded','false');
 button.setAttribute('aria-controls','panel-'+id);
 button.append(...link.childNodes);
 link.replaceWith(button);
 panel.id = 'panel-'+id;
 panel.setAttribute('aria-labelledby',id);
 panel.hidden = true;
 const rail = document.createElement('div');
 rail.className = 'media-rail';
 const media = panel.querySelector('.media');
 media.before(rail);
 rail.append(media);
 button.after(panel);
 const project = {id, button, panel};
 projects.set(id,project);
 button.addEventListener('click',()=>toggle(project));
 for(const type of ['mouseenter','focus']){
   button.addEventListener(type,()=>{if(!activeProject) highlight(project)});
 }
}
catalog.classList.add('interactive');
highlight(projects.values().next().value);
preview.addEventListener('click',e=>{
 if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
 e.preventDefault();
 highlighted.button.focus({preventScroll:true});
 toggle(highlighted);
});
function readProjectHash(){
 const project = projects.get(location.hash.slice(1));
 if(project){
   expand(project);
   project.button.scrollIntoView({block:'start',behavior:'instant'});
 }else if(location.hash==='#work' || !location.hash){
   expand(null);
 }
}
window.addEventListener('hashchange',readProjectHash);
readProjectHash();
// A saved scroll offset may belong to the old, much longer page.
if(activeProject){
 const initial = activeProject;
 const previousMode = history.scrollRestoration;
 history.scrollRestoration = 'manual';
 window.addEventListener('pageshow',()=>{
   requestAnimationFrame(()=>{
     history.scrollRestoration = previousMode;
     if(activeProject===initial && location.hash==='#'+initial.id){
       initial.button.scrollIntoView({block:'start',behavior:'instant'});
     }
   });
 },{once:true});
}
for(const a of all('[data-film]')){
 const section=a.closest('section');
 if(section.classList.contains('film'))section.querySelector('.plate').onclick=()=>a.click();
 a.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!modal.showModal)return;
   e.preventDefault();
   $('#film-title').textContent=section.dataset.title;
   viewer.src=a.href;
   modal.showModal();sync();viewer.play().catch(()=>{});
 });
}
$('.close').onclick=()=>modal.close();
modal.addEventListener('close',()=>{viewer.pause();viewer.removeAttribute('src');viewer.load();sync()});
let closed=[];
addEventListener('beforeprint',()=>{
 let previous = work;
 for(const {panel} of projects.values()){
   panel.hidden = false;
   previous.after(panel);
   previous = panel;
 }
 closed=all('details:not([open])');
 closed.forEach(d=>d.open=true);
});
addEventListener('afterprint',()=>{
 closed.forEach(d=>d.open=false);
 for(const project of projects.values()){
   project.panel.hidden = project!==activeProject;
   project.button.after(project.panel);
 }
});
$('#print').onclick=()=>window.print();


// V7 portrait reframing. Each pair is [first frame at 24 fps, horizontal position].
const focusCuts=[[0,55],[48,40],[96,57],[180,48],[228,48],[288,47],[342,47],[380,63],[440,56],[476,49],[512,50],[548,50],[572,53],[596,56],[626,61],[678,70],[722,51]];
const phone=matchMedia('(max-width:760px)');
let lastFocus;
function setFocus(time){
 if(!phone.matches)return;
 const frame=Math.round(time*24);
 const x=Math.abs(hero.duration-32.25)<.01 ? focusCuts.filter(c=>c[0]<=frame).pop()[1] : 50;
 if(x!==lastFocus){hero.style.setProperty('--focus',x+'%');lastFocus=x}
}
if('requestVideoFrameCallback' in hero){
 function updateFrame(_,data){setFocus(data.mediaTime);hero.requestVideoFrameCallback(updateFrame)}
 hero.requestVideoFrameCallback(updateFrame);
}else hero.addEventListener('timeupdate',()=>setFocus(hero.currentTime));
phone.addEventListener('change',()=>setFocus(hero.currentTime));
