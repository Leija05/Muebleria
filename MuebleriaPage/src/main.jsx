import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Routes, Route, Navigate } from 'react-router-dom';
import { api, session } from './api';
import { Form } from './ui';
import { Dashboard, Cash, Collections, Warranties, Users } from './pages/admin';
import { Customers, Products, Purchases } from './pages/catalog';
import { Sales, NewSale, SaleDetail, Quotes } from './pages/sales';
import { Deliveries } from './pages/deliveries';
import './styles.css';

// [ruta, título, roles además de admin, componente]
const PAGES = [
  ['/inicio', 'Inicio', [], Dashboard],
  ['/nueva-venta', 'Nueva venta', ['vendedor'], NewSale],
  ['/ventas', 'Ventas', ['vendedor', 'cobrador', 'bodega'], Sales],
  ['/cotizaciones', 'Cotizaciones', ['vendedor'], Quotes],
  ['/clientes', 'Clientes', ['vendedor', 'cobrador'], Customers],
  ['/productos', 'Inventario', ['vendedor', 'bodega', 'cobrador', 'repartidor'], Products],
  ['/compras', 'Compras', ['bodega'], Purchases],
  ['/entregas', 'Entregas', ['repartidor', 'bodega', 'vendedor'], Deliveries],
  ['/cobranza', 'Cobranza', ['cobrador'], Collections],
  ['/caja', 'Caja', [], Cash],
  ['/garantias', 'Garantías', ['vendedor', 'bodega'], Warranties],
  ['/usuarios', 'Usuarios', [], Users],
];

function App() {
  const [user, setUser] = useState(session.user);
  if (!user) {
    return (
      <div className="card login">
        <h1>Mueblería</h1>
        <Form submit="Entrar" fields={[['username', 'Usuario'], ['password', 'Contraseña', 'password']]}
          onSubmit={async (v) => { const r = await api('/login', v); session.save(r); setUser(r.user); }} />
      </div>
    );
  }
  const pages = PAGES.filter(([, , roles]) => user.role === 'admin' || roles.includes(user.role));
  return (
    <BrowserRouter>
      <div className="layout">
        <nav>
          {pages.map(([path, title]) => <NavLink key={path} to={path}>{title}</NavLink>)}
          <button onClick={() => session.clear()}>Salir ({user.name})</button>
        </nav>
        <main>
          <Routes>
            {pages.map(([path, , , Page]) => <Route key={path} path={path} element={<Page user={user} />} />)}
            {pages.some(([p]) => p === '/ventas') && <Route path="/ventas/:id" element={<SaleDetail user={user} />} />}
            <Route path="*" element={<Navigate to={pages[0][0]} replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
createRoot(document.getElementById('root')).render(<App />);
