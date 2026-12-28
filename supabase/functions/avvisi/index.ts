// Avvisi dell'agenda: tiene l'elenco dei prossimi avvisi e li manda al telefono anche ad app chiusa.
// Allegati delle note: dà all'app indirizzi a tempo per caricare e aprire i file, ognuno nella cartella del suo account.
// Va pubblicata con verify_jwt spento: chi chiama lo controlla qui dentro (accesso Google, oppure il segreto dell'orologio).
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@6.3.1";
import { generateRequestDetails, generateVAPIDKeys } from "npm:web-push@4.0.0";

const SITO = "https://dennycardone.github.io";
const FIREBASE = "registro-presenze-51ebf";
const CHIAVI_GOOGLE = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const db = createClient(
  Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!).default,
  { auth: { persistSession: false } });

const risposta = (stato: number, corpo: unknown) => new Response(JSON.stringify(corpo), {
  status: stato,
  headers: {
    "content-type": "application/json",
    "access-control-allow-origin": SITO,
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "86400",
  },
});

// supabase-js non lancia gli errori: qui diventano errori veri, così nessuna scrittura fallita passa per riuscita.
async function ok<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}

// Le chiavi nascono al primo uso e restano nel database: non passano mai da GitHub.
async function chiavi() {
  const lette = await ok(db.from("chiavi").select().maybeSingle());
  if (lette) return lette;
  const k = generateVAPIDKeys();
  await ok(db.from("chiavi").upsert({ id: 1, pubblica: k.publicKey, privata: k.privateKey }, { ignoreDuplicates: true }));
  return await ok(db.from("chiavi").select().single());
}

// Il servizio è personale: il primo account che lo usa diventa l'unico ammesso.
async function utente(req: Request) {
  const { payload: { sub: utente } } = await jwtVerify((req.headers.get("authorization") ?? "").replace(/^Bearer /, ""), CHIAVI_GOOGLE,
    { issuer: "https://securetoken.google.com/" + FIREBASE, audience: FIREBASE, algorithms: ["RS256"] });
  const ammessi = await ok(db.from("utenti_ammessi").select());
  if (!ammessi.length) await ok(db.from("utenti_ammessi").insert({ utente }));
  return !ammessi.length || ammessi.some((a) => a.utente === utente) ? utente! : null;
}

async function manda(d: any, a: any, k: any) {
  const { endpoint, method, headers, body } = generateRequestDetails(
    { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
    JSON.stringify({ titolo: a.titolo, corpo: a.corpo }),
    { TTL: 43200, urgency: "high", vapidDetails: { subject: SITO, publicKey: k.pubblica, privateKey: k.privata } });
  delete headers["Content-Length"];
  const r = await fetch(endpoint, { method, headers, body });
  if (r.status === 404 || r.status === 410) await ok(db.from("dispositivi").delete().eq("endpoint", d.endpoint));
  else if (!r.ok) console.error("push rifiutata", r.status, await r.text());
  return r.ok;
}

async function invia() {
  const k = await chiavi();
  const lista = await ok(db.rpc("prendi_avvisi"));
  for (const a of lista) {
    let arrivato = false;
    const dispositivi = await ok(db.from("dispositivi").select().eq("utente", a.utente));
    for (const d of dispositivi) arrivato = await manda(d, a, k).catch((e) => (console.error(e), false)) || arrivato;
    // Nessun dispositivo raggiunto: torna in coda, si riprova al minuto dopo (per un'ora).
    if (dispositivi.length && !arrivato) await ok(db.from("avvisi").update({ inviato_il: null }).eq("id", a.id));
  }
  return lista.length;
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return risposta(200, {});
    if (req.method === "GET") return risposta(200, { chiave: (await chiavi()).pubblica });
    if (new URL(req.url).pathname.endsWith("/invia")) {
      if (req.headers.get("x-segreto") !== (await chiavi()).segreto) return risposta(401, { errore: "segreto" });
      return risposta(200, { inviati: await invia() });
    }
    const chi = await utente(req).catch((e) => { if (e.code?.startsWith("ERR_J")) return undefined; throw e; });
    if (chi === undefined) return risposta(401, { errore: "accesso" });
    if (!chi) return risposta(403, { errore: "account" });
    const { dispositivo: d, avvisi, togli, carica, apri, butta } = await req.json();
    if (carica || apri || butta) {
      const id = [carica ?? apri ?? butta].flat(), file = db.storage.from("allegati");
      if (id.length > 100 || !id.every((x) => /^[a-z0-9]{6,40}$/.test(x))) return risposta(400, { errore: "allegato" });
      const percorsi = id.map((x) => `${chi}/${x}`);
      if (butta) return risposta(200, { tolti: (await ok(file.remove(percorsi)))?.length });
      const { signedUrl } = (await ok<any>(carica ? file.createSignedUploadUrl(percorsi[0]) : file.createSignedUrl(percorsi[0], 3600)));
      return risposta(200, { url: signedUrl });
    }
    if (d) {
      if (!/^https:\/\//.test(d.endpoint) || !d.keys?.p256dh || !d.keys?.auth) return risposta(400, { errore: "dispositivo" });
      await ok(db.from("dispositivi").upsert(
        { endpoint: d.endpoint, utente: chi, p256dh: d.keys.p256dh, auth: d.keys.auth, visto_il: new Date().toISOString() }));
    }
    if (togli) await ok(db.from("dispositivi").delete().eq("endpoint", String(togli)).eq("utente", chi));
    const quanti = Array.isArray(avvisi)
      ? await ok(db.rpc("sostituisci_avvisi", { p_utente: chi, p_lista: avvisi.slice(0, 1000) })) : null;
    return risposta(200, { avvisi: quanti });
  } catch (e) {
    console.error(e);
    return risposta(500, { errore: "servizio" });
  }
});
