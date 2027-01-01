import './globals.css'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Assistant from '@/components/Assistant'
import Providers from '@/components/Providers'
import Script from 'next/script'

export const metadata = {
  title: 'MOAI - Artist Collaboration Platform',
  description: 'A platform for artists to collaborate, share projects, and discover creative toolkits',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">
        {/* Umami analytics (self-hosted, cookieless) */}
        <Script
          src="https://analytics.insidespaceman.com/script.js"
          data-website-id="f025aa72-8c32-48c5-89c2-60e46023e5a0"
          data-exclude-hash="true"
          data-domains="moaiart.net,www.moaiart.net"
          strategy="afterInteractive"
        />
        {/* Google Maps API for location autocomplete */}
        {process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY && (
          <Script
            src={`https://maps.googleapis.com/maps/api/js?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY}&libraries=places`}
            strategy="beforeInteractive"
          />
        )}
        <Providers>
          <Navbar />
          {children}
          <Footer />
          <Assistant />
        </Providers>
      </body>
    </html>
  )
}
