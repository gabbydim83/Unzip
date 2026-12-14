(() => {
  "use strict";
  const D=window.UnzipData,$=id=>document.getElementById(id);
  const texts={
    ro:{navCalendar:"Calendar",navHow:"Cum funcționează",eyebrow:"THE ADVENT COLLECTION",heading:"Patru uși. <span>Patru descoperiri.</span>",how1:"Descoperă.",how1p:"Fiecare drop aduce un obiect de colecție în ediție limitată.",how2:"Deschide.",how2p:"Fiecare vânzare confirmată deschide puțin mai mult următoarea fereastră.",how3:"Explorează din nou.",how3p:"La atingerea pragului, o nouă descoperire devine disponibilă.",admin:"Administrare",demo:"Mod demonstrativ — datele sunt locale acestui browser.",error:"Calendarul nu a putut fi încărcat. Se va reîncerca automat.",open:"DESCHIS",locked:"SECRET",next:"URMEAZĂ",nextTitle:"Ce se ascunde în spate?",waitingTitle:"O nouă descoperire.",waiting:"Se va deschide după fereastra precedentă.",nextDesc:"Fiecare exemplar vândut dezvăluie încă puțin din mister.",progress:"vânzări confirmate",remaining:n=>n+" "+(n===1?"vânzare":"vânzări")+" până la reveal.",edition:n=>"Ediție limitată: "+n+" "+(n===1?"exemplar":"exemplare")+".",order:"Comandă acum",unit:"/ exemplar",total:"Total",pricePending:"Preț de confirmat",noPhoto:"Fotografia va fi disponibilă în curând.",notSet:"Descoperirea este în pregătire.",lead:"Următoarea fereastră se deschide prin vânzările acestui drop.",count:"Cantitate",zoom:"Mărește fotografia",drop:"DROP",noPrice:"Preț de confirmat",soldOut:"EDIȚIE EPUIZATĂ"},
    en:{navCalendar:"Calendar",navHow:"How it works",eyebrow:"THE ADVENT COLLECTION",heading:"Four doors. <span>Four discoveries.</span>",how1:"Discover.",how1p:"Each drop introduces a limited-edition collectible.",how2:"Unlock.",how2p:"Every confirmed sale opens the next door a little further.",how3:"Explore again.",how3p:"Once the goal is reached, a new discovery becomes available.",admin:"Owner panel",demo:"Demo mode — changes are local to this browser.",error:"The calendar could not be loaded. Retrying automatically.",open:"OPEN",locked:"SECRET",next:"NEXT UP",nextTitle:"What is hiding inside?",waitingTitle:"Another discovery awaits.",waiting:"Unlocks after the preceding door.",nextDesc:"Each confirmed sale brings us a little closer to the reveal.",progress:"confirmed sales",remaining:n=>n+" "+(n===1?"sale":"sales")+" until the reveal.",edition:n=>"Limited edition: "+n+" "+(n===1?"piece":"pieces")+".",order:"Order now",unit:"/ piece",total:"Total",pricePending:"Price to be confirmed",noPhoto:"The photograph will be available soon.",notSet:"This discovery is in preparation.",lead:"Sales of this drop help open the next door.",count:"Quantity",zoom:"Enlarge photograph",drop:"DROP",noPrice:"Price to be confirmed",soldOut:"SOLD OUT"}
  };
  let lang="ro";try{lang=localStorage.getItem("unzip-lang")==="en"?"en":"ro";}catch{}
  let data=[],signature="",previous=new Map(),quantities=new Map(),busy=false,needsRender=true;
  const design=new URLSearchParams(location.search).get("design");
  document.body.dataset.design=["fracture","gallery","archive"].includes(design)?design:"fracture";
  const wide=matchMedia("(min-width: 760px)");
  let layoutFrame=0;
  let observer=null;
  function layout(){
    layoutFrame=0;
    const container=$("calendarCards");
    const cards=[...container.querySelectorAll(".drop-card")];
    if(!wide.matches){container.style.removeProperty("grid-template-rows");for(const c of cards)for(const panel of c.children){panel.style.removeProperty("grid-column");panel.style.removeProperty("grid-row");}return;}
    const gap=Math.ceil((parseFloat(getComputedStyle(container).getPropertyValue("--panel-gap"))||24)/4);
    const cursors=[1,1];
    cards.forEach((card,i)=>{
      const a=card.children[0],b=card.children[1],visualColumn=i%2,copyColumn=1-visualColumn;
      for(const [panel,col] of [[a,visualColumn],[b,copyColumn]]){
        panel.style.gridColumn=String(col+1);
        const span=Math.max(1,Math.ceil(panel.getBoundingClientRect().height/4));
        panel.style.gridRow=`${cursors[col]} / span ${span}`;
        cursors[col]+=span+gap;
      }
    });
    // Explicit final track count avoids an empty trailing row; inner panels have natural heights.
    container.style.gridTemplateRows=`repeat(${Math.max(1,Math.ceil(Math.max(...cursors)-gap-1))}, 4px)`;
    container.classList.add("laid-out");
  }
  function scheduleLayout(){if(!layoutFrame)layoutFrame=requestAnimationFrame(layout);}
  function observeLayout(){
    if(observer)observer.disconnect();
    const container=$("calendarCards");
    if(typeof ResizeObserver!=="undefined"){
      observer=new ResizeObserver(scheduleLayout);
      for(const panel of container.querySelectorAll(".drop-card > *"))observer.observe(panel);
    }
    scheduleLayout();
  }
  wide.addEventListener("change",scheduleLayout);window.addEventListener("resize",scheduleLayout);document.fonts?.ready.then(scheduleLayout);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const number=n=>String(n).padStart(3,"0");
  const price=n=>new Intl.NumberFormat(lang==="ro"?"ro-RO":"en-GB",{maximumFractionDigits:2}).format(Number(n))+(lang==="ro"?" lei":" RON");
  const t=()=>texts[lang];
  function notice(msg,error=false){$("status").textContent=msg;$("status").hidden=!msg;$("status").classList.toggle("error",error);}
  function localize(){document.documentElement.lang=lang;document.querySelectorAll("[data-i18n]").forEach(el=>{const key=el.dataset.i18n;if(key==="heading")el.innerHTML=t()[key];else el.textContent=t()[key];});$("lang").textContent=lang==="ro"?"RO / EN":"EN / RO";}
  function statusOf(row){return row.is_unlocked?"open":data.find(r=>r.position===row.position-1)?.is_unlocked?"next":"locked";}
  function orderUrl(row,n){const title=row.title||("DROP "+number(row.position));const known=row.price!==null&&row.price!==undefined;const txt=lang==="ro"?("Salut! Doresc să comand "+n+(n===1?" exemplar":" exemplare")+" de pe UNZIP (DROP "+number(row.position)+" — "+title+").\n"+(known?"Total: "+price(Number(row.price)*n)+".":"Vă rog să-mi confirmați prețul.")+"\nMulțumesc!"):("Hello! I'd like to order "+n+(n===1?" piece":" pieces")+" from UNZIP (DROP "+number(row.position)+" — "+title+").\n"+(known?"Total: "+price(Number(row.price)*n)+".":"Please confirm the price.")+"\nThank you!");return "https://wa.me/"+String(D.config.whatsapp||"40771535826").replace(/\D/g,"")+"?text="+encodeURIComponent(txt);}
  function percent(prev){if(!prev||!prev.is_unlocked)return 0;return Math.max(0,Math.min(1,Number(prev.sold_count||0)/Math.max(1,Number(prev.unlock_goal||10))));}
  function visualStyle(el,p){el.style.setProperty("--spread",(p*25)+"%");el.style.setProperty("--glow",String(.2+p*.55));}
  function openCard(row,first){
    const desc=lang==="ro"?row.description_ro:(row.description_en||row.description_ro);
    const tagline=lang==="ro"?row.tagline_ro:(row.tagline_en||row.tagline_ro);
    const known=row.price!==null&&row.price!==undefined;
    const title=row.title||("DROP "+number(row.position));
    const remaining=row.edition?Math.max(0,Number(row.edition)-Number(row.sold_count||0)):99;
    const article=document.createElement("article");article.className="drop-card"+(first?" hero":"");article.dataset.drop=String(row.position);
    article.innerHTML='<div class="open-photo" id="drop-'+row.position+'"><div class="no-photo">'+esc(t().noPhoto)+'</div><span class="photo-index">DROP '+number(row.position)+'</span></div><div class="open-copy"><div class="drop-meta"><span class="live-dot"></span> DROP '+number(row.position)+' &nbsp; / &nbsp; '+esc(t().open)+'</div><h2>'+esc(title)+'</h2><p class="description">'+esc(desc||t().notSet)+'</p>'+(row.edition?'<div class="edition">'+esc(t().edition(row.edition))+'</div>':'')+'<div class="buy-line"><div class="price-block"><div class="price">'+(known?esc(price(row.price)):(lang==="ro"?"0,00 lei":"0.00 RON"))+'</div><div class="unit">'+esc(known?t().unit:t().pricePending)+'</div></div><div class="quantity" aria-label="'+esc(t().count)+'"><button type="button" class="minus" aria-label="−">−</button><span>1</span><button type="button" class="plus" aria-label="+">+</button></div><a class="button primary order" target="_blank" rel="noopener noreferrer">'+esc(t().order)+' <span aria-hidden="true">↗</span></a></div><div class="total" hidden></div>'+(tagline?'<p class="tagline">'+esc(tagline)+'</p>':'')+(row.position<4?'<span class="lead-next">'+esc(t().lead)+'</span>':'')+'</div>';
    let qty=Math.max(1,Math.min(remaining||1,quantities.get(row.position)||1));const update=()=>{quantities.set(row.position,qty);article.querySelector(".quantity span").textContent=qty;article.querySelector(".order").href=orderUrl(row,qty);const total=article.querySelector(".total");total.hidden=!(known&&qty>1);total.textContent=t().total+": "+(known?price(row.price*qty):"");};
    article.querySelector(".minus").onclick=()=>{qty=Math.max(1,qty-1);update()};article.querySelector(".plus").onclick=()=>{qty=Math.min(remaining||1,qty+1);update()};update();
    if(remaining===0){article.querySelector(".quantity").hidden=true;const order=article.querySelector(".order");order.removeAttribute("href");order.removeAttribute("target");order.setAttribute("aria-disabled","true");order.classList.add("sold-out");order.textContent=t().soldOut;}
    D.media(row).then(url=>{if(!url||!article.isConnected)return;const photo=article.querySelector(".open-photo");const img=document.createElement("img");img.src=url;img.alt=title;img.loading=first?"eager":"lazy";photo.prepend(img);photo.querySelector(".no-photo").remove();const b=document.createElement("button");b.type="button";b.className="photo-button";b.setAttribute("aria-label",t().zoom);b.onclick=()=>{$("zoomPhoto").src=url;$("zoomPhoto").alt=title;$("photoDialog").showModal();};photo.append(b);const zoom=document.createElement("span");zoom.className="photo-zoom";zoom.textContent="↗";photo.append(zoom);}).catch(()=>{});
    if(previous.has(row.position)&&!previous.get(row.position).open)article.classList.add("unlocked-enter");
    return article;
  }
  function lockedCard(row){
    const prev=data.find(x=>x.position===row.position-1);
    const active=!!prev?.is_unlocked;const p=percent(prev);const start=previous.get(row.position)?.p??p;
    const sold=active?Number(prev.sold_count||0):0,goal=active?Math.max(1,Number(prev.unlock_goal||10)):null;
    const article=document.createElement("article");article.dataset.drop=String(row.position);article.className="drop-card locked-card"+(active?"":" waiting");
    article.innerHTML='<div class="locked-visual" id="drop-'+row.position+'"><div class="mystery-bg"></div><div class="shard left"></div><div class="shard right"></div><div class="crack-glow"></div><div class="mystery-top">'+(active?esc(t().next):esc(t().locked))+'</div><div class="mystery-center"><strong>'+String(row.position).padStart(2,"0")+'</strong><span>DROP '+number(row.position)+'</span></div><span class="mystery-bottom">'+(active?esc(sold+" / "+goal+" · "+t().progress):esc(t().locked))+'</span></div><div class="locked-copy"><div class="drop-meta">DROP '+number(row.position)+' / '+esc(t().locked)+'</div><h2>'+esc(active?t().nextTitle:t().waitingTitle)+'</h2><p>'+esc(active?t().nextDesc:t().waiting)+'</p>'+(active?'<div class="progress-row"><strong>'+sold+' / '+goal+'</strong><span>'+esc(t().progress)+'</span></div><div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="'+goal+'" aria-valuenow="'+Math.min(goal,sold)+'"><div class="fill"></div></div><div class="next-caption">'+esc(t().remaining(Math.max(0,goal-sold)))+'</div>':'')+'</div>';
    const vis=article.querySelector(".locked-visual");visualStyle(vis,start);const fill=article.querySelector(".fill");if(fill)fill.style.width=(start*100)+"%";
    requestAnimationFrame(()=>requestAnimationFrame(()=>{visualStyle(vis,p);if(fill)fill.style.width=(p*100)+"%";}));
    D.media(row,true).then(url=>{if(!url||!article.isConnected)return;const img=document.createElement("img");img.src=url;img.alt="";article.querySelector(".mystery-bg").append(img);}).catch(()=>{});
    return article;
  }
  function render(rows){
    data=rows;const nav=$("doorNav");nav.replaceChildren();const container=$("calendarCards");container.className="calendar-cards";container.replaceChildren();
    for(const row of rows){const state=statusOf(row),link=document.createElement("a");link.className="door-tab "+(state==="open"?"current":"locked");link.href="#drop-"+row.position;link.innerHTML="<span>"+String(row.position).padStart(2,"0")+"</span><small>"+esc(state==="open"?t().open:state==="next"?t().next:t().locked)+"</small>";nav.append(link);const card=row.is_unlocked?openCard(row,row.position===1):lockedCard(row);card.children[0].style.setProperty("--column",String((row.position-1)%2+1));card.children[1].style.setProperty("--column",String(row.position%2+1));container.append(card);}
    previous=new Map(rows.map(row=>[row.position,{open:row.is_unlocked,p:percent(rows.find(x=>x.position===row.position-1))}]));observeLayout();
  }
  async function refresh(force=false){if(busy)return;busy=true;try{const rows=await D.calendar();if(rows.length!==4)throw new Error("Calendar incomplete.");const s=JSON.stringify(rows);if(force||needsRender||s!==signature){render(rows);signature=s;needsRender=false;}notice(D.demo?t().demo:"");}catch(e){console.error(e);notice(t().error,true);}finally{busy=false;}}
  $("lang").onclick=()=>{lang=lang==="ro"?"en":"ro";try{localStorage.setItem("unzip-lang",lang)}catch{}localize();needsRender=true;refresh(true);};
  $("closePhoto").onclick=()=>$("photoDialog").close();$("photoDialog").addEventListener("click",e=>{if(e.target===$("photoDialog"))$("photoDialog").close()});
  window.addEventListener("storage",e=>{if(e.key===D.storageKey)refresh();});window.addEventListener("focus",()=>refresh());document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
  localize();refresh();setInterval(()=>{if(!document.hidden)refresh()},Math.max(5000,Number(D.config.pollMs)||12000));
})();
