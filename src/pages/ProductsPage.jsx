import { useState } from 'react';
import CrudPage from '../components/common/CrudPage';
import BomDrawer from '../components/common/BomDrawer';
import { PRODUCT_FIELDS } from '../config/fields';
import { CAT_LABEL, CAT_BADGE } from '../config/constants';
import { money } from '../services/utils';
import { useStore } from '../store/StoreContext';

export default function ProductsPage() {
  const { state } = useStore(); const [bomFor, setBomFor] = useState(null);
  return (
    <CrudPage title="Products" single="Product" coll="products" fields={PRODUCT_FIELDS} empty={{ unit: 'kg', category: 'raw' }}
      rowActions={(r) => [{ label: 'Bill of materials', icon: 'ti-list-details', onClick: () => setBomFor(state.products.find((p) => p.id === r.id)) }]}
      columns={[
        { title: 'Product', dataIndex: 'name' }, { title: 'SKU', dataIndex: 'sku' },
        { title: 'Category', dataIndex: 'category', render: (c) => <span className={`badge ${CAT_BADGE[c] || 'badge-soft-info'}`}>{CAT_LABEL[c] || c}</span> },
        { title: 'Unit', dataIndex: 'unit', render: (u) => <span className="badge badge-soft-info">{u}</span> },
        { title: 'Purchase rate', dataIndex: 'purchaseRate', render: money }, { title: 'Sale rate', dataIndex: 'saleRate', render: money },
        { title: 'BOM', dataIndex: 'bom', sorter: false, render: (b) => (b?.length ? `${b.length} item(s)` : '—') },
        { title: 'Alert level', dataIndex: 'reorderLevel' },
      ]}>
      <BomDrawer product={bomFor} onClose={() => setBomFor(null)} />
    </CrudPage>
  );
}
