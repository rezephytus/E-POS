import React, { useEffect, useState } from 'react';
import { initDatabase } from './storage/sqliteStore';

const TABS = ['Home', 'Master Data', 'Inventory', 'Report', 'Settings'];

export default function App() {
  const [tab, setTab] = useState('Home');
  const [dbMode, setDbMode] = useState('loading');

  useEffect(() => {
    initDatabase().then((res) => setDbMode(res.mode)).catch(() => setDbMode('error'));
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: '#000000', color: '#f3f4f6' }}>
      <header style={{ padding: '12px 16px', background: '#0a0a0a', borderBottom: '1px solid #1e242b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <strong style={{ color: '#08c9ff', fontSize: 18 }}>E-POS</strong>
          <div style={{ fontSize: 12, color: '#9ca3af' }}>DB: {dbMode}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                padding: '6px 10px',
                borderRadius: 6,
                border: '1px solid #1e242b',
                background: tab === t ? '#08c9ff' : '#111111',
                color: tab === t ? '#000000' : '#f3f4f6',
                fontWeight: tab === t ? 700 : 400,
                fontSize: 12
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </header>
      <main style={{ padding: 16 }}>
        <div style={{ background: '#0a0a0a', border: '1px solid #1e242b', borderRadius: 8, padding: 14 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: '#08c9ff' }}>{tab}</div>
          <p style={{ fontSize: 13, color: '#d1d5db', marginTop: 6 }}>
            Modul {tab} siap dihubungkan ke tabel SQLite (epos_db).
          </p>
        </div>
      </main>
    </div>
  );
}
