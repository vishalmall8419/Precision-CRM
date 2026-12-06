import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'bootstrap'; // single copy (Drawer imports the same module) so dropdowns toggle once
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/icons-extra.css';
import './styles/theme.css';
import './styles/extra.css';
import App from './App';
import { AuthProvider } from './auth/AuthContext';
import { StoreProvider } from './store/StoreContext';

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider><StoreProvider><App /></StoreProvider></AuthProvider>
  </BrowserRouter>
);
