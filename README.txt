UNZIP V6 — ADVENT COLLECTION / EDITORIAL
============================
Design în zigzag, patru ferestre, fără fermoar. Prima este deschisă, celelalte se dezvăluie
pe rând. Prag implicit: 10 vânzări confirmate pentru fiecare următor DROP.

1. TEST LOCAL (FĂRĂ SUPABASE)
-----------------------------
Extrage arhiva în C:\Users\gabby\Desktop\Unzip, peste fișierele existente.
Nu șterge directorul .git. CNAME rămâne unzip.website.
Dacă ai configurat deja Supabase, păstrează fișierul assets/js/config-v5.js
original (arhiva completă include un config demonstrativ gol).
Pentru actualizarea strict vizuală, copiază doar index.html, designs.html,
assets/css/editorial-v6.css și assets/js/calendar-v6.js; celelalte sunt identice.

Din PowerShell, în directorul Unzip:
    py -m http.server 8000

Deschide două taburi:
    http://localhost:8000/
    http://localhost:8000/owner.html

Compară cele trei direcții vizuale:
    http://localhost:8000/designs.html
    Fracture (implicit): index.html?design=fracture
    Gallery: index.html?design=gallery
    Archive: index.html?design=archive
Fiecare direcție folosește același contor și produse. Pe desktop, imaginea
01 este în stânga, textul 01 în dreapta; imaginea 02 sub textul 01, textul
02 sub imaginea 01, și așa mai departe. Pe telefon ordinea rămâne logică.
Alegerea prin URL este doar pentru comparație; implicit este Fracture.


În Owner Panel, apasă +1, +2 sau setează totalul la 10 pentru DROP 001.
Pagina publică, în același browser și cu aceeași adresă de origine, se
actualizează prin evenimentul storage sau după cel mult ~12 secunde, cât
tabul este activ. La 10, se afișează DROP 002. Pentru DROP 003, confirmi
vânzările DROP 002, iar pentru DROP 004, vânzările DROP 003.

Modul demonstrativ este marcat vizibil. Datele rămân doar în browser;
nu se sincronizează între dispozitive și nu se transferă automat în Supabase.
Nu utiliza demo-ul pentru contorizarea vânzărilor reale.

2. BACKEND REAL (SUPABASE)
-------------------------
a) Creează un proiect Supabase sau folosește un proiect dedicat UNZIP.
b) Supabase Dashboard > SQL Editor > New query: copiază tot fișierul
   database/setup.sql și apasă Run. Scriptul creează cele patru poziții,
   contorul, funcțiile de dezvăluire, politicile RLS și Storage privat.
c) Authentication > Users > Add user: adaugă emailul proprietarului,
   parola sa și confirmă emailul. Nu publica parola.
d) SQL Editor > New query: rulează instrucțiunea de mai jos, înlocuind
   OWNER_EMAIL_HERE cu emailul exact al proprietarului:

   insert into public.unzip_admins(user_id)
   select id from auth.users where lower(email)=lower('OWNER_EMAIL_HERE')
   on conflict do nothing;

   Verifică rezultatul: proprietarul trebuie să aibă o înregistrare în
   public.unzip_admins. Dacă nu există, verifică emailul din Authentication.
e) În assets/js/config-v5.js completează supabaseUrl (Project URL) și
   supabaseKey (publishable key sau legacy anon key). NU folosi secret key,
   service_role key sau parola bazei. Cheia publică este permisă în browser;
   controlul accesului se face în baza de date.
f) Reîncarcă pagina și owner.html. Mod demo dispare după configurare validă.
   Autentifică proprietarul. Dacă există o eroare de conectare, pagina nu
   revine automat în demo; afișează eroare.
g) Proprietarul setează prețul real pentru THE ABYSS, apoi completează
   celelalte produse și fotografii. Pentru producție, verifică RLS pe
   utilizator neautentificat și pe un utilizator care nu este proprietar.

3. MANAGEMENT
-------------
- Titlu, descrieri RO și EN, mesaj final, preț, ediție limitată, fotografie.
- Pragul fiecărui DROP controlează deschiderea următorului.
- +1, +2, -1 și setarea totalului: doar pentru drop-uri deja dezvăluite.
- Dezvăluire manuală pentru următoarea fereastră, cu confirmare.
- O fereastră dezvăluită NU se închide automat dacă ulterior se corectează
  contorul. Vizitatorii nu pot modifica datele din Supabase.
- Pozele noi sunt optimizate și urcate în bucket privat. Se creează o
  miniatură puternic estompată, separată de fotografia originală. Publicul
  primește URL la original numai după dezvăluire.
- 002.png este fotografia existentă deja publicată în vechiul repository.
  Ea este reutilizată pentru DROP 002, deci nu poate fi considerată secretă
  față de cine caută în repository sau în istoricul lui. Pentru produse
  viitoare confidențiale, urcă imaginile numai prin Owner Panel, NU în Git.
- Prețul DROP 001 rămâne 0,00 lei (neconfigurat), conform textului primit.
  Mesajul WhatsApp cere confirmarea prețului până când acesta este setat.
- Edițiile epuizate rămân vizibile, fără buton activ de comandă.
- Telefonul WhatsApp păstrat: +40 771 535 826.
- În producție, proprietarul confirmă manual vânzările reale. Apăsarea
  butonului WhatsApp nu este tratată ca o vânzare.

4. GITHUB / PUBLICARE
---------------------
După verificare și configurare:
    git add .
    git commit -m "UNZIP V6 - Editorial staggered advent calendar"
    git push

Fișierele vechi din assets/css și assets/js nu mai sunt utilizate de V6.
Nu este necesar să modifici domeniul. Recomandăm să nu lansezi ca magazin
comercial pe un serviciu de hosting ale cărui reguli nu permit comerțul.
