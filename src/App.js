import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import CssBaseline from '@mui/material/CssBaseline';
import { ColorModeProvider } from './contexts/ColorModeContext';
import { AuthProvider } from './contexts/AuthContext';
import { StoreProvider } from './contexts/StoreContext';
import { BillDialogProvider, useBillDialog } from './contexts/BillDialogContext';
import AuthGate from './components/AuthGate';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import Companies from './pages/Companies';
import Settings from './pages/Settings';

// Bills open in the bill window, not on a page of their own; these links open it.
function NewBillLink() {
  const { openNewBill } = useBillDialog();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    openNewBill({ productId: location.state?.productId, forceNew: true });
    navigate('/orders', { replace: true });
  }, [openNewBill, location.state, navigate]);
  return null;
}

function EditBillLink() {
  const { id } = useParams();
  const { openEditBill } = useBillDialog();
  const navigate = useNavigate();
  useEffect(() => {
    openEditBill(id);
    navigate(`/orders/${id}`, { replace: true });
  }, [id, openEditBill, navigate]);
  return null;
}

function App() {
  return (
    <BrowserRouter>
      <ColorModeProvider>
        <CssBaseline />
        <AuthProvider>
          <AuthGate>
            <StoreProvider>
              <BillDialogProvider>
                <Layout>
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/products" element={<Products />} />
                    <Route path="/catalog" element={<Navigate to="/products" replace />} />
                    <Route path="/categories" element={<Navigate to="/products?tab=categories" replace />} />
                    <Route path="/orders" element={<Orders />} />
                    <Route path="/orders/new" element={<NewBillLink />} />
                    <Route path="/orders/:id/edit" element={<EditBillLink />} />
                    <Route path="/orders/:id" element={<OrderDetail />} />
                    <Route path="/companies" element={<Companies />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Layout>
              </BillDialogProvider>
            </StoreProvider>
          </AuthGate>
        </AuthProvider>
      </ColorModeProvider>
    </BrowserRouter>
  );
}

export default App;
