# Agenda

Agenda personale con il registro presenze dentro: **Oggi**, **Calendario**, **+**, **Elenchi**, **Report** e, dall'ingranaggio, **Impostazioni**.
Lo storico del lavoro parte dal **25/09/2025** ed è stato importato dal calendario Google personale il 30/09/2026.

Il registro Excel di un collega è servito solo come modello di struttura e di logica. Nell'app non c'è nessun suo dato, e in questo repository pubblico non c'è nessun dato personale: i dati stanno nel dispositivo di chi usa l'app e, se accede, nel suo account.

## Cosa fa

- **Oggi**: turno e macchina, impegni, cose da fare e prossime scadenze; dalla settimana in alto si guarda un altro giorno. Una cosa da fare non spuntata passa da sola al giorno dopo. Cose da fare e scadenze spuntate restano nel giorno in cui sono state fatte.
- **+**: un impegno (giorni, orario, luogo), una cosa da fare (anche senza data) o una scadenza (con importo), con ripetizione e avvisi. Di una serie si può modificare o eliminare una volta sola, da una volta in poi, oppure tutte.
- **Elenchi**: tutte le cose da fare e tutte le scadenze, con i giorni che mancano.
- **Note**: appunti liberi, senza giorno e senza avvisi, divisi nelle categorie che si aggiungono man mano. Si possono allegare foto e file (fino a 25 MB l'uno): stanno nell'archivio privato del servizio avvisi, non nel backup.
- **Avvisi**: notifiche anche ad app chiusa, per le voci in cui li hai scelti. Senza orario partono alle 9:00.
- **Calendario**: il mese intero in una schermata, senza scorrere, in tre viste: Tutto, Lavoro, Personale. In Lavoro ogni giornata mostra uno o più stati (es. Trasferta + Corso), l'attività svolta, il turno pomeridiano (POM), straordinario, permesso e flessibilità. In alto mese e anno a tendina, frecce e quattro numeri del mese. Tocca un giorno per vederne il riepilogo sotto il calendario, toccalo di nuovo per modificarlo. Si cambia mese anche scorrendo il dito.
- **Report**, dall'icona nel Calendario o toccando i totali del mese nella vista Lavoro (Mese, Anno o Intervallo): giornate lavorate per stato, straordinari per semestre, flessibilità, congedo usato e residuo per anno di maturazione, permessi, malattia, riposi, festività, turni pomeridiani, andamento mensile e mezzi su cui hai lavorato.
- **Impostazioni**: codici, anni, parametri annuali, backup e ripristino, import/export Excel e CSV, controlli, tema, ripristino protetto da doppia conferma.

## Regole di calcolo

| Voce | Regola |
|---|---|
| Giornata lavorata | Giornata con almeno uno stato «lavorativo» (Lavoro, Scambi, AT in turno, Distolto, Visita medica, Corso, Trasferta). Con più stati conta una volta sola. «41 bis» e «ordine cattedrale» sono attività del codice Lavoro. |
| Congedo (= ferie) | Ogni giornata di congedo scala 1 giorno dall'anno scelto (anno della giornata o i 2 precedenti). Se non scegli, scala dall'anno più vecchio con giorni disponibili. La spettanza di un anno viene accreditata il 1° gennaio. Il congedo si seleziona da solo, senza altri stati. Lavoro non si combina con Distolto, Visita medica, Malattia e Riposo. |
| Residui di avvio | Il congedo che restava all'inizio del registro, per anno di maturazione: si imposta in Parametri annuali. |
| Straordinario | Ore e minuti per giornata. Si accumula per semestre (gennaio–giugno, luglio–dicembre): il 1° gennaio e il 1° luglio il conteggio riparte da zero, lo storico resta nel Report. |
| Flessibilità | Si usa come un permesso ma scala dal saldo straordinario del semestre. |
| Permessi | 4 ore al mese, non cumulabili: le ore non usate si azzerano il 1° del mese successivo. |
| Domeniche e festività | Senza un codice diventano in automatico Riposo o Festività nazionale. Se hai lavorato, vale il tuo codice. |
| Turno macchine | Ogni gruppo di persone (es. tu e un collega, oppure tu e due colleghi) ha il suo conto, indipendente dagli altri. Tocca a chi ha guidato meno in quel gruppo; a parità, a chi non guida da più tempo. I colleghi si inseriscono in Impostazioni → Turno macchine. |
| Turno pomeridiano | In Impostazioni → Turno pomeridiano e aspetto imposti la rotazione (es. una settimana di pomeriggio ogni 3). Da quel giorno le giornate lavorative di quelle settimane diventano pomeriggio da sole; puoi sempre cambiarle a mano nella giornata. |
| Nuovo anno | Il 1° gennaio l'app crea da sola il calendario dell'anno nuovo. Il congedo spettante va inserito in Impostazioni → Parametri annuali. |

## Dove sono salvati i dati

- **Versione su GitHub Pages** (questo repository): i dati restano sul dispositivo e, se accedi con Google (Impostazioni → Backup e dati), vengono salvati anche online su Firestore. I dispositivi collegati si uniscono giorno per giorno e voce per voce: vince la modifica più recente. Senza accesso, i dati sono solo in quel browser: esporta spesso un backup.
- **Versione su Claude**: i dati stanno nel cloud dell'account Claude e si sincronizzano su tutti i dispositivi. Le due versioni non si scambiano dati.
- **Avvisi**: per mandarli ad app chiusa, titolo e ora dei prossimi avvisi vanno anche a un piccolo servizio su Supabase (cartella `supabase`). Luoghi, note, importi e dati del lavoro no.

## File

```
index.html            ← l'app completa (HTML + CSS + JS in un file, nessuna compilazione)
sw.js                 ← funzionamento offline, aggiornamenti, notifiche
manifest.webmanifest  ← installazione sul telefono
icon.svg, *.png       ← icone
firebase-config.js    ← progetto Firebase per il salvataggio su Google
prova.js              ← prove automatiche: `node prova.js` (serve Playwright)
supabase/             ← servizio degli avvisi: `avvisi.sql` è il database, `functions/avvisi` la funzione con la sua prova
```

Librerie esterne: Firebase (accesso e salvataggio su Google) e SheetJS, caricata solo quando importi o esporti un Excel.

## Servizio degli avvisi

L'app manda alla funzione `avvisi` l'elenco dei prossimi avvisi ogni volta che cambia. Ogni minuto il database controlla se ce n'è uno da spedire e sveglia la funzione, che lo manda ai telefoni collegati. Il primo account Google che attiva gli avvisi diventa l'unico ammesso. Le chiavi nascono nel database e non passano da qui. La funzione va pubblicata con `verify_jwt` spento, perché controlla da sola chi chiama.

## Aggiornamenti

Le modifiche vengono caricate direttamente su questo repository. Dopo un paio di minuti basta chiudere e riaprire l'app sul telefono.

La versione su Claude usa `app.html`, che non sta nel repository. Si genera così:

```
python3 -c "s=open('index.html').read(); b=s[s.index('<body>\n')+7:]; open('app.html','w').write(b[:b.find('<script>if(\"serviceWorker\"')].rstrip()+'\n')"
```
