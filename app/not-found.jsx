import Link from 'next/link';
import { Message } from './ui';

export default function NotFound() {
  return (
    <section className="panel">
      <Message icon="search" title="Страница не найдена">
        <Link className="text-link" href="/">Вернуться к обзору</Link>
      </Message>
    </section>
  );
}
