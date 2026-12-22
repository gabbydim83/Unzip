(() => {
  "use strict";
  const D=window.UnzipData,$=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let rows=[],cards=new Map();
  function notice(msg,error=false){$("ownerStatus").textContent=msg;$("ownerStatus").hidden=!msg;$("ownerStatus").classList.toggle("error",error);}
  function message(card,text,error=false){const node=card.querySelector(".card-message");node.textContent=text;node.classList.toggle("error",error);}
  function field(row,name,label,type="text",attrs=""){
    const value=row[name]??"";
    if(type==="textarea")return '<label>'+label+'<textarea name="'+name+'" '+attrs+'>'+esc(value)+'</textarea></label>';
    return '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
  }
  async function photoPreview(row,card){try{const url=await D.media(row);if(!url||!card.isConnected)return;const img=document.createElement("img");img.src=url;img.alt="Fotografie produs";card.querySelector(".preview").replaceChildren(img);}catch(e){message(card,e.message,true);}}
  function summary(){
    const sold=rows.reduce((a,r)=>a+Number(r.sold_count||0),0),opened=rows.filter(r=>r.unlocked_at).length,next=rows.find(r=>!r.unlocked_at);
    $("ownerSummary").innerHTML='<div class="summary-tile"><strong>'+sold+'</strong><span>Vânzări confirmate</span></div><div class="summary-tile"><strong>'+opened+' / 4</strong><span>Ferestre dezvăluite</span></div><div class="summary-tile"><strong>'+(next?"DROP "+String(next.position).padStart(3,"0"):"4 / 4")+'</strong><span>'+(next?"Următoarea fereastră":"Calendar complet")+'</span></div>';
  }
  function updateCounters(){
    summary();
    for(const row of rows){
      const card=cards.get(row.position);if(!card)continue;
      const isOpen=!!row.unlocked_at;const prev=rows.find(r=>r.position===row.position-1);
      const state=card.querySelector(".admin-state");state.textContent=isOpen?"DEZVĂLUIT":"SECRET";state.classList.toggle("open",isOpen);
      card.querySelector(".sold").textContent=row.sold_count;
      card.querySelector(".current-count").value=row.sold_count;
      const goal=Number(row.unlock_goal)||10;const progress=Math.min(100,Math.max(0,Number(row.sold_count||0)/goal*100));
      card.querySelector(".fill").style.width=progress+"%";
      card.querySelectorAll(".counter-controls button,.counter-controls input").forEach(el=>el.disabled=!isOpen);
      const next=rows.find(r=>r.position===row.position+1);
      card.querySelector(".counter-caption").textContent=row.position===4?"Ultima fereastră din calendar.":next?.unlocked_at?"Următoarea fereastră este dezvăluită.":isOpen?Math.max(0,goal-row.sold_count)+" vânzări până la DROP "+String(row.position+1).padStart(3,"0")+".":"Contorul devine activ după dezvăluire.";
      const manual=card.querySelector(".manual");manual.hidden=isOpen||!prev?.unlocked_at;manual.disabled=manual.hidden;
    }
  }
  async function refreshCounters(){const epoch=authEpoch;const fetched=await D.ownerRows();if(epoch!==authEpoch||$("ownerWorkspace").hidden)return;rows=fetched;updateCounters();}
  async function action(card,fn){if(card.dataset.busy==="1")return;card.dataset.busy="1";message(card,"Se actualizează…");try{await fn();await refreshCounters();message(card,"Actualizat.");}catch(e){message(card,e.message||String(e),true);}finally{card.dataset.busy="0";}}
  function renderCard(row){
    const c=document.createElement("article");c.className="owner-card";c.dataset.position=row.position;
    c.innerHTML='<div class="owner-card-head"><h2>DROP '+String(row.position).padStart(3,"0")+'</h2><span class="admin-state"></span></div>'+
      '<div class="counter-panel"><div class="counter-read"><span>Vânzări confirmate</span><strong class="sold">'+row.sold_count+'</strong></div><div class="counter-controls"><button type="button" class="inc" data-delta="1">+1</button><button type="button" class="inc" data-delta="2">+2</button><button type="button" data-delta="-1">−1</button><input type="number" class="current-count" aria-label="Total vânzări" min="0" max="100000" step="1" value="'+row.sold_count+'"><button type="button" class="set-count">Setează</button></div><div class="track"><div class="fill"></div></div><div class="counter-caption"></div><button type="button" class="manual" hidden>Dezvăluie acum</button></div>'+
      '<form class="edit-form"><div class="edit-grid"><div class="edit-photo"><div class="preview">Fotografie</div><input type="file" class="photo-file" aria-label="Fotografie produs" accept="image/*"><small>Imaginea este optimizată automat. Pentru drop-urile secrete se creează o miniatură estompată.</small></div><div class="form-fields">'+
      field(row,"title","Denumire produs","text",'maxlength="120" placeholder="Numele produsului"')+
      '<div class="field-row">'+field(row,"price","Preț (lei)","number",'min="0" max="999999.99" step="0.01" placeholder="000"')+field(row,"edition","Ediție (exemplare)","number",'min="1" max="100000" step="1" placeholder="10"')+'</div>'+
      field(row,"description_ro","Descriere (RO)","textarea",'maxlength="6000"')+field(row,"description_en","Descriere (EN, opțional)","textarea",'maxlength="6000"')+
      field(row,"tagline_ro","Mesaj final (RO)","text",'maxlength="300"')+field(row,"tagline_en","Mesaj final (EN, opțional)","text",'maxlength="300"')+
      (row.position<4?field(row,"unlock_goal","Prag vânzări pentru următorul DROP","number",'required min="1" max="100000" step="1"')+'<p class="hint">La atingerea pragului, următoarea fereastră rămâne deschisă.</p>':'')+
      '</div></div><div class="save-row"><button type="submit" class="button primary">Salvează produsul</button><span class="card-message" role="status"></span></div></form>';
    const form=c.querySelector("form"),fileInput=c.querySelector(".photo-file");let previewUrl;
    fileInput.onchange=()=>{const f=fileInput.files[0];if(!f)return;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(f);const img=document.createElement("img");img.src=previewUrl;img.alt="Fotografie selectată";c.querySelector(".preview").replaceChildren(img);};
    c.querySelectorAll("[data-delta]").forEach(b=>b.onclick=()=>action(c,()=>D.addSales(row.position,Number(b.dataset.delta))));
    c.querySelector(".set-count").onclick=()=>{const inp=c.querySelector(".current-count");if(!inp.checkValidity()||inp.value===""){inp.reportValidity();return;}action(c,()=>D.setSales(row.position,Number(inp.value)));};
    c.querySelector(".manual").onclick=()=>{if(confirm("Dezvălui permanent DROP "+String(row.position).padStart(3,"0")+"?"))action(c,()=>D.openDrop(row.position));};
    form.onsubmit=async e=>{
      e.preventDefault();if(!form.reportValidity()||c.dataset.busy==="1")return;
      c.dataset.busy="1";const btn=form.querySelector("[type=submit]");btn.disabled=true;message(c,"Se salvează…");
      try{
        const fd=new FormData(form),fields={};
        for(const n of ["title","description_ro","description_en","tagline_ro","tagline_en"])fields[n]=String(fd.get(n)||"").trim();
        fields.price=fd.get("price")===""?null:Number(fd.get("price"));fields.edition=fd.get("edition")===""?null:Number(fd.get("edition"));
        if(row.position<4)fields.unlock_goal=Number(fd.get("unlock_goal"));
        const file=fileInput.files[0];if(file){message(c,"Se încarcă fotografia…");Object.assign(fields,await D.uploadPhoto(row.position,file));}
        await D.update(row.position,fields);
        await refreshCounters();fileInput.value="";if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}if(file)await photoPreview(rows.find(r=>r.position===row.position),c);
        message(c,"Produs salvat.");
      }catch(err){message(c,err.message||String(err),true);}
      finally{btn.disabled=false;c.dataset.busy="0";}
    };
    return c;
  }
  let authEpoch=0, checking=false;
  function lock(msg="",error=false){
    authEpoch++;
    rows=[];cards.clear();$("ownerCards").replaceChildren();$("ownerSummary").replaceChildren();
    $("ownerWorkspace").hidden=true;$("ownerHeading").hidden=true;$("logout").hidden=true;
    $("loginPanel").hidden=false;$("password").value="";
    notice(msg,error);
  }
  async function showOwner(){
    const epoch=authEpoch;
    if(!await D.isOwner())throw new Error("Acces neautorizat.");
    const fetched=await D.ownerRows();
    if(epoch!==authEpoch)return;
    if(fetched.length!==4)throw new Error("Calendarul nu are cele patru poziții. Rulează scriptul SQL.");
    rows=fetched;cards=new Map();$("ownerCards").replaceChildren();
    for(const row of rows){const card=renderCard(row);cards.set(row.position,card);$("ownerCards").append(card);photoPreview(row,card);}
    updateCounters();$("loginPanel").hidden=true;$("ownerWorkspace").hidden=false;$("ownerHeading").hidden=false;$("logout").hidden=false;notice("");
  }
  async function start(){
    lock();
    if(!D.ready){notice("Administrarea este indisponibilă până la configurarea contului în Supabase.",true);$("loginForm").querySelector("button").disabled=true;return;}
    try{await D.onSignedOut(()=>lock("Sesiunea s-a încheiat. Autentifică-te din nou."));if(await D.isOwner())await showOwner();}
    catch(e){lock("Autentificarea nu este disponibilă momentan. Reîncarcă pagina.",true);}
  }
  $("loginForm").onsubmit=async e=>{
    e.preventDefault();const btn=e.target.querySelector("button");if(btn.disabled)return;
    btn.disabled=true;notice("Autentificare…");
    try{await D.login($("username").value,$("password").value);$("password").value="";await showOwner();}
    catch(err){lock(err.message||"Autentificare nereușită.",true);}
    finally{btn.disabled=false;}
  };
  $("logout").onclick=async()=>{lock();try{await D.logout();notice("Te-ai deconectat.");}catch(e){notice("Deconectarea nu a putut fi confirmată. Reîncearcă după reîncărcare.",true);}};
  // Recheck the server's allowlist on return to the tab and periodically.
  async function verifySession(){
    if(checking||$("ownerWorkspace").hidden)return;checking=true;const epoch=authEpoch;
    try{const authorised=await D.isOwner();if(epoch!==authEpoch)return;if(!authorised){lock("Accesul a expirat sau a fost retras.",true);return;}}
    catch(e){if(epoch===authEpoch)lock("Sesiunea nu a putut fi verificată. Autentifică-te din nou.",true);}
    finally{checking=false;}
  }
  window.addEventListener("focus",verifySession);document.addEventListener("visibilitychange",()=>{if(!document.hidden)verifySession();});
  setInterval(()=>{if(!document.hidden)verifySession();},60000);
  start();
})();
