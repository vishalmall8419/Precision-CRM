import { useEffect, useMemo, useState } from 'react';
import { Table } from 'antd';
import { useSearchParams } from 'react-router-dom';

// Same card/search/table look as the template's list pages. Columns: { title, dataIndex, render, sortable, search }
export default function DataTable({ columns, data, rowKey = 'id', searchText = (r) => JSON.stringify(r), toolbar, selectable = true, pageSize = 10 }) {
  // the header's global search opens pages as /page?q=keyword -> the table starts pre-filtered
  const [params] = useSearchParams(); const urlQ = params.get('q') || '';
  const [q, setQ] = useState(urlQ);
  useEffect(() => { setQ(urlQ); }, [urlQ]);
  const rows = useMemo(() => (q ? data.filter((r) => searchText(r).toLowerCase().includes(q.toLowerCase())) : data), [q, data, searchText]);
  const cols = columns.map((c) => ({ ...c, sorter: c.sorter ?? ((a, b) => String(a[c.dataIndex] ?? '').localeCompare(String(b[c.dataIndex] ?? ''), undefined, { numeric: true })) }));
  return (
    <div className="card border-0 rounded-0">
      <div className="card-header d-flex flex-wrap gap-2">
        <div className="input-icon input-icon-start position-relative w-100" style={{ maxWidth: 280 }}>
          <span className="input-icon-addon text-dark"><i className="ti ti-search"></i></span>
          <div className="datatable-search"><input className="form-control" placeholder="Search" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
      </div>
      <div className="card-body">
        {toolbar && <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">{toolbar}</div>}
        <div className="table-responsive table-nowrap custom-table">
          <Table className="table-nowrap mt-3 mb-3" rowKey={rowKey} columns={cols} dataSource={rows} scroll={{ x: 'max-content' }} rowSelection={selectable ? {} : undefined} pagination={{ pageSize, showSizeChanger: false }} />
        </div>
      </div>
    </div>
  );
}
