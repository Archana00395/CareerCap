import './globals.css';
import Providers from '@/components/Providers';

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

export const metadata = {
  title: 'CareerCap — No Cap About Your Career',
  description:
    'AI-powered career counselling that reads your academics, interests, and personality, then walks the route with you — camp by camp, to the summit.',
  keywords: ['career guidance', 'AI counselling', 'student portals', 'career switch', 'education planning'],
  authors: [{ name: 'CareerCap Team' }],
  alternates: {
    canonical: siteUrl,
    languages: {
      'en': siteUrl,
      'hi': `${siteUrl}/?lang=hi`,
      'or': `${siteUrl}/?lang=or`,
      'bn': `${siteUrl}/?lang=bn`,
      'te': `${siteUrl}/?lang=te`,
      'mr': `${siteUrl}/?lang=mr`,
      'gu': `${siteUrl}/?lang=gu`,
      'ur': `${siteUrl}/?lang=ur`,
      'kn': `${siteUrl}/?lang=kn`,
      'ml': `${siteUrl}/?lang=ml`,
    },
  },
  openGraph: {
    title: 'CareerCap — No Cap About Your Career | AI Career Counselling',
    description:
      'AI-powered career counselling that reads your academics, interests, and personality, then walks the route with you.',
    type: 'website',
    locale: 'en_IN',
    siteName: 'CareerCap',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CareerCap — No Cap About Your Career',
    description:
      'AI-powered career counselling that reads your academics, interests, and personality, then walks the route with you.',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="bg-parchment text-charcoal font-body antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
