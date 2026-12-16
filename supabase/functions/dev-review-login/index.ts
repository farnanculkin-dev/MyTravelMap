// Retired before public launch: a shared-backend review shortcut must never issue
// a magic link for a privileged account. Standard email sign-in remains available.
Deno.serve((_request: Request) => new Response(
  JSON.stringify({ error: 'Review-code sign-in has been retired. Use the normal email sign-in link.' }),
  { status: 410, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': 'https://my-travel-map-git-develop-farnanculkin-devs-projects.vercel.app',
    'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } }
))
