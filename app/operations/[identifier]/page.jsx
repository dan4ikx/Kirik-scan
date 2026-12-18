import { notFound } from 'next/navigation';
import { OperationPage } from '../../details';
import { isHash, isOperationId } from '../../ledger';

export const metadata = { title: 'Операция' };

export default async function Page({ params }) {
  const { identifier } = await params;
  if (!isHash(identifier) && !isOperationId(identifier)) notFound();

  return <OperationPage identifier={identifier} />;
}
