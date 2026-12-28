// Prova del servizio avvisi senza rete: `npx deno run -A prova.ts`. Database, chiavi Google e server push sono finti.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import ece from "npm:http_ece@1.2.1";
import { exportJWK, generateKeyPair, SignJWT } from "npm:jose@6.3.1";

const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
const jwk = { ...await exportJWK(publicKey), kid: "k1", alg: "RS256", use: "sig" };
const telefono = crypto.createECDH("prime256v1");
const sub = { endpoint: "https://push.esempio/1", keys: { p256dh: telefono.generateKeys("base64url"), auth: crypto.randomBytes(16).toString("base64url") } };

const db: Record<string, any[]> = { chiavi: [], dispositivi: [], utenti_ammessi: [], avvisi: [] };
const archivio: string[] = [];
let spinte: { headers: Headers; testo: string }[] = [], statoPush = 201;

globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = new URL(input.url ?? input), metodo = init.method ?? "GET", testate = new Headers(init.headers);
  const json = (v: unknown, s = 200) => new Response(JSON.stringify(v), { status: s, headers: { "content-type": "application/json" } });
  if (url.hostname === "www.googleapis.com") return json({ keys: [jwk] });
  if (url.hostname === "push.esempio") {
    if (statoPush === 201) {
      const chiaro = ece.decrypt(Buffer.from(init.body), { version: "aes128gcm", privateKey: telefono, authSecret: sub.keys.auth });
      spinte.push({ headers: testate, testo: chiaro.toString() });
    }
    return new Response(null, { status: statoPush });
  }
  if (url.pathname.startsWith("/storage/v1/")) {
    archivio.push(metodo + " " + url.pathname.slice(12) + (metodo === "DELETE" ? " " + JSON.parse(init.body).prefixes : ""));
    if (metodo === "DELETE") return json([{ name: "x" }]);
    return json(url.pathname.includes("/upload/") ? { url: "/object/upload/sign/f?token=t" } : { signedURL: "/object/sign/f?token=t" });
  }
  const nome = url.pathname.split("/").pop()!, corpo = init.body ? JSON.parse(init.body) : null;
  if (nome === "sostituisci_avvisi") { db.avvisi = corpo.p_lista.map((a: any, id: number) => ({ id, utente: corpo.p_utente, ...a })); return json(db.avvisi.length); }
  if (nome === "prendi_avvisi") { const l = db.avvisi.filter((a) => !a.inviato_il); l.forEach((a) => a.inviato_il = "ora"); return json(l.map((a) => ({ ...a }))); }
  const filtri = [...url.searchParams].filter(([, v]) => v.startsWith("eq."));
  const scelti = db[nome].filter((r) => filtri.every(([c, v]) => String(r[c]) === v.slice(3)));
  if (metodo === "POST") {
    const id = { chiavi: "id", dispositivi: "endpoint", utenti_ammessi: "utente" }[nome]!;
    db[nome] = [...db[nome].filter((r) => r[id] !== corpo[id]), nome === "chiavi" ? { ...corpo, segreto: "s3greto" } : corpo];
    return new Response(null, { status: 201 });
  }
  if (metodo === "DELETE") { db[nome] = db[nome].filter((r) => !scelti.includes(r)); return new Response(null, { status: 204 }); }
  if (metodo === "PATCH") { scelti.forEach((r) => Object.assign(r, corpo)); return new Response(null, { status: 204 }); }
  if (testate.get("accept")?.includes("pgrst.object")) return scelti.length ? json(scelti[0]) : json({ code: "PGRST116", message: "0 righe", details: "The result contains 0 rows" }, 406);
  return json(scelti);
}) as typeof fetch;

Deno.env.set("SUPABASE_URL", "https://db.esempio");
Deno.env.set("SUPABASE_SECRET_KEYS", '{"default":"x"}');
let servi!: (r: Request) => Promise<Response>;
(Deno as any).serve = (f: typeof servi) => { servi = f; };
await import("./index.ts");

const P = "registro-presenze-51ebf";
const gettone = (chi = "uid1", aud = P, scade = "1h", chiave: any = privateKey) =>
  new SignJWT({}).setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setSubject(chi).setIssuer("https://securetoken.google.com/" + P).setAudience(aud).setIssuedAt().setExpirationTime(scade).sign(chiave);
