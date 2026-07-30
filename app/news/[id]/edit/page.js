import ClientPage from './client-page'

// Static export: one placeholder shell is generated; the real id is read
// client-side from the URL (see firebase.json rewrites).
export function generateStaticParams() {
  return [{ id: 'placeholder' }]
}

export default function Page() {
  return <ClientPage />
}
