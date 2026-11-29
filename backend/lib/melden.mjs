// Kurze Mail an Manuel ueber die Brevo-HTTP-API (gleicher Weg wie das Kontaktformular der Website).
// Ohne BREVO_API_KEY oder MELDUNG_AN wird nur ins Log geschrieben.

export async function melde(betreff, text) {
  const an = process.env.MELDUNG_AN;
  if (!process.env.BREVO_API_KEY || !an) {
    console.log(`[meldung] ${betreff}: ${text}`);
    return;
  }
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: process.env.MELDUNG_VON ?? 'website@albert-wilts.de', name: 'Albert Wilts Backend' },
      to: [{ email: an }],
      subject: betreff,
      textContent: text,
    }),
  });
  if (!r.ok) console.error(`[meldung] Brevo ${r.status}: ${await r.text()}`);
}
