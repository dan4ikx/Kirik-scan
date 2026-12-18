import { notFound } from 'next/navigation';
import { WalletPage } from '../../details';
import { isAddress } from '../../ledger';

export const metadata = { title: 'Кошелёк' };

export default async function Page({ params }) {
  const { address } = await params;
  if (!isAddress(address)) notFound();

  return <WalletPage address={address} />;
}
