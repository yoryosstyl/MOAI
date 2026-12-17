// WE/MERGE — LEAVE A TRACE: stable public URL that forwards to the deployed
// Google Apps Script form. The target (with its access key) lives only in the
// WE_MERGE_TRACE_URL environment variable, never in this public repo.
export const dynamic = 'force-dynamic'

export async function GET() {
  const target = process.env.WE_MERGE_TRACE_URL
  if (target && target.startsWith('https://script.google.com/')) {
    return Response.redirect(target, 302)
  }
  return new Response(
    `<!doctype html><html lang="el"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LEAVE A TRACE</title></head>
<body style="margin:0;background:#100f0e;color:#f6eadb;font:17px/1.5 system-ui,sans-serif"><main style="max-width:560px;margin:auto;padding:48px 20px">
<div style="letter-spacing:.1em;font-size:12px;color:#c8b7a5">DIGITAL MOAI / WE/MERGE</div>
<h1 style="font-size:44px;letter-spacing:-.045em;line-height:1;margin:14px 0">LEAVE <span style="color:#ff704b">A TRACE</span></h1>
<p>Οι υποβολές δεν είναι ακόμη διαθέσιμες. Χρησιμοποίησε το QR της εκδήλωσης ή δοκίμασε ξανά σε λίγο.</p>
</main></body></html>`,
    { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
  )
}
