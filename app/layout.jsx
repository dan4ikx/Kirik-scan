import Link from 'next/link';
import { Icon, Brand } from './ui';
import { HeaderNav, SearchPanel } from './shell';
import './styles.css';

export const metadata = {
  title: { default: 'KirikScan — обозреватель Кирилика', template: '%s · KirikScan' },
  description: 'Курс Кирилика к рублю, публичные данные кошельков и журнал переводов.',
  icons: { icon: '/mark.svg' },
};

export const viewport = { themeColor: '#080909', viewportFit: 'cover', interactiveWidget: 'resizes-content' };

export default function Layout({ children }) {
  return (
    <html lang="ru">
      <body>
        <a className="skip" href="#main">К содержанию</a>
        <header className="top">
          <div className="wrap top-inner">
            <Brand />
            <HeaderNav />
          </div>
        </header>
        <main id="main" className="wrap" tabIndex={-1}>
          <SearchPanel />
          {children}
        </main>
        <footer>
          <div className="wrap footer-inner">
            <Brand small />
            <span>Публичный журнал Кирилика</span>
            <Link className="footer-source" href="https://kirik.api.dn4k.dev/openapi.json">
              Схема API <Icon name="external" />
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