const chiama = async (corpo: unknown, t = "", via = "", testate = {}) => {
  const r = await servi(new Request("https://f/avvisi" + via, { method: "POST", body: JSON.stringify(corpo), headers: { authorization: "Bearer " + t, ...testate } }));
  return { stato: r.status, ...await r.json() };
};

const { chiave } = await (await servi(new Request("https://f/avvisi"))).json();
assert.equal(Buffer.from(chiave, "base64url").length, 65);
assert.equal((await (await servi(new Request("https://f/avvisi"))).json()).chiave, chiave, "la chiave resta la stessa");

// Entra solo chi ha un accesso Google valido per questa app; il primo che entra resta l'unico.
const altra = (await generateKeyPair("RS256")).privateKey;
assert.equal((await chiama({ avvisi: [] })).stato, 401, "senza accesso");
assert.equal((await chiama({ avvisi: [] }, await gettone("uid1", P, "1h", altra))).stato, 401, "firma falsa");
assert.equal((await chiama({ avvisi: [] }, await gettone("uid1", "altra-app"))).stato, 401, "altra app");
assert.equal((await chiama({ avvisi: [] }, await gettone("uid1", P, "-1h"))).stato, 401, "scaduto");
assert.equal(db.utenti_ammessi.length, 0);
assert.equal((await chiama({}, "", "/invia")).stato, 401, "orologio senza segreto");
assert.equal(db.dispositivi.length, 0);

const io = await gettone(), orologio = () => chiama({}, "", "/invia", { "x-segreto": "s3greto" });
const avviso = { quando: "2027-01-01T09:00:00Z", titolo: "Visita àèì 😀", corpo: "Oggi alle 10:00" };
assert.equal((await chiama({ dispositivo: { ...sub, endpoint: "http://x" } }, io)).stato, 400);
assert.deepEqual(await chiama({ dispositivo: sub, avvisi: [avviso] }, io), { stato: 200, avvisi: 1 });
assert.equal(db.dispositivi[0].utente, "uid1");
assert.equal((await chiama({ dispositivo: sub, avvisi: [] }, await gettone("uid2"))).stato, 403, "un altro account");
assert.equal(db.dispositivi[0].utente, "uid1");
assert.deepEqual(await orologio(), { stato: 200, inviati: 1 });
assert.deepEqual(JSON.parse(spinte[0].testo), { titolo: avviso.titolo, corpo: avviso.corpo }, "il telefono decifra il messaggio");
assert.match(spinte[0].headers.get("authorization")!, new RegExp("^vapid t=.+, ?k=" + chiave));
assert.equal(spinte[0].headers.get("ttl"), "43200");
assert.equal(spinte[0].headers.get("urgency"), "high");
assert.deepEqual(await orologio(), { stato: 200, inviati: 0 }, "non parte due volte");

// Server push in difficoltà: l'avviso torna in coda. Dispositivo sparito: si toglie.
db.avvisi[0].inviato_il = null; statoPush = 503; await orologio();
assert.equal(db.avvisi[0].inviato_il, null);
assert.equal(db.dispositivi.length, 1);
statoPush = 410; await orologio();
assert.equal(db.dispositivi.length, 0);
statoPush = 201;
await chiama({ dispositivo: sub }, io); await chiama({ togli: sub.endpoint }, io);
assert.equal(db.dispositivi.length, 0, "avvisi spenti su questo telefono");

// Allegati: ognuno solo nella cartella del suo account, e niente percorsi strani.
assert.equal((await chiama({ carica: "abc123" }, io)).url, "https://db.esempio/storage/v1/object/upload/sign/f?token=t");
assert.equal((await chiama({ apri: "abc123" }, io)).url, "https://db.esempio/storage/v1/object/sign/f?token=t");
assert.deepEqual(await chiama({ butta: ["abc123", "abc124"] }, io), { stato: 200, tolti: 1 });
assert.deepEqual(archivio, ["POST object/upload/sign/allegati/uid1/abc123", "POST object/sign/allegati/uid1/abc123", "DELETE object/allegati uid1/abc123,uid1/abc124"]);
for (const id of ["../uid2/abc123", "uid2/abc123", ["abc123", "a/b"], { x: 1 }, Array(101).fill("abc123")]) assert.equal((await chiama({ apri: id }, io)).stato, 400);
assert.equal((await chiama({ apri: "abc123" })).stato, 401);
assert.equal((await chiama({ apri: "abc123" }, await gettone("uid2"))).stato, 403);
assert.equal(archivio.length, 3);
console.log("servizio avvisi: tutto a posto");
