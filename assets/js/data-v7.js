/* UNZIP V7: read-only catalogue before setup; Supabase required for every owner operation. */
(() => {
  "use strict";
  const config = window.UNZIP_CONFIG || {};
  const configured = Boolean(String(config.supabaseUrl||"").trim() || String(config.supabaseKey||"").trim());
  const ready = Boolean(String(config.supabaseUrl||"").trim() && String(config.supabaseKey||"").trim());
  const BUCKET = "unzip-drop-images";
  let clientPromise;
  const signedCache = new Map();
  const seed = [
    {position:1,title:"THE ABYSS",description_ro:"Este o creatură fantastică, pictată manual și conservată într-un recipient de sticlă.\n\nFiecare exemplar are mici particularități, iar fiecare piesă este numerotată individual.",description_en:"A fantastical creature, hand-painted and preserved in a glass container.\n\nEach specimen has its own small variations, and every piece is individually numbered.",tagline_ro:"Unele descoperiri merită păstrate.",tagline_en:"Some discoveries are worth keeping.",price:null,edition:10,sold_count:0,unlock_goal:10,unlocked_at:"2026-12-14T00:00:00Z",image_asset:"assets/images/the-abyss.webp",teaser_asset:null},
    {position:2,title:"THE MISCHIEF",description_ro:"",description_en:"",tagline_ro:"",tagline_en:"",price:null,edition:null,sold_count:0,unlock_goal:10,unlocked_at:null,image_asset:"assets/images/002.png",teaser_asset:"assets/images/002-teaser.webp"},
    {position:3,title:"",description_ro:"",description_en:"",tagline_ro:"",tagline_en:"",price:null,edition:null,sold_count:0,unlock_goal:10,unlocked_at:null,image_asset:null,teaser_asset:null},
    {position:4,title:"",description_ro:"",description_en:"",tagline_ro:"",tagline_en:"",price:null,edition:null,sold_count:0,unlock_goal:10,unlocked_at:null,image_asset:null,teaser_asset:null}
  ].map(row => ({image_path:null,teaser_path:null, ...row}));
  function mask(row) {
    const is_unlocked=!!row.unlocked_at;
    return {position:row.position,is_unlocked,
      title:is_unlocked?row.title:null,description_ro:is_unlocked?row.description_ro:null,description_en:is_unlocked?row.description_en:null,
      tagline_ro:is_unlocked?row.tagline_ro:null,tagline_en:is_unlocked?row.tagline_en:null,price:is_unlocked?row.price:null,edition:is_unlocked?row.edition:null,
      sold_count:is_unlocked?row.sold_count:null,unlock_goal:is_unlocked?row.unlock_goal:null,
      image_path:is_unlocked?row.image_path:null,image_asset:is_unlocked?row.image_asset:null,
      teaser_path:row.teaser_path,teaser_asset:row.teaser_asset};
  }
  function check(error){if(error)throw new Error(error.message||String(error));}
  async function client(){
    if(!ready)throw new Error("Administrarea nu este încă activată. Configurați Supabase.");
    if(!clientPromise)clientPromise=import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm")
      .then(({createClient})=>createClient(config.supabaseUrl.trim(),config.supabaseKey.trim(),{auth:{persistSession:true,autoRefreshToken:true}}))
      .catch(e=>{clientPromise=null;throw e;});
    return clientPromise;
  }
  async function signed(path){
    if(!path)return null;
    const cache=signedCache.get(path);
    if(cache&&cache.exp>Date.now())return cache.url;
    const c=await client();const {data,error}=await c.storage.from(BUCKET).createSignedUrl(path,3600);check(error);
    signedCache.set(path,{url:data.signedUrl,exp:Date.now()+45*60*1000});return data.signedUrl;
  }
  const assetUrl=v=>typeof v==="string"&&(/^(assets\/images\/[^/]+\.(?:png|webp|jpe?g)|data:image\/(?:webp|png|jpeg);base64,)/i.test(v))?v:null;
  async function media(row,teaser=false){
    const path=teaser?row.teaser_path:row.image_path;
    const asset=teaser?row.teaser_asset:row.image_asset;
    return path?await signed(path):assetUrl(asset);
  }
  async function calendar(){
    // Before installation only the original, immutable catalogue is shown.
    if(!configured)return seed.map(mask);
    const c=await client();const {data,error}=await c.rpc("unzip_public_calendar");check(error);return (data||[]).sort((a,b)=>a.position-b.position);
  }
  async function ownerRows(){
    const c=await client();const {data,error}=await c.from("unzip_drops").select("*").order("position");check(error);return data||[];
  }
  async function isOwner(){
    if(!ready)return false;
    const c=await client();const {data:{session},error}=await c.auth.getSession();check(error);if(!session)return false;
    const result=await c.rpc("unzip_is_owner");check(result.error);return result.data===true;
  }
  async function login(username,password){
    const c=await client();
    // Public alias only. The password is verified by Supabase, never by the browser.
    const alias=String(config.ownerUsername||"").trim().toLowerCase();
    const email=String(config.ownerEmail||"").trim();
    if(!alias||!email)throw new Error("Contul proprietarului nu a fost configurat.");
    if(String(username||"").trim().toLowerCase()!==alias || !password)throw new Error("Username sau parolă incorectă.");
    const {error}=await c.auth.signInWithPassword({email,password});
    if(error)throw new Error("Autentificare nereușită. Verifică username-ul și parola sau încearcă mai târziu.");
    try{if(!await isOwner())throw new Error("Acest cont nu are acces la panoul UNZIP.");}
    catch(e){await c.auth.signOut({scope:"local"});throw e;}
  }
  async function logout(){const c=await client();const {error}=await c.auth.signOut({scope:"local"});check(error);}
  async function onSignedOut(callback){
    if(!ready)return;
    const c=await client();c.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT")setTimeout(callback,0);});
  }
  async function update(position,fields){
    const c=await client();const {error}=await c.rpc("unzip_update_product",{p_position:position,p_fields:fields});check(error);
  }
  async function addSales(position,delta){
    if(!Number.isInteger(delta))throw new Error("Număr invalid.");
    const c=await client();const {error}=await c.rpc("unzip_add_sales",{p_position:position,p_delta:delta});check(error);
  }
  async function setSales(position,count){
    if(!Number.isInteger(count)||count<0||count>100000)throw new Error("Introdu un număr între 0 și 100000.");
    const c=await client();const {error}=await c.rpc("unzip_set_sales",{p_position:position,p_count:count});check(error);
  }
  async function openDrop(position){
    const c=await client();const {error}=await c.rpc("unzip_open_drop",{p_position:position});check(error);
  }
  function loadImage(file){
    return new Promise((resolve,reject)=>{const src=URL.createObjectURL(file),im=new Image();im.onload=()=>{URL.revokeObjectURL(src);resolve(im)};im.onerror=()=>{URL.revokeObjectURL(src);reject(new Error("Imaginea nu poate fi citită."));};im.src=src;});
  }
  function blob(canvas,quality=.84){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Imaginea nu a putut fi convertită.")),"image/webp",quality));}
  async function preparePhoto(file){
    if(!file||!file.type.startsWith("image/"))throw new Error("Selectează o imagine.");
    if(file.size>20*1024*1024)throw new Error("Imaginea trebuie să aibă cel mult 20 MB.");
    const im=await loadImage(file);const ratio=Math.min(1,1400/Math.max(im.naturalWidth,im.naturalHeight));
    const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(im.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(im.naturalHeight*ratio));
    const ctx=canvas.getContext("2d");ctx.fillStyle="#edeae1";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
    const original=await blob(canvas);
    // Extremely low-resolution derivative: colours and light only, no identifiable detail.
    const tiny=document.createElement("canvas");tiny.width=8;tiny.height=6;tiny.getContext("2d").drawImage(canvas,0,0,8,6);
    const teaser=document.createElement("canvas");teaser.width=240;teaser.height=180;const t=teaser.getContext("2d");t.filter="blur(24px)";t.drawImage(tiny,-25,-25,290,230);
    return {original,teaser:await blob(teaser,.75)};
  }
  async function uploadPhoto(position,file){
    const c=await client();
    const photo=await preparePhoto(file);const id=crypto.randomUUID();const original="originals/"+position+"/"+id+".webp",teaser="teasers/"+position+"/"+id+".webp";
    for(const [path,b] of [[original,photo.original],[teaser,photo.teaser]]){const {error}=await c.storage.from(BUCKET).upload(path,b,{contentType:"image/webp",upsert:false,cacheControl:"3600"});check(error);}
    return {image_path:original,teaser_path:teaser,image_asset:null,teaser_asset:null};
  }
  window.UnzipData={demo:false,ready,config,calendar,ownerRows,media,isOwner,login,logout,onSignedOut,update,addSales,setSales,openDrop,uploadPhoto};
})();
