/* Shared data adapter: Supabase in production, explicit browser-only demo otherwise. */
(() => {
  "use strict";
  const config = window.UNZIP_CONFIG || {};
  const configured = Boolean(config.supabaseUrl || config.supabaseKey);
  const demo = !configured;
  const KEY = "unzip-advent-v5-demo";
  const BUCKET = "unzip-drop-images";
  let clientPromise;
  const signedCache = new Map();
  const seed = [
    {position:1,title:"THE ABYSS",description_ro:"Este o creatură fantastică, pictată manual și conservată într-un recipient de sticlă.\n\nFiecare exemplar are mici particularități, iar fiecare piesă este numerotată individual.",description_en:"A fantastical creature, hand-painted and preserved in a glass container.\n\nEach specimen has its own small variations, and every piece is individually numbered.",tagline_ro:"Unele descoperiri merită păstrate.",tagline_en:"Some discoveries are worth keeping.",price:null,edition:10,sold_count:0,unlock_goal:10,unlocked_at:"2026-12-14T00:00:00Z",image_asset:"assets/images/the-abyss.webp",teaser_asset:null},
    {position:2,title:"THE MISCHIEF",description_ro:"",description_en:"",tagline_ro:"",tagline_en:"",price:null,edition:null,sold_count:0,unlock_goal:10,unlocked_at:null,image_asset:"assets/images/002.png",teaser_asset:"assets/images/002-teaser.webp"},
    {position:3,title:"",description_ro:"",description_en:"",tagline_ro:"",tagline_en:"",price:null,edition:null,sold_count:0,unlock_goal:10,unlocked_at:null,image_asset:null,teaser_asset:null},
    {position:4,title:"",description_ro:"",description_en:"",tagline_ro:"",tagline_en:"",price:null,edition:null,sold_count:0,unlock_goal:10,unlocked_at:null,image_asset:null,teaser_asset:null}
  ].map(row => ({image_path:null,teaser_path:null, ...row}));
  const clone = obj => JSON.parse(JSON.stringify(obj));
  let volatile = clone(seed);
  const readDemo = () => {
    try {const raw=localStorage.getItem(KEY);return raw?JSON.parse(raw):clone(volatile);}
    catch {return clone(volatile);}
  };
  function writeDemo(rows) {
    // A failed storage write is reported instead of pretending edits were persisted.
    localStorage.setItem(KEY,JSON.stringify(rows));volatile=clone(rows);
  }
  function reconcile(rows) {
    for(let i=1;i<rows.length;i++){
      const prev=rows[i-1];
      if(!rows[i].unlocked_at && prev.unlocked_at && prev.sold_count>=prev.unlock_goal)
        rows[i].unlocked_at=new Date().toISOString();
    }
    return rows;
  }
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
    if(demo)throw new Error("Mod demonstrativ.");
    if(!config.supabaseUrl||!config.supabaseKey)throw new Error("Configurare Supabase incompletă.");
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
    return path&&!demo?await signed(path):assetUrl(asset);
  }
  async function calendar(){
    if(demo)return reconcile(readDemo()).map(mask);
    const c=await client();const {data,error}=await c.rpc("unzip_public_calendar");check(error);return (data||[]).sort((a,b)=>a.position-b.position);
  }
  async function ownerRows(){
    if(demo)return reconcile(readDemo());
    const c=await client();const {data,error}=await c.from("unzip_drops").select("*").order("position");check(error);return data||[];
  }
  async function isOwner(){
    if(demo)return true;
    const c=await client();const {data:{session},error}=await c.auth.getSession();check(error);if(!session)return false;
    const result=await c.rpc("unzip_is_owner");check(result.error);return result.data===true;
  }
  async function login(email,password){
    const c=await client();const {error}=await c.auth.signInWithPassword({email,password});check(error);
    if(!await isOwner()){await c.auth.signOut();throw new Error("Acest cont nu are acces la panoul UNZIP.");}
  }
  async function logout(){if(demo)return;const c=await client();const {error}=await c.auth.signOut();check(error);}
  async function update(position,fields){
    if(demo){const rows=readDemo();const row=rows.find(x=>x.position===position);Object.assign(row,fields);writeDemo(reconcile(rows));return;}
    const c=await client();const {error}=await c.rpc("unzip_update_product",{p_position:position,p_fields:fields});check(error);
  }
  async function addSales(position,delta){
    if(!Number.isInteger(delta))throw new Error("Număr invalid.");
    if(demo){const rows=readDemo(),row=rows.find(x=>x.position===position);if(!row.unlocked_at)throw new Error("Drop-ul nu este încă deschis.");row.sold_count=Math.max(0,Math.min(100000,row.sold_count+delta));writeDemo(reconcile(rows));return;}
    const c=await client();const {error}=await c.rpc("unzip_add_sales",{p_position:position,p_delta:delta});check(error);
  }
  async function setSales(position,count){
    if(!Number.isInteger(count)||count<0||count>100000)throw new Error("Introdu un număr între 0 și 100000.");
    if(demo){const rows=readDemo(),row=rows.find(x=>x.position===position);if(!row.unlocked_at)throw new Error("Drop-ul nu este încă deschis.");row.sold_count=count;writeDemo(reconcile(rows));return;}
    const c=await client();const {error}=await c.rpc("unzip_set_sales",{p_position:position,p_count:count});check(error);
  }
  async function openDrop(position){
    if(demo){const rows=readDemo();if(position<2||!rows[position-2].unlocked_at)throw new Error("Deschide întâi fereastra precedentă.");rows[position-1].unlocked_at ||= new Date().toISOString();writeDemo(reconcile(rows));return;}
    const c=await client();const {error}=await c.rpc("unzip_open_drop",{p_position:position});check(error);
  }
  function loadImage(file){
    return new Promise((resolve,reject)=>{const src=URL.createObjectURL(file),im=new Image();im.onload=()=>{URL.revokeObjectURL(src);resolve(im)};im.onerror=()=>{URL.revokeObjectURL(src);reject(new Error("Imaginea nu poate fi citită."));};im.src=src;});
  }
  function blob(canvas,quality=.84){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Imaginea nu a putut fi convertită.")),"image/webp",quality));}
  const asData=b=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(b);});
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
    const photo=await preparePhoto(file);
    if(demo)return {image_asset:await asData(photo.original),teaser_asset:await asData(photo.teaser),image_path:null,teaser_path:null};
    const c=await client();const id=crypto.randomUUID();const original="originals/"+position+"/"+id+".webp",teaser="teasers/"+position+"/"+id+".webp";
    for(const [path,b] of [[original,photo.original],[teaser,photo.teaser]]){const {error}=await c.storage.from(BUCKET).upload(path,b,{contentType:"image/webp",upsert:false,cacheControl:"3600"});check(error);}
    return {image_path:original,teaser_path:teaser,image_asset:null,teaser_asset:null};
  }
  window.UnzipData={demo,config,calendar,ownerRows,media,isOwner,login,logout,update,addSales,setSales,openDrop,uploadPhoto,storageKey:KEY};
})();
