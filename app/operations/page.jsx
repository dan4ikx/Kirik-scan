import { OperationList } from '../operations';

export const metadata = { title: 'Журнал переводов' };

export default function OperationsPage() {
  return <OperationList title="Журнал переводов" subtitle="Все публичные переводы Кирилика" />;
}
